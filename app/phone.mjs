// The phone character and the pixel art, ported from apple/FlipTrick/Design
// (PhoneCharacter.swift, PixelIcons.swift) and the demo and replay stages
// (Screens/DemoView.swift, ReplayView.swift). A 60 x 120 x 11 box with a face
// on its screen, drawn by orthographic projection on a canvas. Its axes are
// the device axes, so measured attitude can drive it in the replay.
//
// Display world: X right, Y up, Z towards the viewer.
import { qmul, qaxis, qrot, LiveAttitude } from '../shared/flight.mjs';
import { drawFace, airSurprise, resultFace } from './faces.mjs';

export const C = {
  ground: '#1B1247', card: '#251B60', divider: '#3A2E86', text: '#FFF3D1', text2: '#B9B0F0',
  yellow: '#FFD23F', coral: '#FF5C7A', coralLight: '#FF8FA3', coralHighlight: '#FF9DB0', cyan: '#35E0D4', dim: '#43348F', ink: '#0E0828',
};
const rad = (d) => (d * Math.PI) / 180;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1];
const neg = (v) => v.map((x) => -x);
const scale = (v, k) => v.map((x) => x * k);
const plus = (...vs) => vs.reduce((a, b) => a.map((x, i) => x + b[i]));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const POSE = {
  /** Lying flat, screen up, top edge pointing away from the viewer. */
  flat: qaxis(X, -Math.PI / 2),
  /** Standing, screen to the viewer, turned a little to show its edge. */
  standing: qaxis(Y, rad(-22)),
  /** Looking down on a flat phone from in front and a little to the side. */
  lookDown: qmul(qaxis(X, rad(38)), qaxis(Y, rad(-28))),
  lookLevel: qaxis(X, rad(8)),
};

/**
 * The phone's pose from gravity alone (its tilt; turning about the vertical
 * doesn't matter for Hold still), in the display world. Flat, screen up gives
 * POSE.flat. Gravity is the reader's, in the device frame, pointing down.
 */
export function tiltPose(gravity) {
  return qmul(POSE.flat, LiveAttitude.fromGravity(gravity ?? [0, 0, -1]));
}
/** Degrees between the phone's screen and straight up. */
export function tiltFromFlat(gravity) {
  if (!gravity) return 0;
  const l = Math.hypot(...gravity) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, -gravity[2] / l))) * 180) / Math.PI;
}

