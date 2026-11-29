// Every visible line, as apple/FlipTrick/Copy.swift has it (wording from
// handoff/strings.json). Lines marked DRAFT follow the spec's wording guide
// and still need agreeing. Lines marked WEB are new for the web test build.

export const seconds = (s) => s.toFixed(2);
const plural = (n, one, many) => (n === 1 ? one : many);

export const Copy = {
  // common
  livesA11y: (left, total) => `${left} of ${total} ${plural(total, 'life', 'lives')}`,
  starsA11y: (earned, total) => `${earned} of ${total} ${plural(total, 'star', 'stars')}`,
  headerDaily: (number, index) => `Daily Three #${number} · ${index} of 3`,
  statusMissed: '1 life spent · No stars',
  replay: 'Replay',
  demo: 'Demo',
  home: 'Home',
  safePlay: 'Safe play',
  leaveLevelA11y: 'Leave level',
  heightLine: 'Keep it under this line',
  settingsA11y: 'Settings',

  // safe play
  safeEyebrow: 'Before your first flip',
  safeTitle: 'small flips.\nsoft catches',
  safeBody: 'Flip Trick is a game of control. Keep every flip low.',
  tipSurface: 'Play over a bed, sofa or carpet',
  tipCase: 'Keep your case on',
  tipClear: 'Keep clear of people, pets and drinks',
  safeEmphasis: 'Height never scores.',
  gotIt: 'Got it',
  safeFootnote: 'Always in Settings',

  // settings
  settingsTitle: 'settings',
  safePlaySub: 'Small flips. Soft catches.',
  haptics: 'Haptics',
  on: 'On',
  off: 'Off',
  settingsFooter: (version) => `Flip Trick v${version} · All ages`,

  // daily three
  dailyTitle: 'daily three',
  dailyBody: 'Three tricks. Three lives. One go a day.',
  livesNote: 'Shared across all three',
  listLabel: (n) => `Daily Three #${n} · today's set, in this order`,
  streak: 'Streak',
  dailyFootnote: 'The same set for everyone. Each level opens with its demo.',
  startSet: "Start today's set",
  continueSet: "Continue today's set", // DRAFT
  seeResult: "See today's result", // DRAFT
  finishToday: "Finish today's set", // DRAFT
  doneForTodayNote: 'Done for today. A new set opens at midnight.', // DRAFT
  difficulty: (d) => ({ easy: 'Easy', medium: 'Medium', hard: 'Hard' })[d],
  levelPassed: 'Passed · stars banked',
  levelNotPassed: 'Not passed', // DRAFT

  // daily three: days and history (WEB, after the Three Pins layout; all DRAFT)
  seeMore: 'More',
  dayStripA11y: 'Recent days',
  dayTileA11y: (name, n, state) => `${name}, Daily Three #${n}${state ? `, ${state}` : ''}`,
  dayState: { played: 'played', late: 'played late', open: 'not played', started: 'started', today: 'today' },
  todayLabel: 'Today',
  dayEyebrow: (n, when) => `Daily Three #${n} · ${when}`,
  pastLabel: (n) => `#${n}`,
  daySetTitle: (isToday, weekdayName) => (isToday ? "today's set" : `${weekdayName.toLowerCase()}'s set`),
  daySub: '3 tricks · 3 lives · the same for everyone',
  dayLevel: (i) => `Level ${i} of 3`,
  playDay: 'Play',
  continueDay: 'Continue',
  seeDayResult: 'See result',
  finishThisSet: 'Finish this set',
  lateTag: 'Played late',
  setLabel: (n, isToday) => (isToday ? `Daily Three #${n} · today's set, in this order` : `Daily Three #${n} · in this order`),
  calendarTitle: 'daily calendar',
  calendarA11y: 'Daily calendar',
  closeA11y: 'Close',
  prevMonth: 'Previous month',
  nextMonth: 'Next month',
  weekdays: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  streakLine: (st, todayDone) => {
    const any = st.easy + st.medium + st.hard > 0;
    if (!any) return todayDone ? 'No streaks yet. A new set opens at midnight.' : 'No streak yet. Play today to start one.';
    const list = `Streaks: easy ${st.easy} · med ${st.medium} · hard ${st.hard}`;
    return todayDone ? list : `${list}. Play today to keep them.`;
  },
  legendPlayed: 'Played',
  legendToday: 'Today',
  chartLabel: 'Your stars, by day',
  chartEmpty: 'Play a day and your stars start a chart here.',
  chartBar: (stars, days) => `${stars} ${plural(stars, 'star', 'stars')}: ${days} ${plural(days, 'day', 'days')}`,
  chartSummary: (days, late, best) => `${days} ${plural(days, 'day', 'days')} played${late ? ` · ${late} late` : ''} · best ${best}/9`,
  chartThisDay: (name, stars) => `${name}: ${stars} ${plural(stars, 'star', 'stars')}`,
  chartAxis: 'Stars in a day',
  resultTitlePast: (weekdayName) => `${weekdayName.toLowerCase()}'s result`,
  resultEyebrowPast: (n, date) => `Daily Three #${n} · ${date}`,
  practice: 'Practice',
  continuePractice: 'Keep practicing',
  practiceOnly: 'Practice only',
  practiceAgain: 'Practice again',
  practiceTitle: 'practice',
  practiceNote: "Practice doesn't count toward streaks or your history.",
  practiceSummary: (passed) => (passed === 3 ? 'All three passed. Good practice.' : passed === 0 ? 'None passed this time. Practice as often as you like.' : `${passed} of 3 passed. Practice as often as you like.`),
  headerPractice: (number, index) => `Practice · #${number} · ${index} of 3`,
  streakShort: 'streak',
  lateShort: 'late',
  dayLevelShort: (i) => `${i} of 3`,
  chartEmptyShort: 'Play a day to start it',
  chartSummaryShort: (days, best) => `${days} ${plural(days, 'day', 'days')} · best ${best}`,
  chartThisA11y: 'the picked day',
  lateSummary: (passed) => (passed === 3 ? 'All three passed, played late.' : passed === 0 ? 'None passed this time, played late.' : `${passed} of 3 passed, played late.`),
  lateStreakNote: 'Played late: streaks count only on the day itself.',
  backToDaily: 'Daily Three',
  fillPast: 'Fill past days', // WEB test
  clearPast: 'Clear past days', // WEB test

  // daily result
  resultEyebrow: 'Done for today',
  resultTitle: "today's result",
  cardLabel: 'Share card',
  share: 'Share',
  copied: 'Copied. Paste it wherever you like.', // WEB

  // demo
  demoEyebrow: 'Demo',
  captionRest: 'screen up',
  captionCaught: (o) => ({ screenUp: 'caught screen up', faceDown: 'caught face down', onEdge: 'caught on its edge' })[o],
  ready: "I'm ready",

  // hold still
  settlingTitle: 'hold still',
  settlingBody: 'Phone flat, hand steady. When the bar fills, your take-off spot is set.',
  steadyTitle: 'flip when ready',
  steadyBody: 'Take-off spot set. Keep it low. No rush, there is no countdown.',
  steadinessA11y: (filled) => `Steadiness: ${filled} of 8`,
  watchDemoAgain: 'Watch the demo again',
  tiltFromFlat: (d) => (d <= 5 ? 'Flat' : `${d}° from flat`), // WEB, DRAFT
  orientation: (o) => ({ screenUp: 'screen up', faceDown: 'face down', onEdge: 'on its edge' })[o],
  holdRecipe(t) {
    const turn = t.rotation ? `${t.rotation.degrees}°` : 'no turn';
    return `${t.name} · ${turn} · ${this.orientation(t.caught)}`;
  },
  motionAsking: 'Allow motion access when Safari asks.', // WEB
  motionDenied: 'Motion access is off. Allow it for this site in Safari settings, then reload. You can still simulate a flip below.', // WEB
  motionMissing: "This browser doesn't give motion data. You can still simulate a flip below.", // WEB
  motionInsecure: 'Motion data needs HTTPS. Open the game from its https:// address.', // WEB

  // clean catch
  cleanTitle: 'clean catch',
  cleanStatus: (stars) => `Level passed. ${stars} ${plural(stars, 'star', 'stars')} banked.`,
  turnLabel: 'Turn',
  turnValue: (turned, target) => `${turned}° of ${target}°`,
  stillnessLabel: 'Stillness', // DRAFT
  stillnessValue: (d) => `${d}° of wobble`, // DRAFT
  hangLabel: 'Hang time',
  hangValue: (s, inWindow) => (inWindow ? `${seconds(s)} s, in window` : `${seconds(s)} s`),
  caughtLabel: 'Caught',
  caughtValue(o, soft) {
    const way = { screenUp: 'Screen up', faceDown: 'Face down', onEdge: 'On its edge' }[o];
    return soft ? `${way}, soft` : way;
  },
  spotLabel: 'Catch spot',
  spotInZone: 'In the zone',
  nextLevel: 'Next level',
  flipAgain: 'Flip again',

  // under the star bar
  starBarMarker: (bar) => `Star bar: ${bar}`,
  underBody: (bar, stars) => `This level needs ${bar} ${plural(bar, 'star', 'stars')}. You have ${stars}.`,
  reflipCost: "Going again is a re-flip: it costs a life and clears this level's stars.",
  finish: 'Finish',

  // replay
  replayEyebrow: 'Slow motion',
  replayTitle: 'replay',
  legendYours: 'Your flip',
  legendPerfect: 'Perfect',
  youDegrees: (d) => `You: ${d}°`,
  perfectDegrees: (d) => `Perfect: ${d}°`,
  youSeconds: (s) => `You: ${seconds(s)} s`, // DRAFT
  perfectSeconds: (s) => `Perfect: ${seconds(s)} s`, // DRAFT
  pauseA11y: 'Pause replay',
  playA11y: 'Play replay', // DRAFT
  replayCaption: 'Rotation is measured. The path through the air is reconstructed.',

  // flip again
  flipAgainTitle: 'flip again?',
  flipAgainBody: "It costs a life and clears this level's stars.",
  livesAfter: 'Lives after',
  starsAfter: 'Stars after',
  flipAgainNote: 'The new result stands, whatever it is.',
  lastLifeNote: "That's your last life: today's set ends after this flip.", // DRAFT
  keepStars: (n) => `Keep ${n} ${plural(n, 'star', 'stars')}`,

  // not quite
  notQuiteTitle: 'not quite',
  notQuiteBody(r) {
    switch (r.kind) {
      case 'rotationShort': return `You turned ${r.turned}° of ${r.target}°.`;
      case 'rotationOver': return `You turned ${r.turned}° of ${r.target}°. A touch less next time.`; // DRAFT
      case 'wobble': return 'It wobbled in the air. Keep it level next time.'; // DRAFT
      case 'hangTimeShort':
      case 'hangTimeLong': return `You hung for ${seconds(r.seconds)} s. The window is ${seconds(r.window.min)} to ${seconds(r.window.max)} s.`; // DRAFT
      case 'drift': return 'It came down away from where it left your hand.'; // DRAFT
      case 'orientation': return `Caught ${this.orientation(r.caught)}. This one finishes ${this.orientation(r.required)}.`; // DRAFT
      default: return '';
    }
  },
  notQuiteTip(r) {
    return {
      rotationShort: 'A touch more turn next time. Same low height.',
      rotationOver: 'A gentler twist next time. Same low height.', // DRAFT
      wobble: 'Lift with a flat, steady palm.', // DRAFT
      hangTimeShort: 'A touch more lift next time, still under the line.', // DRAFT
      hangTimeLong: 'A touch less lift next time.', // DRAFT
      drift: 'Flip straight up from a still hand.', // DRAFT
      orientation: 'Watch the demo for how it finishes.', // DRAFT
    }[r.kind];
  },
  gaugeYours: (d) => `You: ${d}°`,
  gaugeTarget: (d) => `Target: ${d}°`,
  goAgain: 'Go again',

  // missed catch
  missedEyebrow: 'Level paused',
  missedTitle: 'missed catch',
  missedBody: "Check your phone, move over something soft, and go again when you're ready.",
  tipCheck: 'Look your phone over',
  tipMoveSoft: 'Move over a bed, sofa or carpet',
  goAgainWhenReady: 'Go again when ready',
  leaveForNow: 'Leave it for now',

  // too high
  tooHighTitle: 'too high\nto count',
  tooHighBody: 'Keep it low; height adds nothing here.',
  tooHighYours: (s) => `You: ${seconds(s)} s`,
  tooHighLine: '0.5 s line',
  tooHighStatus: 'No stars · No life spent',

  // under the star bar detail, per limiting measure. DRAFT
  limitingDetail(result) {
    const m = result.m;
    switch (result.limiting) {
      case 'turn': {
        if (!result.trick.rotation) return null;
        const diff = Math.round(result.turned - result.trick.rotation.degrees);
        return diff < 0 ? `${-diff}° short of the turn.` : `${diff}° past the turn.`;
      }
      case 'stillness': return `${Math.round(result.offAxis)}° of wobble in the air.`;
      case 'hangTime': return result.trick.hangTime ? `${seconds(m.hangTime)} s against a ${seconds(result.trick.hangTime.target)} s target.` : null;
      case 'catchSpot': return `It came down about ${Math.round(m.driftMeters * 100)} cm from where it left your hand.`;
      default: return null;
    }
  },

  // home
  homeTitle: 'flip trick',
  journeysLabel: 'Journeys',
  journeyProgress: (stage, stages) => `Stage ${stage} of ${stages}`,
  journeyProgressA11y: (cleared, stages) => `${cleared} of ${stages} stages cleared`,
  journeyAllCleared: 'Cleared', // DRAFT
  dailyLabel: (n) => `Daily Three #${n}`,
  dailyName: "today's set",
  homeStreaks: (s) => `Streaks: easy ${s.easy} · med ${s.medium} · hard ${s.hard}`,
  back: 'Back',
  backHome: 'Home',

  // journeys
  journeysTitle: 'journeys',
  journeysIntro: 'Three journeys, cleared in order.',
  journeyLabel: (n) => `Journey ${n}`,
  journeyLocked: (prev) => `Opens after the ${prev} exit test`,
  clearedA11y: 'Cleared',
  lockedA11y: 'Locked',

  // journey map
  stageLabel: (n) => `Stage ${n}`,
  exitTest: 'Exit test',
  stageStars: (earned, possible) => `${earned}/${possible} stars`,
  ruleSingle: (lives) => `1 level · ${lives} ${plural(lives, 'life', 'lives')}`,
  ruleAnyOrder: (levels, lives) => `${levels} levels, any order · ${lives} ${plural(lives, 'life', 'lives')}`,
  tricksFixedOrder: 'The same three, in a fixed order',
  ruleStageTotal: (lives, needed, possible) => `${lives} ${plural(lives, 'life', 'lives')} · ${needed} of ${possible} stars to pass`,
  tricksExitTest: 'The same three, tighter margins',
  ruleExitTest: (lives, needed, possible, next) => (next
    ? `${lives} ${plural(lives, 'life', 'lives')} · ${needed} of ${possible} stars · opens ${next}`
    : `${lives} ${plural(lives, 'life', 'lives')} · ${needed} of ${possible} stars to pass`), // DRAFT without a next journey
  playStage: (n) => `Play stage ${n}`,
  playExitTest: 'Play the exit test', // DRAFT
  backToJourneysA11y: 'Back to journeys',
  testClearStage: 'Test: clear this stage', // WEB

  // stage
  stageTitle: (n) => `stage ${n}`,
  exitTitle: 'exit test', // DRAFT
  introSingle: 'Pass it to clear the stage. A missed flip costs a life.', // DRAFT
  introAnyTwo: 'Pass both, in any order. A missed flip costs a life.', // DRAFT
  introAnyOrder: 'Pass all three, in any order. A missed flip costs a life.',
  introFixed: 'Pass all three, in this order. A missed flip costs a life.', // DRAFT
  introExit: 'Pass all three, in this order, with tighter margins. A missed flip costs a life.', // DRAFT
  stageTotalLine: (total, possible, needed) => `Stage total: ${total} of ${possible} · ${needed} to pass`, // DRAFT
  totalShort: (short) => `Every level passed, ${short} ${plural(short, 'star', 'stars')} short of the total. Re-flip a level to raise it.`, // DRAFT
  statusPassed: 'Passed · stars banked',
  statusNeeds: (bar) => `Needs ${bar} ${plural(bar, 'star', 'stars')} to pass`,
  statusWaits: 'Plays in order', // DRAFT
  reflip: 'Re-flip',
  playTrick: (name) => `Play ${name}`,
  backToA11y: (journey) => `Back to ${journey}`,
  headerStage: (journey, n) => `${journey} · Stage ${n}`,
  headerExit: (journey) => `${journey} · Exit test`, // DRAFT
  continueOn: 'Continue', // DRAFT
  backToStage: 'Back to the stage', // DRAFT
  journeyLastLifeNote: "That's your last life: the stage starts again if this flip doesn't clear it.", // DRAFT

  // stage cleared
  stageClearedEyebrow: (journey, stage) => `${journey} · ${stage}`,
  stageClearedTitle: 'stage cleared',
  stageTotalLabel: 'Stage total',
  starsOf: (earned, possible) => `${earned} of ${possible} stars`,
  nextLabel: (n) => `Next: stage ${n}`,
  nextExitLabel: 'Next: exit test', // DRAFT
  nextBody(stage, trickNames) {
    const lives = `${stage.lives} ${plural(stage.lives, 'life', 'lives')}`;
    if (stage.id === 'exit') return `The same three, tighter margins, on ${lives}. ${stage.stageTotal} of ${stage.levels * 3} stars to pass.`; // DRAFT
    if (stage.order === 'fixed') return `The same three, in a fixed order, on ${lives}. ${stage.stageTotal} of ${stage.levels * 3} stars to pass.`;
    return `${trickNames.join(', ')}, in any order, on ${lives}.`; // DRAFT
  },
  nextStage: 'Next stage',
  // replays and bests (DRAFT)
  replay: 'Replay',
  replayA11y: (stage) => `Replay ${stage} from the beginning`,
  replayTag: 'Replay',
  startOver: 'Start over',
  playAgain: 'Play again',
  bestLabel: 'Best',
  newBest: 'New best',
  livesLeftLabel: 'Lives left',
  bestA11y: (stars, possible, lives) => `Best: ${stars} of ${possible} stars${lives === null ? '' : `, ${lives} ${plural(lives, 'life', 'lives')} left`}`,
  outNoteReplay: 'A replay never undoes a clear. Your best stays as it is.',
  journeyMapLink: 'Journey map',

  // out of lives
  outTitle: 'out of lives',
  outBody: (lives) => `This stage starts again from scratch, with ${['no', 'one', 'two', 'three', 'four', 'five'][lives] ?? lives} fresh ${plural(lives, 'life', 'lives')}. No rush. Go again when you're ready.`,
  outNote(stageIndex, isExit) {
    const name = isExit ? 'Exit test' : `Stage ${stageIndex + 1}`;
    if (stageIndex === 0) return `${name} stars reset.`; // DRAFT
    if (stageIndex === 1) return `${name} stars reset. Stage 1 keeps its stars.`; // DRAFT
    if (stageIndex === 2) return `${name} stars reset. Stages 1 and 2 keep theirs.`;
    return `${name} stars reset. Stages 1 to ${stageIndex} keep theirs.`; // DRAFT
  },
  restartStage: (n) => `Restart stage ${n}`,
  restartExit: 'Restart the exit test', // DRAFT
  sleepyA11y: 'The phone resting on a cushion with its eyes closed.',

  // journey cleared
  journeyClearedEyebrow: (journey) => `${journey} · Exit test passed`,
  journeyClearedTitle: 'journey cleared',
  exitTotalLabel: 'Exit test total',
  neededLabel: 'Needed to pass',
  neededValue: (needed, possible) => `${needed} of ${possible}`,
  nextJourneyName: (journey) => `${journey} is open`,
  startJourney: (journey) => `Start ${journey}`,
  allClearedTitle: 'All three journeys cleared.', // DRAFT
  allClearedBody: 'Every journey is done. Daily Three has a new set each day.', // DRAFT

  // calibration. WEB, DRAFT
  calibrating: 'Calibrating: lay it flat, screen up, and hold still.',
  calibratingAfterShake: 'Shake felt. Calibrating again: lay it flat, screen up, and hold still.',
  calibrated: 'Calibrated · shake to recalibrate',
  calibrationOff: 'Calibration looks off · shake to recalibrate',
  sensors: 'Sensors',
  sensorsState: (state) => ({ calibrating: 'Not calibrated yet', ok: 'Calibrated', check: 'Looks off' })[state],
  sensorsSub: 'Shake the phone on the hold-still screen to recalibrate.',
  recalibrate: 'Recalibrate',
  recalibrated: 'Calibration cleared. The next hold still learns it again.',

  // web test build. WEB
  testEyebrow: 'Web test build',
  testBuild: (build) => `Web test build · ${build}`,
  simulateEyebrow: 'Test: simulate a flip',
  recorderLink: 'Flip recorder',
  resetToday: 'Reset today',
  resetJourneys: 'Reset journeys',
};
