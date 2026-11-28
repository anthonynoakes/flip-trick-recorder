// The game's rules in JavaScript, for the web test build: the scorer and the
// Daily Three rules from the Swift core (core/Sources/FlipTrickCore/Scorer.swift
// and DailyThree.swift), plus day numbers. web/tools/check-shared.mjs holds
// them to the fixtures' expected outcomes and to the Swift tests' cases. If the
// Swift rules change, change these with them, until the web runs the core itself.

/** Device axis index for a trick's turn axis: x across the screen, y the long side, z out of the screen. */
export const AXIS = { flat: 2, endOverEnd: 0, longAxis: 1 };
const maxAbs = (v) => Math.max(...v.map(Math.abs));

/**
 * A detector result (flight.mjs) in the scorer's terms. Frames carry the
 * attitude through the air, relative to the moment of release, for the replay.
 */
export function measurementFrom(r) {
  return {
    hangTime: r.hang,
    turnedDegrees: r.turned,
    peakCatchG: r.peak,
    softCatch: r.soft,
    noCatch: r.noCatch,
    caught: r.caught,
    driftMeters: r.drift,
    catchHeightMeters: r.height,
    frames: r.flight.frames.map((f) => ({ t: f.tau, q: f.q })),
  };
}

/** The trick's margins; scale < 1 tightens all four, as a journey's exit test does. */
export function marginsFor(trick, data, scale = 1) {
  const m = { ...data.scoring.defaultMargins, ...(trick.margins ?? {}) };
  for (const k of Object.keys(m)) m[k] *= scale;
  return m;
}

export function starsForError(e, bands) {
  if (bands.length !== 3) return e <= 1 ? 1 : 0;
  if (e <= bands[2]) return 3;
  if (e <= bands[1]) return 2;
  if (e <= bands[0]) return 1;
  return 0;
}

export const turnAmount = (trick, m) => (trick.rotation ? Math.abs(m.turnedDegrees[AXIS[trick.rotation.axis]]) : maxAbs(m.turnedDegrees));
export function offAxisAmount(trick, m) {
  if (!trick.rotation) return maxAbs(m.turnedDegrees);
  const a = AXIS[trick.rotation.axis];
  return Math.max(...[0, 1, 2].filter((i) => i !== a).map((i) => Math.abs(m.turnedDegrees[i])));
}

/**
 * Measurement to result, in the order of checks in motion-and-scoring.md. The
 * first that applies wins. marginScale tightens the margins (exit tests).
 */
