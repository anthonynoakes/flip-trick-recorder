// What the app measured, for the web recorder's debug view: a JavaScript copy
// of the measuring half of the core's FlipDetector (core/Sources/FlipTrickCore/
// FlipDetector.swift, mirrored in Python by fixtures/synthetic/mirror.py).
// It finds one flip in a stream of samples and reports its hang time, turn,
// drift, catch height and catch, plus the path and attitude through the air so
// the page can draw them. It does not score. web/tools/check-shared.mjs holds
// it to the fixtures; if the detector changes, change this with it.
//
// Samples use the core's contract (see sample.mjs). Positions are in metres in
// the launch frame: the phone's own axes at the moment the push started, with
// "up" measured from gravity while it lay still.

export const G = 9.80665;

/** The web sensing profile and limits from data/game-data.json. check-shared.mjs keeps them in step. */
export const WEB_SENSING = {
  sampleRateHz: 60,
  steadyMaxUserAccelG: 0.05,
  steadyMaxRotationRate: 0.25,
  flatMinGravity: 0.85,
  steadyFillSeconds: 1.0,
  launchWindowSeconds: 0.8,
  freeFallThresholdG: 0.3,
  spinLeakRadiusMeters: 0.03,
  freeFallConfirmSeconds: 0.05,
  contactThresholdG: 0.7,
  contactConfirmSamples: 2,
  softCatchMaxPeakG: 5.0,
  impactWindowSeconds: 0.15,
  settleMaxRotationRate: 0.8,
  settleMaxUserAccelG: 0.2,
  settleHoldSeconds: 0.25,
  settleTimeoutSeconds: 2.0,
  orientationMinGravity: 0.6,
};
export const LIMITS = { hangTimeCapSeconds: 0.5, minHangTimeSeconds: 0.1, maxFlightSeconds: 1.2, dropBelowMeters: 0.15 };

// ---- vectors and quaternions ([w, x, y, z]; rot maps device to the frame q is in) ----
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const unit = (a) => {
  const l = length(a);
  return l > 1e-12 ? mul(a, 1 / l) : [0, 0, 0];
};
export const Q_IDENTITY = [1, 0, 0, 0];
export const qmul = (a, b) => [
  a[0] * b[0] - a[1] * b[1] - a[2] * b[2] - a[3] * b[3],
  a[0] * b[1] + a[1] * b[0] + a[2] * b[3] - a[3] * b[2],
  a[0] * b[2] - a[1] * b[3] + a[2] * b[0] + a[3] * b[1],
  a[0] * b[3] + a[1] * b[2] - a[2] * b[1] + a[3] * b[0],
];
export const qaxis = (axis, angle) => {
  const n = unit(axis);
  const s = Math.sin(angle / 2);
  return [Math.cos(angle / 2), n[0] * s, n[1] * s, n[2] * s];
};
const qnorm = (q) => {
  const l = Math.hypot(...q);
  return q.map((x) => x / l);
};
export const qconj = (q) => [q[0], -q[1], -q[2], -q[3]];
export const qrot = (q, v) => {
  const u = [q[1], q[2], q[3]];
  const t = mul(cross(u, v), 2);
  return add(add(v, mul(t, q[0])), cross(u, t));
};
/** Turns q by a body-frame rotation rate (rad/s) for dt seconds, as Core Motion's attitude does. */
export const qinteg = (q, rate, dt) => {
  const r = length(rate);
  return r * dt <= 1e-12 ? q : qnorm(qmul(q, qaxis(rate, r * dt)));
};

const totalG = (s) => length(add(s.gravity, s.userAccel));
const DEG = 180 / Math.PI;

/**
 * Follows samples through the detector's phases: settling, steady, launching,
 * inAir, settled. After each flip it reports the result and starts settling
 * again, so it can follow a live stream as well as a recording.
 */
export class FlightTracker {
  constructor(sensing = WEB_SENSING, limits = LIMITS) {
    this.S = sensing;
    this.L = limits;
    this.results = [];
    this.lastT = null;
    this.rearm();
  }

  rearm() {
    this.phase = 'settling';
    this.steady = 0;
    this.restGravity = [0, 0, -1];
    this.flight = null;
    this.ff = null;
  }

  get result() {
    return this.results[this.results.length - 1] ?? null;
  }

  /** Seconds since release while the phone is in the air, else null. */
  get airTime() {
    if (!this.flight || this.lastT === null) return null;
    if (this.phase === 'inAir' || (this.phase === 'launching' && this.ff !== null)) return this.lastT - this.flight.release;
    return null;
  }

  /** Where the phone is now in the launch frame, during a flight; else null. */
  get livePosition() {
    const tau = this.airTime;
    return tau === null ? null : flightPosition(this.flight, tau);
  }

  leak(s) {
    return (length(s.rotationRate) ** 2 * this.S.spinLeakRadiusMeters) / G;
  }

