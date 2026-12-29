// Build orchestration (04 §5): spec → render (CPU) → verify pass → gates → pack → PNG + manifest → atomic write with
// overwrite protection (05 §8). Timing is split into spec / render / verify / gates / encode / write (03 §8.3).
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, listAssets, loadAsset } from './spec.mjs';
import { loadEngine, engineHash, scrubRoots } from './engine.mjs';
import { renderRows, stylePalette } from './render.mjs';
import { runGates, manifestClean } from './gates.mjs';
import { measureQuality, qualityWarnings, iou, barOf } from './quality.mjs';
import { packSheet, makeManifest, verifyIntegrity } from './pack.mjs';
import { contactSheet, writeGif, hasFfmpeg } from './preview.mjs';
import { isSceneAsset, buildScene, loadScene } from './scene.mjs';
import { isPropAsset } from './prop-type.mjs';
import { loadProp } from './prop.mjs';
import { effectsOf, isVfxAsset, loadVfx, renderVfx, trimSpent, vfxQuality } from './vfx.mjs';
import { isSpriteAsset, loadSprite, renderSprite, spriteQuality } from './sprite.mjs';
import { normalSheet } from './normals.mjs';
import { buildKey, upToDate, upToDateResult, saveRecord, WRITTEN, UP_TO_DATE } from './incremental.mjs';
import { writeAtomic, readIf, exists } from './io.mjs';
import { PxaError, EXIT, sha256, shuffled, md5, posix, canonicalJSON, now, scrub, scrubDeep, isId } from './util.mjs';

const hashChecked = new Map();
/** the pinned engine's hash, checked once per workspace and build against pxa.project.json */
function engineInfo(ws) {
  if (!ws.project.engine) throw new PxaError('pxa.project.json has no engine block', EXIT.ENV, { hint: 'run `pxa init` in the workspace' });
  if (!hashChecked.has(ws.dir)) {
    const actual = engineHash(path.join(ws.dir, '.pxa/engine'));
    hashChecked.set(ws.dir, { version: ws.project.engine.version, hash: actual, recorded: ws.project.engine.hash });
  }
  return hashChecked.get(ws.dir);
}

/**
 * Decide what to do with existing outputs (05 §8). Returns { action: 'write' | 'unchanged', note? } or throws CONFLICT.
 * `names` are display paths relative to Assets or the workspace.
 */
export function planWrite(pngPath, manPath, pngBytes, manifest, o, names = { png: path.basename(pngPath), man: path.basename(manPath) }) {
  const pngOld = readIf(pngPath), manText = readIf(manPath, 'utf8');
  const normalPath = manifest.normal && path.join(path.dirname(pngPath), manifest.normal.file);
  const hasNormal = normalPath && exists(normalPath);
  if (pngOld === null && manText === null && !hasNormal) return { action: 'write', note: 'new' };
  let old = null;
  if (manText !== null) {
    try { old = JSON.parse(manText.charCodeAt(0) === 0xfeff ? manText.slice(1) : manText); } catch (e) {
      if (o.force) return { action: 'write', note: 'forced' };
      // a damaged manifest may be ours: never take it over silently (--adopt is for files pxa did not write)
      throw new PxaError(`${names.man} exists but is not valid JSON (damaged or edited by hand)`, EXIT.CONFLICT,
        { hint: `inspect ${names.man} (restore it from VCS), or --force to overwrite it` });
    }
  }
  const ours = old && typeof old === 'object' && old.format === 'pxa-sheet';
  const leftover = ours && old.normal && !manifest.normal && path.basename(pngPath, '.png') + '__normal.png';
  const warning = leftover && exists(path.join(path.dirname(pngPath), leftover)) ? `${leftover} left in place (normal output disabled)` : undefined;
  if (o.force) return { action: 'write', note: 'forced', warning };
  if (!ours) {
    if (o.adopt) return { action: 'write', note: 'adopted' };
    const foreign = [pngOld !== null ? names.png : null, manText !== null ? names.man : null, hasNormal && manifest.normal.file].filter(Boolean).join(' and ');
    throw new PxaError(`${foreign} already exist${foreign.includes(' and ') ? '' : 's'} and ${foreign.includes(' and ') ? 'were' : 'was'} not written by pxa`, EXIT.CONFLICT,
      { hint: '--adopt takes them over (overwrites), --force ignores every protection' });
  }
  if (!verifyIntegrity(old)) {
    throw new PxaError(`${names.man} was edited by hand (integrity mismatch)`, EXIT.CONFLICT, { hint: 'restore it from VCS, or --force to overwrite' });
  }
  if (pngOld !== null && sha256(pngOld) !== old.texture?.sha256) {
    throw new PxaError(`${names.png} was edited by hand (sha256 differs from the manifest)`, EXIT.CONFLICT, { hint: 'restore it, or --force to overwrite' });
  }
  if (hasNormal) {
    if (old.normal?.file !== manifest.normal.file) {
      if (o.adopt) return { action: 'write', note: 'adopted' };
      throw new PxaError(`${manifest.normal.file} was not written by pxa`, EXIT.CONFLICT, { hint: '--adopt takes it over, --force ignores every protection' });
    }
    if (sha256(fs.readFileSync(normalPath)) !== old.normal.sha256) {
      throw new PxaError(`${manifest.normal.file} was edited by hand (sha256 differs from the manifest)`, EXIT.CONFLICT, { hint: 'restore it, or --force to overwrite' });
    }
  }
  if ((!normalPath || hasNormal) && pngOld !== null && old.integrity === manifest.integrity && sha256(pngOld) === sha256(pngBytes)) return { action: 'unchanged' };
  return { action: 'write', note: 'updated', warning };
}