export function score(m, trick, data, { marginScale = 1 } = {}) {
  const margins = marginsFor(trick, data, marginScale);
  const bands = data.scoring.starBands;
  const band = bands.length === 3 ? bands[2] : 0.25;
  const result = (outcome, rows = [], limiting = null) => ({
    trick, m, outcome, rows, limiting,
    turned: turnAmount(trick, m),
    offAxis: offAxisAmount(trick, m),
    get stars() { return outcome.stars ?? 0; },
    get isClean() { return outcome.kind === 'cleanCatch' || outcome.kind === 'underStarBar'; },
  });

  // 1. A drop or a hard impact. Checked first: the next step is to look the phone over.
  if (!m.softCatch || m.noCatch || m.catchHeightMeters < -data.limits.dropBelowMeters) return result({ kind: 'missedCatch' });
  // 2. Over the cap. Height never scores.
  if (m.hangTime > data.limits.hangTimeCapSeconds) return result({ kind: 'tooHigh', seconds: m.hangTime });

  // 3. Outside a margin.
  const errors = [];
  const misses = [];
  const orientationOK = m.caught === trick.caught;
  if (trick.rotation) {
    const turned = turnAmount(trick, m);
    const target = trick.rotation.degrees;
    const e = Math.abs(turned - target) / margins.turnDegrees;
    errors.push(['turn', e]);
    if (e > 1) misses.push([e, { kind: turned < target ? 'rotationShort' : 'rotationOver', turned: Math.round(turned), target }]);
    const off = offAxisAmount(trick, m);
    const eOff = off / margins.offAxisDegrees;
    errors.push(['stillness', eOff]);
    if (eOff > 1) misses.push([eOff, { kind: 'wobble', degrees: Math.round(off) }]);
  } else {
    const wobble = maxAbs(m.turnedDegrees);
    const e = wobble / margins.stillnessDegrees;
    errors.push(['stillness', e]);
    if (e > 1) misses.push([e, { kind: 'wobble', degrees: Math.round(wobble) }]);
  }
  const w = trick.hangTime;
  if (w) {
    const t = m.hangTime;
    const e = t < w.target ? (w.target - t) / Math.max(w.target - w.min, 1e-6) : (t - w.target) / Math.max(w.max - w.target, 1e-6);
    errors.push(['hangTime', e]);
    if (t < w.min) misses.push([e, { kind: 'hangTimeShort', seconds: t, window: w }]);
    if (t > w.max) misses.push([e, { kind: 'hangTimeLong', seconds: t, window: w }]);
  }
  if (trick.catchZone) {
    const e = m.driftMeters / margins.catchZoneMeters;
    errors.push(['catchSpot', e]);
    if (e > 1) misses.push([e, { kind: 'drift', meters: m.driftMeters }]);
  }

  const rows = [];
  const add = (kind) => {
    const found = errors.find(([k]) => k === kind);
    if (found) rows.push({ kind, error: found[1], onTarget: found[1] <= band });
  };
  add('turn');
  add('stillness');
  if (w) add('hangTime');
  else rows.push({ kind: 'hangTime', error: null, onTarget: true }); // not scored for spins and flips
  rows.push({ kind: 'caught', error: null, onTarget: orientationOK });
  add('catchSpot');

  // A margin miss explains more than the landing it led to, so it is reported first.
  if (misses.length) {
    const worst = misses.reduce((a, b) => (b[0] > a[0] ? b : a));
    return result({ kind: 'notQuite', reason: worst[1] }, rows);
  }
  if (!orientationOK) return result({ kind: 'notQuite', reason: { kind: 'orientation', caught: m.caught, required: trick.caught } }, rows);

  // 4 and 5. Clean: stars from the measure furthest from perfect.
  const worst = errors.length ? errors.reduce((a, b) => (b[1] > a[1] ? b : a)) : null;
  const stars = Math.max(1, starsForError(worst ? worst[1] : 0, bands));
  const limiting = stars < 3 && worst ? worst[0] : null;
  if (stars < trick.starBar) return result({ kind: 'underStarBar', stars, starBar: trick.starBar }, rows, limiting);
  return result({ kind: 'cleanCatch', stars }, rows, limiting);
}

/** Outcome and reason names as the fixtures spell them. */
export const outcomeName = (r) => r.outcome.kind;
export const reasonName = (r) => (r.outcome.kind === 'notQuite' ? r.outcome.reason.kind : null);
export const costsLife = (r) => r.outcome.kind === 'notQuite' || r.outcome.kind === 'missedCatch';

// ---- Daily Three ----

export const DIFFICULTIES = ['easy', 'medium', 'hard'];
const freshLevel = () => ({ stars: 0, passed: false, hasCleanResult: false });

export function newAttempt(dayNumber, lives) {
  return { dayNumber, lives, totalLives: lives, currentIndex: 0, levels: [freshLevel(), freshLevel(), freshLevel()], finished: false };
}
export const current = (a) => a.levels[Math.min(a.currentIndex, a.levels.length - 1)];
export const isLastLevel = (a) => a.currentIndex >= a.levels.length - 1;
export const outOfLives = (a) => a.lives <= 0;
export const canReflip = (a) => !a.finished && a.lives > 0 && current(a).hasCleanResult;
export const levelsPassed = (levels) => levels.filter((l) => l.passed).length;
export const starsBanked = (levels) => levels.filter((l) => l.passed).reduce((s, l) => s + l.stars, 0);

export function newStreaks() {
  return { easy: 0, medium: 0, hard: 0, lastCountedDay: null };
}
/** What to show today. A streak whose last day was before yesterday has lapsed. */
export function currentStreaks(s, today) {
  if (s.lastCountedDay === null || s.lastCountedDay === undefined || s.lastCountedDay < today - 1) {
    return { easy: 0, medium: 0, hard: 0, lastCountedDay: s.lastCountedDay ?? null };
  }
  return { ...s };
}