  /** One sample. Returns 'armed', 'launch', 'released', 'caught', 'finished', 'disarmed' or null. */
  push(s) {
    const S = this.S;
    const dt = this.lastT === null ? 1 / S.sampleRateHz : Math.min(Math.max(s.t - this.lastT, 0), 0.05);
    this.lastT = s.t;
    switch (this.phase) {
      case 'settling':
      case 'steady': {
        const ok = length(s.userAccel) < S.steadyMaxUserAccelG && length(s.rotationRate) < S.steadyMaxRotationRate && s.gravity[2] <= -S.flatMinGravity;
        if (this.phase === 'steady' && !ok) {
          this.phase = 'launching';
          this.flight = {
            launch: s.t, up: unit(mul(this.restGravity, -1)), lq: Q_IDENTITY, hv: [0, 0, 0], vv: 0,
            release: null, frames: [], turned: [0, 0, 0], q: Q_IDENTITY,
          };
          this.ff = null;
          return this.launching(s, dt) ?? 'launch';
        }
        this.steady = ok ? Math.min(this.steady + dt, S.steadyFillSeconds) : Math.max(0, this.steady - 2 * dt);
        if (ok) this.restGravity = s.gravity;
        if (this.phase === 'settling' && this.steady >= S.steadyFillSeconds - 1e-9) {
          this.phase = 'steady';
          return 'armed';
        }
        return null;
      }
      case 'launching':
        return this.launching(s, dt);
      case 'inAir':
        return this.inAir(s, dt);
      case 'settled':
        return this.settled(s, dt);
      default:
        return null;
    }
  }

  launching(s, dt) {
    const S = this.S;
    const f = this.flight;
    if (totalG(s) < S.freeFallThresholdG + this.leak(s)) {
      if (this.ff === null) {
        this.ff = s.t;
        f.release = s.t;
        f.releaseHv = f.hv;
        f.releaseVv = f.vv;
        f.releaseLq = f.lq;
        f.turned = [0, 0, 0];
        f.q = Q_IDENTITY;
        f.frames = [{ tau: 0, q: Q_IDENTITY }];
        f.contacts = 0;
        f.snap = null;
      } else this.integrate(s, dt);
      if (s.t - this.ff >= S.freeFallConfirmSeconds - 1e-9) {
        this.phase = 'inAir';
        return 'released';
      }
      return null;
    }
    this.ff = null;
    f.lq = qinteg(f.lq, s.rotationRate, dt);
    const k = qrot(f.lq, mul(s.userAccel, -G));
    const vert = dot(k, f.up);
    f.vv += vert * dt;
    f.hv = add(f.hv, mul(sub(k, mul(f.up, vert)), dt));
    if (s.t - f.launch > S.launchWindowSeconds) {
      this.rearm();
      return 'disarmed';
    }
    return null;
  }

  integrate(s, dt) {
    const f = this.flight;
    f.turned = add(f.turned, mul(s.rotationRate, DEG * dt));
    f.q = qinteg(f.q, s.rotationRate, dt);
    f.frames.push({ tau: s.t - f.release, q: f.q });
  }

  inAir(s, dt) {
    const S = this.S;
    const f = this.flight;
    const acc = totalG(s);
    const contact = acc > S.contactThresholdG + this.leak(s);
    this.integrate(s, dt);
    if (contact) {
      f.contacts += 1;
      if (f.contacts === 1) {
        f.contactT = s.t;
        f.peak = acc;
        f.snap = { turned: f.turned, q: f.q, frames: f.frames.length };
      } else f.peak = Math.max(f.peak, acc);
      if (f.contacts >= S.contactConfirmSamples) {
        if (f.snap) {
          f.turned = f.snap.turned;
          f.q = f.snap.q;
          f.frames.length = f.snap.frames;
        }
        if (f.contactT - f.release < this.L.minHangTimeSeconds) {
          this.rearm();
          return 'disarmed';
        }
        f.catchT = f.contactT;
        f.noCatch = false;
        f.still = 0;
        f.gsum = [0, 0, 0];
        f.gn = 0;
        this.phase = 'settled';
        return 'caught';
      }
      return null;
    }
    f.contacts = 0;
    f.snap = null;
    if (s.t - f.release > this.L.maxFlightSeconds) {
      f.catchT = s.t;
      f.peak = 0;
      f.noCatch = true;
      return this.finish(s.gravity);
    }
    return null;
  }

  settled(s, dt) {
    const S = this.S;
    const f = this.flight;
    const since = s.t - f.catchT;
    if (since <= S.impactWindowSeconds) f.peak = Math.max(f.peak, totalG(s));
    const still = length(s.rotationRate) < S.settleMaxRotationRate && length(s.userAccel) < S.settleMaxUserAccelG;
    if (still) {
      f.still += dt;
      f.gsum = add(f.gsum, s.gravity);
      f.gn += 1;
    } else {
      f.still = 0;
      f.gsum = [0, 0, 0];
      f.gn = 0;
    }
    if ((f.still >= S.settleHoldSeconds - 1e-9 && since >= S.impactWindowSeconds) || since > S.settleTimeoutSeconds) {
      return this.finish(f.gn ? mul(f.gsum, 1 / f.gn) : s.gravity);
    }
    return null;
  }

