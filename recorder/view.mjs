// Low-fidelity drawings for the web recorder's debug view: the phone as a
// box, seen from the front and a little above, in the launch frame (lying
// flat, top edge away from you). Cyan is the screen, coral the back, yellow
// the top edge. Positions are metres; one canvas shows the live phone, the
// other replays a flip the way the app measured it.
import { qrot, flightInWorld, peakHeight, G, LIMITS } from '../shared/flight.mjs';

const PHONE = [0.0715, 0.147, 0.012]; // width, length, thickness (thickness doubled to show)
const COLORS = {
  grid: 'rgba(185, 176, 240, 0.18)',
  text: '#B9B0F0',
  bright: '#FFF3D1',
  screen: '#35E0D4',
  back: '#FF5C7A',
  top: '#FFD23F',
  side: '#43348F',
  edge: '#1B1247',
  shadow: 'rgba(0, 0, 0, 0.35)',
  path: '#FFF3D1',
  warn: '#FF8FA3',
};
const YAW = (-28 * Math.PI) / 180;
const PITCH = (28 * Math.PI) / 180;
const RIGHT = [Math.cos(YAW), Math.sin(YAW), 0];
const FORWARD = [-Math.sin(YAW), Math.cos(YAW), 0];
const UP = [FORWARD[0] * Math.sin(PITCH), FORWARD[1] * Math.sin(PITCH), Math.cos(PITCH)];
const VIEW = [FORWARD[0] * Math.cos(PITCH), FORWARD[1] * Math.cos(PITCH), -Math.sin(PITCH)];
const d3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

const corners = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push([(x * PHONE[0]) / 2, (y * PHONE[1]) / 2, (z * PHONE[2]) / 2]);
const idx = (x, y, z) => ((x > 0) << 2) | ((y > 0) << 1) | (z > 0);
const FACES = [
  { n: [0, 0, 1], c: [idx(-1, -1, 1), idx(1, -1, 1), idx(1, 1, 1), idx(-1, 1, 1)], fill: COLORS.screen },
  { n: [0, 0, -1], c: [idx(-1, -1, -1), idx(-1, 1, -1), idx(1, 1, -1), idx(1, -1, -1)], fill: COLORS.back },
  { n: [0, 1, 0], c: [idx(-1, 1, -1), idx(-1, 1, 1), idx(1, 1, 1), idx(1, 1, -1)], fill: COLORS.top },
  { n: [0, -1, 0], c: [idx(-1, -1, -1), idx(1, -1, -1), idx(1, -1, 1), idx(-1, -1, 1)], fill: COLORS.side },
  { n: [1, 0, 0], c: [idx(1, -1, -1), idx(1, 1, -1), idx(1, 1, 1), idx(1, -1, 1)], fill: COLORS.side },
  { n: [-1, 0, 0], c: [idx(-1, -1, -1), idx(-1, -1, 1), idx(-1, 1, 1), idx(-1, 1, -1)], fill: COLORS.side },
];

