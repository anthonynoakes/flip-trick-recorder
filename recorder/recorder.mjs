// Phase 1 spike: records devicemotion in Safari, converts it to the core's
// sample contract, and saves recordings in the same CSV format as the iOS
// flip recorder (plus the raw browser readings after the shared columns).
// It also measures what the spike needs: the real delivery rate, gravity's
// sign, whether acceleration without gravity arrives, and the spin direction.
import { toCSV, parseCSV, setMeta } from '../shared/csv.mjs';
import { WebSampleReader, totalG, G, AXIS_ORDERS } from '../shared/sample.mjs';
import { FlightTracker, LiveAttitude, measure, flightInWorld, peakHeight, LIMITS, Q_IDENTITY } from '../shared/flight.mjs';
import { PhoneCanvas, drawLive, drawFlight } from './view.mjs';
import { ShakeDetector, CalibrationMonitor, calibrationState } from '../shared/calibration.mjs';

const LABELS = [
  ['the-hop', 'The Hop'], ['the-float', 'The Float'], ['still-hop', 'Still Hop'],
  ['half-spin', 'Half Spin'], ['full-spin', 'Full Spin'], ['double-spin', 'Double Spin'],
  ['half-flip', 'Half Flip'], ['full-flip', 'Full Flip'], ['double-flip', 'Double Flip'],
  ['barrel-roll', 'Barrel Roll'], ['drop', 'Drop onto bed'], ['other', 'Other'],
];
const QUALITIES = [
  ['good', 'Good'], ['tooLittle', 'Too little turn'], ['tooMuch', 'Too much turn'], ['drift', 'Drifted sideways'],
  ['tooHigh', 'Too high'], ['wobble', 'Wobbled'], ['drop', 'Dropped'], ['other', 'Other'],
];
const BUFFER_SECONDS = 10;
const AUTO_WINDOW = 5;
const MANUAL_WINDOW = 4;

const $ = (id) => document.getElementById(id);
// When this copy was published (tools/stamp.mjs writes it), for checking a phone has the latest.
{
  const v = document.querySelector('meta[name="build"]')?.content;
  const d = v && v !== 'dev' ? new Date(v) : null;
  const when = d && !Number.isNaN(d.getTime()) ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'local';
  if ($('build')) $('build').textContent = `Build ${when}`;
}
const reader = new WebSampleReader();
let buffer = [];
let peak = 0;
let steadyTime = 0;
let lastT = null;
let captureAt = null;
let flight = { start: null, contact: 0 };
let spinCheck = null;
const stats = { events: 0, intervals: [], reported: [], withAcc: 0, startedAt: new Date().toISOString(), saved: 0 };

// ---- storage (IndexedDB) ----
const db = await new Promise((resolve, reject) => {
  const req = indexedDB.open('flip-trick-recorder', 1);
  req.onupgradeneeded = () => req.result.createObjectStore('recordings', { keyPath: 'id' });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
const store = (mode) => db.transaction('recordings', mode).objectStore('recordings');
const allRecordings = () => new Promise((resolve) => {
  const req = store('readonly').getAll();
  req.onsuccess = () => resolve(req.result.sort((a, b) => b.id.localeCompare(a.id)));
  req.onerror = () => resolve([]);
});
const putRecording = (r) => new Promise((resolve) => {
  const req = store('readwrite').put(r);
  req.onsuccess = req.onerror = () => resolve();
});
const deleteRecording = (id) => new Promise((resolve) => {
  const req = store('readwrite').delete(id);
  req.onsuccess = req.onerror = () => resolve();
});

// ---- setup ----
for (const [id, name] of LABELS) $('trick').append(new Option(name, id, false, id === 'the-hop'));
for (const [id, name] of QUALITIES) $('quality').append(new Option(name, id));
$('bar').innerHTML = '<i></i>'.repeat(8);

let wakeLock = null;
async function keepAwake() {
  try {
    wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    wakeLock = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && $('live').hidden === false) keepAwake();
});

$('enable').addEventListener('click', async () => {
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const state = await DeviceMotionEvent.requestPermission();
      if (state !== 'granted') {
        $('enable-status').textContent = 'Motion access was declined. Allow it in Safari settings for this site, then reload.';
        return;
      }
    }
  } catch (err) {
    $('enable-status').textContent = `Couldn't ask for motion access: ${err.message}. Is the page on HTTPS?`;
    return;
  }
  window.addEventListener('devicemotion', onMotion);
  await keepAwake();
  $('start').hidden = true;
  for (const id of ['live', 'label', 'list']) $(id).hidden = false;
  renderList();
});

