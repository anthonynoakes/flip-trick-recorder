// Calibration for the web pages: where it stands, and a shake to start it
// again. Calibration here is what the sensor reader learns from the phone:
// gravity's sign (while it lies still, screen up) and the rotation axis order
// (from its motion). Both persist, so the player needs a way to see them and
// a way to reset them: a shake, anywhere the phone is listening.

const len = (v) => Math.hypot(v[0], v[1], v[2]);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/**
 * A shake: strong pushes back and forth. A peak is userAccel over `threshold`
 * g; a reversal is a peak pointing the opposite way to the one before. Enough
 * reversals inside `window` seconds is a shake. A flip doesn't make one: its
 * push and its catch point the same way, and free fall reads 1 g, under the
 * threshold. check-shared.mjs runs every fixture and recording through it.
 */
export class ShakeDetector {
  constructor({ threshold = 1.3, reversals = 3, window = 1.2, cooldown = 2 } = {}) {
    Object.assign(this, { threshold, reversals, window, cooldown });
    this.reset();
  }

  reset() {
    this.peaks = []; // { t, dir }
    this.lastShake = -Infinity;
  }

  /** One sample (the core's contract). True on the sample that completes a shake. */
  push(s) {
    const a = s.userAccel;
    const m = len(a);
    if (m < this.threshold) return false;
    const dir = a.map((x) => x / m);
    const last = this.peaks[this.peaks.length - 1];
    // Consecutive samples of one push count once.
    if (last && dot(last.dir, dir) > 0.5) {
      last.t = s.t;
      return false;
    }
    this.peaks.push({ t: s.t, dir });
    this.peaks = this.peaks.filter((p) => s.t - p.t <= this.window);
    let reversals = 0;
    for (let i = 1; i < this.peaks.length; i++) if (dot(this.peaks[i - 1].dir, this.peaks[i].dir) < -0.5) reversals += 1;
    if (reversals >= this.reversals && s.t - this.lastShake > this.cooldown) {
      this.lastShake = s.t;
      this.peaks = [];
      return true;
    }
    return false;
  }
}

/**
 * Watches for signs the calibration is off while the phone is in use. Lying
 * still and flat but reading face down for a few seconds suggests gravity's
 * sign is wrong (nobody holds still face down to play); the reader itself
 * flags an axis order that has stopped fitting the motion.
 */
export class CalibrationMonitor {
  constructor({ faceDownSeconds = 3 } = {}) {
    this.faceDownSeconds = faceDownSeconds;
    this.reset();
  }

  reset() {
    this.faceDown = 0;
    this.lastT = null;
  }

  push(s) {
    const dt = this.lastT === null ? 0 : Math.min(Math.max(s.t - this.lastT, 0), 0.05);
    this.lastT = s.t;
    const still = len(s.userAccel) < 0.05 && len(s.rotationRate) < 0.25;
    this.faceDown = still && s.gravity[2] >= 0.85 ? this.faceDown + dt : 0;
  }

  get signSuspect() {
    return this.faceDown >= this.faceDownSeconds;
  }
}

/**
 * Where calibration stands, for the player: 'calibrating' (gravity's sign not
 * known yet), 'check' (something looks off: shake to recalibrate) or 'ok'.
 * `detail` says what was learned, for the recorder's readout.
 */
export function calibrationState(reader, monitor = null) {
  const axes = `${reader.axes === 'ios' ? "Safari's axis order" : 'spec axis order'}${reader.axesSource === 'learned' ? '' : ' (guessed)'}`;
  if (!reader.calibrated) return { state: 'calibrating', detail: axes };
  if (reader.axesSuspect || monitor?.signSuspect) {
    return { state: 'check', detail: reader.axesSuspect ? 'the rotation axes no longer fit the motion' : 'it reads face down while lying still' };
  }
  return { state: 'ok', detail: axes };
}
