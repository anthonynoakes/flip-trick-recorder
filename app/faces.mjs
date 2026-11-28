// Progressive faces for the phone character. One face, two dials:
//   mood     -1 (very sad) … 0 (neutral) … +1 (delighted)
//   surprise  0 (none) … 1 (whoa), for the phone in the air
// Every feature moves continuously with the dials, so any value draws, not
// just the named steps. The shapes come out as SVG path data, so the design
// sheet (inline SVG) and the game (canvas, through Path2D) draw the same face.
//
// Face coordinates: the screen is 50 x 110, centred, x right, y down, as in
// PhoneCharacter.swift. Eyes sit at x ±10, y -14; the mouth around y 4.
// Colours: cream features on the ink screen; cyan for the sweat drop; coral
// for the blush. Terminal states (a flip's result) flip it: the screen takes
// the outcome's colour and the face turns ink.

export const FACE_COLORS = { cream: '#FFF3D1', ink: '#0E0828', cyan: '#35E0D4', coral: '#FF8FA3' };

/**
 * Screen colours for terminal states, by outcome: the brand's yellow for a
 * clean catch, lavender for clean but under the star bar, pink for not
 * quite, coral for a missed catch, cyan for too high. Ink reads on all five.
 */
export const TERMINAL_COLORS = {
  cleanCatch: '#FFD23F',
  underStarBar: '#B9B0F0',
  notQuite: '#FF8FA3',
  missedCatch: '#FF5C7A',
  tooHigh: '#35E0D4',
};

/** The named steps on each dial, for the design sheet and for picking values. */
export const MOODS = [
  { mood: 1, name: 'delighted' },
  { mood: 0.66, name: 'happy' },
  { mood: 0.33, name: 'content' },
  { mood: 0, name: 'neutral' },
  { mood: -0.33, name: 'unsure' },
  { mood: -0.66, name: 'sad' },
  { mood: -1, name: 'very sad' },
];
export const SURPRISES = [
  { surprise: 0, name: 'calm' },
  { surprise: 0.33, name: 'curious' },
  { surprise: 0.66, name: 'wow' },
  { surprise: 1, name: 'whoa' },
];

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const n = (x) => Math.round(x * 100) / 100;
const ellipse = (cx, cy, rx, ry) => `M${n(cx - rx)} ${n(cy)}a${n(rx)} ${n(ry)} 0 1 0 ${n(2 * rx)} 0a${n(rx)} ${n(ry)} 0 1 0 ${n(-2 * rx)} 0Z`;

/**
 * The face's shapes, back to front: [{ d, fill } | { d, stroke, width }].
 * Mood fades out as surprise rises, so a surprised face reads as surprised.
 * `screen`, a colour, draws the terminal version: ink features on that colour.
 */
export function faceShapes(mood = 0, surprise = 0, screen = null) {
  const s = clamp(surprise);
  const m = clamp(mood, -1, 1) * (1 - s * 0.85);
  const happy = clamp((m - 0.5) / 0.5); // crescent eyes and the open grin
  const sad = clamp((-m - 0.2) / 0.8); // drooping lids and worried brows
  const C = FACE_COLORS;
  // feature: the face's lines and shapes; cut: the screen's own colour, used to
  // cut eyes into crescents, lower lids, and open pupils and mouths.
  const P = screen ? { feature: C.ink, cut: screen } : { feature: C.cream, cut: C.ink };
  const out = [];

  // Eyes: an upright oval that widens and grows a pupil with surprise, is cut
  // into a smiling crescent by an ink cheek as the mood rises, and is cut by a
  // sloping lid as it falls.
  const rx = lerp(3, 6.8, s);
  const ry = lerp(4.6, 7.2, s);
  const ey = -14 - 2 * s;
  for (const side of [-1, 1]) {
    const ex = side * lerp(10, 11.5, s);
    out.push({ d: ellipse(ex, ey, rx + happy * 2.6, ry), fill: P.feature });
    if (happy > 0.01) {
      // the cheek rises from below the eye and leaves an arc: ^
      const cy = lerp(ey + ry * 2.2, ey + 2.6, happy);
      out.push({ d: ellipse(ex, cy, rx + happy * 2.6 + 0.6, ry + 0.4), fill: P.cut });
    }
    if (sad > 0.01) {
      // a lid over the top, lower at the outer corner
      const inner = ex - side * (rx + 1);
      const outer = ex + side * (rx + 1);
      const yi = ey - ry - 1 + sad * 2.5;
      const yo = ey - ry - 1 + sad * 7.5;
      out.push({ d: `M${n(inner)} ${n(ey - ry - 3)}L${n(outer)} ${n(ey - ry - 3)}L${n(outer)} ${n(yo)}L${n(inner)} ${n(yi)}Z`, fill: P.cut });
    }
    if (s > 0.25) {
      const p = lerp(1.2, 2.6, clamp((s - 0.25) / 0.75));
      out.push({ d: ellipse(ex, ey + 0.5, p, p), fill: P.cut });
    }
  }

  // Blush, under the eyes, as the mood climbs past content. Drawn after the
  // eyes' cheek masks, so they never darken it.
  const blush = clamp((m - 0.45) / 0.55);
  if (blush > 0.02) for (const x of [-15, 15]) out.push({ d: ellipse(x, -3, 4, 2.4), fill: C.coral, opacity: n(0.55 * blush) });

  // Brows: worried (inner ends up) as the mood falls, raised as surprise rises.
  for (const side of [-1, 1]) {
    const ex = side * lerp(10, 11.5, s);
    if (sad > 0.05) {
      const yIn = ey - ry - 5.5 - sad * 2.5;
      const yOut = ey - ry - 3 + sad * 1.5;
      out.push({ d: `M${n(ex - side * 4.5)} ${n(yIn)}L${n(ex + side * 4)} ${n(yOut)}`, stroke: P.feature, width: 2.4, opacity: n(clamp(sad * 3)) });
    }
    if (s > 0.45) {
      const y = ey - ry - 4.5;
      const k = clamp((s - 0.45) / 0.55);
      out.push({ d: `M${n(ex - 4.5)} ${n(y + 1.5)}Q${n(ex)} ${n(y - 2.5 * k)} ${n(ex + 4.5)} ${n(y + 1.5)}`, stroke: P.feature, width: 2.4, opacity: n(clamp(k * 3)) });
    }
  }

  // Mouth: a curve that smiles or frowns with the mood, opening into a grin
  // near the top; with surprise it closes into a round "o" that grows.
  if (s >= 0.3) {
    const k = clamp((s - 0.3) / 0.7);
    out.push({ d: ellipse(0, 8 + 2 * k, lerp(2.6, 5.6, k), lerp(3, 7, k)), fill: P.feature });
    if (k > 0.45) {
      const o = clamp((k - 0.45) / 0.55);
      out.push({ d: ellipse(0, 8.6 + 2 * k, lerp(1.2, 3, o), lerp(1.6, 4.2, o)), fill: P.cut });
    }
  } else {
    const shrink = 1 - s / 0.3 * 0.55;
    const w = (7 + 4 * clamp(m) + 1 * clamp(-m)) * shrink;
    const y0 = 3 + 4 * clamp(-m) - 1 * happy;
    const bend = (m >= 0 ? 12 * m : 9 * m) * shrink;
    if (happy > 0.05) {
      // the grin: a straight top and a deep curve, filled
      out.push({ d: `M${n(-w)} ${n(y0)}Q0 ${n(y0 + bend + happy * 14)} ${n(w)} ${n(y0)}Z`, fill: P.feature });
    } else {
      out.push({ d: `M${n(-w)} ${n(y0)}Q0 ${n(y0 + bend)} ${n(w)} ${n(y0)}`, stroke: P.feature, width: 3.2 });
    }
  }

  // A sweat drop for "so close": strongest at unsure, gone by sad.
  const drop = clamp(1 - Math.abs(m + 0.35) / 0.25) * (1 - s);
  if (drop > 0.02) {
    out.push({ d: `M17 -34Q23 -24 17 -23Q11 -24 17 -34Z`, fill: C.cyan, opacity: n(drop) });
    if (screen) out.push({ d: `M17 -34Q23 -24 17 -23Q11 -24 17 -34Z`, stroke: C.ink, width: 1.2, opacity: n(drop) });
  }

  return out;
}

