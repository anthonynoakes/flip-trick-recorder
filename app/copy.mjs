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

  // web test build. WEB
  testEyebrow: 'Web test build',
  simulateEyebrow: 'Test: simulate a flip',
  recorderLink: 'Flip recorder',
  resetToday: 'Reset today',
};
