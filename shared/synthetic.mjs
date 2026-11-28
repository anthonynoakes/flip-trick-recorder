// Synthetic flips, a JavaScript copy of synth() and variant() in
// fixtures/synthetic/mirror.py (which also feeds SyntheticFlight.swift). The
// web test build uses them to play a flip through the real detector and scorer
// without moving the phone. check-shared.mjs checks that, at 100 Hz, they
// reproduce the fixture CSVs.
import { G, add, mul, cross, length, unit, qrot, qconj, qinteg, Q_IDENTITY } from './flight.mjs';

const AXES = { flat: 'z', endOverEnd: 'x', longAxis: 'y' };
const UNIT = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
const INERTIA = [14.7 ** 2 + 0.8 ** 2, 7.1 ** 2 + 0.8 ** 2, 7.1 ** 2 + 14.7 ** 2];
const M64 = (1n << 64n) - 1n;

class Rng {
  constructor(seed) {
    this.st = BigInt(seed);
  }
  next() {
    this.st ^= (this.st << 13n) & M64;
    this.st ^= this.st >> 7n;
    this.st ^= (this.st << 17n) & M64;
    return this.st;
  }
  sym(a) {
    return ((Number(this.next() % 1000000n) / 1000000) * 2 - 1) * a;
  }
}

/** A box spinning with no torque, which tumbles about its middle axis. */
function freeRotation(w, dt) {
  const I = INERTIA;
  const h = dt / 20;
  for (let i = 0; i < 20; i++) {
    const dw = [((I[1] - I[2]) / I[0]) * w[1] * w[2], ((I[2] - I[0]) / I[1]) * w[2] * w[0], ((I[0] - I[1]) / I[2]) * w[0] * w[1]];
    w = add(w, mul(dw, h));
  }
  return w;
}

/**
 * One flip, from rest through the push, the flight and the catch to rest.
 * Returns samples in the core's contract plus the true attitude `attitude`.
 */
export function synth({
  hang = 0.25, axis = null, deg = 0, wobble = 2, side = 0.03, pulse = 0.12, lift = 1,
  rest = 1.3, push = 0.12, settle = 0.8, rate = 100, off = 0.02, ng = 0.004, nr = 0.008, torqueFree = false, gyroRange = 2000,
  spinStart = 0, catchSpin = 0.25,
} = {}) {
  const rng = new Rng(7);
  const dt = 1 / rate;
  let t = 0;
  let q = Q_IDENTITY;
  const out = [];
  const noise = (a) => [rng.sym(a), rng.sym(a), rng.sym(a)];
  const emit = (aw, om) => {
    const to = qconj(q);
    const grav = qrot(to, [0, 0, -1]);
    let ad = qrot(to, aw);
    const w = length(om);
    if (w > 0.01) {
      const p = unit(cross(unit(om), unit([0.6, 0.8, 0])));
      const d = length(p) > 0.5 ? p : unit(cross(unit(om), [0, 0, 1]));
      ad = add(ad, mul(d, (w * w * off) / G));
    }
    let meas = add(om, noise(nr));
    const c = (gyroRange * Math.PI) / 180;
    meas = meas.map((x) => Math.min(Math.max(x, -c), c));
    out.push({ t, gravity: grav, userAccel: add(mul(ad, -1), noise(ng)), rotationRate: meas, attitude: q });
    q = qinteg(q, om, dt);
    t += dt;
  };
  let fo = [0, 0, 0];
  if (axis) fo = add(fo, mul(UNIT[axis], (deg * Math.PI) / 180 / hang));
  const wa = axis === 'x' ? 'y' : 'x';
  fo = add(fo, mul(UNIT[wa], (wobble * Math.PI) / 180 / hang));
  for (let i = 0; i < Math.trunc(rest * rate); i++) emit([0, 0, 0], [0, 0, 0]);
  const vup = (lift * G * hang) / 2;
  const steps = Math.max(1, Math.trunc(push * rate));
  const aup = vup / push / G;
  const aside = side / push / G;
  // spinStart > 0 holds the spin back until late in the push, a wrist flick at the end.
  const spinFrom = Math.floor(spinStart * steps);
  for (let i = 0; i < steps; i++) emit([aside, 0, aup], mul(fo, i < spinFrom ? 0 : (i + 1 - spinFrom) / (steps - spinFrom)));
  let om = fo;
  for (let i = 0; i < Math.round(hang * rate); i++) {
    emit([0, 0, -1], om);
    if (torqueFree) om = freeRotation(om, dt);
  }
  const fall = (G * hang) / 2 + ((1 - lift) * G * hang) / 2;
  const ps = Math.max(1, Math.round(pulse * rate));
  const peak = (Math.PI * fall) / (2 * pulse) / G;
  for (let i = 0; i < ps; i++) {
    const ph = (i + 0.5) / ps;
    emit([0, 0, peak * Math.sin(Math.PI * ph)], mul(om, Math.max(0, 1 - ph / catchSpin)));
  }
  for (let i = 0; i < Math.trunc(settle * rate); i++) emit([0, 0, 0], [0, 0, 0]);
  return out;
}

export const VARIANTS = ['clean', 'rough', 'short', 'wobble', 'drift', 'tooHigh', 'hardCatch', 'drop'];
export const VARIANT_LABELS = {
  clean: 'Clean', rough: 'Rough', short: 'Short', wobble: 'Wobble', drift: 'Drift', tooHigh: 'Too high', hardCatch: 'Hard catch', drop: 'Drop',
};

/**
 * Settings for the test build's simulate buttons: the spin starts at the very
 * end of the push, a wrist flick. With mirror.py's defaults the phone also turns
 * through the push, which the detector doesn't count, so a clean Full Flip
 * lands on its edge; and a long spin-up reads as drift at Double Spin speeds.
 */
export const PANEL = { spinStart: 0.9, catchSpin: 0.25 };

/** Variants that change something for this trick. */
export function variantsFor(trick) {
  return VARIANTS.filter((v) => v !== 'short' || trick.rotation || trick.hangTime);
}

/** The flip settings for a trick and a variant, as mirror.variant() makes them. */
export function variant(v, trick) {
  const w = trick.hangTime;
  const f = { hang: w ? w.target : trick.demoHangTimeSeconds };
  const r = trick.rotation;
  if (r) {
    f.axis = AXES[r.axis];
    f.deg = r.degrees;
  }
  if (v === 'rough') {
    if (r) f.deg = r.degrees - 18;
    else if (w) f.hang = w.target - (w.target - w.min) * 0.5;
    f.wobble = 6;
  } else if (v === 'short') {
    if (r) f.deg = r.degrees - 35;
    else if (w) f.hang = Math.max(0.12, w.min - 0.05);
  } else if (v === 'wobble') f.wobble = 45;
  else if (v === 'drift') f.side = 1.3;
  else if (v === 'tooHigh') {
    f.hang = 0.62;
    f.pulse = 0.18;
  } else if (v === 'hardCatch') f.pulse = 0.01;
  else if (v === 'drop') {
    f.lift = 0;
    f.hang = 0.45;
  }
  return f;
}