/**
 * Render + gate one asset. Returns everything the callers (build, check, preview) need.
 * @param {any} ws @param {string} id
 */
export async function renderAsset(ws, id) {
  const t = { start: now() };
  const { E, png } = await loadEngine(ws.dir);
  const engine = engineInfo(ws);
  t.engine = now();
  const vfx = isVfxAsset(ws.dir, id), drawn = isSpriteAsset(ws.dir, id), model = vfx ? loadVfx(ws, id) : drawn ? loadSprite(ws, id) : loadAsset(ws, id), draw = vfx ? renderVfx : drawn ? renderSprite : renderRows;
  t.spec = now();
  const rows = await draw(E, model);
  if (vfx) trimSpent(model, rows);
  t.render = now();
  const order = shuffled(model.rows.map((_, i) => i), parseInt(md5(id).slice(0, 8), 16));
  const rows2 = await draw(E, model, order);
  t.verify = now();
  const sheet = packSheet(model, rows);
  const { gates, palette } = runGates(model, rows, rows2, stylePalette(E, model.style), { sheet });
  t.gates = now();
  const pngBytes = png.encodePNG({ width: sheet.width, height: sheet.height, data: sheet.data }, { alpha: true });
  // form for the lights of the game (`normal` of the spec; on for figures drawn frame by frame)
  const relief = (model.spec.normal ?? drawn) ? png.encodePNG({ width: sheet.width, height: sheet.height, data: normalSheet(model, sheet) }, { alpha: true }) : null;
  const extra = { ...(vfx ? effectsOf(model) : {}), ...(relief ? { normal: { file: `${id}__normal.png`, sha256: sha256(relief) } } : {}) };
  const { manifest, text } = makeManifest(model, sheet, { pngSha: sha256(pngBytes), palette, engine, ...(Object.keys(extra).length ? { extra } : {}) });
  gates.push(manifestClean(text));
  t.encode = now();
  const quality = vfx ? vfxQuality(model, rows, palette.length) : drawn ? spriteQuality(model, rows, palette.length) : measureQuality(E, model, rows, gates);
  const warnings = [...model.warnings];
  if (engine.hash !== engine.recorded) warnings.push('.pxa/engine differs from engine.hash in pxa.project.json (pinned engine edited?)');
  for (const g of gates) if (g.level === 'warn') warnings.push(`${g.id}: ${g.first ?? ''}`);
  warnings.push(...qualityWarnings(quality));
  return { model, rows, sheet, gates, pngBytes, relief, manifest, text, warnings, quality, t, png, E };
}

const ms = (a, b) => Math.round((b - a) * 10) / 10;

/**
 * pxa build / pxa check.
 * @param {string} wsDir @param {string[]} ids @param {{ all?: boolean, force?: boolean, adopt?: boolean, write?: boolean, report?: boolean }} o
 */