export class PhoneCanvas {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.scale = 300;
    this.origin = [0, 0];
  }

  /** Matches the backing store to the CSS size; returns the CSS size. */
  fit() {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const w = this.canvas.clientWidth || 360;
    const h = this.canvas.clientHeight || 220;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.clearRect(0, 0, w, h);
    this.w = w;
    this.h = h;
    return [w, h];
  }

  /** Chooses scale and origin so these launch-frame points, plus a phone around each, fit. */
  frame(points, maxScale = 420, pad = 26) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const r = PHONE[1] / 2 + 0.01;
    for (const p of points) {
      const sx = d3(p, RIGHT), sy = d3(p, UP);
      x0 = Math.min(x0, sx - r); x1 = Math.max(x1, sx + r);
      y0 = Math.min(y0, sy - r); y1 = Math.max(y1, sy + r);
    }
    const s = Math.min(maxScale, (this.w - 2 * pad) / (x1 - x0), (this.h - 2 * pad) / (y1 - y0));
    this.scale = s;
    this.origin = [this.w / 2 - ((x0 + x1) / 2) * s, this.h / 2 + ((y0 + y1) / 2) * s];
  }

  project(p) {
    return [this.origin[0] + d3(p, RIGHT) * this.scale, this.origin[1] - d3(p, UP) * this.scale];
  }

  /** A square of bed around the launch spot, 10 cm lines. */
  ground(z = 0, half = 0.2) {
    const { ctx } = this;
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    for (let i = -half; i <= half + 1e-9; i += 0.1) {
      this.line([i, -half, z], [i, half, z]);
      this.line([-half, i, z], [half, i, z]);
    }
  }

  line(a, b) {
    const pa = this.project(a), pb = this.project(b);
    this.ctx.beginPath();
    this.ctx.moveTo(pa[0], pa[1]);
    this.ctx.lineTo(pb[0], pb[1]);
    this.ctx.stroke();
  }

  shadow(p, z = 0) {
    const c = this.project([p[0], p[1], z]);
    const { ctx } = this;
    ctx.fillStyle = COLORS.shadow;
    ctx.beginPath();
    ctx.ellipse(c[0], c[1], PHONE[1] * 0.42 * this.scale, PHONE[1] * 0.42 * this.scale * Math.sin(PITCH), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The phone at launch-frame position p with attitude q (device to launch frame). */
  phone(q, p, { alpha = 1, ghost = false } = {}) {
    const { ctx } = this;
    const pts = corners.map((c) => this.project(qrot(q, c).map((v, i) => v + p[i])));
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineJoin = 'round';
    for (const f of FACES) {
      if (d3(qrot(q, f.n), VIEW) >= 0) continue; // faces away
      ctx.beginPath();
      f.c.forEach((k, i) => (i ? ctx.lineTo(...pts[k]) : ctx.moveTo(...pts[k])));
      ctx.closePath();
      if (ghost) {
        ctx.strokeStyle = f.fill;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        ctx.fillStyle = f.fill;
        ctx.fill();
        ctx.strokeStyle = COLORS.edge;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  text(str, x, y, { color = COLORS.text, align = 'left', size = 12, bold = false } = {}) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.font = `${bold ? '700 ' : ''}${size}px "Space Mono", ui-monospace, Menlo, monospace`;
    ctx.textAlign = align;
    ctx.fillText(str, x, y);
  }

  /**
   * A height ruler beside the launch spot, at the same depth as the flight so
   * heights read true against it: 10 cm ticks, and where 0.5 s of hang time peaks.
   */
  ruler(top) {
    const { ctx } = this;
    const at = (side, h) => [RIGHT[0] * side, RIGHT[1] * side, h];
    const x = -0.17;
    ctx.strokeStyle = COLORS.grid;
    ctx.lineWidth = 1;
    this.line(at(x, 0), at(x, top));
    for (let h = 0.1; h <= top + 1e-9; h += 0.1) {
      this.line(at(x - 0.01, h), at(x + 0.01, h));
      const p = this.project(at(x, h));
      this.text(`${Math.round(h * 100)}`, p[0] - 8, p[1] + 4, { align: 'right', size: 10 });
    }
    const cap = (G * LIMITS.hangTimeCapSeconds ** 2) / 8;
    if (cap <= top + 0.05) {
      ctx.save();
      ctx.strokeStyle = COLORS.warn;
      ctx.setLineDash([4, 4]);
      this.line(at(x - 0.02, cap), at(0.12, cap));
      ctx.restore();
      const p = this.project(at(0.12, cap));
      this.text('too high', p[0] + 4, p[1] + 4, { color: COLORS.warn, size: 10 });
    }
  }
}

/** The live phone: flat on the bed until it leaves, then where the app thinks it is. */
export function drawLive(view, { q, position, label }) {
  view.fit();
  view.frame([[0, 0, -0.03], [0, 0, 0.32], [0.14, 0.14, 0], [-0.14, -0.14, 0], [-0.2, 0, 0]], 300);
  view.ground();
  view.ruler(0.3);
  const p = position ?? [0, 0, 0];
  view.shadow(p);
  view.phone(q, p);
  if (label) view.text(label, 12, 20, { color: COLORS.bright, bold: true });
}

/**
 * A replay of one flip: its arc through the air, a few faint copies of the
 * phone along it, and the phone itself at tau seconds after release. Up is
 * up; the phone is drawn relative to the pose set as flat.
 */
export function drawFlight(view, result, tau, reference) {
  const hang = result.flight.hang;
  const world = flightInWorld(result.flight, reference);
  const arc = [];
  for (let i = 0; i <= 40; i++) arc.push(world.position((hang * i) / 40));
  const top = Math.max(0.2, Math.ceil((peakHeight(result.flight) + 0.05) * 10) / 10);
  view.fit();
  view.frame([...arc, [0, 0, top], [-0.2, 0, 0], [0.16, 0.12, 0], [-0.12, -0.16, 0]]);
  const low = Math.min(0, arc[arc.length - 1][2]);
  view.ground(0);
  if (low < -0.02) view.ground(low, 0.12);
  view.ruler(top);

  const { ctx } = view;
  ctx.save();
  ctx.strokeStyle = COLORS.path;
  ctx.globalAlpha = 0.6;
  ctx.setLineDash([3, 5]);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  arc.forEach((p, i) => (i ? ctx.lineTo(...view.project(p)) : ctx.moveTo(...view.project(p))));
  ctx.stroke();
  ctx.restore();

  const t = Math.min(Math.max(tau, 0), hang);
  const here = world.position(t);
  view.shadow(here, low);
  const n = Math.min(8, Math.max(3, Math.round(hang / 0.07)));
  for (let i = 0; i <= n; i++) {
    const s = (hang * i) / n;
    if (Math.abs(s - t) < hang / (2 * n)) continue;
    view.phone(world.attitude(s), world.position(s), { ghost: true, alpha: 0.45 });
  }
  view.phone(world.attitude(t), here);
  view.text(`${t.toFixed(2)} s`, view.w - 12, 20, { align: 'right', color: COLORS.bright, bold: true });
}