// ---- motion ----
function onMotion(e) {
  stats.events += 1;
  if (Number.isFinite(e.interval)) stats.reported.push(e.interval);
  if (e.acceleration && Number.isFinite(e.acceleration.x)) stats.withAcc += 1;
  if (!reader.calibrated) reader.calibrate(e, flatSetting ? PALM : undefined);

  const s = reader.convert(e);
  lastGravity = s.gravity;
  if (flatSetting) settingFlat(s);
  if (lastT !== null) {
    const dt = s.t - lastT;
    if (dt > 0 && dt < 0.5) stats.intervals.push(dt * 1000);
    if (stats.intervals.length > 2000) stats.intervals.splice(0, 1000);
    if (stats.reported.length > 2000) stats.reported.splice(0, 1000);
  }
  const dt = lastT === null ? 1 / 60 : Math.min(Math.max(s.t - lastT, 0), 0.05);
  lastT = s.t;
  buffer.push(s);
  if (s.t - buffer[0].t > BUFFER_SECONDS + 2) buffer = buffer.filter((x) => x.t >= s.t - BUFFER_SECONDS);

  const a = totalG(s);
  const w = Math.hypot(...s.rotationRate);
  peak = Math.max(peak, (w * 180) / Math.PI);

  // A simple trigger for automatic saves. The core decides what the flip was.
  const steady = Math.hypot(...s.userAccel) < 0.05 && w < 0.25 && s.gravity[2] <= -0.85;
  steadyTime = steady ? Math.min(steadyTime + dt, 1) : Math.max(0, steadyTime - 2 * dt);
  const freeFall = a < 0.3 + (w * w * 0.03) / G;
  if (freeFall) {
    flight.start ??= s.t;
    flight.contact = 0;
  } else if (flight.start !== null) {
    flight.contact += 1;
    if (flight.contact >= 2) {
      const hang = s.t - flight.start;
      flight = { start: null, contact: 0 };
      if (hang >= 0.08 && $('auto').checked && captureAt === null) captureAt = s.t + 0.8;
    }
  }
  if (captureAt !== null && s.t >= captureAt) {
    captureAt = null;
    save(AUTO_WINDOW);
  }

  // The turn about the screen axis, in the browser's own sign, by the axis order the reader uses.
  if (spinCheck) spinCheck.z += AXIS_ORDERS[reader.axes](e.rotationRate ?? {})[2] * dt;
  liveSample = { a, w };

  // What the app would make of it, for the live view.
  monitor.push(s);
  if (!flatSetting && shake.push(s)) {
    shookAt = s.t;
    startSetFlat(true);
    navigator.vibrate?.([30, 40, 30]);
  }
  const event = tracker.push(s);
  if (tracker.results.length > 5) tracker.results.splice(0, tracker.results.length - 5);
  liveAttitude.push(s, dt, tracker.phase === 'steady');
  if (event === 'caught') landed = { position: flightInWorld(tracker.flight).position(tracker.flight.catchT - tracker.flight.release), until: Infinity };
  if (event === 'finished' || event === 'disarmed') landed = landed && { ...landed, until: s.t + 1.5 };
  if (landed && s.t > landed.until) landed = null;
}

// ---- live view ----
const tracker = new FlightTracker();
const liveAttitude = new LiveAttitude();
const liveView = new PhoneCanvas($('live-view'));
let landed = null;
let lastGravity = [0, 0, -1];
function liveLabel() {
  const air = tracker.airTime;
  if (air !== null) return `in the air ${air.toFixed(2)} s`;
  if (landed) return tracker.phase === 'settled' ? 'landed' : 'landed: hold still for the next one';
  if (flatSetting) return 'setting flat: hold still';
  if (tracker.phase === 'settling' && lastGravity[2] > -0.85) return 'not ready: the app needs it within 30° of level';
  return { settling: 'not ready: hold it still', steady: 'ready', launching: 'leaving your hand' }[tracker.phase] ?? '';
}
function liveFrame() {
  if (!$('live').hidden && liveAttitude.q) {
    const air = tracker.airTime;
    const position = air !== null ? flightInWorld(tracker.flight).position(air) : landed?.position ?? null;
    drawLive(liveView, { q: liveAttitude.display(), position, label: liveLabel() });
  }
  requestAnimationFrame(liveFrame);
}
requestAnimationFrame(liveFrame);

