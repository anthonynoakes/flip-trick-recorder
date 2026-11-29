// Flip Trick, web test build: Home, the three journeys and the Daily Three,
// screen for screen with the native app (apple/FlipTrick) where it has them and
// with handoff/screens.md where it doesn't. The rules come from web/shared (a
// JavaScript copy of the core, held to the fixtures; journeys.mjs for the
// journeys); the data is game-data.json, a copy of data/game-data.json.
import { Copy, seconds } from './copy.mjs';
import {
  C, POSE, PIXELS, pixelIcon, drawPhone, drawCushion, label, tiltPose, tiltFromFlat, stageGeometry, drawScenery, STAGE_HEIGHT,
  demoPose, recipePose, frameOrientation, FLIGHT_FACE,
} from './phone.mjs';
import { holdStillMood, resultFace } from './faces.mjs';
import { MotionService } from './motion.mjs';
import * as R from '../shared/rules.mjs';
import * as J from '../shared/journeys.mjs';
import { qmul } from '../shared/flight.mjs';
import { synth, variant, variantsFor, VARIANT_LABELS, PANEL } from '../shared/synthetic.mjs';

const VERSION = '0.3 web';
// no-cache: always ask whether the data changed (an ETag check), so a deploy's data arrives with its code.
const data = await (await fetch('./game-data.json', { cache: 'no-cache' })).json();
/** When this copy was published (tools/stamp.mjs writes it), for checking a phone has the latest. */
const BUILD = (() => {
  const v = document.querySelector('meta[name="build"]')?.content;
  const d = v && v !== 'dev' ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'local';
})();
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
  day: null, // the day on the Daily screen and in play: today, or a past day
  set: [],
  attempt: null,
  calendar: null, // the open calendar's month, { y, m } with m from 0, or null
  practice: null, // a practice go at a day's set: never saved, never scored
  streaks: store.get('streaks', R.newStreaks()),
  summary: null,
  // home, daily, dailyResult, journeys, journeyMap, stage, stageCleared, outOfLives, journeyCleared, level, settings, safePlay
  screen: 'home',
  mode: 'daily', // which game the level loop is playing: daily or journey
  phase: 'demo', // demo, holdStill, result (with its replay)
  progress: store.get('journeys', J.newProgress()),
  stage: store.get('stage', null), // the stage in play, kept when the player leaves it
  journeyId: null, // the journey on screen
  selected: 0, // the level picked on the Stage screen
  settingsReturn: 'home',
  lastResult: null,
  steadiness: 0,
  armed: false,
  motionStatus: null,
  showFlipAgain: false,
  safePlayReturn: 'home',
  hapticsOn: store.get('haptics', true),
  shareNote: '',
  calibration: motion.calibration().state, // calibrating, ok, check
  justShook: false,
  settingsNote: '',
};

// Every day's attempt, by day number, finished or not: the history the Daily
// screen and its calendar show. A day can be played after it has passed, once;
// that attempt is marked late, and only a day finished on the day itself
// changes the streaks.
const attempts = (() => {
  const all = store.get('attempts', {});
  const old = store.get('attempt', null); // before history was kept: today's only
  if (old && !all[old.dayNumber]) all[old.dayNumber] = old;
  if (old) {
    store.set('attempts', all);
    store.set('attempt', null);
  }
  return all;
})();