const HALF = [30, 60, 5.5];
const FACES = [
  { n: Z, u: X, v: Y, hu: HALF[0], hv: HALF[1], kind: 'screen' },
  { n: neg(Z), u: neg(X), v: Y, hu: HALF[0], hv: HALF[1], kind: 'back' },
  { n: X, u: Z, v: Y, hu: HALF[2], hv: HALF[1], kind: 'edge', depth: HALF[0] },
  { n: neg(X), u: Z, v: Y, hu: HALF[2], hv: HALF[1], kind: 'edge', depth: HALF[0] },
  { n: Y, u: X, v: Z, hu: HALF[0], hv: HALF[2], kind: 'edge', depth: HALF[1] },
  { n: neg(Y), u: X, v: Z, hu: HALF[0], hv: HALF[2], kind: 'edge', depth: HALF[1] },
];
const LIGHT = (() => {
  const l = [-0.35, 0.55, 0.75];
  const k = Math.hypot(...l);
  return l.map((x) => x / k);
})();
const rgb = (r, g, b) => `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;

/**
 * Draws the phone centred at (cx, cy), in canvas pixels per model unit `s`.
 * `face` is either the progressive face, { mood, surprise, screen } (see
 * faces.mjs; screen is the result colour, or null for the ink screen), or the
 * name of one of the fixed moments: 'sleepy', 'oops', 'blank'.
 */
export function drawPhone(ctx, { cx, cy, s = 1, orientation = POSE.standing, camera = POSE.lookLevel, face = 'calm', ghost = false }) {
  const q = qmul(camera, orientation);
  const project = (v) => [cx + v[0] * s, cy - v[1] * s];
  for (const f of FACES) {
    const n = qrot(q, f.n);
    if (n[2] <= 1e-4) continue;
    const c = scale(f.n, f.kind === 'edge' ? f.depth : HALF[2]);
    const corners = [
      plus(c, scale(f.u, -f.hu), scale(f.v, -f.hv)),
      plus(c, scale(f.u, f.hu), scale(f.v, -f.hv)),
      plus(c, scale(f.u, f.hu), scale(f.v, f.hv)),
      plus(c, scale(f.u, -f.hu), scale(f.v, f.hv)),
    ].map((p) => project(qrot(q, p)));
    ctx.beginPath();
    corners.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (ghost) {
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.strokeStyle = C.cyan;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'miter';
      ctx.stroke();
      ctx.restore();
      continue;
    }
    const lit = 0.74 + 0.26 * Math.max(0, dot(n, LIGHT));
    const base = f.kind === 'edge' ? [0.86, 0.79, 0.62] : [1.0, 0.953, 0.82];
    ctx.fillStyle = rgb(base[0] * lit, base[1] * lit, base[2] * lit);
    ctx.fill();
    ctx.strokeStyle = C.ground;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (f.kind !== 'edge') {
      const pc = project(qrot(q, c));
      const pu = qrot(q, f.u);
      const pv = qrot(q, f.v);
      ctx.save();
      ctx.transform(pu[0] * s, -pu[1] * s, -pv[0] * s, pv[1] * s, pc[0], pc[1]);
      if (f.kind === 'screen') drawScreen(ctx, face);
      else drawBack(ctx);
      ctx.restore();
    }
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
const circle = (ctx, x, y, r) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
};

// Local face coordinates: x right, y down, centred, 60 x 120.
function drawBack(ctx) {
  roundRect(ctx, -22, -52, 18, 18, 5);
  ctx.fillStyle = rgb(0.86, 0.79, 0.62);
  ctx.fill();
  ctx.strokeStyle = C.ground;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  circle(ctx, -13, -43, 4);
  ctx.fillStyle = C.ink;
  ctx.fill();
}

function drawScreen(ctx, face) {
  roundRect(ctx, -25, -55, 50, 110, 7);
  if (face && typeof face === 'object') {
    // The progressive face. A result colours the screen and draws the face in
    // ink; a thin ink edge keeps a light screen apart from the cream body.
    ctx.fillStyle = face.screen ?? C.ink;
    ctx.fill();
    if (face.screen) {
      ctx.strokeStyle = C.ink;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    drawFace(ctx, face.mood ?? 0, face.surprise ?? 0, face.screen ?? null);
    return;
  }
  ctx.fillStyle = C.ink;
  ctx.fill();
  ctx.fillStyle = C.text;
  ctx.strokeStyle = C.text;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const arc = (cx, cy, r, a0, a1) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, rad(a0), rad(a1));
    ctx.stroke();
  };
  switch (face) {
    case 'calm':
      for (const x of [-10, 10]) {
        roundRect(ctx, x - 3, -19, 6, 9, 2);
        ctx.fill();
      }
      arc(0, 2, 7, 30, 150);
      break;
    case 'wow':
      for (const x of [-11, 11]) {
        circle(ctx, x, -14, 7);
        ctx.fillStyle = C.text;
        ctx.fill();
        circle(ctx, x, -14, 2.5);
        ctx.fillStyle = C.ink;
        ctx.fill();
      }
      ctx.fillStyle = C.text;
      ctx.beginPath();
      ctx.ellipse(0, 10.5, 5, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'happy':
      for (const x of [-11, 11]) arc(x, -11, 5.5, 200, 340);
      ctx.beginPath();
      ctx.moveTo(-11, 3);
      ctx.arc(0, 3, 11, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
      break;
    case 'almost':
      for (const x of [-10, 10]) {
        circle(ctx, x, -14, 3.5);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.moveTo(-8, 8);
      ctx.lineTo(8, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(17, -33);
      ctx.quadraticCurveTo(23, -24, 17, -23);
      ctx.quadraticCurveTo(11, -24, 17, -33);
      ctx.fillStyle = C.cyan;
      ctx.fill();
      break;
    case 'oops':
      ctx.beginPath();
      ctx.moveTo(-15, -19); ctx.lineTo(-7, -14); ctx.lineTo(-15, -9);
      ctx.moveTo(15, -19); ctx.lineTo(7, -14); ctx.lineTo(15, -9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, 9);
      ctx.quadraticCurveTo(-4, 5, 0, 9);
      ctx.quadraticCurveTo(4, 13, 8, 9);
      ctx.stroke();
      break;
    case 'sleepy':
      for (const x of [-10, 10]) arc(x, -16, 5, 30, 150);
      circle(ctx, 0, 9, 3);
      ctx.fill();
      break;
    default:
      break;
  }
}

/** The pixel cushion the phone rests on or is flipped over. */
export function drawCushion(ctx, centerX, top, width = 220) {
  const x = centerX - width / 2;
  ctx.fillStyle = C.coral;
  ctx.fillRect(x, top, width, 30);
  ctx.fillStyle = C.coralHighlight;
  ctx.fillRect(x + 8, top + 5, width - 16, 5);
  ctx.fillStyle = C.coral;
  ctx.fillRect(x - 6, top + 8, 6, 16);
  ctx.fillRect(x + width, top + 8, 6, 16);
}

const READING = '"Space Mono", ui-monospace, "SF Mono", Menlo, monospace';
export function label(ctx, text, x, y, { color = C.text2, align = 'left', baseline = 'alphabetic', size = 12, bold = true } = {}) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700 ' : ''}${size}px ${READING}`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.fillText(text, x, y);
}