export async function build(wsDir, ids, o = {}) {
  const ws = loadWorkspace(wsDir);
  const roots = scrubRoots(ws.dir);
  const all = listAssets(ws);
  hashChecked.delete(ws.dir);   // the pinned engine is hashed once per build (a long-lived process may re-pin it)
  if (o.all) ids = all;
  if (!ids.length) throw new PxaError(o.all ? 'no assets in assets/' : 'name the assets to build, or --all', EXIT.USAGE);
  const results = [], masks = new Map();
  // incremental (05 §8.1): only a build that writes keeps records; --force and --rebuild render every asset named
  const incremental = o.write !== false;
  let engineH = null;
  if (incremental) { try { engineH = engineHash(path.join(ws.dir, '.pxa/engine')); } catch { /* no engine: the build reports it */ } }
  for (const id of ids) {
    const t0 = now();
    const key = incremental && engineH ? inputKey(ws, id, all, engineH) : null;
    // a failed build since the record (its report says so) renders again: the report must describe the outputs
    if (key && !o.force && !o.rebuild && !lastReportFailed(ws, id)) {
      const rec = upToDate(ws, id, key);
      if (rec) {
        const r = upToDateResult(id, rec, ms(t0, now()));
        if (engineH !== ws.project.engine?.hash) r.warnings.push('.pxa/engine differs from engine.hash in pxa.project.json (pinned engine edited?)');
        results.push(r);
        continue;
      }
    }
    let res;
    try { res = await buildOne(ws, id, all, o, masks); } catch (e) {
      // last resort: one asset never aborts the others; the result keeps the usual shape
      res = { id, ok: false, exit: EXIT.GATE, renderer: 'cpu', backend: null, gates: [], warnings: [], outputs: [], status: 'failed', ms: {}, error: `internal error: ${e.message}` };
    }
    // the inputs read before the render must still be the inputs (a spec saved during the render: no record)
    if (key && res.ok && WRITTEN.has(res.status) && inputKey(ws, id, all, engineH) === key) {
      try { saveRecord(ws, id, key, res); } catch (e) { res.warnings.push(`build record not saved (the next build renders again): ${e.code ?? e.message}`); }
    }
    results.push(res);
  }
  // Q9 compares the characters rendered in this build: a skipped one leaves the roster incomplete
  const skippedCharacter = results.some((r) => r.status === UP_TO_DATE && r.type === 'character');
  roster(results, masks, ids.length === all.length && all.every((x) => ids.includes(x)) && !skippedCharacter, ws.dir);
  for (let i = 0; i < results.length; i++) {
    const res = (results[i] = scrubDeep(results[i], roots));   // messages may quote engine or module paths: never absolute (05 §7)
    const id = res.id;
    if (res.status === UP_TO_DATE) continue;   // the report of the build that made the outputs still describes them
    // 법선 포함 시트의 충돌은 직전 보고서까지 보존한다.
    if (res.status === 'conflict' && res.renderer === 'cpu' && res.outputs.some((file) => file.endsWith('__normal.png'))) continue;
    if (o.report !== false && isId(id)) {
      try { writeAtomic(path.join(ws.dir, 'build', `${id}.report.json`), canonicalJSON(res)); } catch (e) {
        res.warnings.push(scrub(`report not written: ${e.code ?? e.message}`, roots));
      }
    }
  }
  return { ws, results, exit: overallExit(results) };
}

/**
 * Q9 (15 §2): silhouette IoU of every pair of the same tier (frame 0 of the standing row, aligned at the pivot), view
 * by view over the views both have; a pair counts with its worst view, each asset reports its closest neighbour (ties:
 * the smaller id). Measured only when the build covers the whole workspace; otherwise Q9 says "not measured" and keeps
 * the value of the previous report. Warning only.
 */
