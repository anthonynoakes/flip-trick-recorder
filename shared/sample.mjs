// The web sensor reader: turns DeviceMotionEvent readings into the core's
// sample contract, the same units and signs Core Motion uses:
//   t in seconds; gravity and userAccel in g; rotationRate in rad/s on the
//   device axes (x across the screen, y up the long side, z out of the screen).
// Core Motion reports gravity pointing down, (0, 0, -1) with the phone flat and
// screen up, and userAccel with the opposite sign to the phone's own
// acceleration, so in free fall userAccel = -gravity.
//
// Rotation axes: the spec gives rotationRate as beta about x, gamma about y and
// alpha about z, but Safari on iPhone gives alpha about x, beta about y and
// gamma about z (measured on recordings from 2026-11-28: a flat spin read as a
// flip). The reader starts from a guess by browser and then learns the order
// from the phone's own motion: gravity is fixed in the world, so in the phone's
// frame it turns as dg/dt = -w x g, and only the right order predicts that.

export const G = 9.80665;
const DEG = Math.PI / 180;

const vec = (o) => (o && Number.isFinite(o.x) && Number.isFinite(o.y) && Number.isFinite(o.z) ? [o.x, o.y, o.z] : null);
const scale = (v, k) => v.map((x) => x * k);
const sub = (a, b) => a.map((x, i) => x - b[i]);
const len = (v) => Math.hypot(...v);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Device-axis rates (x, y, z) from a rotationRate, for each order browsers use. */
export const AXIS_ORDERS = {
  spec: (rr) => [rr.beta ?? 0, rr.gamma ?? 0, rr.alpha ?? 0],
  ios: (rr) => [rr.alpha ?? 0, rr.beta ?? 0, rr.gamma ?? 0],
};
/** The order to assume before any motion has been seen. */
export function guessAxisOrder(nav = globalThis.navigator) {
  const ua = nav?.userAgent ?? '';
  const iOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && (nav?.maxTouchPoints ?? 0) > 1);
  return iOS ? 'ios' : 'spec';
}

export class WebSampleReader {
  constructor() {
    /** -1 when the browser follows the spec (flat, screen up reads z = +9.8); +1 when it reports the opposite. */
    this.sign = null;
    /** +1 unless the spin check finds the browser's rotation runs the other way. */
    this.rotationSign = 1;
    this.gravityLP = null;
    this.restZ = [];
    this.lastT = null;
    /** Which rotationRate field is which device axis: 'spec' or 'ios'. */
    this.axes = guessAxisOrder();
    /** 'guess' until the motion has shown which order is right, then 'learned'. */
    this.axesSource = 'guess';
    this.axisError = { spec: 0, ios: 0 };
    /** The same errors, fading, so a learned order that stops fitting shows up. */
    this.recentAxisError = { spec: 0, ios: 0 };
    this.axisSamples = 0;
    /** True when the order in use has stopped fitting the motion: time to recalibrate. */
    this.axesSuspect = false;
    this.prev = null;
  }

  get calibrated() {
    return this.sign !== null;
  }

  /** Forgets the sign, to learn it again. */
  reset() {
    this.sign = null;
    this.restZ = [];
    this.gravityLP = null;
  }

  /** Forgets everything learned (gravity's sign and the axis order), as a shake to recalibrate does. */
  resetAll() {
    this.reset();
    this.axes = guessAxisOrder();
    this.axesSource = 'guess';
    this.axisError = { spec: 0, ios: 0 };
    this.recentAxisError = { spec: 0, ios: 0 };
    this.axisSamples = 0;
    this.axesSuspect = false;
    this.prev = null;
  }