// ---- live readout, about ten times a second ----
let liveSample = null;
const median = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
function showCalibration() {
  const { state, detail } = flatSetting ? { state: 'calibrating' } : calibrationState(reader, monitor);
  const text = {
    calibrating: flatSetting ? (shookAt !== null ? 'Shake felt. Calibrating: hold it still, screen up…' : 'Calibrating: hold it still, screen up…') : 'Calibrating: lay it flat, screen up, and hold still.',
    ok: 'Calibrated · shake to recalibrate',
    check: `Calibration looks off: ${detail} · shake to recalibrate`,
  }[state];
  $('calib').className = `calib ${state}`;
  $('calib').querySelector('span').textContent = text;
}
setInterval(() => {
  if (!liveSample) return;
  showCalibration();
  const recent = stats.intervals.slice(-120);
  const ms = median(recent);
  $('rate').textContent = Number.isFinite(ms) ? `${(1000 / ms).toFixed(0)} Hz` : '–';
  $('accel').textContent = `${liveSample.a.toFixed(2)} g`;
  $('rot').textContent = `${((liveSample.w * 180) / Math.PI).toFixed(0)}°/s`;
  $('peak').textContent = `${peak.toFixed(0)}°/s`;
  const filled = Math.floor(steadyTime * 8);
  [...$('bar').children].forEach((el, i) => el.classList.toggle('on', i < filled));
  $('bar').classList.toggle('steady', steadyTime >= 1);
  if (!$('status').dataset.hold) {
    $('status').textContent = steadyTime >= 1 ? 'Flip when ready' : 'Hold still, phone flat';
  }
  $('sign').textContent = reader.calibrated
    ? reader.sign === -1 ? 'as the spec says (flat reads +9.8)' : 'opposite to the spec (flat reads -9.8): corrected'
    : 'not set yet: lay the phone flat';
  const share = stats.events ? stats.withAcc / stats.events : 0;
  $('acc').textContent = stats.events ? `${Math.round(share * 100)}% of events` : '–';
  $('acc').classList.toggle('warn', stats.events > 60 && share < 0.9);
  const rep = median(stats.reported.slice(-120));
  $('interval').textContent = Number.isFinite(rep) ? (rep < 1 ? `${(rep * 1000).toFixed(1)} ms (sent in seconds)` : `${rep.toFixed(1)} ms`) : '–';
  $('axes').textContent = `${reader.axes === 'ios' ? "Safari's order" : 'spec order'}, ${reader.axesSource === 'learned' ? 'confirmed by motion' : 'guessed: tilt the phone to confirm'}`;
}, 100);

// ---- spin check ----
$('spin-check').addEventListener('click', () => {
  if (!spinCheck) {
    spinCheck = { z: 0 };
    $('spin-check').textContent = 'Done';
    $('spin').textContent = 'Flat, screen up: turn it a quarter turn to the left, then tap Done';
    return;
  }
  const turned = spinCheck.z;
  spinCheck = null;
  $('spin-check').textContent = 'Check spin direction';
  if (Math.abs(turned) < 45) {
    $('spin').textContent = `Only ${turned.toFixed(0)}° measured: try again with a quarter turn`;
    return;
  }
  // Core Motion: a turn to the left (counter-clockwise from above), screen up, is positive z.
  reader.rotationSign = turned > 0 ? 1 : -1;
  stats.spinCheck = { degrees: Math.round(turned), matchesCoreMotion: turned > 0 };
  $('spin').textContent = turned > 0 ? `matches Core Motion (${turned.toFixed(0)}°)` : `opposite to Core Motion (${turned.toFixed(0)}°): corrected`;
});

