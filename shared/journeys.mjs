// Journey rules from the app spec v0.1, for the web test build. Three
// journeys in order (Hang Time, Spins, Flips), each with four stages and an
// exit test, shaped by `journeys` in data/game-data.json. Pure functions over
// plain objects, like the Daily Three rules in rules.mjs, and checked by
// web/tools/check-shared.mjs. The Swift core has no journeys yet.
//
// Rules from the spec:
// - Lives belong to the stage and are fresh each time it starts.
// - A missed flip costs a life. A re-flip costs a life and wipes that level's stars.
// - A stage is cleared when every level is at or over its star bar and, where
//   the stage has one, the stage total is met.
// - Running out of lives restarts the stage from scratch (assumed in the spec).
// - Passing a journey's exit test opens the next journey.
// Decisions the spec leaves open, taken here as assumptions:
// - Leaving a stage part-way keeps its lives and stars until it is cleared or runs out.
// - In an any-order stage the player picks the level; "next level" means the
//   first one not yet passed.
// - With every level passed but the stage total short, the player re-flips
//   levels to raise it, while lives last.
// - Any cleared stage can be replayed from the beginning, with fresh lives.
//   A replay never changes which stages are cleared.
// - Each stage keeps one score, its best clear: the most stars, then, on equal
//   stars, the most lives left.
import { apply, reflip, canReflip } from './rules.mjs';

export const stagesOf = (data) => data.journeys.stages;
export const journeysOf = (data) => data.journeys.list;
export const journeyById = (data, id) => journeysOf(data).find((j) => j.id === id);
export const isExit = (stage) => stage.id === 'exit';

/** The tricks a stage plays, in its order: the journey's first one, two or three. */
export function stageTricks(data, journey, stageIndex) {
  const stage = stagesOf(data)[stageIndex];
  return journey.tricks.slice(0, stage.levels).map((id) => data.tricks.find((t) => t.id === id));
}

// ---- progress across journeys ----

export function newProgress() {
  return { journeys: {} };
}
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
/** A journey's progress. Progress saved before bests were kept had per-level stars only: those become bests with lives unknown. */
function journeyProgress(p, id) {
  const j = p.journeys[id] ?? { cleared: 0, best: [] };
  if (!j.best) {
    j.best = (j.stars ?? []).map((levels) => (levels ? { stars: sum(levels), lives: null, levels } : null));
    delete j.stars;
  }
  return j;
}

/** Stages cleared in a journey, 0 to 5. Stages clear in order. */
export const clearedCount = (p, journeyId) => journeyProgress(p, journeyId).cleared;
export const isJourneyCleared = (p, data, journeyId) => clearedCount(p, journeyId) >= stagesOf(data).length;
/** The first journey is open from the start; each later one after the one before is cleared. */
export function isJourneyOpen(p, data, journeyId) {
  const list = journeysOf(data);
  const i = list.findIndex((j) => j.id === journeyId);
  return i === 0 || (i > 0 && isJourneyCleared(p, data, list[i - 1].id));
}
/** The journey to show on Home: the first open one not yet cleared, else the last. */
export function currentJourney(p, data) {
  const list = journeysOf(data);
  return list.find((j) => isJourneyOpen(p, data, j.id) && !isJourneyCleared(p, data, j.id)) ?? list[list.length - 1];
}
/** A stage's best clear, { stars, lives, levels }, or null before it is cleared. lives is null when not known. */
export const stageBest = (p, journeyId, stageIndex) => journeyProgress(structuredClone(p), journeyId).best[stageIndex] ?? null;
/** The per-level stars of a stage's best clear, or null. */
export const stageStars = (p, journeyId, stageIndex) => stageBest(p, journeyId, stageIndex)?.levels ?? null;

/** Whether a clear beats a best: more stars, or equal stars and more lives left. Anything beats no best. */
export function isBetter(run, best) {
  if (!best) return true;
  if (run.stars !== best.stars) return run.stars > best.stars;
  return (run.lives ?? -1) > (best.lives ?? -1);
}

/**
 * Records a stage cleared with these per-level stars and lives left. The next
 * stage in order becomes cleared; a cleared stage, replayed, only updates its
 * best. A stage ahead of the next can't be cleared.
 */
export function recordClear(p, journeyId, stageIndex, levelStars, livesLeft = null) {
  const q = structuredClone(p);
  const j = journeyProgress(q, journeyId);
  if (stageIndex <= j.cleared) {
    if (stageIndex === j.cleared) j.cleared += 1;
    const run = { stars: sum(levelStars), lives: livesLeft, levels: [...levelStars] };
    if (isBetter(run, j.best[stageIndex])) j.best[stageIndex] = run;
  }
  q.journeys[journeyId] = j;
  return q;
}

// ---- one go at a stage ----

const freshLevel = () => ({ stars: 0, passed: false, hasCleanResult: false });

export function newStageAttempt(data, journeyId, stageIndex) {
  const stage = stagesOf(data)[stageIndex];
  return {
    journeyId, stageIndex, lives: stage.lives, totalLives: stage.lives, currentIndex: 0,
    levels: Array.from({ length: stage.levels }, freshLevel), finished: false,
  };
}

export const stageTotal = (a) => a.levels.reduce((s, l) => s + (l.passed ? l.stars : 0), 0);
export const allPassed = (a) => a.levels.every((l) => l.passed);

/** Where a stage stands: cleared, out of lives, or still in play. */
export function stageState(a, stage) {
  const total = stageTotal(a);
  const needed = stage.stageTotal ?? null;
  const cleared = allPassed(a) && (needed === null || total >= needed);
  return {
    total, needed, possible: a.levels.length * 3, cleared,
    outOfLives: !cleared && a.lives <= 0,
    totalShort: allPassed(a) && !cleared,
  };
}

/** The level to play next: the first not passed, in order. null when all are passed. */
export function nextLevel(a) {
  const i = a.levels.findIndex((l) => !l.passed);
  return i < 0 ? null : i;
}

/** Whether the player may choose this level now. A fixed-order stage plays in order; any level may be re-flipped once all are passed. */
export function canPick(a, stage, index) {
  if (stage.order !== 'fixed' || allPassed(a)) return true;
  return index === nextLevel(a) || a.levels[index].passed;
}

export const pick = (a, index) => ({ ...structuredClone(a), currentIndex: index });
export const applyResult = (result, a) => apply(result, a);
export const reflipLevel = (a) => reflip(a);
export const canReflipLevel = (a) => canReflip(a);
