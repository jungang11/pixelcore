// Incremental builds (M4, 05 §8.1): an asset whose inputs and outputs are what they were after its last successful
// build is skipped ("up to date") without rendering. The inputs are one key: the asset's sourceHash (spec, style,
// module files; a prop also its scene's sourceHash), the pinned engine's hash, the hash of pxa's own scripts, the
// workspace defaults and the output folder. The outputs are checked by sha256 against what that build left on disk.
// The record lives in <workspace>/.pxa/cache/build/<id>.json (local, git-ignored): a fresh clone renders once
// (status "unchanged") and is up to date from then on.
import fs from 'node:fs';
import path from 'node:path';
import { PXA_ROOT, listFiles } from './engine.mjs';
import { writeAtomic, readIf } from './io.mjs';
import { canonicalJSON, jsonHash, lf, posix, sha256 } from './util.mjs';

/** statuses after which the outputs on disk are exactly what this build made */
export const WRITTEN = new Set(['new', 'updated', 'unchanged', 'forced', 'adopted']);
export const UP_TO_DATE = 'up to date';

/** scripts that never touch an output: a change there rebuilds nothing */
const NOT_RENDERING = new Set(['pxa.mjs', 'lib/look.mjs', 'lib/studio.mjs', 'lib/preview.mjs', 'lib/scene-preview.mjs', 'lib/env.mjs', 'lib/engine-cmd.mjs', 'lib/workspace.mjs']);

let codeHash = null;
/** hash of every rendering file below skills/pxa/scripts (LF-normalised): a pxa update rebuilds everything once */
export function pxaCodeHash() {
  if (!codeHash) {
    const dir = path.join(PXA_ROOT, 'scripts'), parts = {};
    for (const rel of listFiles(dir)) if (!NOT_RENDERING.has(posix(rel))) parts[rel] = sha256(lf(fs.readFileSync(path.join(dir, rel), 'utf8')));
    codeHash = jsonHash(parts);
  }
  return codeHash;
}

/** @param {{ dir: string, defaults: any, outRoot: string }} ws */
export function buildKey(ws, { id, type, sourceHash, engineHash }) {
  return jsonHash({ v: 1, id, type, source: sourceHash, engine: engineHash, pxa: pxaCodeHash(), defaults: ws.defaults, out: posix(path.relative(ws.dir, ws.outRoot)) });
}

const recordFile = (ws, id) => path.join(ws.dir, '.pxa', 'cache', 'build', `${id}.json`);

/**
 * The record of the last successful build when it still holds: same key, and every output file it wrote unchanged.
 * @returns {null | { key: string, type: string, renderer: string, outputs: { file: string, sha256: string }[], size?: number[], rows?: number, frames?: number }}
 */
export function upToDate(ws, id, key) {
  const text = readIf(recordFile(ws, id), 'utf8');
  if (text === null) return null;
  let rec;
  try { rec = JSON.parse(text); } catch { return null; }
  if (!rec || rec.key !== key || !Array.isArray(rec.outputs) || !rec.outputs.length) return null;
  for (const o of rec.outputs) {
    const b = readIf(path.join(ws.outBase, o.file));
    if (b === null || sha256(b) !== o.sha256) return null;
    // 이전 기록에는 manifest에 선언된 법선 파일이 빠져 있을 수 있다.
    if (rec.outputs.length === 2 && o.file.endsWith('.pxa.json')) {
      try { if (JSON.parse(b.toString('utf8')).normal) return null; } catch { return null; }
    }
  }
  return rec;
}

/** remember a successful build: its key and the sha256 of every output as it is on disk now */
export function saveRecord(ws, id, key, res) {
  const outputs = res.outputs.map((file) => ({ file, sha256: sha256(fs.readFileSync(path.join(ws.outBase, file))) }));
  const rec = { key, type: res.type ?? 'character', renderer: res.renderer, outputs, size: res.size, rows: res.rows, frames: res.frames };
  writeAtomic(recordFile(ws, id), canonicalJSON(rec));
}

/** the result of an asset that was skipped (same shape as a built one) */
export function upToDateResult(id, rec, msTotal) {
  return {
    id, type: rec.type, ok: true, exit: 0, renderer: rec.renderer, backend: null, gates: [], warnings: [],
    outputs: rec.outputs.map((o) => o.file), status: UP_TO_DATE, size: rec.size, rows: rec.rows, frames: rec.frames,
    note: 'inputs and outputs unchanged since the last successful build: not rendered (--rebuild renders again)',
    ms: { total: msTotal },
  };
}