/** The dashed coral line a flip should stay under, with its label. */
export function drawHeightLine(ctx, y, width, text) {
  ctx.save();
  ctx.strokeStyle = C.coral;
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 8]);
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(width, y);
  ctx.stroke();
  ctx.restore();
  label(ctx, text, 0, y - 6, { color: C.coralLight });
}

// ---- the flip stage, shared by the demo and the replay ----

export const STAGE_HEIGHT = 290;
export function stageGeometry(w, h) {
  const lineY = 34;
  const restY = h - 82;
  return {
    w, h, lineY, restY, cushionTop: h - 40,
    /** Rise at the hang-time cap; rise goes with hang time squared. */
    capRise: restY - lineY - 30,
    phoneY(hangTime, cap, progress) {
      return restY - this.capRise * (hangTime / cap) ** 2 * arcShare(progress);
    },
  };
}
export const arcShare = (s) => 4 * s * (1 - s);
export function drawScenery(ctx, g, heightLineText) {
  drawHeightLine(ctx, g.lineY, g.w, heightLineText);
  drawCushion(ctx, g.w / 2, g.cushionTop);
}

const AXIS_VEC = { flat: Z, endOverEnd: X, longAxis: Y };
/** The recipe's pose at progress s through the flight (0 release, 1 catch). */
export function recipePose(trick, s, turnSign = 1) {
  if (!trick.rotation) return POSE.flat;
  return qmul(POSE.flat, qaxis(AXIS_VEC[trick.rotation.axis], turnSign * rad(trick.rotation.degrees) * s));
}

