// `pxa engine status | update` (M4, 05 §7): the pinned engine of a workspace against the current pixelcore skill.
// status: versions, hashes, which engine files differ, which outputs were built with another engine.
// update: pin the current skill into a temporary copy of the workspace (specs, styles, modules), build there, and
// compare the pixels with the workspace's outputs sprite by sprite (scenes: texture by texture). Nothing in the
// workspace changes unless --accept, which re-pins .pxa/engine and engine.hash (as `pxa init --update-engine`).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadWorkspace, listAssets, PROJECT_FILE } from './spec.mjs';
import { engineSeries, engineHash, listFiles, loadEngine, pinEngine, upstream } from './engine.mjs';
import { initWorkspace } from './workspace.mjs';
import { build } from './build.mjs';
import { readIf } from './io.mjs';
import { PxaError, EXIT, canonicalJSON, sha256 } from './util.mjs';

const readJSONIf = (f) => { const t = readIf(f, 'utf8'); if (t === null) return null; try { return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); } catch { return null; } };
const fileHash = (dir, rel) => { const b = fs.readFileSync(path.join(dir, rel)); return sha256(b.includes(0) ? b : Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1')); };

/** files that differ between two engine folders (LF-normalised, as engineHash) */
export function engineFileDiff(a, b) {
  const fa = new Map(listFiles(a).map((r) => [r, fileHash(a, r)])), fb = new Map(listFiles(b).map((r) => [r, fileHash(b, r)]));
  const changed = [], added = [], removed = [];
  for (const [r, h] of fb) if (!fa.has(r)) added.push(r); else if (fa.get(r) !== h) changed.push(r);
  for (const r of fa.keys()) if (!fb.has(r)) removed.push(r);
  return { changed, added, removed };
}

/** the manifest of every asset's current output (null when not built) */
function outputs(ws) {
  return listAssets(ws).map((id) => ({ id, m: readJSONIf(path.join(ws.outRoot, id, `${id}.pxa.json`)) }));
}

function pinnedOf(ws) {
  const dir = path.join(ws.dir, '.pxa/engine');
  if (!ws.project.engine || !fs.existsSync(path.join(dir, 'pixelcore.js'))) {
    throw new PxaError('no pinned engine in .pxa/engine of the workspace', EXIT.ENV, { hint: 'run `pxa init` in the workspace to pin the pixelcore engine' });
  }
  const hash = engineHash(dir);
  return { dir, version: ws.project.engine.version, recorded: ws.project.engine.hash, hash, edited: hash !== ws.project.engine.hash };
}

/** a temporary workspace with the specs of ws and the current skill pinned; outputs go to its build/out */
function candidateWorkspace(ws) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxa-engine-'));
  const d = path.join(tmp, 'ws');
  fs.mkdirSync(d);
  const project = structuredClone(ws.project);
  delete project.unity;
  delete project.output;
  delete project.engine;
  fs.writeFileSync(path.join(d, PROJECT_FILE), canonicalJSON(project));
  for (const sub of ['styles', 'assets']) if (fs.existsSync(path.join(ws.dir, sub))) fs.cpSync(path.join(ws.dir, sub), path.join(d, sub), { recursive: true });
  initWorkspace(d, { engine: engineSeries(ws.project.engine.version) });
  return { tmp, dir: d };
}

/**
 * pxa engine status
 * @param {string} wsDir
 */
export function engineStatus(wsDir) {
  const ws = loadWorkspace(wsDir);
  const pinned = pinnedOf(ws);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxa-engine-'));
  let skill, diff;
  try {
    const series = engineSeries(pinned.version);
    const up = upstream(series);
    const r = pinEngine(tmp, series);
    skill = { version: r.version, hash: r.hash, patches: up.patches.map((p) => p.id) };
    diff = engineFileDiff(pinned.dir, path.join(tmp, '.pxa/engine'));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  const outs = outputs(ws);
  const built = outs.filter((x) => x.m?.generator?.engineHash);
  const other = built.filter((x) => x.m.generator.engineHash !== pinned.hash).map((x) => x.id);
  return {
    pinned: { version: pinned.version, hash: pinned.hash, recorded: pinned.recorded, edited: pinned.edited },
    skill, current: skill.hash === pinned.hash, files: diff,
    outputs: { assets: outs.length, built: built.length, otherEngine: other, notBuilt: outs.filter((x) => !x.m).map((x) => x.id) },
  };
}

/** pixels of one sprite rect [x, y, w, h] (top-left) */
const rectBytes = (img, [x, y, w, h]) => {
  const out = Buffer.alloc(w * h * 4);
  for (let r = 0; r < h; r++) out.set(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4), r * w * 4);
  return out;
};

/** compare one asset's new output (dir b) with its current one (dir a) */
export function compareOutputs(id, a, b, oldM, newM, decodePNG) {
  if (!oldM) return { id, status: 'not built', detail: 'no current output to compare with (build it first)' };
  if (oldM.asset?.sourceHash !== newM.asset?.sourceHash) return { id, status: 'stale', detail: 'the spec changed since the last build: build first, then compare' };
  if (newM.format === 'pxa-scene') {
    const oldT = new Map((oldM.textures ?? []).map((t) => [t.file, t]));
    const differ = newM.textures.filter((t) => oldT.get(t.file)?.pixels !== t.pixels).map((t) => t.file);
    const removed = [...oldT.keys()].filter((f) => !newM.textures.some((t) => t.file === f));
    const n = differ.length + removed.length;
    return { id, status: n ? 'differs' : 'same', textures: newM.textures.length, differ, removed };
  }
  if (oldM.texture?.pixels === newM.texture?.pixels && JSON.stringify(oldM.sprites) === JSON.stringify(newM.sprites)) return { id, status: 'same', sprites: newM.sprites.length, differ: [] };
  const imgA = decodePNG(fs.readFileSync(path.join(a, oldM.texture.file))), imgB = decodePNG(fs.readFileSync(path.join(b, newM.texture.file)));
  const oldS = new Map(oldM.sprites.map((s) => [s.name, s]));
  const differ = [], added = [];
  for (const s of newM.sprites) {
    const o = oldS.get(s.name);
    if (!o) { added.push(s.name); continue; }
    if (o.rect[2] !== s.rect[2] || o.rect[3] !== s.rect[3] || String(o.pivot) !== String(s.pivot) || !rectBytes(imgA, o.rect).equals(rectBytes(imgB, s.rect))) differ.push(s.name);
  }
  const removed = oldM.sprites.filter((s) => !newM.sprites.some((x) => x.name === s.name)).map((s) => s.name);
  return { id, status: differ.length + added.length + removed.length ? 'differs' : 'same', sprites: newM.sprites.length, differ, added, removed };
}

/**
 * pxa engine update [ids] [--accept]
 * @param {string} wsDir @param {string[]} ids @param {{ accept?: boolean }} o
 */
export async function engineUpdate(wsDir, ids, o = {}) {
  const ws = loadWorkspace(wsDir);
  const P = pinnedOf(ws), pinned = { version: P.version, hash: P.hash, recorded: P.recorded, edited: P.edited };
  const all = listAssets(ws);
  for (const id of ids) if (!all.includes(id)) throw new PxaError(`asset "${id}" not found (assets/${id}/asset.json)`, EXIT.USAGE);
  const cand = candidateWorkspace(ws);
  try {
    const cws = loadWorkspace(cand.dir);
    const skill = { version: cws.project.engine.version, hash: cws.project.engine.hash };
    if (skill.hash === pinned.hash) return { exit: EXIT.OK, current: true, pinned, skill, assets: [], accepted: false };
    const files = engineFileDiff(P.dir, path.join(cand.dir, '.pxa/engine'));
    const r = await build(cand.dir, ids.length ? ids : all, { report: false });
    const { png } = await loadEngine(cand.dir);
    const assets = r.results.map((res) => {
      if (!res.ok) return { id: res.id, status: 'failed', detail: res.error ?? res.status };
      const newM = readJSONIf(path.join(cws.outRoot, res.id, `${res.id}.pxa.json`));
      const oldM = readJSONIf(path.join(ws.outRoot, res.id, `${res.id}.pxa.json`));
      const c = compareOutputs(res.id, path.join(ws.outRoot, res.id), path.join(cws.outRoot, res.id), oldM, newM, png.decodePNG);
      if (oldM && oldM.generator?.engineHash !== pinned.hash && c.status !== 'not built') c.note = 'the current output was built with another engine than the pinned one';
      return c;
    });
    const failed = assets.filter((x) => x.status === 'failed');
    let accepted = false;
    if (o.accept && !failed.length) {
      initWorkspace(ws.dir, { updateEngine: true });
      accepted = true;
    }
    return { exit: failed.length ? EXIT.GATE : EXIT.OK, current: false, pinned, skill, files, assets, accepted, refused: !!o.accept && !!failed.length };
  } finally {
    fs.rmSync(cand.tmp, { recursive: true, force: true });
  }
}
