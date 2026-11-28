// The flip recorder's CSV format, shared with the Swift core
// (core/Sources/FlipTrickCore/Recording.swift). Fourteen shared columns, then
// any extra columns a reader ignores. Metadata sits in "# key: value" lines.

export const HEADER = ['t', 'gx', 'gy', 'gz', 'ux', 'uy', 'uz', 'rx', 'ry', 'rz', 'qw', 'qx', 'qy', 'qz'];

/** Raw browser readings the web recorder keeps after the shared columns. */
export const WEB_EXTRA = ['igx', 'igy', 'igz', 'ax', 'ay', 'az', 'alpha', 'beta', 'gamma', 'interval'];

const clean = (s) => String(s ?? '').replace(/[\r\n]+/g, ' ');
const num = (v) => (v === null || v === undefined || Number.isNaN(v) ? '' : String(v));

/**
 * @param {object} meta  label, quality, note, device, system, created, platform
 * @param {Array<{t:number, gravity:number[], userAccel:number[], rotationRate:number[], attitude?:number[], extra?:Array<number|null>}>} samples
 */
export function toCSV(meta, samples) {
  const extra = samples.some((s) => s.extra) ? WEB_EXTRA : [];
  const lines = [
    '# flip-trick-recording: 1',
    `# label: ${clean(meta.label)}`,
    `# quality: ${clean(meta.quality)}`,
    `# note: ${clean(meta.note)}`,
    `# device: ${clean(meta.device)}`,
    `# system: ${clean(meta.system)}`,
    `# created: ${clean(meta.created)}`,
    `# platform: ${clean(meta.platform)}`,
    "# units: t s; g and u in g; r in rad/s; q is CMAttitude's quaternion (identity on the web)",
    [...HEADER, ...extra].join(','),
  ];
  const t0 = samples.length ? samples[0].t : 0;
  for (const s of samples) {
    const q = s.attitude ?? [1, 0, 0, 0];
    const row = [s.t - t0, ...s.gravity, ...s.userAccel, ...s.rotationRate, ...q];
    if (extra.length) row.push(...(s.extra ?? WEB_EXTRA.map(() => null)));
    lines.push(row.map(num).join(','));
  }
  return lines.join('\n') + '\n';
}

/**
 * Sets one "# key: value" line in a recording, replacing any line with that key
 * or adding it before the units line. Readers ignore keys they don't know, so
 * the web recorder uses this for the feedback on what the app saw.
 */
export function setMeta(csv, key, value) {
  const lines = csv.split('\n');
  const line = `# ${key}: ${clean(value)}`;
  const at = lines.findIndex((l) => l.startsWith(`# ${key}:`));
  if (at >= 0) lines[at] = line;
  else {
    const units = lines.findIndex((l) => l.startsWith('# units:') || !l.startsWith('#'));
    lines.splice(units < 0 ? lines.length : units, 0, line);
  }
  return lines.join('\n');
}

/** Parses a recording; returns null for any other file. */
export function parseCSV(text) {
  const meta = {};
  const samples = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith('#')) {
      const body = line.slice(1);
      const colon = body.indexOf(':');
      if (colon >= 0) meta[body.slice(0, colon).trim()] = body.slice(colon + 1).trim();
      continue;
    }
    if (!line || line.startsWith('t,')) continue;
    const fields = line.split(',');
    if (fields.length < 14) continue;
    const v = fields.slice(0, 14).map((f) => (f.trim() === '' ? NaN : Number(f)));
    if (v.some((x) => Number.isNaN(x))) continue;
    samples.push({
      t: v[0],
      gravity: v.slice(1, 4),
      userAccel: v.slice(4, 7),
      rotationRate: v.slice(7, 10),
      attitude: v.slice(10, 14),
    });
  }
  if (!('flip-trick-recording' in meta) || samples.length === 0) return null;
  return { meta, samples, platform: meta.platform || 'ios' };
}