// ---- set flat: a table or a palm becomes the flat pose ----
const PALM = { flatShare: 0.7, maxRate: 10, tolerance: 0.6 };
let flatSetting = null; // { started, gravity: [] } while the button is working
// A shake starts calibration again from nothing: gravity's sign, the axis order, and flat.
const shake = new ShakeDetector();
const monitor = new CalibrationMonitor();
let shookAt = null;
$('set-flat').addEventListener('click', () => startSetFlat(false));
function startSetFlat(everything) {
  flatSetting = { started: null, gravity: [] };
  if (everything) {
    reader.resetAll();
    monitor.reset();
    tracker.rearm();
    landed = null;
  } else reader.reset();
  $('set-flat').disabled = true;
  $('flat').textContent = everything ? 'shake felt: hold it still, screen up…' : 'hold it still, screen up…';
}
function settingFlat(s) {
  flatSetting.started ??= s.t;
  const still = Math.hypot(...s.userAccel) < 0.06 && Math.hypot(...s.rotationRate) < 0.2;
  if (reader.calibrated && still && s.gravity[2] < -0.7) flatSetting.gravity.push(s.gravity);
  else if (reader.calibrated) flatSetting.gravity = [];
  if (flatSetting.gravity.length >= 20) {
    const g = flatSetting.gravity.reduce((a, b) => a.map((x, i) => x + b[i] / flatSetting.gravity.length), [0, 0, 0]);
    liveAttitude.setFlat(g);
    tracker.rearm();
    landed = null;
    flatSetting = null;
    $('set-flat').disabled = false;
    $('flat').textContent = `set here, ${Math.round(liveAttitude.referenceTilt)}° from level`;
    return;
  }
  if (s.t - flatSetting.started > 6) {
    flatSetting = null;
    $('set-flat').disabled = false;
    $('flat').textContent = reader.calibrated
      ? "not set: it didn't stay still. Try again"
      : "not set: hold it screen up and still, then try again";
  }
}

// ---- saving ----
function save(windowSeconds) {
  if (!buffer.length) return;
  const end = buffer[buffer.length - 1].t;
  const samples = buffer.filter((s) => s.t >= end - windowSeconds);
  if (samples.length < 20) return;
  const created = new Date().toISOString();
  const label = $('trick').value;
  const quality = $('quality').value;
  const meta = {
    label, quality, note: $('note').value, platform: 'web',
    device: `web · ${navigator.userAgent}`,
    system: `gravity sign ${reader.sign ?? 'unset'}, rotation sign ${reader.rotationSign}, rotation axes ${reader.axes} (${reader.axesSource}), flat ${Math.round(liveAttitude.referenceTilt)}° from level`,
    created,
  };
  const id = `${created.replace(/[-:]/g, '').replace(/\.\d+Z$/, '')}-${label}-${quality}-web`;
  const csv = setMeta(toCSV(meta, samples), 'flat-reference', liveAttitude.reference.map((x) => x.toFixed(6)).join(','));
  stats.saved += 1;
  const record = { id, label, quality, created, rows: samples.length, seconds: end - samples[0].t, peak, csv };
  putRecording(record).then(renderList);
  showSeen(record, measure(samples), liveAttitude.reference);
  peak = 0;
  $('status').dataset.hold = '1';
  $('status').textContent = `Saved: ${LABELS.find(([k]) => k === label)[1]}. Hold still for the next one.`;
  setTimeout(() => delete $('status').dataset.hold, 2500);
}
$('save').addEventListener('click', () => {
  captureAt = null;
  save(MANUAL_WINDOW);
});

// ---- what the app saw: a replay of the measured flip, and feedback on it ----
const FEEDBACK = [
  ['turn', 'Turn'], ['height', 'Height'], ['sideways', 'Sideways'],
  ['wobble', 'Tilt or wobble'], ['landing', 'Landing'], ['missed', 'Missed the flip'],
];
const seenView = new PhoneCanvas($('seen-view'));
let seen = null; // { record, result, start, scrub, chips }
let seenRaf = 0;
const playSeen = () => {
  cancelAnimationFrame(seenRaf);
  seenRaf = requestAnimationFrame(seenFrame);
};
for (const [id, name] of FEEDBACK) {
  const b = document.createElement('button');
  b.className = 'chip';
  b.dataset.id = id;
  b.textContent = name;
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', () => {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(on));
    if (seen) on ? seen.chips.add(id) : seen.chips.delete(id);
  });
  $('fb-chips').append(b);
}