export function roster(results, masks, whole = true, wsDir = null) {
  const ids = [...masks.keys()].sort();
  for (const id of ids) {
    const a = masks.get(id), res = results.find((r) => r.id === id);
    if (!res?.quality) continue;
    const want = barOf({ tier: a.tier }).iou;
    if (!whole) {
      let prev = null;
      try { prev = JSON.parse(fs.readFileSync(path.join(wsDir, 'build', `${id}.report.json`), 'utf8')).quality?.q?.Q9 ?? null; } catch { /* no report yet */ }
      res.quality.q.Q9 = prev?.value !== undefined && prev.value !== 'not measured'
        ? { ...prev, measured: false, note: 'not measured in this build (not every asset was built); value of the previous report' }
        : { value: 'not measured', want: `<= ${want} (build --all --rebuild to measure)`, ok: true, measured: false };
      continue;
    }
    let best = null;
    for (const other of ids) {
      const b = masks.get(other);
      if (other === id || b.tier !== a.tier) continue;
      const views = Object.keys(a.masks).filter((v) => b.masks[v]);
      if (!views.length) continue;
      const v = Math.max(...views.map((vw) => Math.round(iou(a.masks[vw], b.masks[vw]) * 1000) / 1000));
      if (!best || v > best.value) best = { value: v, with: other };   // ids sorted: a tie keeps the smaller id
    }
    if (!best) continue;
    res.quality.q.Q9 = { value: `${best.value} (${best.with})`, want: `<= ${want} vs every asset of the same tier built with it`, ok: best.value <= want };
    if (best.value > want) res.warnings.push(`quality Q9: ${best.value} with ${best.with} (want <= ${want})`);
  }
}

/** the last build/<id>.report.json is a failure (a build or check after the record failed) */
function lastReportFailed(ws, id) {
  try { return JSON.parse(fs.readFileSync(path.join(ws.dir, 'build', `${id}.report.json`), 'utf8')).ok === false; } catch { return false; }
}

/**
 * The input key of an asset (incremental.mjs), or null when its spec does not load (the build then reports why).
 * Loading a spec is cheap: no engine import, no render.
 */
export function inputKey(ws, id, all, engineH) {
  if (!all.includes(id)) return null;
  try {
    const type = isSceneAsset(ws.dir, id) ? 'scene' : isPropAsset(ws.dir, id) ? 'prop' : isVfxAsset(ws.dir, id) ? 'vfx' : isSpriteAsset(ws.dir, id) ? 'sprite' : 'character';
    const model = type === 'scene' ? loadScene(ws, id) : type === 'prop' ? loadProp(ws, id) : type === 'vfx' ? loadVfx(ws, id) : type === 'sprite' ? loadSprite(ws, id) : loadAsset(ws, id);
    return buildKey(ws, { id, type, sourceHash: model.sourceHash, engineHash: engineH });
  } catch { return null; }
}

/** one asset of build(): never throws; every failure becomes res.exit / res.error / res.status */
async function buildOne(ws, id, all, o, masks) {
  const res = { id, ok: false, exit: EXIT.OK, renderer: 'cpu', backend: null, gates: [], warnings: [], outputs: [], status: null, ms: {} };
  const fail = (e, status) => {
    if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; if (e.details) res.details = e.details; if (e.hint) res.hint = e.hint; }
    else { res.exit = EXIT.GATE; res.error = `render failed: ${e.message}`; res.gates.push({ id: 'render-ok', tier: 'T0', ok: false, first: e.message }); }
    res.status = status;
    return res;
  };
  if (all.includes(id) && isSceneAsset(ws.dir, id)) return buildScene(ws, id, o);   // M3: scenes (scene.mjs)
  if (all.includes(id) && isPropAsset(ws.dir, id)) return (await import('./prop.mjs')).buildProp(ws, id, o);   // M3: props (prop.mjs)
  let r;
  try {
    if (!all.includes(id)) throw new PxaError(`asset "${id}" not found (assets/${id}/asset.json)`, EXIT.USAGE);
    r = await renderAsset(ws, id);
  } catch (e) {
    return fail(e, e instanceof PxaError ? (e.code === EXIT.ENV ? 'environment error' : 'spec error') : 'render failed');
  }
  {
    const { model, gates, t } = r;
    res.gates = [{ id: 'render-ok', tier: 'T0', ok: true }, ...gates];
    res.warnings = r.warnings;
    res.quality = { tier: r.quality.tier, proportion: r.quality.proportion, q: r.quality.q };
    if (masks && model.type === 'character' && model.style.tier) masks.set(id, { tier: model.style.tier, masks: r.quality.masks });
    res.size = [r.sheet.width, r.sheet.height];
    res.rows = model.rows.length;
    res.frames = model.rows.reduce((s, x) => s + x.anim.frames, 0);
    res.pixels = r.manifest.texture.pixels;
    res.ms = { engine: ms(t.start, t.engine), spec: ms(t.engine, t.spec), render: ms(t.spec, t.render), verify: ms(t.render, t.verify), gates: ms(t.verify, t.gates), encode: ms(t.gates, t.encode) };
    const failed = res.gates.filter((g) => !g.ok);
    if (failed.length) { res.exit = EXIT.GATE; res.error = `gate ${failed[0].id} failed: ${failed[0].first ?? ''}`; res.hint = failed[0].fix; }
    const tw = now();
    const outDir = path.join(ws.outRoot, id);
    const pngPath = path.join(outDir, `${id}.png`), manPath = path.join(outDir, `${id}.pxa.json`);
    const normalPath = r.relief && path.join(outDir, r.manifest.normal.file);
    res.outputs = [pngPath, manPath, normalPath].filter(Boolean).map((p) => posix(path.relative(ws.outBase, p)));
    if (o.write !== false && !failed.length) {
      let plan;
      try {
        plan = planWrite(pngPath, manPath, r.pngBytes, r.manifest, o, { png: res.outputs[0], man: res.outputs[1] });
      } catch (e) {
        if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; res.hint = e.hint; res.status = 'conflict'; }
        else { res.exit = EXIT.ENV; res.error = `reading the existing outputs failed: ${e.message}`; res.status = 'write failed'; }
      }
      if (plan) {
        try {
          if (plan.action === 'write') {
            if (plan.warning) res.warnings.unshift(plan.warning);
            if (normalPath) writeAtomic(normalPath, r.relief);
            writeAtomic(pngPath, r.pngBytes);   // PNG first, manifest second (07 §3: the importer keeps old rects for a stale PNG)
            writeAtomic(manPath, r.text);
          }
          res.status = plan.action === 'unchanged' ? 'unchanged' : plan.note;
        } catch (e) {
          // disk full, read-only folder, a file held open past the retries: an environment problem of this asset only
          res.exit = EXIT.ENV; res.status = 'write failed';
          res.error = `writing ${res.outputs.join(' / ')} failed: ${e.code ?? ''} ${e.message}`.replace(/\s+/g, ' ');
          res.hint = 'check that the output folder is writable and not locked (Unity, a virus scanner), then build again';
        }
      }
    } else res.status = o.write === false ? 'not written (dry run)' : 'not written (gate failed)';
    res.ms.write = ms(tw, now());
    res.ms.total = ms(t.start, now());
    res.ok = res.exit === EXIT.OK;
  }
  return res;
}