export const DEMO = { rest: 0.9, caught: 1.1, slowMotion: 2.5 };
export const demoLoopLength = (trick) => DEMO.rest + trick.demoHangTimeSeconds * DEMO.slowMotion + DEMO.caught;
/** A pose of the demo at a time in its loop; null time gives the still pose for reduced motion. */
export function demoPose(trick, time) {
  if (time === null) return { stage: 'air', progress: 0.5, orientation: recipePose(trick, 0.5), face: FLIGHT_FACE.air(0.5) };
  const air = trick.demoHangTimeSeconds * DEMO.slowMotion;
  const t = time % demoLoopLength(trick);
  if (t < DEMO.rest) return { stage: 'rest', progress: 0, orientation: POSE.flat, face: FLIGHT_FACE.ready };
  if (t < DEMO.rest + air) {
    const s = (t - DEMO.rest) / air;
    return { stage: 'air', progress: s, orientation: recipePose(trick, s), face: FLIGHT_FACE.air(s) };
  }
  return { stage: 'caught', progress: 1, orientation: recipePose(trick, 1), face: resultFace({ kind: 'cleanCatch', stars: 3 }) };
}

/** The faces of a flip before its result: ready on Hold still, then surprise through the air. */
export const FLIGHT_FACE = {
  ready: { mood: 1, surprise: 0, screen: null },
  air: (progress) => ({ mood: 0, surprise: airSurprise(progress), screen: null }),
};

/** Measured orientation t seconds after release, blended between frames. */
export function frameOrientation(frames, t) {
  if (!frames.length) return [1, 0, 0, 0];
  if (t <= frames[0].t) return frames[0].q;
  for (let i = 1; i < frames.length; i++) {
    if (frames[i].t >= t) {
      const a = frames[i - 1];
      const b = frames[i];
      const k = (t - a.t) / Math.max(b.t - a.t, 1e-6);
      const sign = dot4(a.q, b.q) < 0 ? -1 : 1;
      const q = a.q.map((x, j) => x * (1 - k) + sign * b.q[j] * k);
      const l = Math.hypot(...q);
      return q.map((x) => x / l);
    }
  }
  return frames[frames.length - 1].q;
}
const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];

// ---- pixel icons, as SVG ----

export const PIXELS = {
  heart: ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'],
  star: ['....#....', '....#....', '...###...', '#########', '.#######.', '..#####..', '..##.##..', '.##...##.', '.#.....#.'],
  check: ['......#', '.....##', '#...##.', '##.##..', '.###...', '..#....'],
  close: ['#.....#', '.#...#.', '..#.#..', '...#...', '..#.#..', '.#...#.', '#.....#'],
  miss: ['##...##', '###.###', '.#####.', '..###..', '.#####.', '###.###', '##...##'],
  back: ['...##', '..##.', '.##..', '##...', '.##..', '..##.', '...##'],
  sliders: ['.#......', '########', '.#......', '........', '.....#..', '########', '.....#..', '........', '..#.....'],
  pause: ['##.##', '##.##', '##.##', '##.##', '##.##'],
  play: ['#....', '###..', '#####', '###..', '#....'],
  tipSofa: ['.######.', '.#....#.', '##....##', '########', '########', '#......#', '#......#', '........'],
  tipCase: ['.######.', '##....##', '#......#', '#......#', '#......#', '#......#', '##....##', '.######.'],
  lock: ['..###..', '.#...#.', '.#...#.', '#######', '###.###', '###.###', '#######'],
  chevronRight: ['##...', '.##..', '..##.', '...##', '..##.', '.##..', '##...'],
  tipClear: ['..####..', '.#....#.', '#......#', '#..##..#', '#..##..#', '#......#', '.#....#.', '..####..'],
};

/** An inline SVG pixel icon, crisp-edged, hidden from screen readers. */
export function pixelIcon(rows, color, w, h) {
  const cols = Math.max(...rows.map((r) => r.length));
  let rects = '';
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '#') rects += `<rect x="${x}" y="${y}" width="1.02" height="1.02"/>`;
  }));
  return `<svg class="px" width="${w}" height="${h}" viewBox="0 0 ${cols} ${rows.length}" fill="${color}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
