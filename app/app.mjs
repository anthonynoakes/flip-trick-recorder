// Flip Trick, web test build: the Daily Three on The Hop, The Float and Half
// Spin, screen for screen with the native app (apple/FlipTrick). The rules
// come from web/shared (a JavaScript copy of the core, held to the fixtures);
// the data is game-data.json, a copy of data/game-data.json.
import { Copy, seconds } from './copy.mjs';
import {
  C, POSE, PIXELS, pixelIcon, drawPhone, drawCushion, label, stageGeometry, drawScenery, STAGE_HEIGHT,
  demoPose, recipePose, frameOrientation,
} from './phone.mjs';
import { MotionService } from './motion.mjs';
import * as R from '../shared/rules.mjs';
import { qmul } from '../shared/flight.mjs';
import { synth, variant, VARIANTS, VARIANT_LABELS } from '../shared/synthetic.mjs';

const VERSION = '0.3 web';
const data = await (await fetch('./game-data.json')).json();
const motion = new MotionService(data);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

// ---- saved state (localStorage; Safari may clear it after 7 days away unless on the Home Screen) ----
const KEY = 'flip-trick.';
const store = {
  get(k, fallback) {
    try {
      const v = localStorage.getItem(KEY + k);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(k, v) {
    try {
      if (v === null || v === undefined) localStorage.removeItem(KEY + k);
      else localStorage.setItem(KEY + k, JSON.stringify(v));
    } catch {
      // storage off: the session still plays
    }
  },
};

const S = {
  today: 0,
  set: [],
  attempt: null,
  streaks: store.get('streaks', R.newStreaks()),
  summary: null,
  screen: 'daily', // daily, level, dailyResult, settings, safePlay
  phase: 'demo', // demo, holdStill, result, replay
  lastResult: null,
  steadiness: 0,
  armed: false,
  motionStatus: null,
  showFlipAgain: false,
  safePlayReturn: 'daily',
  hapticsOn: store.get('haptics', true),
  shareNote: '',
};

function loadDay() {
  S.today = R.todayNumber(data.dailyThree.epoch);
  S.set = R.dailySet(data, S.today);
  const saved = store.get('attempt', null);
  if (saved && saved.dayNumber === S.today) {
    S.attempt = saved;
    S.summary = saved.finished ? R.summaryOf(saved.dayNumber, saved.levels, S.streaks) : null;
  } else {
    S.attempt = null;
    S.summary = null;
  }
}
const save = () => {
  store.set('attempt', S.attempt);
  store.set('streaks', S.streaks);
};
const currentTrick = () => (S.attempt ? S.set[S.attempt.currentIndex] : null);
const lives = () => S.attempt?.lives ?? data.dailyThree.lives;
const totalLives = () => S.attempt?.totalLives ?? data.dailyThree.lives;
const dayIsOver = () => !!S.attempt && (S.attempt.finished || R.outOfLives(S.attempt));
const displayedStreaks = () => R.currentStreaks(S.streaks, S.today);

// ---- actions (AppModel) ----
const A = {
  settings() {
    S.screen = 'settings';
    render();
  },
  safePlay() {
    S.safePlayReturn = S.screen === 'level' ? 'level' : S.screen;
    S.screen = 'safePlay';
    render();
  },
  gotIt() {
    store.set('seenSafePlay', true);
    S.screen = S.safePlayReturn;
    render();
  },
  back() {
    S.screen = 'daily';
    render();
  },
  toggleHaptics() {
    S.hapticsOn = !S.hapticsOn;
    store.set('haptics', S.hapticsOn);
    render();
  },
  start() {
    if (!S.attempt) {
      store.set('streaksBeforeToday', S.streaks);
      S.attempt = R.newAttempt(S.today, data.dailyThree.lives);
      save();
    }
    if (S.attempt.finished) {
      S.screen = 'dailyResult';
      return render();
    }
    if (R.outOfLives(S.attempt)) return A.finishDay();
    if (R.current(S.attempt).passed) {
      const next = R.advance(S.attempt);
      if (!next) return A.finishDay();
      S.attempt = next;
      save();
    }
    S.lastResult = null;
    S.phase = 'demo';
    S.screen = 'level';
    render();
  },
  finishEarly() {
    A.finishDay();
  },
  finishDay() {
    stopMotion();
    if (!S.attempt) return;
    const f = R.finish(S.attempt, S.streaks);
    S.attempt = f.attempt;
    S.streaks = f.streaks;
    S.summary = f.summary;
    S.showFlipAgain = false;
    save();
    S.shareNote = '';
    S.screen = 'dailyResult';
    render();
  },
  home() {
    stopMotion();
    S.screen = 'daily';
    render();
  },
  ready() {
    if (R.current(S.attempt).hasCleanResult) {
      S.showFlipAgain = true;
      return render();
    }
    S.phase = 'holdStill';
    startMotion();
  },
  watchDemo() {
    stopMotion();
    S.phase = 'demo';
    render();
  },
  leaveLevel() {
    stopMotion();
    S.showFlipAgain = false;
    S.screen = 'daily';
    render();
  },
  goAgain() {
    const wasTooHigh = S.lastResult?.outcome.kind === 'tooHigh';
    if (R.outOfLives(S.attempt) && !wasTooHigh) return A.finishDay();
    S.lastResult = null;
    S.phase = 'holdStill';
    startMotion();
  },
  openFlipAgain() {
    S.showFlipAgain = true;
    render();
  },
  keepStars() {
    S.showFlipAgain = false;
    render();
  },
  confirmReflip() {
    if (!R.canReflip(S.attempt)) return;
    S.attempt = R.reflip(S.attempt);
    save();
    S.showFlipAgain = false;
    S.lastResult = null;
    S.phase = 'holdStill';
    startMotion();
  },
  nextLevel() {
    const next = R.advance(S.attempt);
    if (!next) return A.finishDay();
    S.attempt = next;
    save();
    S.lastResult = null;
    S.phase = 'demo';
    render();
  },
  seeResultFromClean() {
    if (dayIsOver()) A.finishDay();
    else A.nextLevel();
  },
  openReplay() {
    S.phase = 'replay';
    render();
  },
  closeReplay() {
    S.phase = 'result';
    render();
  },
  simulate(ds) {
    const trick = currentTrick();
    if (!trick) return;
    S.steadiness = 0;
    S.armed = false;
    render();
    motion.simulate(synth({ ...variant(ds.variant, trick), rate: data.sensing.web.sampleRateHz }));
  },
  async share() {
    const text = S.summary.shareText;
    if (navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      S.shareNote = Copy.copied;
    } catch {
      S.shareNote = text;
    }
    render();
  },
  resetToday() {
    stopMotion();
    const before = store.get('streaksBeforeToday', null);
    if (before && S.attempt) S.streaks = before;
    S.attempt = null;
    S.summary = null;
    S.lastResult = null;
    save();
    S.screen = 'daily';
    render();
  },
};

// ---- motion ----
async function startMotion() {
  S.steadiness = 0;
  S.armed = false;
  S.motionStatus = 'asking';
  const asked = motion.permission(); // first thing in the tap, as iOS requires
  motion.start(handleMotion);
  render();
  const status = await asked;
  S.motionStatus = status === 'granted' ? null : status;
  if (S.screen === 'level' && S.phase === 'holdStill') render();
}
function stopMotion() {
  motion.stop();
}
function handleMotion(ev) {
  if (S.screen !== 'level' || S.phase !== 'holdStill') return;
  switch (ev.type) {
    case 'steadiness':
      S.steadiness = ev.level;
      updateBar();
      break;
    case 'armed':
      S.armed = true;
      render();
      break;
    case 'disarmed':
      S.armed = false;
      S.steadiness = 0;
      render();
      break;
    case 'finished': {
      const trick = currentTrick();
      const result = R.score(R.measurementFrom(ev.result), trick, data);
      S.attempt = R.apply(result, S.attempt);
      save();
      S.lastResult = result;
      S.phase = 'result';
      buzz(result);
      render();
      break;
    }
    default:
      break;
  }
}
function buzz(result) {
  if (!S.hapticsOn || !navigator.vibrate) return;
  const k = result.outcome.kind;
  navigator.vibrate(k === 'cleanCatch' ? [20, 60, 20] : k === 'underStarBar' || k === 'tooHigh' ? [40] : [80, 40, 80]);
}

// ---- building blocks ----
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
function title(text, size = 42) {
  const lines = text.split('\n').map(esc);
  const last = lines.pop();
  return `<h1 class="title" style="font-size:${size}px">${lines.map((l) => `${l}<br>`).join('')}${last}<span class="dot" aria-hidden="true"></span></h1>`;
}
const eyebrow = (text, color) => `<p class="eyebrow"${color ? ` style="color:${color}"` : ''}>${esc(text)}</p>`;
const primary = (text, action, extra = '') => `<button class="primary" data-action="${action}"${extra}>${esc(text)}</button>`;
const outlined = (text, action) => `<button class="outlined" data-action="${action}">${esc(text)}</button>`;
const links = (items) => `<div class="links">${items.map(([t, a, href]) => (href
  ? `<a class="link" href="${href}">${esc(t)}</a>`
  : `<button class="link" data-action="${a}">${esc(t)}</button>`)).join('')}</div>`;
function hearts(left, total, large = false) {
  const [w, h] = large ? [28, 24] : [24, 21];
  let s = '';
  for (let i = 0; i < total; i++) s += pixelIcon(PIXELS.heart, i < left ? C.coral : C.dim, w, h);
  return `<span class="icons" role="img" aria-label="${Copy.livesA11y(left, total)}">${s}</span>`;
}
function stars(earned, total = 3, size = 22, gap = 4) {
  let s = '';
  for (let i = 0; i < total; i++) s += pixelIcon(PIXELS.star, i < earned ? C.yellow : C.dim, size, size);
  return `<span class="icons" style="gap:${gap}px" role="img" aria-label="${Copy.starsA11y(earned, total)}">${s}</span>`;
}
const canvas = (name, height, extra = '', width = null) =>
  `<canvas data-draw="${name}" style="height:${height}px${width ? `;width:${width}px` : ''}"${extra}></canvas>`;
function tipRow(icon, text) {
  return `<div class="tip">${pixelIcon(icon, C.coralHighlight, 32, 32)}<span>${esc(text)}</span></div>`;
}

// ---- screens ----
function screenDaily() {
  const a = S.attempt;
  const st = displayedStreaks();
  const button = !a ? Copy.startSet : a.finished || R.outOfLives(a) ? Copy.seeResult : Copy.continueSet;
  const rows = S.set.map((trick, i) => {
    const d = R.DIFFICULTIES[i];
    const level = a?.levels[i];
    const status = level?.passed
      ? `<div class="passed">${stars(level.stars, 3, 16, 3)}<span class="meta">${Copy.levelPassed}</span></div>`
      : a?.finished ? `<p class="meta" style="color:${C.coralLight}">${Copy.levelNotPassed}</p>` : '';
    return `<div class="row"><div>${eyebrow(Copy.difficulty(d))}<p class="trick">${esc(trick.name.toLowerCase())}</p>
      <p class="meta">${esc(trick.recipeLine)}</p>${status}</div>
      <div class="streak">${eyebrow(Copy.streak)}<p class="trick yellow">${st[d]}</p></div></div>`;
  }).join('');
  return `<div class="screen">
    <div class="topbar end"><button class="icon" data-action="settings" aria-label="${Copy.settingsA11y}">${pixelIcon(PIXELS.sliders, C.text, 24, 27)}</button></div>
    ${title(Copy.dailyTitle)}
    <p class="body">${Copy.dailyBody}</p>
    <div class="lives">${hearts(lives(), totalLives(), true)}<span class="meta">${Copy.livesNote}</span></div>
    ${eyebrow(Copy.listLabel(S.today))}
    <div class="list">${rows}</div>
    <div class="spacer"></div>
    <p class="meta">${dayIsOver() ? Copy.doneForTodayNote : Copy.dailyFootnote}</p>
    ${primary(button, 'start')}
    ${a && !a.finished && !R.outOfLives(a) ? links([[Copy.finishToday, 'finishEarly']]) : ''}
    <div class="test">${eyebrow(Copy.testEyebrow, C.coralLight)}${links([[Copy.recorderLink, null, '../recorder/'], [Copy.resetToday, 'resetToday']])}</div>
  </div>`;
}

function screenSafePlay() {
  return `<div class="screen">
    ${eyebrow(Copy.safeEyebrow)}
    ${title(Copy.safeTitle, 40)}
    <p class="lead">${Copy.safeBody}</p>
    <div class="tips">${tipRow(PIXELS.tipSofa, Copy.tipSurface)}${tipRow(PIXELS.tipCase, Copy.tipCase)}${tipRow(PIXELS.tipClear, Copy.tipClear)}</div>
    <p class="emphasis">${Copy.safeEmphasis}</p>
    <div class="spacer"></div>
    ${primary(Copy.gotIt, 'gotIt')}
    <p class="meta center">${Copy.safeFootnote}</p>
  </div>`;
}

function screenSettings() {
  const haptics = navigator.vibrate
    ? `<div class="setting"><span>${Copy.haptics}</span><button class="link" data-action="toggleHaptics">${S.hapticsOn ? Copy.on : Copy.off}</button></div>`
    : '';
  return `<div class="screen">
    <div class="topbar"><button class="icon" data-action="back" aria-label="Back">${pixelIcon(PIXELS.back, C.text, 15, 21)}</button></div>
    ${title(Copy.settingsTitle)}
    <div class="list">
      <button class="setting" data-action="safePlay"><span><b>${Copy.safePlay}</b><br><span class="meta">${Copy.safePlaySub}</span></span>${pixelIcon(['##...', '.##..', '..##.', '...##', '..##.', '.##..', '##...'], C.text2, 10, 14)}</button>
      ${haptics}
    </div>
    <div class="spacer"></div>
    <div class="test">${eyebrow(Copy.testEyebrow, C.coralLight)}${links([[Copy.recorderLink, null, '../recorder/'], [Copy.resetToday, 'resetToday']])}</div>
    <p class="meta center">${Copy.settingsFooter(VERSION)}</p>
  </div>`;
}

function levelHeader() {
  return `<div class="header">
    <button class="icon" data-action="leaveLevel" aria-label="${Copy.leaveLevelA11y}">${pixelIcon(PIXELS.close, C.text, 14, 14)}</button>
    <span class="eyebrow grow">${Copy.headerDaily(S.today, (S.attempt?.currentIndex ?? 0) + 1)}</span>
    ${hearts(lives(), totalLives())}
  </div>`;
}

function screenLevel() {
  const trick = currentTrick();
  let body = '';
  if (S.phase === 'demo') body = phaseDemo(trick);
  else if (S.phase === 'holdStill') body = phaseHoldStill(trick);
  else if (S.phase === 'result') body = phaseResult(S.lastResult);
  else if (S.phase === 'replay') body = phaseReplay(S.lastResult);
  return `<div class="level">${S.phase === 'replay' ? '' : levelHeader()}${body}</div>${S.showFlipAgain ? sheetFlipAgain() : ''}`;
}

function phaseDemo(trick) {
  return `<div class="screen inner">
    ${eyebrow(Copy.demoEyebrow)}
    ${title(trick.name.toLowerCase())}
    <div role="img" aria-label="Demo: ${esc(trick.airCaption)}, ${Copy.captionCaught(trick.caught)}, under the height line.">
      ${canvas('demo', STAGE_HEIGHT)}
      <p class="eyebrow center" id="demo-caption">${Copy.captionRest}</p>
    </div>
    <p class="lead">${esc(trick.prompt)}</p>
    <div class="spacer"></div>
    ${primary(Copy.ready, 'ready')}
  </div>`;
}

function steadinessBar() {
  let s = '';
  for (let i = 0; i < 8; i++) s += `<i class="${S.armed ? 'steady' : i < S.steadiness ? 'on' : ''}"></i>`;
  return `<div class="bar" id="bar" role="img" aria-label="${Copy.steadinessA11y(S.armed ? 8 : S.steadiness)}">${s}</div>`;
}
function updateBar() {
  const bar = document.getElementById('bar');
  if (!bar) return;
  [...bar.children].forEach((el, i) => {
    el.className = S.armed ? 'steady' : i < S.steadiness ? 'on' : '';
  });
  bar.setAttribute('aria-label', Copy.steadinessA11y(S.armed ? 8 : S.steadiness));
}

function phaseHoldStill(trick) {
  const note = { asking: Copy.motionAsking, denied: Copy.motionDenied, unsupported: Copy.motionMissing, insecure: Copy.motionInsecure }[S.motionStatus];
  const sims = VARIANTS.map((v) => `<button class="chip" data-action="simulate" data-variant="${v}">${VARIANT_LABELS[v]}</button>`).join('');
  return `<div class="screen inner">
    ${title(S.armed ? Copy.steadyTitle : Copy.settlingTitle)}
    <p class="body">${S.armed ? Copy.steadyBody : Copy.settlingBody}</p>
    ${note ? `<p class="meta" style="color:${C.coralLight}">${note}</p>` : ''}
    <div class="spacer"></div>
    ${canvas(S.armed ? 'holdHappy' : 'holdCalm', 200, ' role="img" aria-label="The phone lying flat in the hand."')}
    <div class="center">${steadinessBar()}</div>
    <div class="spacer"></div>
    <p class="meta center">${esc(Copy.holdRecipe(trick))}</p>
    <div class="sim">${eyebrow(Copy.simulateEyebrow, C.coralLight)}<div class="chips">${sims}</div></div>
    ${links([[Copy.watchDemoAgain, 'watchDemo']])}
  </div>`;
}

function measureRows(result) {
  const m = result.m;
  const value = (kind) => {
    switch (kind) {
      case 'turn': return Copy.turnValue(Math.round(result.turned), result.trick.rotation?.degrees ?? 0);
      case 'stillness': return Copy.stillnessValue(Math.round(result.offAxis));
      case 'hangTime': {
        const w = result.trick.hangTime;
        return Copy.hangValue(m.hangTime, !!w && m.hangTime >= w.min && m.hangTime <= w.max);
      }
      case 'caught': return Copy.caughtValue(m.caught, m.softCatch);
      case 'catchSpot': {
        const e = result.rows.find((r) => r.kind === 'catchSpot')?.error ?? 0;
        return e <= 1 ? Copy.spotInZone : `${Math.round(m.driftMeters * 100)} cm out`;
      }
      default: return '';
    }
  };
  const name = { turn: Copy.turnLabel, stillness: Copy.stillnessLabel, hangTime: Copy.hangLabel, caught: Copy.caughtLabel, catchSpot: Copy.spotLabel };
  return `<div class="list">${result.rows.map((r) => `<div class="measure" aria-label="${name[r.kind]}: ${esc(value(r.kind))}${r.onTarget ? ', on target' : ''}">
    <span class="meta">${name[r.kind]}</span><b>${esc(value(r.kind))}</b>
    <span class="check${r.onTarget ? '' : ' off'}">${pixelIcon(PIXELS.check, C.cyan, 21, 18)}</span></div>`).join('')}</div>`;
}

function phaseResult(r) {
  const o = r.outcome;
  const a = S.attempt;
  if (o.kind === 'cleanCatch') {
    const last = dayIsOver() || R.isLastLevel(a);
    const l = [[Copy.replay, 'openReplay']];
    if (R.canReflip(a)) l.push([Copy.flipAgain, 'openFlipAgain']);
    return `<div class="screen inner">
      ${title(Copy.cleanTitle)}
      <div class="split">${stars(o.stars, 3, 40, 10)}${canvas('phoneHappy', 90, ' aria-hidden="true"', 90)}</div>
      <p class="lead">${Copy.cleanStatus(o.stars)}</p>
      ${measureRows(r)}
      <div class="spacer"></div>
      ${last ? primary(Copy.seeResult, 'seeResultFromClean') : primary(Copy.nextLevel, 'nextLevel')}
      ${links(l)}
    </div>`;
  }
  if (o.kind === 'underStarBar') {
    const detail = Copy.limitingDetail(r);
    return `<div class="screen inner">
      ${title(Copy.cleanTitle)}
      <div>${stars(o.stars, 3, 48, 10)}<p class="eyebrow" style="color:${C.yellow};margin-top:8px">${Copy.starBarMarker(o.starBar)}</p></div>
      <p class="lead">${Copy.underBody(o.starBar, o.stars)}</p>
      ${detail ? `<p class="small">${esc(detail)}</p>` : ''}
      <p class="small">${Copy.reflipCost}</p>
      ${measureRows(r)}
      <div class="spacer"></div>
      ${R.canReflip(a) ? primary(Copy.flipAgain, 'openFlipAgain') : ''}
      ${links([[Copy.replay, 'openReplay'], [Copy.finish, 'finishDay']])}
    </div>`;
  }
  if (o.kind === 'notQuite') {
    const reason = o.reason;
    const gauge = reason.kind === 'rotationShort' || reason.kind === 'rotationOver' ? turnGauge(reason.turned, reason.target) : '';
    return `<div class="screen inner">
      <div class="split">${title(Copy.notQuiteTitle)}${canvas('phoneAlmost', 90, ' role="img" aria-label="The phone with a so-close face."', 90)}</div>
      <p class="lead">${esc(Copy.notQuiteBody(reason))}</p>
      ${gauge}
      <p class="status">${Copy.statusMissed}</p>
      <p class="small">${Copy.notQuiteTip(reason)}</p>
      <div class="spacer"></div>
      ${primary(dayIsOver() ? Copy.seeResult : Copy.goAgain, 'goAgain')}
      ${links([[Copy.replay, 'openReplay'], [Copy.demo, 'watchDemo']])}
    </div>`;
  }
  if (o.kind === 'missedCatch') {
    return `<div class="screen inner">
      ${eyebrow(Copy.missedEyebrow, C.coralLight)}
      ${title(Copy.missedTitle)}
      <p class="lead">${Copy.missedBody}</p>
      ${canvas('missed', 150, ' role="img" aria-label="The phone resting on a cushion, looking sheepish."')}
      ${tipRow(PIXELS.tipCase, Copy.tipCheck)}
      ${tipRow(PIXELS.tipSofa, Copy.tipMoveSoft)}
      <p class="status">${Copy.statusMissed}</p>
      <div class="spacer"></div>
      ${outlined(dayIsOver() ? Copy.seeResult : Copy.goAgainWhenReady, 'goAgain')}
      ${links([[Copy.leaveForNow, 'leaveLevel']])}
    </div>`;
  }
  // too high
  return `<div class="screen inner">
    ${title(Copy.tooHighTitle, 40)}
    <p class="lead">${Copy.tooHighBody}</p>
    ${canvas('tooHigh', 220, ` role="img" aria-label="Your flip hung for ${seconds(o.seconds)} seconds and rose above the ${seconds(data.limits.hangTimeCapSeconds)} second line."`)}
    <p class="status">${Copy.tooHighStatus}</p>
    <div class="spacer"></div>
    ${primary(Copy.goAgain, 'goAgain')}
    ${links([[Copy.demo, 'watchDemo'], [Copy.safePlay, 'safePlay']])}
  </div>`;
}

function turnGauge(turned, target) {
  const max = target * 1.25;
  const pct = (d) => `${(Math.min(d, max) / max) * 100}%`;
  return `<div class="gauge" role="img" aria-label="Turn gauge: ${turned} of ${target} degrees. The target zone is at the end.">
    <div class="track"><i class="zone" style="left:${pct(target * 0.9)};width:calc(${pct(target * 1.1)} - ${pct(target * 0.9)})"></i>
    <i class="yours" style="width:${pct(turned)}"></i><i class="target" style="left:calc(${pct(target)} - 1.5px)"></i></div>
    <div class="ends"><span>0°</span><span style="color:${C.coralLight}">${Copy.gaugeYours(turned)}</span><span style="color:${C.cyan}">${Copy.gaugeTarget(target)}</span></div>
  </div>`;
}

const replay = { origin: 0, pausedAt: null, slowMotion: 4, hold: 0.9 };
function phaseReplay(r) {
  replay.origin = performance.now() / 1000;
  replay.pausedAt = reduceMotion.matches ? Math.max(r.m.hangTime, 0.05) * replay.slowMotion : null;
  return `<div class="screen">
    <div class="topbar"><button class="icon" data-action="closeReplay" aria-label="Back to result">${pixelIcon(PIXELS.back, C.text, 15, 21)}</button></div>
    ${eyebrow(Copy.replayEyebrow)}
    ${title(Copy.replayTitle)}
    <div class="legend"><span><i class="solid"></i>${Copy.legendYours}</span><span><i class="dashed"></i>${Copy.legendPerfect}</span></div>
    ${canvas('replay', STAGE_HEIGHT, ' role="img" aria-label="Replay of your flip over the perfect outline."')}
    <div class="scrub"><button class="play" data-action="togglePause" aria-label="${Copy.pauseA11y}" id="pause">${pixelIcon(PIXELS.pause, C.ground, 14, 14)}</button>
      <div class="progress"><i id="progress"></i></div><b>${seconds(Math.max(r.m.hangTime, 0.05))} s</b></div>
    <div class="ends big"><span>${Copy.youDegrees(Math.round(r.turned))}</span><span style="color:${C.cyan}">${Copy.perfectDegrees(r.trick.rotation?.degrees ?? 0)}</span></div>
    <p class="meta">${Copy.replayCaption}</p>
    <div class="spacer"></div>
    ${primary(Copy.done, 'closeReplay')}
  </div>`;
}
A.togglePause = () => {
  const now = performance.now() / 1000;
  if (replay.pausedAt !== null) {
    replay.origin = now - replay.pausedAt;
    replay.pausedAt = null;
  } else replay.pausedAt = now - replay.origin;
  const b = document.getElementById('pause');
  b.innerHTML = pixelIcon(replay.pausedAt === null ? PIXELS.pause : PIXELS.play, C.ground, 14, 14);
  b.setAttribute('aria-label', replay.pausedAt === null ? Copy.pauseA11y : Copy.playA11y);
};

function sheetFlipAgain() {
  const st = R.current(S.attempt).stars;
  const after = Math.max(0, lives() - 1);
  return `<div class="scrim" data-action="keepStars"></div>
  <div class="sheet" role="dialog" aria-modal="true">
    ${title(Copy.flipAgainTitle, 40)}
    <p class="body">${Copy.flipAgainBody}</p>
    <div class="list">
      <div class="measure"><span class="meta">${Copy.livesAfter}</span>${hearts(after, totalLives())}</div>
      <div class="measure"><span class="meta">${Copy.starsAfter}</span>${stars(0)}</div>
    </div>
    <p class="small"${after === 0 ? ` style="color:${C.coralLight}"` : ''}>${after === 0 ? Copy.lastLifeNote : Copy.flipAgainNote}</p>
    ${primary(Copy.keepStars(st), 'keepStars')}
    ${outlined(Copy.flipAgain, 'confirmReflip')}
  </div>`;
}

function screenDailyResult() {
  const s = S.summary;
  const cells = s.levels.map((l, i) => `<div role="img" aria-label="${['Easy', 'Medium', 'Hard'][i]}: ${l.passed ? Copy.starsA11y(l.stars, 3) : 'missed'}">
    ${eyebrow(['Easy', 'Med', 'Hard'][i])}${l.passed ? stars(l.stars, l.stars, 18, 3) : pixelIcon(PIXELS.miss, C.coral, 18, 18)}</div>`).join('');
  return `<div class="screen">
    ${eyebrow(Copy.resultEyebrow)}
    ${title(Copy.resultTitle, 40)}
    <div class="card">
      ${eyebrow(Copy.cardLabel)}
      <p class="cardtitle">Daily Three #${s.dayNumber}</p>
      <div class="cells">${cells}</div>
      <p><b>Levels ${R.levelsPassed(s.levels)}/3 · Stars ${R.starsBanked(s.levels)}/9</b></p>
      <p class="meta">Streaks: Easy ${s.streaks.easy} · Med ${s.streaks.medium} · Hard ${s.streaks.hard}</p>
      <i class="sign" aria-hidden="true"></i>
    </div>
    <p class="body">${esc(s.summaryLine)}</p>
    ${S.shareNote ? `<p class="meta">${esc(S.shareNote)}</p>` : ''}
    <div class="spacer"></div>
    ${primary(Copy.share, 'share')}
    ${links([[Copy.home, 'home']])}
  </div>`;
}

// ---- canvases ----
let drawers = [];
function setup(cv) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = cv.clientWidth;
  const h = cv.clientHeight;
  cv.width = Math.round(w * dpr);
  cv.height = Math.round(h * dpr);
  const ctx = cv.getContext('2d');
  return { ctx, w, h, dpr, clear() { ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); } };
}
const still = (fn) => (cv) => {
  const c = setup(cv);
  c.clear();
  fn(c);
};
const DRAW = {
  holdCalm: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 1.3, orientation: POSE.flat, camera: POSE.lookDown, face: 'calm' })),
  holdHappy: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 1.3, orientation: POSE.flat, camera: POSE.lookDown, face: 'happy' })),
  phoneHappy: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 0.6, face: 'happy' })),
  phoneAlmost: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 0.6, face: 'almost' })),
  missed: still(({ ctx, w, h }) => {
    drawCushion(ctx, w / 2, h - 34);
    drawPhone(ctx, { cx: w / 2, cy: h - 52, s: 0.9, orientation: POSE.flat, camera: POSE.lookDown, face: 'oops' });
  }),
  tooHigh: still(({ ctx, w, h }) => {
    const secs = S.lastResult.outcome.seconds;
    const cap = data.limits.hangTimeCapSeconds;
    const lineY = h * 0.55;
    ctx.save();
    ctx.strokeStyle = C.coral;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(0, lineY);
    ctx.lineTo(w, lineY);
    ctx.stroke();
    ctx.restore();
    label(ctx, Copy.tooHighLine, 0, lineY + 6, { color: C.coralLight, baseline: 'top' });
    const over = Math.min(1.6, (secs / cap) ** 2);
    const y = lineY - (over - 1) * 160 - 30;
    drawPhone(ctx, { cx: w * 0.62, cy: y, s: 0.6, orientation: POSE.flat, camera: POSE.lookDown, face: 'wow' });
    label(ctx, Copy.tooHighYours(secs), w * 0.62 - 70, y, { color: C.text, align: 'right', baseline: 'middle' });
  }),
  demo(cv) {
    const c = setup(cv);
    const trick = currentTrick();
    const g = stageGeometry(c.w, c.h);
    const start = performance.now() / 1000;
    const caption = document.getElementById('demo-caption');
    const frame = (now) => {
      const pose = demoPose(trick, reduceMotion.matches ? null : now - start);
      c.clear();
      drawScenery(c.ctx, g, Copy.heightLine);
      const y = g.phoneY(trick.demoHangTimeSeconds, data.limits.hangTimeCapSeconds, pose.progress);
      drawPhone(c.ctx, { cx: c.w / 2, cy: y, s: 0.8, orientation: pose.orientation, camera: POSE.lookDown, face: pose.face });
      if (caption) caption.textContent = pose.stage === 'rest' ? Copy.captionRest : pose.stage === 'air' ? trick.airCaption : Copy.captionCaught(trick.caught);
    };
    drawers.push(frame);
  },
  replay(cv) {
    const c = setup(cv);
    const r = S.lastResult;
    const m = r.m;
    const g = stageGeometry(c.w, c.h);
    const hang = Math.max(m.hangTime, 0.05);
    const play = hang * replay.slowMotion;
    const loop = play + replay.hold;
    const sign = r.trick.rotation && m.turnedDegrees[R.AXIS[r.trick.rotation.axis]] < 0 ? -1 : 1;
    const drift = Math.min(0.4, m.driftMeters) * 200;
    const progress = document.getElementById('progress');
    drawers.push((now) => {
      const elapsed = replay.pausedAt ?? now - replay.origin;
      const s = Math.min(1, (elapsed % loop) / play);
      c.clear();
      drawScenery(c.ctx, g, Copy.heightLine);
      const y = g.phoneY(hang, data.limits.hangTimeCapSeconds, s);
      drawPhone(c.ctx, { cx: c.w / 2, cy: y, s: 0.8, orientation: recipePose(r.trick, s, sign), camera: POSE.lookDown, face: 'blank', ghost: true });
      const measured = qmul(POSE.flat, frameOrientation(m.frames, s * m.hangTime));
      const face = s >= 1 ? 'happy' : s <= 0 ? 'calm' : 'wow';
      drawPhone(c.ctx, { cx: c.w / 2 + drift * s, cy: y, s: 0.8, orientation: measured, camera: POSE.lookDown, face });
      if (progress) progress.style.width = `${s * 100}%`;
    });
  },
};

