// Shared constants and small helpers: version, exit codes, errors, hashing, canonical JSON (05 §1).
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

export const PXA_VERSION = '0.1.0';
export const SCHEMA_VERSION = 1;

/** exit codes, 05 §7 */
export const EXIT = Object.freeze({ OK: 0, GATE: 1, USAGE: 2, ENV: 3, CONFLICT: 4 });

/** an error that carries its exit code and an optional hint (one line, what to do) */
export class PxaError extends Error {
  /** @param {string} message @param {number} [code] @param {{ hint?: string, details?: any }} [o] */
  constructor(message, code = EXIT.USAGE, o = {}) {
    super(message);
    this.code = code;
    this.hint = o.hint;
    this.details = o.details;
  }
}

/** ID rule (05 §1): lower case, digits, single underscores; `__` is reserved as the sprite-name separator */
export const ID_RE = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
export const ID_MAX = 48;
export const isId = (s) => typeof s === 'string' && s.length <= ID_MAX && ID_RE.test(s);

export const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
export const md5 = (data) => crypto.createHash('md5').update(data).digest('hex');
export const lf = (text) => String(text).replace(/\r\n?/g, '\n');

/** RGBA pixel hash used for determinism and goldens (05 §1): sha256 of "<w>x<h>:" + raw RGBA bytes */
export function pixelHash(width, height, data) {
  const h = crypto.createHash('sha256');
  h.update(`${width}x${height}:`);
  h.update(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
  return 'sha256:' + h.digest('hex');
}

/** stable sprite/asset id (05 §5.1): md5("pxa/" + assetId + "/" + spriteName), 32 hex */
export const spriteId = (assetId, spriteName) => md5(`pxa/${assetId}/${spriteName}`);

/**
 * Pretty canonical JSON, the on-disk format (05 §1): keys sorted, LF, 2-space indent, -0 → 0, trailing newline.
 * A container whose children are all primitives is written on one line (`[1, 2]`, `{ "a": 1 }`) when the length of
 * that inline text plus its indent is at most 100 characters; the `"key": ` in front of it is not counted.
 * Display only: hashes use compactJSON.
 * @param {any} value
 */
export function canonicalJSON(value) {
  const INLINE = 100;
  const prim = (v) => v === null || typeof v !== 'object';
  const num = (n) => {
    if (!Number.isFinite(n)) throw new Error(`canonicalJSON: non-finite number ${n}`);
    return JSON.stringify(Object.is(n, -0) ? 0 : n);
  };
  const one = (v) => (typeof v === 'number' ? num(v) : JSON.stringify(v));
  const walk = (v, ind) => {
    if (v === undefined) throw new Error('canonicalJSON: undefined value');
    if (prim(v)) return one(v);
    const pad = ind + '  ';
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      if (v.every(prim)) { const s = `[${v.map(one).join(', ')}]`; if (s.length + ind.length <= INLINE) return s; }
      return `[\n${v.map((x) => pad + walk(x, pad)).join(',\n')}\n${ind}]`;
    }
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    if (!keys.length) return '{}';
    if (keys.every((k) => prim(v[k]))) {
      const s = `{ ${keys.map((k) => `${JSON.stringify(k)}: ${one(v[k])}`).join(', ')} }`;
      if (s.length + ind.length <= INLINE) return s;
    }
    return `{\n${keys.map((k) => `${pad}${JSON.stringify(k)}: ${walk(v[k], pad)}`).join(',\n')}\n${ind}}`;
  };
  return walk(value, '') + '\n';
}

/**
 * Compact canonical JSON for hashing (05 §1, JCS-like / RFC 8785 for the value range pxa writes): object keys sorted
 * by UTF-16 code units (JS default sort), no whitespace, strings and numbers exactly as JSON.stringify writes them,
 * -0 → 0, undefined members dropped. The pretty canonicalJSON above is for display only and never hashed, so a C#
 * importer only has to reproduce this function.
 * @param {any} value
 */
export function compactJSON(value) {
  const walk = (v) => {
    if (v === undefined) throw new Error('compactJSON: undefined value');
    if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'number') {
      if (!Number.isFinite(v)) throw new Error(`compactJSON: non-finite number ${v}`);
      return JSON.stringify(Object.is(v, -0) ? 0 : v);
    }
    if (Array.isArray(v)) return `[${v.map(walk).join(',')}]`;
    const keys = Object.keys(v).filter((k) => v[k] !== undefined).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${walk(v[k])}`).join(',')}}`;
  };
  return walk(value);
}

/** "sha256:" + sha256 of the UTF-8 bytes of compactJSON(value) */
export const jsonHash = (value) => 'sha256:' + sha256(Buffer.from(compactJSON(value), 'utf8'));

// ---------------------------------------------------------------------------------------------------------------
// Message scrubbing: error messages, reports and --json output never carry absolute local paths (AGENTS.md rule 4).
// ---------------------------------------------------------------------------------------------------------------
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Replace known folders by placeholders, file:// URLs by paths, then any remaining absolute path by `<path>`.
 * @param {string} text @param {[string, string][]} [roots] [absolute folder, placeholder], most specific first
 */
export function scrub(text, roots = []) {
  if (typeof text !== 'string') return text;
  let s = text.replace(/file:\/\/\/?([^\s'"`)<>]+)/g, (_, p) => { try { return decodeURIComponent(p); } catch { return p; } });
  const all = [...roots, [os.homedir(), '~']].filter(([r]) => r && r.length > 3);
  all.sort((a, b) => b[0].length - a[0].length);
  for (const [root, ph] of all) {
    const pat = escRe(path.resolve(root)).replace(/\\\\|\//g, '[\\\\/]+');
    // a drive path may also appear with forward slashes ("E:/x") or a leading slash from a URL ("/E:/x")
    s = s.replace(new RegExp(`/?${pat}(?![A-Za-z0-9_-])`, process.platform === 'win32' ? 'gi' : 'g'), ph);
  }
  s = s.replace(/(?<![A-Za-z0-9])\/?[A-Za-z]:[\\/][^\s'"`)<>,;]*/g, '<path>');
  s = s.replace(/(?<![\w.~<>-])\/(?:Users|home|mnt|root|var|tmp|private)\/[^\s'"`)<>,;]*/g, '<path>');
  return s;
}

/** scrub every string inside a JSON-like value */
export function scrubDeep(v, roots) {
  if (typeof v === 'string') return scrub(v, roots);
  if (Array.isArray(v)) return v.map((x) => scrubDeep(x, roots));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrubDeep(x, roots)]));
  return v;
}

/** POSIX relative path for reports and manifests (never absolute) */
export const posix = (p) => String(p).split('\\').join('/');

/** deterministic shuffle (mulberry32), for order-isolation checks */
export function shuffled(arr, seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const hex6 = (c) => '#' + (c >>> 0 & 0xffffff).toString(16).padStart(6, '0');
export const parseHex = (s) => parseInt(String(s).slice(1), 16);
export const now = () => performance.now();