/** Applies a flip's result to the current level. Returns the new attempt. */
export function apply(result, attempt) {
  const a = structuredClone(attempt);
  if (a.finished) return a;
  let level = a.levels[a.currentIndex];
  switch (result.outcome.kind) {
    case 'missedCatch':
    case 'notQuite':
      a.lives = Math.max(0, a.lives - 1);
      level = freshLevel();
      break;
    case 'tooHigh':
      break; // no stars and no life spent
    case 'underStarBar':
      level = { stars: result.outcome.stars, passed: false, hasCleanResult: true };
      break;
    case 'cleanCatch':
      level = { stars: result.outcome.stars, passed: true, hasCleanResult: true };
      break;
  }
  a.levels[a.currentIndex] = level;
  return a;
}

/** A re-flip: a life spent and this level's stars cleared, on confirm. */
export function reflip(attempt) {
  const a = structuredClone(attempt);
  if (!canReflip(a)) return a;
  a.lives -= 1;
  a.levels[a.currentIndex] = freshLevel();
  return a;
}

/** Moves on after a passed level. Returns the new attempt, or null when the day is over. */
export function advance(attempt) {
  if (attempt.finished || !current(attempt).passed || outOfLives(attempt) || isLastLevel(attempt)) return null;
  return { ...structuredClone(attempt), currentIndex: attempt.currentIndex + 1 };
}

/** Ends today's go and counts the streaks once. Returns { attempt, streaks, summary }. */
export function finish(attempt, streaks) {
  const a = structuredClone(attempt);
  let s = { ...streaks };
  if (!a.finished) {
    a.finished = true;
    if (s.lastCountedDay !== a.dayNumber) {
      s = currentStreaks(s, a.dayNumber);
      DIFFICULTIES.forEach((d, i) => {
        s[d] = a.levels[i].passed ? s[d] + 1 : 0;
      });
      s.lastCountedDay = a.dayNumber;
    }
  }
  return { attempt: a, streaks: s, summary: summaryOf(a.dayNumber, a.levels, s) };
}

export function summaryOf(dayNumber, levels, streaks) {
  return { dayNumber, levels, streaks, shareText: shareText(dayNumber, levels, streaks), summaryLine: summaryLine(levels) };
}

/** The text share card, in the spec's format. */
export function shareText(dayNumber, levels, s) {
  const marks = levels.map((l) => (l.passed ? '⭐'.repeat(l.stars) : '❌'));
  return [
    `Daily Three #${dayNumber}`,
    marks.join('  '),
    `Levels ${levelsPassed(levels)}/3 · Stars ${starsBanked(levels)}/9`,
    `Streaks: Easy ${s.easy} · Med ${s.medium} · Hard ${s.hard}`,
  ].join('\n');
}

const list = (items) => (items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`);
export function summaryLine(levels) {
  const names = ['Easy', 'Medium', 'Hard'];
  const grew = names.filter((_, i) => levels[i].passed);
  const reset = names.filter((_, i) => !levels[i].passed);
  if (!reset.length) return 'All three streaks grew.';
  if (!grew.length) return 'No streaks grew today. A new set opens tomorrow.';
  return `${list(grew)} ${grew.length === 1 ? 'streak' : 'streaks'} grew. ${list(reset)} ${reset.length === 1 ? 'starts' : 'start'} again tomorrow.`;
}

// ---- days ----

/** Days since 1970-01-01 for a proleptic Gregorian date (Howard Hinnant's days-from-civil). */
export function daysFromCivil(year, month, day) {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor((y >= 0 ? y : y - 399) / 400);
  const yoe = y - era * 400;
  const mp = (month + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
/** Day #1 is the epoch ("YYYY-MM-DD"). Days change at local midnight. */
export function dayNumber(year, month, day, epoch) {
  const p = epoch.split('-').map(Number);
  if (p.length !== 3 || p.some((x) => !Number.isFinite(x))) return 1;
  return daysFromCivil(year, month, day) - daysFromCivil(p[0], p[1], p[2]) + 1;
}
export const todayNumber = (epoch, now = new Date()) => dayNumber(now.getFullYear(), now.getMonth() + 1, now.getDate(), epoch);
/** The set for a day. One set is bundled for now, so every day plays it. */
export function dailySet(data, day) {
  const sets = data.dailyThree.sets;
  if (!sets.length) return [];
  const set = sets[(((day - 1) % sets.length) + sets.length) % sets.length];
  return DIFFICULTIES.map((d) => data.tricks.find((t) => t.id === set[d])).filter(Boolean);
}