/** most significant exit code of several assets: environment > usage > conflict > gate */
export function overallExit(results) {
  for (const c of [EXIT.ENV, EXIT.USAGE, EXIT.CONFLICT, EXIT.GATE]) if (results.some((r) => r.exit === c)) return c;
  return EXIT.OK;
}

/**
 * pxa preview: render, write build/<id>.preview.png (1× + 4× contact sheet) and build/<id>.preview.gif when ffmpeg exists.
 * Outputs in the game project are not touched.
 */
export async function preview(wsDir, id, o = {}) {
  const ws = loadWorkspace(wsDir);
  if (!listAssets(ws).includes(id)) throw new PxaError(`asset "${id}" not found (assets/${id}/asset.json)`, EXIT.USAGE);
  if (isSceneAsset(ws.dir, id)) return scrubDeep(await (await import('./scene-preview.mjs')).previewScene(ws, id, o), scrubRoots(ws.dir));   // M3
  if (isPropAsset(ws.dir, id)) return scrubDeep(await (await import('./prop.mjs')).previewProp(ws, id, o), scrubRoots(ws.dir));
  const r = await renderAsset(ws, id);
  const scale = o.scale ?? 4;
  const cs = contactSheet(r.sheet, scale);
  const file = path.join(ws.dir, 'build', `${id}.preview.png`);
  writeAtomic(file, r.png.encodePNG(cs, { alpha: false }));
  const files = [posix(path.relative(ws.dir, file))];
  let gif = null;
  if (o.gif !== false && hasFfmpeg()) {
    const gf = path.join(ws.dir, 'build', `${id}.preview.gif`);
    fs.mkdirSync(path.dirname(gf), { recursive: true });
    if (writeGif(gf, r.model, r.rows, r.png.encodePNG)) { gif = posix(path.relative(ws.dir, gf)); files.push(gif); }
  }
  const failed = r.gates.filter((g) => !g.ok);
  return { id, files, gif, ffmpeg: hasFfmpeg(), gates: r.gates, failed: failed.map((g) => g.id), warnings: r.warnings, size: [r.sheet.width, r.sheet.height] };
}
