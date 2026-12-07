// File output: atomic writes (temp file + rename, retried on Windows sharing errors) and temp cleanup (05 §8).
// Temp files start with a dot (`.hero.png.<pid>.tmp`): Unity ignores hidden files, so a temp file inside Assets is
// never imported, even when a build is interrupted.
import fs from 'node:fs';
import path from 'node:path';

const pending = new Set();
let hooked = false;
function cleanup() {
  for (const f of pending) { try { fs.rmSync(f, { force: true }); } catch { /* best effort */ } }
  pending.clear();
}
function hook() {
  if (hooked) return;
  hooked = true;
  // try/finally is not enough: a signal or other code may end the process (05 §8)
  process.on('exit', cleanup);
  process.once('SIGINT', () => { cleanup(); process.exit(130); });
  process.once('SIGTERM', () => { cleanup(); process.exit(143); });
}

const RETRY = new Set(['EPERM', 'EBUSY', 'EACCES', 'ENOTEMPTY']);
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/**
 * rename with a short exponential back-off (Unity or a virus scanner may hold the target for a moment)
 * @param {string} from @param {string} to @param {number} [tries] @param {(a: string, b: string) => void} [rename] for tests
 */
export function renameRetry(from, to, tries = 7, rename = fs.renameSync) {
  for (let i = 0; ; i++) {
    try { rename(from, to); return i; } catch (e) {
      if (!RETRY.has(e.code) || i >= tries - 1) throw e;
      sleepSync(20 * 2 ** i);
    }
  }
}

/** the hidden temp file next to `file` */
export const tempName = (file) => path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);

/** register a temp file for cleanup on exit / SIGINT / SIGTERM (used by writeAtomic; exported for tests) */
export function trackTemp(file) { hook(); pending.add(file); }

/**
 * Write a file atomically: hidden temp file, then rename over the target.
 * @param {string} file @param {string | Uint8Array} data @param {{ rename?: (a: string, b: string) => void }} [o]
 */
export function writeAtomic(file, data, o = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = tempName(file);
  trackTemp(tmp);
  try {
    fs.writeFileSync(tmp, data);
    renameRetry(tmp, file, 7, o.rename);
  } finally {
    try { fs.rmSync(tmp, { force: true }); } catch { /* renamed away */ }
    pending.delete(tmp);
  }
}

export const readIf = (file, enc) => { try { return fs.readFileSync(file, enc); } catch { return null; } };
export const exists = (p) => { try { fs.accessSync(p); return true; } catch { return false; } };
