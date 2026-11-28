// Phase 1 spike: records devicemotion in Safari, converts it to the core's
// sample contract, and saves recordings in the same CSV format as the iOS
// flip recorder (plus the raw browser readings after the shared columns).
// It also measures what the spike needs: the real delivery rate, gravity's
// sign, whether acceleration without gravity arrives, and the spin direction.
import { toCSV } from '../shared/csv.mjs';
import { WebSampleReader, totalG, G } from '../shared/sample.mjs';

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
  if (!reader.calibrated) reader.calibrate(e);

  const s = reader.convert(e);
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

  if (spinCheck) spinCheck.alpha += (e.rotationRate?.alpha ?? 0) * dt;
  liveSample = { a, w };
}

// ---- live readout, about ten times a second ----
let liveSample = null;
const median = (xs) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
setInterval(() => {
  if (!liveSample) return;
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
  $('interval').textContent = Number.isFinite(rep) ? `${rep.toFixed(1)} ms` : '–';
}, 100);

// ---- spin check ----
$('spin-check').addEventListener('click', () => {
  if (!spinCheck) {
    spinCheck = { alpha: 0 };
    $('spin-check').textContent = 'Done';
    $('spin').textContent = 'Flat, screen up: turn it a quarter turn to the left, then tap Done';
    return;
  }
  const turned = spinCheck.alpha;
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
    system: `gravity sign ${reader.sign ?? 'unset'}, rotation sign ${reader.rotationSign}`,
    created,
  };
  const id = `${created.replace(/[-:]/g, '').replace(/\.\d+Z$/, '')}-${label}-${quality}-web`;
  const csv = toCSV(meta, samples);
  stats.saved += 1;
  putRecording({ id, label, quality, created, rows: samples.length, seconds: end - samples[0].t, peak, csv }).then(renderList);
  peak = 0;
  $('status').dataset.hold = '1';
  $('status').textContent = `Saved: ${LABELS.find(([k]) => k === label)[1]}. Hold still for the next one.`;
  setTimeout(() => delete $('status').dataset.hold, 2500);
}
$('save').addEventListener('click', () => {
  captureAt = null;
  save(MANUAL_WINDOW);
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
    li.innerHTML = `<b></b><span class="meta"></span><span class="actions"><button class="link" data-act="share">Share</button><button class="link" data-act="delete">Delete</button></span>`;
    li.querySelector('b').textContent = name;
    li.querySelector('.meta').textContent = `${quality} · ${new Date(r.created).toLocaleTimeString()} · ${r.rows} samples over ${r.seconds.toFixed(1)} s · peak ${Math.round(r.peak)}°/s`;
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
    reportedIntervalMs: Number.isFinite(median(stats.reported)) ? +median(stats.reported).toFixed(2) : null,
    gravitySign: reader.sign === null ? 'not calibrated' : reader.sign === -1 ? 'spec' : 'opposite to spec',
    accelerationWithoutGravityShare: stats.events ? +(stats.withAcc / stats.events).toFixed(3) : null,
    spinCheck: stats.spinCheck ?? 'not done',
    wakeLock: wakeLock ? 'held' : 'unavailable',
    recordingsSaved: stats.saved,
  };
  const file = new File([JSON.stringify(report, null, 2)], `spike-report-${report.createdAt.slice(0, 19).replace(/[-:]/g, '')}.json`, { type: 'application/json' });
  shareFiles([file], 'Flip Trick spike report');
});