// ---- render ----
const root = document.getElementById('app');
let shown = '';
function render() {
  const screens = { daily: screenDaily, safePlay: screenSafePlay, settings: screenSettings, level: screenLevel, dailyResult: screenDailyResult };
  root.innerHTML = (screens[S.screen] ?? screenDaily)();
  drawCanvases();
  // Back to the top only when the screen or phase changes, not on a refresh in place.
  const where = `${S.screen}/${S.phase}`;
  if (where !== shown) window.scrollTo(0, 0);
  shown = where;
}
function drawCanvases() {
  drawers = [];
  for (const cv of root.querySelectorAll('canvas[data-draw]')) DRAW[cv.dataset.draw]?.(cv);
}
function loop(t) {
  const now = t / 1000;
  for (const d of drawers) d(now);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !root.contains(el)) return;
  A[el.dataset.action]?.(el.dataset);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  const day = R.todayNumber(data.dailyThree.epoch);
  if (day !== S.today && S.screen !== 'level') {
    loadDay();
    S.screen = 'daily';
    render();
  }
});
// The URL bar coming and going resizes the page on iOS: size the canvases again, nothing more.
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawCanvases, 150);
});

loadDay();
if (!store.get('seenSafePlay', false)) {
  S.safePlayReturn = 'daily';
  S.screen = 'safePlay';
}
render();

// For the end-to-end test: read-only access to the state.
window.__flipTrick = { state: S, motion };