  /** Ends a flip whose recording stops before the phone settled. */
  flush() {
    if (this.phase === 'settled') this.finish(this.flight.gn ? mul(this.flight.gsum, 1 / this.flight.gn) : this.restGravity);
    return this.result;
  }

  finish(gravity) {
    const S = this.S;
    const f = this.flight;
    const hang = f.catchT - f.release;
    const gz = unit(gravity)[2];
    const caught = gz <= -S.orientationMinGravity ? 'screenUp' : gz >= S.orientationMinGravity ? 'faceDown' : 'onEdge';
    const result = {
      hang,
      turned: f.turned,
      peak: f.peak,
      soft: !f.noCatch && f.peak <= S.softCatchMaxPeakG,
      noCatch: f.noCatch,
      caught,
      drift: length(f.releaseHv) * hang,
      height: f.releaseVv * hang - 0.5 * G * hang * hang,
      flight: { up: f.up, hv: f.releaseHv, vv: f.releaseVv, lq: f.releaseLq, frames: f.frames, hang },
    };
    this.results.push(result);
    this.rearm();
    return 'finished';
  }
}

/** Runs a whole recording through a tracker; returns every flip found, the last one last. */
export function measure(samples, sensing = WEB_SENSING, limits = LIMITS) {
  const tracker = new FlightTracker(sensing, limits);
  for (const s of samples) tracker.push(s);
  tracker.flush();
  return tracker.results;
}

/** Position (m, launch frame) tau seconds after release, from the push the detector measured. */
export function flightPosition(flight, tau) {
  const hv = flight.releaseHv ?? flight.hv;
  const vv = flight.releaseVv ?? flight.vv;
  return add(mul(hv, tau), mul(flight.up, vv * tau - 0.5 * G * tau * tau));
}

/** Attitude (device to launch frame) tau seconds after release, from the gyro. */
export function flightAttitude(flight, tau) {
  const frames = flight.frames;
  let i = 0;
  while (i + 1 < frames.length && frames[i + 1].tau <= tau) i += 1;
  return qmul(flight.releaseLq ?? flight.lq, frames[i].q);
}

/**
 * A flight turned into the world for drawing: up is up, and attitudes are
 * relative to the flat pose `reference`. Returns position and attitude at tau.
 */
export function flightInWorld(flight, reference = Q_IDENTITY) {
  const level = LiveAttitude.fromGravity(mul(flight.up, -1));
  const back = qconj(reference);
  return {
    position: (tau) => qrot(level, flightPosition(flight, tau)),
    attitude: (tau) => qmul(qmul(level, flightAttitude(flight, tau)), back),
  };
}

/** Highest point above the launch point, in metres. */
export function peakHeight(flight) {
  const vv = flight.releaseVv ?? flight.vv;
  const tPeak = Math.min(Math.max(vv / G, 0), flight.hang);
  return vv * tPeak - 0.5 * G * tPeak * tPeak;
}

/**
 * The live attitude for the debug view: the gyro, pulled toward gravity
 * whenever the phone feels about 1 g. Turned back to "top edge away from you"
 * while the detector is armed, so the live view and the replay start from the
 * same place. `reference` is the pose the person set as flat (on a table or in
 * a palm); display() shows attitudes relative to it.
 */
export class LiveAttitude {
  constructor() {
    this.q = null;
    this.reference = Q_IDENTITY;
  }

  /** Makes this gravity (the phone held still where the person calls it flat) the flat pose. */
  setFlat(gravity) {
    this.reference = LiveAttitude.fromGravity(gravity);
    this.q = this.reference;
  }

  /** How far the flat pose is from level, in degrees. */
  get referenceTilt() {
    return Math.acos(Math.min(1, Math.abs(this.reference[0]))) * 2 * DEG;
  }

  display(q = this.q) {
    return qmul(q, qconj(this.reference));
  }

  static fromGravity(gravity) {
    const up = unit(mul(gravity, -1));
    const axis = cross(up, [0, 0, 1]);
    const angle = Math.atan2(length(axis), up[2]);
    return length(axis) > 1e-9 ? qaxis(axis, angle) : up[2] >= 0 ? Q_IDENTITY : [0, 1, 0, 0];
  }

  push(s, dt, level) {
    if (!this.q || level) {
      this.q = LiveAttitude.fromGravity(s.gravity);
      return this.q;
    }
    this.q = qinteg(this.q, s.rotationRate, dt);
    if (Math.abs(totalG(s) - 1) < 0.1) {
      const seen = qrot(this.q, unit(mul(s.gravity, -1)));
      const axis = cross(seen, [0, 0, 1]);
      const angle = Math.atan2(length(axis), seen[2]);
      if (angle > 1e-4) this.q = qnorm(qmul(qaxis(axis, angle * 0.04), this.q));
    }
    return this.q;
  }
}