  /**
   * Learns the sign of gravity while the phone lies still, screen up: the one
   * moment its true direction is known. Call with each raw event until calibrated.
   * The defaults suit a phone left on a table; the Set flat button loosens them
   * for a phone held in a palm (flatShare 0.7 is within about 45° of level).
   */
  calibrate(e, { flatShare = 0.95, maxRate = 5, tolerance = 0.4 } = {}) {
    const ig = vec(e.accelerationIncludingGravity);
    const rr = e.rotationRate;
    if (!ig) return false;
    const still = Math.abs(len(ig) - G) < tolerance && (!rr || Math.hypot(rr.alpha ?? 0, rr.beta ?? 0, rr.gamma ?? 0) < maxRate);
    const flat = Math.abs(ig[2]) > flatShare * G;
    if (!still || !flat) {
      this.restZ = [];
      return false;
    }
    this.restZ.push(ig[2]);
    if (this.restZ.length >= 30) {
      const mean = this.restZ.reduce((a, b) => a + b, 0) / this.restZ.length;
      this.sign = mean > 0 ? -1 : 1;
      return true;
    }
    return false;
  }

  /**
   * One DeviceMotionEvent (or a plain object with the same fields) to one sample.
   * Before calibration it assumes the spec's sign.
   */
  convert(e) {
    const s = this.sign ?? -1;
    const ig = vec(e.accelerationIncludingGravity) ?? [0, 0, 0];
    const acc = vec(e.acceleration);
    const rr = e.rotationRate ?? {};
    const raw = scale(ig, s / G); // what Core Motion's raw accelerometer would read, in g
    let userAccel;
    let gravity;
    if (acc) {
      userAccel = scale(acc, s / G);
      gravity = sub(raw, userAccel);
    } else {
      // No acceleration without gravity: follow gravity with a slow filter.
      this.gravityLP = this.gravityLP ? this.gravityLP.map((g, i) => g + 0.1 * (raw[i] - g)) : raw.slice();
      gravity = this.gravityLP;
      userAccel = sub(raw, gravity);
    }
    const t = (e.timeStamp ?? 0) / 1000;
    if (acc) this.learnAxes(t, gravity, userAccel, rr);
    const k = this.rotationSign * DEG;
    const rotationRate = AXIS_ORDERS[this.axes](rr).map((x) => x * k);
    this.lastT = t;
    return {
      t,
      gravity,
      userAccel,
      rotationRate,
      attitude: [1, 0, 0, 0],
      extra: [
        ...(vec(e.accelerationIncludingGravity) ?? [null, null, null]),
        ...(acc ?? [null, null, null]),
        rr.alpha ?? null,
        rr.beta ?? null,
        rr.gamma ?? null,
        e.interval ?? null,
      ],
    };
  }
}

/**
 * Learns the rotation axis order from how gravity turns between readings.
 * Uses only readings where the phone feels its weight and is turning, and
 * settles on an order once one predicts the turning at least three times
 * better than the other over 40 such readings.
 */
WebSampleReader.prototype.learnAxes = function learnAxes(t, gravity, userAccel, rr) {
  const prev = this.prev;
  this.prev = { t, gravity, rr };
  if (!prev) return;
  const dt = t - prev.t;
  if (!(dt > 0.005 && dt < 0.05)) return;
  const felt = len(gravity.map((g, i) => g + userAccel[i]));
  const dg = sub(gravity, prev.gravity).map((x) => x / dt);
  if (felt < 0.5 || len(dg) < 0.2) return;
  for (const order of ['spec', 'ios']) {
    const w = AXIS_ORDERS[order](prev.rr).map((x) => x * DEG);
    const predicted = scale(cross(w, prev.gravity), -1);
    const e = len(sub(predicted, dg)) ** 2;
    this.axisError[order] += e;
    this.recentAxisError[order] = this.recentAxisError[order] * 0.97 + e;
  }
  this.axisSamples += 1;
  if (this.axesSource !== 'learned') {
    if (this.axisSamples >= 40) {
      const { spec, ios } = this.axisError;
      if (Math.min(spec, ios) * 3 < Math.max(spec, ios)) {
        this.axes = ios < spec ? 'ios' : 'spec';
        this.axesSource = 'learned';
      }
    }
    return;
  }
  // Keep watching: if the other order now fits far better, the calibration is off.
  const other = this.axes === 'ios' ? 'spec' : 'ios';
  this.axesSuspect = this.recentAxisError[other] * 3 < this.recentAxisError[this.axes];
};

/** Total acceleration in g from a converted sample: near 0 in free fall. */
export const totalG = (s) => len(s.gravity.map((g, i) => g + s.userAccel[i]));
