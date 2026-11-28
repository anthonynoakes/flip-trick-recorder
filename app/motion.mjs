// The web app's motion service, standing in for apple/FlipTrick/Motion:
// asks for motion access, reads devicemotion through the shared sensor reader,
// runs the detector copy, and reports steadiness, arming and the finished
// flip. It can also play a synthetic flip through the same detector, for
// testing the flow without moving the phone.
import { WebSampleReader } from '../shared/sample.mjs';
import { FlightTracker } from '../shared/flight.mjs';
import { ShakeDetector, CalibrationMonitor, calibrationState } from '../shared/calibration.mjs';

const CALIBRATION_KEY = 'flip-trick.calibration';
// A palm is rarely dead level; the detector arms within about 30° of it.
const CALIBRATE = { flatShare: 0.85, maxRate: 10, tolerance: 0.6 };

function loadCalibration() {
  try {
    return JSON.parse(localStorage.getItem(CALIBRATION_KEY)) ?? null;
  } catch {
    return null;
  }
}
function forgetCalibration() {
  try {
    localStorage.removeItem(CALIBRATION_KEY);
  } catch {
    // nothing saved
  }
}
function saveCalibration(c) {
  try {
    localStorage.setItem(CALIBRATION_KEY, JSON.stringify(c));
  } catch {
    // Storage can be off in private browsing; calibrating again next time is fine.
  }
}

export class MotionService {
  constructor(data) {
    this.data = data;
    this.reader = new WebSampleReader();
    const saved = loadCalibration();
    if (saved && (saved.sign === 1 || saved.sign === -1)) this.reader.sign = saved.sign;
    if (saved && (saved.rotationSign === 1 || saved.rotationSign === -1)) this.reader.rotationSign = saved.rotationSign;
    if (saved && (saved.axes === 'ios' || saved.axes === 'spec')) {
      this.reader.axes = saved.axes;
      this.reader.axesSource = 'learned';
    }
    this.onEvent = null;
    this.running = false;
    this.simulating = null;
    this.wakeLock = null;
    this.handler = (e) => this.onMotion(e);
    this.shake = new ShakeDetector();
    this.monitor = new CalibrationMonitor();
    this.calState = this.calibration().state;
    this.gravity = null;
  }

  /** Where calibration stands: { state: 'calibrating' | 'check' | 'ok', detail }. */
  calibration() {
    return calibrationState(this.reader, this.monitor);
  }

  /** Forgets the calibration; the next readings learn it again. A shake does this. */
  recalibrate() {
    this.reader.resetAll();
    this.monitor.reset();
    this.shake.reset();
    forgetCalibration();
    if (this.running) {
      this.tracker = new FlightTracker(this.data.sensing.web, this.data.limits);
      this.level = -1;
    }
    this.emitCalibration(true);
  }

  emitCalibration(force = false) {
    const { state } = this.calibration();
    if (force || state !== this.calState) {
      this.calState = state;
      this.onEvent?.({ type: 'calibration', state });
    }
  }

  /** 'unsupported', 'insecure', 'denied' or 'granted'. Must run inside a tap on iOS. */
  async permission() {
    if (typeof window.DeviceMotionEvent === 'undefined') return 'unsupported';
    if (!window.isSecureContext) return 'insecure';
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        return (await DeviceMotionEvent.requestPermission()) === 'granted' ? 'granted' : 'denied';
      } catch {
        return 'denied';
      }
    }
    return 'granted';
  }

  start(onEvent) {
    this.stop();
    this.gravity = null;
    this.onEvent = onEvent;
    this.tracker = new FlightTracker(this.data.sensing.web, this.data.limits);
    this.level = -1;
    this.running = true;
    window.addEventListener('devicemotion', this.handler);
    this.keepAwake();
  }

  stop() {
    this.running = false;
    window.removeEventListener('devicemotion', this.handler);
    if (this.simulating) clearInterval(this.simulating);
    this.simulating = null;
    try {
      this.wakeLock?.release();
    } catch {
      // already released
    }
    this.wakeLock = null;
  }

  async keepAwake() {
    try {
      this.wakeLock = await navigator.wakeLock?.request('screen');
    } catch {
      this.wakeLock = null;
    }
  }

  onMotion(e) {
    if (!this.running || this.simulating) return;
    const r = this.reader;
    const learned = r.axesSource === 'learned';
    if (!r.calibrated && r.calibrate(e, CALIBRATE)) this.saveCalibration();
    const s = r.convert(e);
    if (!learned && r.axesSource === 'learned') this.saveCalibration();
    this.monitor.push(s);
    if (this.shake.push(s)) {
      this.onEvent?.({ type: 'shake' });
      this.recalibrate();
      return;
    }
    this.emitCalibration();
    this.push(s);
  }

  saveCalibration() {
    const r = this.reader;
    saveCalibration({ sign: r.sign, rotationSign: r.rotationSign, axes: r.axesSource === 'learned' ? r.axes : null });
  }

  push(s) {
    // The latest gravity in the phone's frame, for the live drawing on Hold still.
    this.gravity = s.gravity;
    const t = this.tracker;
    const event = t.push(s);
    if (t.phase === 'settling' || t.phase === 'steady') {
      const level = t.phase === 'steady' ? 8 : Math.min(8, Math.floor((t.steady / this.data.sensing.web.steadyFillSeconds) * 8));
      if (level !== this.level) {
        this.level = level;
        this.onEvent?.({ type: 'steadiness', level });
      }
    }
    if (event === 'armed') this.onEvent?.({ type: 'armed' });
    if (event === 'disarmed') {
      this.level = -1;
      this.onEvent?.({ type: 'disarmed' });
    }
    if (event === 'finished') {
      const result = t.result;
      this.stop();
      this.onEvent?.({ type: 'finished', result });
    }
  }

  /** Plays samples (the core's contract, any rate) through the detector in real time. */
  simulate(samples) {
    if (!this.running) return;
    if (this.simulating) clearInterval(this.simulating);
    this.tracker = new FlightTracker(this.data.sensing.web, this.data.limits);
    this.level = -1;
    const start = performance.now() / 1000;
    const t0 = samples[0].t;
    let i = 0;
    this.simulating = setInterval(() => {
      const now = performance.now() / 1000 - start;
      while (i < samples.length && samples[i].t - t0 <= now) {
        const s = samples[i];
        i += 1;
        this.push({ ...s, t: start + (s.t - t0) });
        if (!this.running) return;
      }
      if (i >= samples.length) {
        clearInterval(this.simulating);
        this.simulating = null;
      }
    }, 10);
  }
}