const cm = (m) => Math.round(m * 100);
const deg = (d) => `${Math.round(d)}°`;
function facts(r) {
  const top = peakHeight(r.flight);
  const rows = [
    ['In the air', `${r.hang.toFixed(2)} s${r.hang > LIMITS.hangTimeCapSeconds ? ': over 0.5 s, too high' : ''}`],
    ['Highest', `${cm(top)} cm above where it left your hand`],
    ['Came down', Math.abs(r.height) < 0.02 ? 'level with where it left'
      : `${Math.abs(cm(r.height))} cm ${r.height > 0 ? 'higher' : 'lower'}${r.height < -LIMITS.dropBelowMeters ? ': counts as a drop' : ''}`],
    ['Sideways', `${cm(r.drift)} cm`],
    ['Turned', `spin ${deg(r.turned[2])} · flip ${deg(r.turned[0])} · roll ${deg(r.turned[1])}`],
    ['Landing', `${{ screenUp: 'screen up', faceDown: 'face down', onEdge: 'on its edge' }[r.caught]}, ${
      r.noCatch ? 'never caught' : r.soft ? 'soft' : 'hard'} (${r.peak.toFixed(1)} g)`],
  ];
  return rows;
}
const seenSummary = (r) => r
  ? `hang=${r.hang.toFixed(3)} top=${peakHeight(r.flight).toFixed(3)} down=${r.height.toFixed(3)} drift=${r.drift.toFixed(3)} turned=${r.turned.map((x) => x.toFixed(0)).join('/')} caught=${r.caught} soft=${r.soft}`
  : 'no flip found';

function showSeen(record, results, reference = Q_IDENTITY) {
  const result = results[results.length - 1] ?? null;
  seen = { record, result, reference, start: performance.now(), scrub: null, chips: new Set() };
  $('seen').hidden = false;
  const name = LABELS.find(([k]) => k === record.label)?.[1] ?? record.label;
  $('seen-title').textContent = `${name} · ${new Date(record.created).toLocaleTimeString()}${results.length > 1 ? ` · last of ${results.length} flips` : ''}`;
  const dl = $('seen-facts');
  dl.replaceChildren();
  for (const [k, v] of result ? facts(result) : [['Nothing', 'the app found no flip here. It needs the phone flat and still for a second before it leaves your hand.']]) {
    const dt = document.createElement('dt');
    dt.textContent = k;
    const dd = document.createElement('dd');
    dd.textContent = v;
    dl.append(dt, dd);
  }
  $('replay').hidden = !result;
  $('fb-detail').hidden = true;
  $('fb-note').value = '';
  for (const b of $('fb-chips').children) b.setAttribute('aria-pressed', 'false');
  for (const id of ['fb-right', 'fb-off']) $(id).classList.remove('chosen');
  $('fb-status').textContent = record.feedback ? `Feedback saved: ${record.feedback}` : '';
  playSeen();
}

// Plays at half speed from just before it leaves your hand to just after the catch.
function seenFrame(now) {
  if (!seen) return;
  const { result } = seen;
  if (!result) {
    seenView.fit();
    seenView.text('no flip found', seenView.w / 2, seenView.h / 2, { align: 'center' });
    return;
  }
  const tau = seen.scrub ?? ((now - seen.start) / 1000) * 0.5 - 0.15;
  drawFlight(seenView, result, tau, seen.reference);
  if (seen.scrub === null && tau < result.hang + 0.3) seenRaf = requestAnimationFrame(seenFrame);
}
$('replay').addEventListener('click', () => {
  if (!seen) return;
  seen.scrub = null;
  seen.start = performance.now();
  playSeen();
});
// Drag across the replay to move through the flight.
$('seen-view').addEventListener('pointermove', (e) => {
  if (!seen?.result || (e.pointerType === 'mouse' && !e.buttons)) return;
  const box = $('seen-view').getBoundingClientRect();
  seen.scrub = Math.min(Math.max((e.clientX - box.left) / box.width, 0), 1) * seen.result.hang;
  playSeen();
});

async function saveFeedback(value, note) {
  if (!seen) return;
  const r = seen.record;
  let csv = setMeta(r.csv, 'feedback', value);
  csv = setMeta(csv, 'feedback-note', note);
  csv = setMeta(csv, 'seen', seenSummary(seen.result));
  Object.assign(r, { csv, feedback: value });
  await putRecording(r);
  $('fb-status').textContent = `Feedback saved to this recording: ${value}. It goes along when you share it.`;
  renderList();
}
$('fb-right').addEventListener('click', () => {
  $('fb-right').classList.add('chosen');
  $('fb-off').classList.remove('chosen');
  $('fb-detail').hidden = true;
  saveFeedback('right', '');
});
$('fb-off').addEventListener('click', () => {
  $('fb-off').classList.add('chosen');
  $('fb-right').classList.remove('chosen');
  $('fb-detail').hidden = false;
  $('fb-status').textContent = '';
});
$('fb-save').addEventListener('click', () => {
  const picked = FEEDBACK.filter(([k]) => seen?.chips.has(k)).map(([k]) => k);
  saveFeedback(picked.length ? `off: ${picked.join(', ')}` : 'off', $('fb-note').value);
});