/** The calendar date of a day number, at local midnight. */
function dateOf(day) {
  const [y, m, d] = data.dailyThree.epoch.split('-').map(Number);
  return new Date(y, m - 1, d + day - 1);
}
const dayOf = (y, m, d) => R.dayNumber(y, m + 1, d, data.dailyThree.epoch);
const weekday = (day, style = 'long') => dateOf(day).toLocaleDateString('en-US', { weekday: style });
const longDate = (day) => dateOf(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

/** A finished day's share summary. A late day's card has no streaks: they count on the day only. */
function summaryFor(a) {
  if (a.practice) {
    const s = R.summaryOf(a.dayNumber, a.levels, R.newStreaks());
    return { ...s, practice: true, summaryLine: Copy.practiceSummary(R.levelsPassed(a.levels)) };
  }
  if (a.late) {
    const s = R.summaryOf(a.dayNumber, a.levels, R.newStreaks());
    const lines = s.shareText.split('\n');
    return { ...s, late: true, summaryLine: Copy.lateSummary(R.levelsPassed(a.levels)), shareText: [`${lines[0]} · ${Copy.lateTag.toLowerCase()}`, lines[1], lines[2]].join('\n') };
  }
  return R.summaryOf(a.dayNumber, a.levels, a.streaksAfter ?? S.streaks);
}

function selectDay(day) {
  S.day = Math.max(1, Math.min(S.today, day));
  S.set = R.dailySet(data, S.day);
  S.attempt = attempts[S.day] ?? null;
  S.summary = S.attempt?.finished ? summaryFor(S.attempt) : null;
}
function loadDay() {
  S.today = R.todayNumber(data.dailyThree.epoch);
  selectDay(S.today);
}
const save = () => {
  if (S.attempt?.practice) {
    S.practice = S.attempt; // practice stays in memory: no history, no streaks
    return;
  }
  if (S.attempt) attempts[S.attempt.dayNumber] = S.attempt;
  else delete attempts[S.day];
  store.set('attempts', attempts);
  store.set('streaks', S.streaks);
};
/** Into the level loop on the current daily attempt (scored or practice), past any level already passed. */
function enterDaily() {
  if (S.attempt.finished) {
    S.summary = summaryFor(S.attempt);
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
  S.mode = 'daily';
  S.lastResult = null;
  S.phase = 'demo';
  S.screen = 'level';
  render();
}
/** A practice go at the picked day, still going, or null. */
const practiceNow = () => (S.practice && S.practice.dayNumber === S.day && !S.practice.finished && !R.outOfLives(S.practice) ? S.practice : null);
/** Back from a practice go: the picked day's own attempt again. */
function leavePractice() {
  if (S.attempt?.practice) selectDay(S.day);
}
/** Days finished, and how: { day: { stars, passed, late } }. */
function dayResults() {
  const out = {};
  for (const a of Object.values(attempts)) {
    if (a.finished) out[a.dayNumber] = { stars: R.starsBanked(a.levels), passed: R.levelsPassed(a.levels), late: !!a.late };
  }
  return out;
}
// A go at a stage left part-way is kept per stage, so replaying an earlier
// stage never loses the place in the current one.
const runKey = (journeyId, stageIndex) => `${journeyId}/${stageIndex}`;
const stageRuns = (() => {
  const runs = store.get('stageRuns', {});
  const s = S.stage;
  if (s && !s.finished && !s.failed && !runs[runKey(s.journeyId, s.stageIndex)]) runs[runKey(s.journeyId, s.stageIndex)] = s;
  return runs;
})();
const saveJourneys = () => {
  const s = S.stage;
  if (s) {
    const k = runKey(s.journeyId, s.stageIndex);
    if (!s.finished && !s.failed) stageRuns[k] = s;
    else delete stageRuns[k];
  }
  store.set('journeys', S.progress);
  store.set('stage', S.stage);
  store.set('stageRuns', stageRuns);
};
/** Whether a go at a stage has started: a life spent or a level played. */
const runStarted = (a) => !!a && (a.lives < a.totalLives || a.levels.some((l) => l.passed || l.hasCleanResult));
const isJourney = () => S.mode === 'journey';
/** The attempt the level loop is playing: today's Daily Three or the stage. */
const att = () => (isJourney() ? S.stage : S.attempt);
function setAtt(a) {
  if (isJourney()) {
    S.stage = { ...a, failed: S.stage?.failed ?? false };
    saveJourneys();
  } else {
    S.attempt = a;
    save();
  }
}
const stageDef = () => J.stagesOf(data)[S.stage.stageIndex];
const stageJourney = () => J.journeyById(data, S.stage.journeyId);
const stageTricksNow = () => J.stageTricks(data, stageJourney(), S.stage.stageIndex);
const currentTrick = () => {
  const a = att();
  if (!a) return null;
  return isJourney() ? stageTricksNow()[a.currentIndex] : S.set[a.currentIndex];
};
const lives = () => att()?.lives ?? data.dailyThree.lives;
const totalLives = () => att()?.totalLives ?? data.dailyThree.lives;
const dayIsOver = () => !!S.attempt && (S.attempt.finished || R.outOfLives(S.attempt));
/** Journey mode: the stage is cleared or has run out of lives, so the loop is over. */
const stageOver = () => isJourney() && !!S.stage && (S.stage.finished || S.stage.failed);
/** The loop can't go on: the day is over, or the stage is. */
const loopOver = () => (isJourney() ? stageOver() : dayIsOver());
const displayedStreaks = () => R.currentStreaks(S.streaks, S.today);
/** Test tools only: the streaks again from every day finished on the day, in order. */
function rebuildStreaks() {
  let s = R.newStreaks();
  let beforeToday = null;
  for (const d of Object.keys(attempts).map(Number).sort((x, y) => x - y)) {
    const a = attempts[d];
    if (!a.finished || a.late) continue;
    if (d === S.today) beforeToday = s;
    s = R.finish({ ...a, finished: false }, s).streaks;
    a.streaksAfter = s;
  }
  store.set('streaksBeforeToday', beforeToday ?? s);
  S.streaks = s;
}

// ---- actions (AppModel) ----
const A = {
  settings() {
    S.settingsReturn = S.screen;
    S.settingsNote = '';
    S.calibration = motion.calibration().state;
    S.screen = 'settings';
    render();
  },
  /** Home on today. (Daily Three lives on Home now.) */
  openDaily() {
    selectDay(S.today);
    S.calendar = null;
    S.screen = 'home';
    render();
  },
  pickDay({ day }) {
    selectDay(Number(day));
    S.calendar = null;
    S.screen = 'home';
    render();
  },
  openCalendar() {
    const d = dateOf(S.day ?? S.today);
    S.calendar = { y: d.getFullYear(), m: d.getMonth() };
    render();
  },
  closeCalendar() {
    S.calendar = null;
    render();
  },
  calPrev() {
    const { y, m } = S.calendar;
    S.calendar = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 };
    render();
  },
  calNext() {
    const { y, m } = S.calendar;
    S.calendar = m === 11 ? { y: y + 1, m: 0 } : { y, m: m + 1 };
    render();
  },
  // Test: five weeks of made-up history (some days missed, some played late), streaks rebuilt from it.
  fillPast() {
    for (let d = Math.max(1, S.today - 35); d < S.today; d++) {
      if (attempts[d]) continue;
      const roll = Math.random();
      if (roll < 0.15) continue; // a missed day
      const a = R.newAttempt(d, data.dailyThree.lives);
      a.levels = [0.92, 0.75, 0.5].map((p) => {
        const passed = Math.random() < p;
        return { passed, stars: passed ? 1 + Math.floor(Math.random() * 3) : 0, hasCleanResult: passed };
      });
      a.currentIndex = 2;
      a.lives = Math.max(0, a.lives - a.levels.filter((l) => !l.passed).length);
      a.finished = true;
      attempts[d] = a;
    }
    rebuildStreaks();
    selectDay(S.day ?? S.today);
    save();
    render();
  },
  clearPast() {
    for (const d of Object.keys(attempts)) if (Number(d) < S.today) delete attempts[d];
    rebuildStreaks();
    selectDay(S.today);
    save();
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
    S.screen = S.settingsReturn ?? 'home';
    render();
  },
  toggleHaptics() {
    S.hapticsOn = !S.hapticsOn;
    store.set('haptics', S.hapticsOn);
    render();
  },
  /** The day's scored go: today's first run, or one already under way. Other days are practice. */
  start() {
    const real = attempts[S.day] ?? null;
    if (!real && S.day !== S.today) return A.practice();
    if (!real) {
      store.set('streaksBeforeToday', S.streaks);
      S.attempt = R.newAttempt(S.today, data.dailyThree.lives);
      save();
    } else S.attempt = real;
    return enterDaily();
  },
  /** A practice go at the picked day's set: a past day any time, today once its scored run is done. */
  practice() {
    const real = attempts[S.day] ?? null;
    if (S.day === S.today && !real?.finished) return A.start();
    S.practice = practiceNow() ?? { ...R.newAttempt(S.day, data.dailyThree.lives), practice: true };
    S.attempt = S.practice;
    S.set = R.dailySet(data, S.day);
    return enterDaily();
  },
  finishEarly() {
    A.finishDay();
  },
  finishDay() {
    stopMotion();
    if (!S.attempt) return;
    if (S.attempt.practice) {
      S.attempt = { ...S.attempt, finished: true };
      S.practice = S.attempt;
    } else if (!S.attempt.finished) {
      const onTime = S.attempt.dayNumber === R.todayNumber(data.dailyThree.epoch);
      const f = R.finish(S.attempt, S.streaks);
      S.attempt = { ...f.attempt, late: !onTime, streaksAfter: onTime ? f.streaks : null };
      if (onTime) S.streaks = f.streaks;
    }
    S.summary = summaryFor(S.attempt);
    S.showFlipAgain = false;
    save();
    S.shareNote = '';
    S.screen = 'dailyResult';
    render();
  },
  home() {
    stopMotion();
    leavePractice();
    S.screen = 'home';
    render();
  },
  ready() {
    if (R.current(att()).hasCleanResult) {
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
    if (isJourney()) return A.toStage();
    leavePractice();
    S.screen = 'home';
    render();
  },
  goAgain() {
    const wasTooHigh = S.lastResult?.outcome.kind === 'tooHigh';
    if (isJourney()) {
      if (stageOver()) return A.continueJourney();
    } else if (R.outOfLives(S.attempt) && !wasTooHigh) return A.finishDay();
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
    if (!R.canReflip(att())) return;
    setAtt(R.reflip(att()));
    S.showFlipAgain = false;
    S.lastResult = null;
    S.phase = 'holdStill';
    startMotion();
  },
  nextLevel() {
    if (isJourney()) {
      if (stageOver()) return A.continueJourney();
      const i = J.nextLevel(S.stage);
      if (i === null) return A.toStage(); // every level passed, the total short
      setAtt(J.pick(S.stage, i));
      S.lastResult = null;
      S.phase = 'demo';
      return render();
    }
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
  simulate(ds) {
    const trick = currentTrick();
    if (!trick) return;
    S.steadiness = 0;
    S.armed = false;
    render();
    motion.simulate(synth({ ...variant(ds.variant, trick), rate: data.sensing.web.sampleRateHz, ...PANEL }));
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
  // ---- journeys ----
  openJourneys() {
    S.screen = 'journeys';
    render();
  },
  openJourney(ds) {
    if (!J.isJourneyOpen(S.progress, data, ds.id)) return;
    S.journeyId = ds.id;
    S.screen = 'journeyMap';
    render();
  },
  toMap() {
    stopMotion();
    S.journeyId = S.stage?.journeyId ?? S.journeyId;
    S.screen = 'journeyMap';
    render();
  },
  /** Opens the journey's next stage, keeping a part-played go at it. */
  playStage() {
    const id = S.journeyId;
    const index = J.clearedCount(S.progress, id);
    if (index >= J.stagesOf(data).length) return;
    const kept = stageRuns[runKey(id, index)];
    S.stage = kept && !kept.replay ? kept : { ...J.newStageAttempt(data, id, index), failed: false, replay: false };
    saveJourneys();
    S.mode = 'journey';
    A.toStage();
  },
  /** A cleared stage, from the beginning: fresh lives, no stars. Only its best can change. */
  replayStage(ds) {
    const id = S.journeyId;
    const index = Number(ds.index);
    if (index >= J.clearedCount(S.progress, id)) return;
    S.stage = { ...J.newStageAttempt(data, id, index), failed: false, replay: true };
    saveJourneys();
    S.mode = 'journey';
    A.toStage();
  },
  toStage() {
    stopMotion();
    S.mode = 'journey';
    if (S.stage?.finished || S.stage?.failed) return A.continueJourney();
    S.selected = J.nextLevel(S.stage) ?? S.stage.currentIndex;
    S.screen = 'stage';
    render();
  },
  selectLevel(ds) {
    const i = Number(ds.index);
    if (!J.canPick(S.stage, stageDef(), i)) return;
    S.selected = i;
    render();
  },
  playLevel() {
    S.mode = 'journey';
    S.stage = { ...J.pick(S.stage, S.selected), failed: false };
    saveJourneys();
    S.lastResult = null;
    S.phase = 'demo';
    S.screen = 'level';
    S.showFlipAgain = R.current(S.stage).hasCleanResult; // a passed level: going again is a re-flip
    render();
  },
  reflipLevel(ds) {
    S.selected = Number(ds.index);
    A.playLevel();
  },
  /** After a stage is cleared or has run out of lives. */
  continueJourney() {
    stopMotion();
    S.showFlipAgain = false;
    if (S.stage?.finished) S.screen = J.isExit(stageDef()) && !S.stage.replay ? 'journeyCleared' : 'stageCleared';
    else if (S.stage?.failed) S.screen = 'outOfLives';
    else S.screen = 'stage';
    render();
  },
  /** This stage again from the beginning (out of lives, Start over, or Play again after a clear). */
  restartStage() {
    const { journeyId, stageIndex } = S.stage;
    const replay = !!S.stage.replay || S.stage.finished || stageIndex < J.clearedCount(S.progress, journeyId);
    S.stage = { ...J.newStageAttempt(data, journeyId, stageIndex), failed: false, replay };
    saveJourneys();
    A.toStage();
  },
  nextStage() {
    S.journeyId = S.stage.journeyId;
    S.stage = null;
    saveJourneys();
    A.playStage();
  },
  startNextJourney() {
    const list = J.journeysOf(data);
    const i = list.findIndex((j) => j.id === S.stage.journeyId);
    S.stage = null;
    saveJourneys();
    if (i + 1 < list.length) {
      S.journeyId = list[i + 1].id;
      S.screen = 'journeyMap';
    } else S.screen = 'home';
    render();
  },
  testClearStage() {
    const id = S.journeyId;
    const index = J.clearedCount(S.progress, id);
    const stage = J.stagesOf(data)[index];
    if (!stage) return;
    S.progress = J.recordClear(S.progress, id, index, Array(stage.levels).fill(3), stage.lives);
    delete stageRuns[runKey(id, index)];
    if (S.stage?.journeyId === id) S.stage = null;
    saveJourneys();
    render();
  },
  resetJourneys() {
    stopMotion();
    S.progress = J.newProgress();
    S.stage = null;
    for (const k of Object.keys(stageRuns)) delete stageRuns[k];
    saveJourneys();
    S.screen = 'home';
    render();
  },
  recalibrate() {
    motion.recalibrate();
    S.calibration = motion.calibration().state;
    S.justShook = false;
    S.settingsNote = Copy.recalibrated;
    render();
  },
  resetToday() {
    stopMotion();
    const before = store.get('streaksBeforeToday', null);
    if (before && attempts[S.today]) S.streaks = before;
    delete attempts[S.today];
    S.lastResult = null;
    selectDay(S.today);
    save();
    S.screen = 'home';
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
    case 'shake':
      S.justShook = true;
      S.armed = false;
      S.steadiness = 0;
      if (S.hapticsOn) navigator.vibrate?.([30, 40, 30]);
      render();
      break;
    case 'calibration':
      S.calibration = ev.state;
      if (ev.state === 'ok') S.justShook = false;
      updateCalibration();
      break;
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
      const marginScale = isJourney() ? stageDef().marginScale ?? 1 : 1;
      const result = R.score(R.measurementFrom(ev.result), trick, data, { marginScale });
      setAtt(R.apply(result, att()));
      if (isJourney()) afterStageFlip(result);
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
/** Journey mode: a cleared stage is banked at once; out of lives marks the stage for a restart. */
function afterStageFlip(result) {
  const st = J.stageState(S.stage, stageDef());
  if (st.cleared) {
    const { journeyId, stageIndex, lives } = S.stage;
    const levelStars = S.stage.levels.map((l) => l.stars);
    const prevBest = J.stageBest(S.progress, journeyId, stageIndex);
    const newBest = J.isBetter({ stars: levelStars.reduce((a, b) => a + b, 0), lives }, prevBest);
    S.progress = J.recordClear(S.progress, journeyId, stageIndex, levelStars, lives);
    S.stage = { ...S.stage, finished: true, newBest, prevBest };
  } else if (st.outOfLives && result.outcome.kind !== 'tooHigh') {
    S.stage = { ...S.stage, failed: true };
  }
  saveJourneys();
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

// ---- daily three: the day strip, the day's card, its set, the calendar and the chart ----
const STRIP_DAYS = 14;

/** How a day stands: played on the day, played late, started, or open. */
function dayState(day, results) {
  const r = results[day];
  if (r) return 'played';
  if (attempts[day]) return 'started';
  return 'open';
}
function dayA11y(day, st) {
  const parts = [];
  if (day === S.today) parts.push(Copy.dayState.today);
  if (st !== 'open' || day !== S.today) parts.push(Copy.dayState[st]);
  return Copy.dayTileA11y(longDate(day), day, parts.join(', '));
}

/** The last two weeks, today last and in yellow, "See more" opening the calendar. */
function dayStrip(results) {
  const first = Math.max(1, S.today - STRIP_DAYS + 1);
  let tiles = `<button class="daytile more" data-action="openCalendar">${pixelIcon(PIXELS.back, C.text2, 10, 14)}<span>${Copy.seeMore}</span></button>`;
  for (let d = first; d <= S.today; d++) {
    const st = dayState(d, results);
    const cls = ['daytile', st, d === S.today ? 'today' : '', d === S.day ? 'selected' : ''].filter(Boolean).join(' ');
    tiles += `<button class="${cls}" data-action="pickDay" data-day="${d}" aria-pressed="${d === S.day}" aria-label="${esc(dayA11y(d, st))}">
      <span class="wd">${weekday(d, 'short').toUpperCase()}</span><b>${dateOf(d).getDate()}</b><i class="mark" aria-hidden="true"></i></button>`;
  }
  return `<div class="daystrip" id="daystrip" role="group" aria-label="${Copy.dayStripA11y}">${tiles}</div>`;
}

/** The selected day's card: the day, its three tricks and how each went, and its buttons. */
function dayCard() {
  const real = attempts[S.day] ?? null;
  const isToday = S.day === S.today;
  const prac = practiceNow();
  const st = displayedStreaks();
  const rows = S.set.map((trick, i) => {
    const d = R.DIFFICULTIES[i];
    const level = real?.levels[i];
    let right = '';
    if (level?.passed) right = stars(level.stars, 3, 14, 2);
    else if (real?.finished) right = pixelIcon(PIXELS.miss, C.coral, 14, 14);
    else if (isToday) right = `<span class="meta">${Copy.streakShort}</span><b class="yellow">${st[d]}</b>`;
    return `<div class="setrow"><span class="eyebrow">${Copy.difficulty(d)}</span><b class="name">${esc(trick.name.toLowerCase())}</b><span class="right">${right}</span></div>`;
  }).join('');
  const go = (label, action) => `<button class="go" data-action="${action}">${esc(label)}${pixelIcon(PIXELS.chevronRight, C.ground, 8, 12)}</button>`;
  const ghost = (label, action) => `<button class="go ghost" data-action="${action}">${esc(label)}</button>`;
  const practiceLabel = prac ? Copy.continuePractice : Copy.practice;
  let foot;
  if (real && !real.finished) {
    // the scored go, under way
    foot = `${go(Copy.continueDay, 'start')}<span class="status">${R.outOfLives(real) ? '' : `${hearts(real.lives, real.totalLives ?? data.dailyThree.lives)}<span class="meta">${Copy.dayLevelShort(Math.min(real.currentIndex, 2) + 1)}</span>`}</span>`;
  } else if (real) {
    foot = `${go(Copy.seeDayResult, 'start')}${ghost(practiceLabel, 'practice')}`;
  } else if (isToday) {
    foot = `${go(Copy.playDay, 'start')}<span class="status">${hearts(data.dailyThree.lives, data.dailyThree.lives)}</span>`;
  } else {
    foot = `${go(practiceLabel, 'practice')}<span class="status"><span class="meta">${Copy.practiceOnly}</span></span>`;
  }
  return `<div class="card daycard">
    <div class="dayhead"><div>${eyebrow(Copy.dayEyebrow(S.day, isToday ? Copy.todayLabel : dateOf(S.day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })))}<p class="cardtitle">${esc(Copy.daySetTitle(isToday, weekday(S.day)))}</p></div>${canvas('dayArt', 64, ' aria-hidden="true"', 76)}</div>
    <div class="setrows">${rows}</div>
    <div class="dayfoot">${foot}</div>
  </div>`;
}

/** Your own history: how many days ended on each star total, the selected day in yellow with its count. */
function starsChart(results) {
  const days = Object.values(results);
  if (!days.length) return `<div class="card chart"><div class="split">${eyebrow(Copy.chartLabel)}<span class="meta">${Copy.chartEmptyShort}</span></div></div>`;
  const counts = Array.from({ length: 10 }, (_, i) => days.filter((r) => r.stars === i).length);
  const max = Math.max(1, ...counts);
  const sel = results[S.day];
  const cols = counts.map((c, i) => {
    const mine = !!sel && sel.stars === i;
    const h = c ? Math.max(6, Math.round((c / max) * 100)) : 0;
    return `<div class="col${mine ? ' this' : ''}" role="listitem" aria-label="${Copy.chartBar(i, c)}${mine ? `, ${Copy.chartThisA11y}` : ''}" title="${Copy.chartBar(i, c)}">
      <span class="b"><i style="height:${h}%"></i>${mine ? `<em style="bottom:calc(${h}% + 2px)">${c}</em>` : ''}</span><span class="x">${i}</span></div>`;
  }).join('');
  const best = Math.max(...days.map((r) => r.stars));
  return `<div class="card chart">
    <div class="split">${eyebrow(Copy.chartLabel)}<span class="meta">${Copy.chartSummaryShort(days.length, best)}</span></div>
    <div class="bars" role="list" aria-label="${Copy.chartLabel}">${cols}</div>
  </div>`;
}

/** The month calendar: every day since day 1, how it went, today in yellow. */
function sheetCalendar(results) {
  const { y, m } = S.calendar;
  const firstWeekday = new Date(y, m, 1).getDay();
  const length = new Date(y, m + 1, 0).getDate();
  const t = dateOf(S.today);
  const e = dateOf(1);
  const canPrev = y * 12 + m > e.getFullYear() * 12 + e.getMonth();
  const canNext = y * 12 + m < t.getFullYear() * 12 + t.getMonth();
  let cells = '<span></span>'.repeat(firstWeekday);
  for (let d = 1; d <= length; d++) {
    const day = dayOf(y, m, d);
    if (day < 1 || day > S.today) {
      cells += `<span class="calday off">${d}</span>`;
      continue;
    }
    const st = dayState(day, results);
    const cls = ['calday', st, day === S.today ? 'today' : '', day === S.day ? 'selected' : ''].filter(Boolean).join(' ');
    cells += `<button class="${cls}" data-action="pickDay" data-day="${day}" aria-label="${esc(dayA11y(day, st))}">${d}<i class="mark" aria-hidden="true"></i></button>`;
  }
  const month = new Date(y, m, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const todayDone = !!attempts[S.today]?.finished;
  return `<div class="scrim" data-action="closeCalendar"></div>
  <div class="sheet calendar" role="dialog" aria-modal="true" aria-label="${Copy.calendarA11y}">
    <div class="split"><p class="cardtitle">${Copy.calendarTitle}</p><button class="icon framed" data-action="closeCalendar" aria-label="${Copy.closeA11y}">${pixelIcon(PIXELS.close, C.text, 14, 14)}</button></div>
    <div class="monthnav">
      <button class="icon framed" data-action="calPrev" aria-label="${Copy.prevMonth}"${canPrev ? '' : ' disabled'}>${pixelIcon(PIXELS.back, C.text, 10, 14)}</button>
      <b>${esc(month)}</b>
      <button class="icon framed" data-action="calNext" aria-label="${Copy.nextMonth}"${canNext ? '' : ' disabled'}>${pixelIcon(PIXELS.chevronRight, C.text, 10, 14)}</button>
    </div>
    <p class="streakline">${esc(Copy.streakLine(displayedStreaks(), todayDone))}</p>
    <div class="calgrid">${Copy.weekdays.map((w) => `<span class="wd">${w}</span>`).join('')}${cells}</div>
    <div class="legend callegend"><span><i class="k played"></i>${Copy.legendPlayed}</span><span><i class="k today"></i>${Copy.legendToday}</span></div>
    ${starsChart(results)}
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
      <div class="setting"><span><b>${Copy.sensors}</b> <span class="calib inline ${S.calibration}"><i aria-hidden="true"></i>${Copy.sensorsState(S.calibration)}</span><br><span class="meta">${Copy.sensorsSub}</span></span><button class="link" data-action="recalibrate">${Copy.recalibrate}</button></div>
    </div>
    ${S.settingsNote ? `<p class="meta">${esc(S.settingsNote)}</p>` : ''}
    <div class="spacer"></div>
    <div class="test">${eyebrow(Copy.testBuild(BUILD), C.coralLight)}${links([[Copy.recorderLink, null, '../recorder/'], [Copy.resetToday, 'resetToday'], [Copy.resetJourneys, 'resetJourneys']])}</div>
    <p class="meta center">${Copy.settingsFooter(VERSION)}</p>
  </div>`;
}

// ---- home and journeys ----
const backButton = (action, label) => `<div class="topbar"><button class="icon" data-action="${action}" aria-label="${esc(label)}">${pixelIcon(PIXELS.back, C.text, 15, 21)}</button></div>`;
const STAGES = () => J.stagesOf(data);
const stageName = (i) => (J.isExit(STAGES()[i]) ? Copy.exitTest : Copy.stageLabel(i + 1));

/** Five blocks: yellow cleared, cyan outline current, dim ahead. */
function stageBlocks(journeyId) {
  const cleared = J.clearedCount(S.progress, journeyId);
  return `<span class="blocks" aria-hidden="true">${STAGES().map((_, i) => `<i class="${i < cleared ? 'done' : i === cleared ? 'now' : ''}"></i>`).join('')}</span>`;
}

function screenHome() {
  const j = J.currentJourney(S.progress, data);
  const cleared = J.clearedCount(S.progress, j.id);
  const n = STAGES().length;
  const done = J.isJourneyCleared(S.progress, data, j.id);
  const results = dayResults();
  const a = S.attempt;
  return `<div class="screen home">
    <div class="hometop">${title(Copy.homeTitle, 34)}<button class="icon" data-action="settings" aria-label="${Copy.settingsA11y}">${pixelIcon(PIXELS.sliders, C.text, 24, 27)}</button></div>
    ${dayStrip(results)}
    ${dayCard()}
    ${a && !a.practice && !a.finished && !R.outOfLives(a) ? links([[S.day === S.today ? Copy.finishToday : Copy.finishThisSet, 'finishEarly']]) : ''}
    <button class="card tap journeycard" data-action="openJourneys">
      <div class="split">${eyebrow(Copy.journeysLabel)}<span class="meta" aria-label="${Copy.journeyProgressA11y(cleared, n)}">${done ? Copy.journeyAllCleared : Copy.journeyProgress(cleared + 1, n)}</span></div>
      <div class="split"><p class="cardtitle">${esc(j.name.toLowerCase())}</p>${stageBlocks(j.id)}</div>
    </button>
    <div class="spacer"></div>
    <div class="test">${eyebrow(Copy.testBuild(BUILD), C.coralLight)}${links([[Copy.recorderLink, null, '../recorder/'], [Copy.resetToday, 'resetToday'], [Copy.resetJourneys, 'resetJourneys'], [Copy.fillPast, 'fillPast'], [Copy.clearPast, 'clearPast']])}</div>
  </div>${S.calendar ? sheetCalendar(results) : ''}`;
}

function screenJourneys() {
  const list = J.journeysOf(data);
  const cards = list.map((j, i) => {
    const open = J.isJourneyOpen(S.progress, data, j.id);
    const done = J.isJourneyCleared(S.progress, data, j.id);
    const names = j.tricks.map((id) => data.tricks.find((t) => t.id === id).name).join(', ');
    const cleared = J.clearedCount(S.progress, j.id);
    const status = !open
      ? `<p class="meta locked">${pixelIcon(PIXELS.lock, C.text2, 14, 14)}<span>${Copy.journeyLocked(list[i - 1].name)}</span></p>`
      : done ? `<p class="meta locked">${pixelIcon(PIXELS.check, C.cyan, 16, 14)}<span>${Copy.journeyAllCleared}</span></p>`
        : `<div class="split">${stageBlocks(j.id)}<span class="meta">${Copy.journeyProgress(cleared + 1, STAGES().length)}</span></div>`;
    const inner = `${eyebrow(Copy.journeyLabel(i + 1))}<p class="cardtitle">${esc(j.name.toLowerCase())}</p><p class="meta">${esc(names)}</p>${status}`;
    return open
      ? `<button class="card tap" data-action="openJourney" data-id="${j.id}">${inner}</button>`
      : `<div class="card dimmed" aria-label="${esc(j.name)}: ${Copy.lockedA11y}">${inner}</div>`;
  }).join('');
  return `<div class="screen">
    ${backButton('home', Copy.backHome)}
    ${title(Copy.journeysTitle)}
    <p class="body">${Copy.journeysIntro}</p>
    ${cards}
  </div>`;
}

/** A stage's best clear: stars first, then lives left. */
function bestBadge(best, possible) {
  if (!best) return '';
  const lives = best.lives ?? null;
  return `<span class="best" role="img" aria-label="${Copy.bestA11y(best.stars, possible, lives)}">${pixelIcon(PIXELS.check, C.cyan, 16, 14)}${pixelIcon(PIXELS.star, C.yellow, 14, 14)}<b>${best.stars}/${possible}</b>${pixelIcon(PIXELS.heart, C.coral, 16, 14)}<b>${lives ?? '–'}</b></span>`;
}

function stageRows(journey) {
  const list = J.journeysOf(data);
  const next = list[list.findIndex((j) => j.id === journey.id) + 1];
  const cleared = J.clearedCount(S.progress, journey.id);
  return STAGES().map((st, i) => {
    const names = J.stageTricks(data, journey, i).map((t) => t.name);
    const possible = st.levels * 3;
    const tricks = J.isExit(st) ? Copy.tricksExitTest : st.order === 'fixed' ? Copy.tricksFixedOrder : names.join(', ');
    const rule = J.isExit(st) ? Copy.ruleExitTest(st.lives, st.stageTotal, possible, next?.name)
      : st.stageTotal ? Copy.ruleStageTotal(st.lives, st.stageTotal, possible)
        : st.levels === 1 ? Copy.ruleSingle(st.lives) : Copy.ruleAnyOrder(st.levels, st.lives);
    const state = i < cleared ? 'done' : i === cleared ? 'now' : 'locked';
    const best = J.stageBest(S.progress, journey.id, i);
    const right = state === 'done'
      ? `<div class="bestcol">${bestBadge(best, possible)}<button class="link" data-action="replayStage" data-index="${i}" aria-label="${Copy.replayA11y(stageName(i))}">${Copy.replay}</button></div>`
      : state === 'locked' ? `<span aria-label="${Copy.lockedA11y}">${pixelIcon(PIXELS.lock, C.dim, 14, 14)}</span>` : '';
    return `<div class="stagerow ${state}"><div>${eyebrow(stageName(i))}<p class="meta strong">${esc(tricks)}</p><p class="meta">${esc(rule)}</p></div>${right}</div>`;
  }).join('');
}

function screenJourneyMap() {
  const list = J.journeysOf(data);
  const j = J.journeyById(data, S.journeyId);
  const n = list.findIndex((x) => x.id === j.id) + 1;
  const index = J.clearedCount(S.progress, j.id);
  const done = index >= STAGES().length;
  const button = done ? '' : primary(J.isExit(STAGES()[index]) ? Copy.playExitTest : Copy.playStage(index + 1), 'playStage');
  return `<div class="screen">
    ${backButton('openJourneys', Copy.backToJourneysA11y)}
    ${eyebrow(Copy.journeyLabel(n))}
    ${title(j.name.toLowerCase())}
    <div class="stagelist">${stageRows(j)}</div>
    <div class="spacer"></div>
    ${button}
    <div class="test">${eyebrow(Copy.testBuild(BUILD), C.coralLight)}${links(done ? [[Copy.journeysTitle, 'openJourneys']] : [[Copy.testClearStage, 'testClearStage']])}</div>
  </div>`;
}

function screenStage() {
  const st = stageDef();
  const j = stageJourney();
  const a = S.stage;
  const tricks = stageTricksNow();
  const state = J.stageState(a, st);
  const intro = J.isExit(st) ? Copy.introExit : st.order === 'fixed' ? Copy.introFixed
    : st.levels === 1 ? Copy.introSingle : st.levels === 2 ? Copy.introAnyTwo : Copy.introAnyOrder;
  const rows = tricks.map((t, i) => {
    const level = a.levels[i];
    const pickable = J.canPick(a, st, i);
    const status = level.passed ? Copy.statusPassed : pickable ? Copy.statusNeeds(t.starBar) : Copy.statusWaits;
    const reflip = level.passed && R.canReflip({ ...a, currentIndex: i })
      ? `<button class="link" data-action="reflipLevel" data-index="${i}">${Copy.reflip}</button>` : '';
    return `<div class="levelrow${i === S.selected ? ' selected' : ''}${pickable ? '' : ' dimmed'}">
      <button class="pick" data-action="selectLevel" data-index="${i}" ${pickable ? '' : 'disabled'} aria-pressed="${i === S.selected}">
        <span class="trick">${esc(t.name.toLowerCase())}</span>${stars(level.passed ? level.stars : 0, 3, 16, 3)}
        <span class="meta">${esc(t.recipeLine)}</span><span class="meta"${level.passed ? '' : ` style="color:${C.text2}"`}>${status}</span>
      </button>${reflip}</div>`;
  }).join('');
  const total = state.needed ? `<p class="meta strong">${Copy.stageTotalLine(state.total, state.possible, state.needed)}</p>` : '';
  const short = state.totalShort ? `<p class="small" style="color:${C.coralLight}">${Copy.totalShort(state.needed - state.total)}</p>` : '';
  const sel = tricks[S.selected];
  const selPassed = a.levels[S.selected]?.passed;
  const best = J.stageBest(S.progress, a.journeyId, a.stageIndex);
  return `<div class="screen">
    ${backButton('toMap', Copy.backToA11y(j.name))}
    ${eyebrow(a.replay ? `${j.name} · ${Copy.replayTag}` : j.name)}
    ${title(J.isExit(st) ? Copy.exitTitle : Copy.stageTitle(a.stageIndex + 1))}
    <div class="lives">${hearts(a.lives, a.totalLives, true)}${best ? `<span class="meta">${Copy.bestLabel}</span>${bestBadge(best, st.levels * 3)}` : ''}</div>
    <p class="body">${intro}</p>
    <div class="list">${rows}</div>
    ${total}${short}
    <div class="spacer"></div>
    ${sel && (!selPassed || R.canReflip({ ...a, currentIndex: S.selected })) ? primary(selPassed ? `${Copy.reflip}: ${sel.name}` : Copy.playTrick(sel.name), 'playLevel') : ''}
    ${runStarted(a) ? links([[Copy.startOver, 'restartStage']]) : ''}
  </div>`;
}

function screenStageCleared() {
  const st = stageDef();
  const j = stageJourney();
  const a = S.stage;
  const tricks = stageTricksNow();
  const next = STAGES()[a.stageIndex + 1];
  const nextNames = next ? J.stageTricks(data, j, a.stageIndex + 1).map((t) => t.name) : [];
  const total = a.levels.reduce((s2, l) => s2 + l.stars, 0);
  const possible = st.levels * 3;
  const best = J.stageBest(S.progress, a.journeyId, a.stageIndex);
  const bestRow = a.newBest && a.prevBest
    ? `<div class="measure"><span class="meta">${Copy.bestLabel}</span><b class="yellow">${Copy.newBest}</b>${bestBadge(best, possible)}</div>`
    : a.newBest ? '' : `<div class="measure"><span class="meta">${Copy.bestLabel}</span>${bestBadge(best, possible)}</div>`;
  return `<div class="screen">
    ${eyebrow(Copy.stageClearedEyebrow(j.name, stageName(a.stageIndex)))}
    ${title(Copy.stageClearedTitle)}
    ${canvas('phoneHappy', 100, ' role="img" aria-label="The phone, delighted."')}
    <div class="list">${tricks.map((t, i) => `<div class="measure"><span class="meta">${esc(t.name)}</span>${stars(a.levels[i].stars, 3, 18, 3)}</div>`).join('')}
      <div class="measure"><span class="meta">${Copy.stageTotalLabel}</span><b>${Copy.starsOf(total, possible)}</b></div>
      <div class="measure"><span class="meta">${Copy.livesLeftLabel}</span>${hearts(a.lives, a.totalLives)}</div>
      ${bestRow}</div>
    ${!a.replay && next ? `<div class="card">${eyebrow(J.isExit(next) ? Copy.nextExitLabel : Copy.nextLabel(a.stageIndex + 2))}<p class="body">${esc(Copy.nextBody(next, nextNames))}</p></div>` : ''}
    <div class="spacer"></div>
    ${a.replay ? primary(Copy.journeyMapLink, 'toMap') : primary(Copy.nextStage, 'nextStage')}
    ${links(a.replay ? [[Copy.playAgain, 'restartStage']] : [[Copy.journeyMapLink, 'toMap'], [Copy.playAgain, 'restartStage']])}
  </div>`;
}

function screenOutOfLives() {
  const st = stageDef();
  const j = stageJourney();
  const a = S.stage;
  return `<div class="screen">
    ${eyebrow(Copy.stageClearedEyebrow(j.name, stageName(a.stageIndex)))}
    ${title(Copy.outTitle)}
    ${canvas('sleepy', 150, ` role="img" aria-label="${Copy.sleepyA11y}"`)}
    <div class="lives">${hearts(0, a.totalLives, true)}</div>
    <p class="lead">${Copy.outBody(st.lives)}</p>
    <p class="small">${a.replay ? Copy.outNoteReplay : Copy.outNote(a.stageIndex, J.isExit(st))}</p>
    <div class="spacer"></div>
    ${outlined(J.isExit(st) ? Copy.restartExit : Copy.restartStage(a.stageIndex + 1), 'restartStage')}
    ${links([[Copy.journeyMapLink, 'toMap']])}
  </div>`;
}

function screenJourneyCleared() {
  const st = stageDef();
  const j = stageJourney();
  const a = S.stage;
  const list = J.journeysOf(data);
  const i = list.findIndex((x) => x.id === j.id);
  const next = list[i + 1];
  const total = a.levels.reduce((s2, l) => s2 + l.stars, 0);
  const possible = st.levels * 3;
  return `<div class="screen">
    ${eyebrow(Copy.journeyClearedEyebrow(j.name))}
    ${title(Copy.journeyClearedTitle)}
    ${canvas('phoneHappy', 100, ' role="img" aria-label="The phone, delighted."')}
    <div class="list">
      <div class="measure"><span class="meta">${Copy.exitTotalLabel}</span><b>${Copy.starsOf(total, possible)}</b></div>
      <div class="measure"><span class="meta">${Copy.neededLabel}</span><b>${Copy.neededValue(st.stageTotal, possible)}</b></div>
    </div>
    ${next ? `<div class="card">${eyebrow(Copy.journeyLabel(i + 2))}<p class="cardtitle">${esc(Copy.nextJourneyName(next.name))}</p></div>`
      : `<div class="card"><p class="cardtitle">${Copy.allClearedTitle}</p><p class="body">${Copy.allClearedBody}</p></div>`}
    <div class="spacer"></div>
    ${primary(next ? Copy.startJourney(next.name) : Copy.home, 'startNextJourney')}
  </div>`;
}

function levelHeader() {
  return `<div class="header">
    <button class="icon" data-action="leaveLevel" aria-label="${Copy.leaveLevelA11y}">${pixelIcon(PIXELS.close, C.text, 14, 14)}</button>
    <span class="eyebrow grow">${esc(isJourney()
      ? J.isExit(stageDef()) ? Copy.headerExit(stageJourney().name) : Copy.headerStage(stageJourney().name, S.stage.stageIndex + 1)
      : S.attempt?.practice ? Copy.headerPractice(S.attempt.dayNumber, S.attempt.currentIndex + 1)
        : Copy.headerDaily(S.attempt?.dayNumber ?? S.day, (S.attempt?.currentIndex ?? 0) + 1))}</span>
    ${hearts(lives(), totalLives())}
  </div>`;
}

function screenLevel() {
  const trick = currentTrick();
  let body = '';
  if (S.phase === 'demo') body = phaseDemo(trick);
  else if (S.phase === 'holdStill') body = phaseHoldStill(trick);
  else if (S.phase === 'result') body = phaseResult(S.lastResult);
  return `<div class="level">${levelHeader()}${body}</div>${S.showFlipAgain ? sheetFlipAgain() : ''}`;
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

/** Where calibration stands, under the steadiness bar. A shake starts it again. */
function calibrationText() {
  if (S.calibration === 'ok') return Copy.calibrated;
  if (S.calibration === 'check') return Copy.calibrationOff;
  return S.justShook ? Copy.calibratingAfterShake : Copy.calibrating;
}
function calibrationLine() {
  return `<p class="calib ${S.calibration}" id="calib" role="status"><i aria-hidden="true"></i><span>${esc(calibrationText())}</span></p>`;
}
function updateCalibration() {
  const el = document.getElementById('calib');
  if (!el) return;
  el.className = `calib ${S.calibration}`;
  el.querySelector('span').textContent = calibrationText();
}

function phaseHoldStill(trick) {
  const note = { asking: Copy.motionAsking, denied: Copy.motionDenied, unsupported: Copy.motionMissing, insecure: Copy.motionInsecure }[S.motionStatus];
  const sims = variantsFor(trick).map((v) => `<button class="chip" data-action="simulate" data-variant="${v}">${VARIANT_LABELS[v]}</button>`).join('');
  return `<div class="screen inner">
    ${title(S.armed ? Copy.steadyTitle : Copy.settlingTitle)}
    <p class="body">${S.armed ? Copy.steadyBody : Copy.settlingBody}</p>
    ${note ? `<p class="meta" style="color:${C.coralLight}">${note}</p>` : ''}
    <div class="spacer"></div>
    ${canvas('holdLive', 200, ' role="img" aria-label="Your phone as it is now, over a dashed outline of where it should be: flat, screen up."')}
    <div class="center">${steadinessBar()}</div>
    ${calibrationLine()}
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

/** Journey mode: the clean-catch button. Continue once the stage is cleared, else the next level, else back to the stage. */
function journeyCleanButton() {
  if (stageOver()) return primary(Copy.continueOn, 'continueJourney');
  return J.nextLevel(S.stage) === null ? primary(Copy.backToStage, 'toStage') : primary(Copy.nextLevel, 'nextLevel');
}

/** The small phone beside a result's title: the result's face, on the result's colour. */
const resultPhone = () => canvas('phoneResult', 90, ' aria-hidden="true"', 90);

function phaseResult(r) {
  const o = r.outcome;
  const a = att();
  if (o.kind === 'cleanCatch') {
    const last = dayIsOver() || R.isLastLevel(a);
    const button = isJourney() ? journeyCleanButton() : last ? primary(Copy.seeResult, 'seeResultFromClean') : primary(Copy.nextLevel, 'nextLevel');
    return `<div class="screen inner">
      ${title(Copy.cleanTitle)}
      <div class="split">${stars(o.stars, 3, 40, 10)}${resultPhone()}</div>
      <p class="lead">${Copy.cleanStatus(o.stars)}</p>
      ${measureRows(r)}
      ${replayBlock(r)}
      <div class="spacer"></div>
      ${button}
      ${R.canReflip(a) ? links([[Copy.flipAgain, 'openFlipAgain']]) : ''}
    </div>`;
  }
  if (o.kind === 'underStarBar') {
    const detail = Copy.limitingDetail(r);
    return `<div class="screen inner">
      ${title(Copy.cleanTitle)}
      <div class="split"><div>${stars(o.stars, 3, 48, 10)}<p class="eyebrow" style="color:${C.yellow};margin-top:8px">${Copy.starBarMarker(o.starBar)}</p></div>${resultPhone()}</div>
      <p class="lead">${Copy.underBody(o.starBar, o.stars)}</p>
      ${detail ? `<p class="small">${esc(detail)}</p>` : ''}
      <p class="small">${Copy.reflipCost}</p>
      ${measureRows(r)}
      ${replayBlock(r)}
      <div class="spacer"></div>
      ${isJourney() && stageOver() ? primary(Copy.continueOn, 'continueJourney') : R.canReflip(a) ? primary(Copy.flipAgain, 'openFlipAgain') : ''}
      ${isJourney() ? (stageOver() ? '' : links([[Copy.finish, 'toStage']])) : links([[Copy.finish, 'finishDay']])}
    </div>`;
  }
  if (o.kind === 'notQuite') {
    const reason = o.reason;
    const gauge = reason.kind === 'rotationShort' || reason.kind === 'rotationOver' ? turnGauge(reason.turned, reason.target) : '';
    return `<div class="screen inner">
      <div class="split">${title(Copy.notQuiteTitle)}${resultPhone()}</div>
      <p class="lead">${esc(Copy.notQuiteBody(reason))}</p>
      ${gauge}
      <p class="status">${Copy.statusMissed}</p>
      <p class="small">${Copy.notQuiteTip(reason)}</p>
      ${replayBlock(r)}
      <div class="spacer"></div>
      ${primary(isJourney() ? (stageOver() ? Copy.continueOn : Copy.goAgain) : dayIsOver() ? Copy.seeResult : Copy.goAgain, 'goAgain')}
      ${links([[Copy.demo, 'watchDemo']])}
    </div>`;
  }
  if (o.kind === 'missedCatch') {
    return `<div class="screen inner">
      <div class="split"><div>${eyebrow(Copy.missedEyebrow, C.coralLight)}
      ${title(Copy.missedTitle)}</div>${resultPhone()}</div>
      <p class="lead">${Copy.missedBody}</p>
      ${tipRow(PIXELS.tipCase, Copy.tipCheck)}
      ${tipRow(PIXELS.tipSofa, Copy.tipMoveSoft)}
      <p class="status">${Copy.statusMissed}</p>
      ${replayBlock(r)}
      <div class="spacer"></div>
      ${outlined(isJourney() ? (stageOver() ? Copy.continueOn : Copy.goAgainWhenReady) : dayIsOver() ? Copy.seeResult : Copy.goAgainWhenReady, 'goAgain')}
      ${links([[Copy.leaveForNow, 'leaveLevel']])}
    </div>`;
  }
  // too high: the replay shows the flip rising over the height line
  return `<div class="screen inner">
    <div class="split">${title(Copy.tooHighTitle, 40)}${resultPhone()}</div>
    <p class="lead">${Copy.tooHighBody}</p>
    <p class="status">${Copy.tooHighStatus}</p>
    ${replayBlock(r)}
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

// The replay sits on every result screen, above its buttons: the flip in slow
// motion over the dashed "perfect" outline, looping, with a pause control.
const replay = { origin: 0, pausedAt: null, slowMotion: 4, hold: 0.9, height: 230 };
function replayBlock(r) {
  replay.origin = performance.now() / 1000;
  replay.pausedAt = reduceMotion.matches ? Math.max(r.m.hangTime, 0.05) * replay.slowMotion : null;
  const hang = Math.max(r.m.hangTime, 0.05);
  let ends;
  if (r.outcome.kind === 'tooHigh') {
    ends = `<span>${Copy.tooHighYours(r.outcome.seconds)}</span><span style="color:${C.coralLight}">${Copy.tooHighLine}</span>`;
  } else if (r.trick.rotation) {
    ends = `<span>${Copy.youDegrees(Math.round(r.turned))}</span><span style="color:${C.cyan}">${Copy.perfectDegrees(r.trick.rotation.degrees)}</span>`;
  } else {
    const w = r.trick.hangTime;
    ends = `<span>${Copy.youSeconds(r.m.hangTime)}</span>${w ? `<span style="color:${C.cyan}">${Copy.perfectSeconds(w.target)}</span>` : ''}`;
  }
  return `<section class="replay" aria-label="${Copy.replayTitle}">
    <div class="row-between">${eyebrow(Copy.replayEyebrow)}<div class="legend"><span><i class="solid"></i>${Copy.legendYours}</span><span><i class="dashed"></i>${Copy.legendPerfect}</span></div></div>
    ${canvas('replay', replay.height, ' role="img" aria-label="Replay of your flip over the perfect outline."')}
    <div class="scrub"><button class="play" data-action="togglePause" aria-label="${replay.pausedAt === null ? Copy.pauseA11y : Copy.playA11y}" id="pause">${pixelIcon(replay.pausedAt === null ? PIXELS.pause : PIXELS.play, C.ground, 14, 14)}</button>
      <div class="progress"><i id="progress"></i></div><b>${seconds(hang)} s</b></div>
    <div class="ends big">${ends}</div>
    <p class="meta">${Copy.replayCaption}</p>
  </section>`;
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
  const st = R.current(att()).stars;
  const after = Math.max(0, lives() - 1);
  return `<div class="scrim" data-action="keepStars"></div>
  <div class="sheet" role="dialog" aria-modal="true">
    ${title(Copy.flipAgainTitle, 40)}
    <p class="body">${Copy.flipAgainBody}</p>
    <div class="list">
      <div class="measure"><span class="meta">${Copy.livesAfter}</span>${hearts(after, totalLives())}</div>
      <div class="measure"><span class="meta">${Copy.starsAfter}</span>${stars(0)}</div>
    </div>
    <p class="small"${after === 0 ? ` style="color:${C.coralLight}"` : ''}>${after === 0 ? (isJourney() ? Copy.journeyLastLifeNote : Copy.lastLifeNote) : Copy.flipAgainNote}</p>
    ${primary(Copy.keepStars(st), 'keepStars')}
    ${outlined(Copy.flipAgain, 'confirmReflip')}
  </div>`;
}

function screenDailyResult() {
  const s = S.summary;
  const cells = s.levels.map((l, i) => `<div role="img" aria-label="${['Easy', 'Medium', 'Hard'][i]}: ${l.passed ? Copy.starsA11y(l.stars, 3) : 'missed'}">
    ${eyebrow(['Easy', 'Med', 'Hard'][i])}${l.passed ? stars(l.stars, l.stars, 18, 3) : pixelIcon(PIXELS.miss, C.coral, 18, 18)}</div>`).join('');
  const isToday = s.dayNumber === S.today;
  const short = dateOf(s.dayNumber).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (s.practice) {
    return `<div class="screen">
    ${eyebrow(Copy.resultEyebrowPast(s.dayNumber, isToday ? Copy.todayLabel : short))}
    ${title(Copy.practiceTitle, 40)}
    <div class="card">
      ${eyebrow(Copy.practice)}
      <p class="cardtitle">Daily Three #${s.dayNumber}</p>
      <div class="cells">${cells}</div>
      <p><b>Levels ${R.levelsPassed(s.levels)}/3 · Stars ${R.starsBanked(s.levels)}/9</b></p>
      <p class="meta">${Copy.practiceNote}</p>
    </div>
    <p class="body">${esc(s.summaryLine)}</p>
    <div class="spacer"></div>
    ${primary(Copy.practiceAgain, 'practice')}
    ${links([[Copy.home, 'home']])}
  </div>`;
  }
  return `<div class="screen">
    ${eyebrow(isToday ? Copy.resultEyebrow : Copy.resultEyebrowPast(s.dayNumber, short))}
    ${isToday ? title(Copy.resultTitle, 40) : title(Copy.resultTitlePast(weekday(s.dayNumber)), 30)}
    <div class="card">
      ${eyebrow(Copy.cardLabel)}
      <p class="cardtitle">Daily Three #${s.dayNumber}</p>
      <div class="cells">${cells}</div>
      <p><b>Levels ${R.levelsPassed(s.levels)}/3 · Stars ${R.starsBanked(s.levels)}/9</b></p>
      <p class="meta">${s.late ? Copy.lateStreakNote : `Streaks: Easy ${s.streaks.easy} · Med ${s.streaks.medium} · Hard ${s.streaks.hard}`}</p>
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
/** A finished day's face: delighted for all three, down to sad for none, on that result's colour. */
function dayFace(a) {
  const passed = R.levelsPassed(a.levels);
  if (passed === 3) return resultFace({ kind: 'cleanCatch', stars: Math.max(1, Math.min(3, Math.round(R.starsBanked(a.levels) / 3))) });
  if (passed === 2) return resultFace({ kind: 'cleanCatch', stars: 1 });
  if (passed === 1) return resultFace({ kind: 'notQuite' });
  return resultFace({ kind: 'missedCatch' });
}
const DRAW = {
  // The day card: mid-flip and surprised for a day to play, resting with the
  // day's result face once it's done, asleep on the cushion for a day missed.
  dayArt: still(({ ctx, w, h }) => {
    const a = attempts[S.day] ?? null;
    drawCushion(ctx, w / 2, h - 14, w - 16);
    if (a?.finished) {
      drawPhone(ctx, { cx: w / 2, cy: h - 26, s: 0.42, orientation: POSE.flat, camera: POSE.lookDown, face: dayFace(a) });
    } else if (!a && S.day !== S.today) {
      drawPhone(ctx, { cx: w / 2, cy: h - 26, s: 0.42, orientation: POSE.flat, camera: POSE.lookDown, face: 'sleepy' });
    } else {
      const trick = S.set[2] ?? S.set[0];
      drawPhone(ctx, { cx: w / 2, cy: h / 2 - 8, s: 0.38, orientation: recipePose(trick, 0.35), camera: POSE.lookDown, face: FLIGHT_FACE.air(0.5) });
    }
  }),
  // Hold still: the phone as it is now, live, and over it a dashed outline of
  // where it should be (flat, screen up). Lining them up is lying flat.
  // Its face is the mood dial: sad when tilted or when calibration looks off,
  // climbing to delighted as the bar fills and the flip arms.
  holdLive(cv) {
    const c = setup(cv);
    let mood = null;
    let last = null;
    drawers.push((now) => {
      const g = motion.gravity;
      const target = holdStillMood({ calibration: S.calibration, tilt: g ? tiltFromFlat(g) : 0, steadiness: S.steadiness, armed: S.armed });
      const dt = last === null ? 1 : Math.min(0.25, now - last);
      last = now;
      mood = mood === null || reduceMotion.matches ? target : mood + (target - mood) * Math.min(1, dt * 6);
      c.clear();
      drawPhone(c.ctx, { cx: c.w / 2, cy: c.h / 2, s: 1.3, orientation: tiltPose(g), camera: POSE.lookDown, face: { mood, surprise: 0, screen: null } });
      drawPhone(c.ctx, { cx: c.w / 2, cy: c.h / 2, s: 1.3, orientation: POSE.flat, camera: POSE.lookDown, face: 'blank', ghost: true });
      if (g) {
        const tilt = Math.round(tiltFromFlat(g));
        label(c.ctx, Copy.tiltFromFlat(tilt), c.w - 4, 14, { color: tilt <= 30 ? C.text2 : C.coralLight, align: 'right' });
      }
    });
  },
  // Stage and journey cleared: an ending, so delighted on the clean-catch yellow.
  phoneHappy: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 0.6, face: resultFace({ kind: 'cleanCatch', stars: 3 }) })),
  phoneResult: still(({ ctx, w, h }) => drawPhone(ctx, { cx: w / 2, cy: h / 2, s: 0.6, face: resultFace(S.lastResult.outcome) })),
  sleepy: still(({ ctx, w, h }) => {
    drawCushion(ctx, w / 2, h - 34);
    drawPhone(ctx, { cx: w / 2, cy: h - 52, s: 0.9, orientation: POSE.flat, camera: POSE.lookDown, face: 'sleepy' });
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
    const caughtFace = resultFace(r.outcome);
    drawers.push((now) => {
      const elapsed = replay.pausedAt ?? now - replay.origin;
      const s = Math.min(1, (elapsed % loop) / play);
      c.clear();
      drawScenery(c.ctx, g, Copy.heightLine);
      const y = g.phoneY(hang, data.limits.hangTimeCapSeconds, s);
      drawPhone(c.ctx, { cx: c.w / 2, cy: y, s: 0.8, orientation: recipePose(r.trick, s, sign), camera: POSE.lookDown, face: 'blank', ghost: true });
      const measured = qmul(POSE.flat, frameOrientation(m.frames, s * m.hangTime));
      const face = s >= 1 ? caughtFace : s <= 0 ? FLIGHT_FACE.ready : FLIGHT_FACE.air(s);
      drawPhone(c.ctx, { cx: c.w / 2 + drift * s, cy: y, s: 0.8, orientation: measured, camera: POSE.lookDown, face });
      if (progress) progress.style.width = `${s * 100}%`;
    });
  },
};

// ---- render ----
const root = document.getElementById('app');
let shown = '';
function render() {
  const screens = {
    home: screenHome, daily: screenHome, safePlay: screenSafePlay, settings: screenSettings, level: screenLevel, dailyResult: screenDailyResult,
    journeys: screenJourneys, journeyMap: screenJourneyMap, stage: screenStage, stageCleared: screenStageCleared,
    outOfLives: screenOutOfLives, journeyCleared: screenJourneyCleared,
  };
  root.innerHTML = (screens[S.screen] ?? screenHome)();
  drawCanvases();
  const strip = document.getElementById('daystrip');
  const picked = strip?.querySelector('.selected');
  if (picked) strip.scrollLeft = picked.offsetLeft - (strip.clientWidth - picked.offsetWidth) / 2;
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
    S.screen = 'home';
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
  S.safePlayReturn = 'home';
  S.screen = 'safePlay';
}
render();

// For the end-to-end test: read-only access to the state.
window.__flipTrick = { state: S, motion };