/** The face as an SVG <g>, in face coordinates (place it with a transform). */
export function faceSVG(mood, surprise, screen = null) {
  return faceShapes(mood, surprise, screen).map((p) => p.fill
    ? `<path d="${p.d}" fill="${p.fill}"${p.opacity !== undefined ? ` opacity="${p.opacity}"` : ''}/>`
    : `<path d="${p.d}" fill="none" stroke="${p.stroke}" stroke-width="${p.width}" stroke-linecap="round" stroke-linejoin="round"${p.opacity !== undefined ? ` opacity="${p.opacity}"` : ''}/>`).join('');
}

/** Draws the face on a canvas already set to face coordinates. */
export function drawFace(ctx, mood, surprise, screen = null) {
  for (const p of faceShapes(mood, surprise, screen)) {
    const path = new Path2D(p.d);
    ctx.save();
    if (p.opacity !== undefined) ctx.globalAlpha *= p.opacity;
    if (p.fill) {
      ctx.fillStyle = p.fill;
      ctx.fill(path);
    } else {
      ctx.strokeStyle = p.stroke;
      ctx.lineWidth = p.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke(path);
    }
    ctx.restore();
  }
}

// ---- where each dial comes from ----

/**
 * Hold still and calibration: happier the closer the phone is to ready.
 * Not calibrated reads neutral; tilted past what the game accepts reads sad;
 * calibration that looks off reads very sad; flat and filling the bar climbs
 * from content to happy; ready is delighted.
 */
export function holdStillMood({ calibration = 'ok', tilt = 0, steadiness = 0, armed = false } = {}) {
  if (calibration === 'check') return -1;
  if (armed) return 1;
  if (calibration === 'calibrating') return 0;
  if (tilt > 30) return -0.66;
  if (tilt > 5) return lerp(0.1, -0.33, clamp((tilt - 5) / 25));
  return lerp(0.33, 0.66, clamp(steadiness / 8));
}

/**
 * A result, a terminal state: stars climb toward delighted, misses fall toward
 * sad, too high is surprise. `screen` is the colour the screen turns.
 */
export function resultFace(outcome) {
  const screen = TERMINAL_COLORS[outcome.kind] ?? null;
  switch (outcome.kind) {
    case 'cleanCatch': return { mood: [0.33, 0.33, 0.66, 1][outcome.stars] ?? 0.33, surprise: 0, screen };
    case 'underStarBar': return { mood: 0, surprise: 0, screen };
    case 'notQuite': return { mood: -0.33, surprise: 0, screen };
    case 'missedCatch': return { mood: -0.66, surprise: 0, screen };
    case 'tooHigh': return { mood: 0, surprise: 1, screen };
    default: return { mood: 0, surprise: 0, screen: null };
  }
}

/** In the air: surprise rises from release to the top of the arc and eases toward the catch. */
export function airSurprise(progress) {
  const p = clamp(progress);
  return 0.4 + 0.6 * Math.sin(Math.PI * p);
}