// ---- list and sharing ----
async function shareFiles(files, title) {
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title });
      return;
    } catch (err) {
      if (err.name === 'AbortError') return;
    }
  }
  for (const f of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}
const fileFor = (r) => new File([r.csv], `${r.id}.csv`, { type: 'text/csv' });

async function renderList() {
  const list = await allRecordings();
  $('count').textContent = `${list.length} recording${list.length === 1 ? '' : 's'}`;
  const ol = $('recordings');
  ol.replaceChildren();
  for (const r of list) {
    const li = document.createElement('li');
    const name = LABELS.find(([k]) => k === r.label)?.[1] ?? r.label;
    const quality = QUALITIES.find(([k]) => k === r.quality)?.[1] ?? r.quality;
    li.innerHTML = `<b></b><span class="meta"></span><span class="actions"><button class="link" data-act="view">View</button><button class="link" data-act="share">Share</button><button class="link" data-act="delete">Delete</button></span>`;
    li.querySelector('b').textContent = name;
    li.querySelector('.meta').textContent = `${quality} · ${new Date(r.created).toLocaleTimeString()} · ${r.rows} samples over ${r.seconds.toFixed(1)} s · peak ${Math.round(r.peak)}°/s`;
    if (r.feedback) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = ` · feedback: ${r.feedback}`;
      li.querySelector('.meta').append(tag);
    }
    li.querySelector('[data-act=view]').addEventListener('click', () => {
      const rec = parseCSV(r.csv);
      const ref = rec?.meta['flat-reference']?.split(',').map(Number);
      showSeen(r, rec ? measure(rec.samples) : [], ref?.length === 4 && ref.every(Number.isFinite) ? ref : Q_IDENTITY);
      $('seen').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    li.querySelector('[data-act=share]').addEventListener('click', () => shareFiles([fileFor(r)], name));
    li.querySelector('[data-act=delete]').addEventListener('click', async () => {
      await deleteRecording(r.id);
      renderList();
    });
    ol.append(li);
  }
}
$('share-all').addEventListener('click', async () => {
  const list = await allRecordings();
  if (list.length) shareFiles(list.map(fileFor), 'Flip Trick recordings');
});

// ---- spike report ----
$('report').addEventListener('click', () => {
  const sorted = [...stats.intervals].sort((a, b) => a - b);
  const pct = (p) => (sorted.length ? +sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))].toFixed(2) : null);
  const report = {
    report: 'flip-trick web sensor spike',
    createdAt: new Date().toISOString(),
    startedAt: stats.startedAt,
    userAgent: navigator.userAgent,
    events: stats.events,
    measuredIntervalMs: { p10: pct(0.1), median: pct(0.5), p90: pct(0.9), max: sorted.length ? +sorted[sorted.length - 1].toFixed(2) : null },
    // The spec says milliseconds; Safari reports seconds (0.0167). Timings use timestamps either way.
    reportedInterval: Number.isFinite(median(stats.reported)) ? { median: +median(stats.reported).toPrecision(3), unit: median(stats.reported) < 1 ? 's' : 'ms' } : null,
    gravitySign: reader.sign === null ? 'not calibrated' : reader.sign === -1 ? 'spec' : 'opposite to spec',
    accelerationWithoutGravityShare: stats.events ? +(stats.withAcc / stats.events).toFixed(3) : null,
    spinCheck: stats.spinCheck ?? 'not done',
    rotationAxes: { order: reader.axes === 'ios' ? 'alpha x, beta y, gamma z (Safari)' : 'beta x, gamma y, alpha z (spec)', source: reader.axesSource, readings: reader.axisSamples },
    wakeLock: wakeLock ? 'held' : 'unavailable',
    recordingsSaved: stats.saved,
  };
  const file = new File([JSON.stringify(report, null, 2)], `spike-report-${report.createdAt.slice(0, 19).replace(/[-:]/g, '')}.json`, { type: 'application/json' });
  shareFiles([file], 'Flip Trick spike report');
});
