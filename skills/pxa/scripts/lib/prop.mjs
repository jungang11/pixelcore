// The prop asset type (M3 part 2, 05 §14): a GPU-lit object (barrel, crate, lamp, sign, plant) drawn by a small
// module on pxa's prop page (scripts/page/prop-page.js) in front of an empty sky, under a fixed key light from the
// style. The alpha is keyed on the depth view (sky = transparent). Optional idle loops (a flickering lamp, a swaying
// plant) are animations. Output: the same sprite sheet + manifest as a character (format "pxa-sheet", pack.mjs), so
// Unity imports it with the sheet path (stable sprite ids, one clip per animation).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { BANNED, loadStyle } from './spec.mjs';
import { sceneFiles } from './scene.mjs';
import { loadEngine, engineHash } from './engine.mjs';
import { openScene } from './scene-capture.mjs';
import { compareFrames } from './scene-decompose.mjs';
import { packSheet, makeManifest } from './pack.mjs';
import { manifestClean } from './gates.mjs';
import { planWrite } from './build.mjs';
import { contactSheet, writeGif, hasFfmpeg } from './preview.mjs';
import { writeAtomic } from './io.mjs';
import { PxaError, EXIT, isId, lf, jsonHash, posix, sha256, now } from './util.mjs';

const PAGE = path.join(path.dirname(fileURLToPath(import.meta.url)), '../page/prop-page.js');

export { isPropAsset } from './prop-type.mjs';

const stripNotes = (v) => {
  if (Array.isArray(v)) return v.map(stripNotes);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'notes').map(([k, x]) => [k, stripNotes(x)]));
  return v;
};

/**
 * Load and check a prop spec. Throws PxaError(USAGE) with every problem found.
 * @param {{ dir: string, defaults: any }} ws @param {string} id
 */
export function loadProp(ws, id) {
  const rel = `assets/${id}/asset.json`, dir = path.join(ws.dir, 'assets', id);
  let a;
  try { const t = fs.readFileSync(path.join(dir, 'asset.json'), 'utf8'); a = JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); } catch (e) {
    throw new PxaError(`${rel}: ${e.code === 'ENOENT' ? 'not found' : `invalid JSON (${e.message})`}`, EXIT.USAGE);
  }
  const errors = validate(loadSchema('prop'), a);
  if (errors.length) throw new PxaError(`${rel}: ${errors.length} schema error(s)`, EXIT.USAGE, { details: formatErrors(rel, errors) });
  const errs = [], E = (p, m) => errs.push(`${rel}: ${p}: ${m}`);
  if (a.id !== id) E('id', `"${a.id}" must equal the folder name "${id}"`);
  const module = a.module ?? 'prop.js';
  if (!fs.existsSync(path.join(dir, module))) E('module', `${module} not found next to asset.json`);
  // the style gives the light direction (and the default ppu); checked as for characters
  const styleId = a.style ?? ws.defaults.style;
  let style = null;
  try { style = loadStyle(ws, styleId); } catch (e) { E('style', [e.message, ...(e.details ?? [])].join('; ')); }
  const key = style?.light ?? [-0.55, -0.83];
  const [w, h] = a.size, pivot = a.pivot ?? [Math.floor(w / 2), h - 2];
  if (pivot[0] < 1 || pivot[0] > w - 1) E('pivot[0]', `must be inside the cell (1..${w - 1})`);
  if (pivot[1] < 2 || pivot[1] > h - 1) E('pivot[1]', `must be 2..${h - 1}: the base row is pivot.y - 1 and the cell keeps a 1 px empty border`);
  const anims = (a.animations ?? [{ name: 'idle' }]).map((x) => ({ name: x.name, frames: x.frames ?? 1, fps: x.fps ?? 8, loop: x.loop ?? true }));
  const seen = new Set();
  anims.forEach((x, i) => { if (seen.has(x.name)) E(`animations[${i}].name`, `"${x.name}" twice`); seen.add(x.name); });
  // the module and every file it may load (the page serves the whole folder) must be deterministic (05 §4.5)
  const files = fs.existsSync(dir) ? sceneFiles(dir) : {};
  for (const [r, text] of Object.entries(files)) {
    if (!/\.m?js$/.test(r)) continue;
    for (const [re, what] of BANNED) {
      const m = re.exec(text);
      if (m) E(r, `line ${text.slice(0, m.index).split('\n').length}: ${what} is not allowed in a prop module (outputs must be deterministic)`);
    }
  }
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });
  const ppu = a.ppu ?? style?.ppu ?? ws.defaults.ppu, padding = a.padding ?? ws.defaults.padding;
  const light = { intensity: 0.75, ambient: 0.34, warm: 0.3, ...a.light };
  const rows = anims.map((x) => ({ anim: { ...x, durs: new Array(x.frames).fill(1) }, view: 'side', facing: 'r', clip: x.name, prefix: `${id}__${x.name}` }));
  return {
    id, type: 'prop', rel, dir, spec: a, module, size: [w, h], cell: [w, h], pivot, ppu, padding, seed: a.seed ?? 1, key, light, anims, rows,
    facing: { draw: 'right', flip: 'runtime' }, viewsDeclared: false, style: styleId,
    sourceHash: jsonHash({ asset: stripNotes(a), files, page: sha256(lf(fs.readFileSync(PAGE, 'utf8'))), light: { key }, defaults: { padding, ppu, pivot } }),
  };
}

/** the page files pxa serves for a prop: its page script and config */
export function propPageFiles(model) {
  const cfg = { module: model.module, size: model.size, seed: model.seed, key: model.key, light: model.light, anims: model.anims.map(({ name, frames, fps }) => ({ name, frames, fps })) };
  return { '/__pxa/prop-page.js': fs.readFileSync(PAGE, 'utf8'), '/__pxa/prop.json': JSON.stringify(cfg) };
}

/** alpha from the depth view: depth byte 0 = sky = transparent (02 V-05, V-08) */
export function depthKey(final, depth) {
  const out = new Uint8Array(final.length);
  for (let i = 0; i < out.length; i += 4) {
    if (!depth[i]) continue;
    out[i] = final[i]; out[i + 1] = final[i + 1]; out[i + 2] = final[i + 2]; out[i + 3] = 255;
  }
  return out;
}

/**
 * Every frame of every animation, keyed; a second load for determinism; t = T against t = 0 for loops.
 * @returns {Promise<{ rows: { frames: { data: Uint8Array }[] }[], meas: any, palette: number[] | null, gpu: string, captures: number, t: any }>}
 */
export async function captureProp(ws, model, png) {
  const t = { start: now() };
  const [w, h] = model.size;
  const s = await openScene({ sceneDir: model.dir, engineDir: path.join(ws.dir, '.pxa/engine'), size: model.size, decodePNG: png.decodePNG, module: '__pxa/prop-page.js', extra: propPageFiles(model) });
  try {
    const rows = [], meas = { seams: [] };
    let palette = null;
    for (const a of model.anims) {
      await s.load([], { anim: a.name });
      if (!palette) palette = (await s.info()).palette;
      if (!t.engine) t.engine = now();
      const frames = [];
      for (let k = 0; k < a.frames; k++) {
        await s.seek(k / a.fps);
        frames.push({ width: w, height: h, data: depthKey((await s.capture('final')).data, (await s.capture('depth')).data) });
      }
      if (a.frames > 1 && a.loop) {
        await s.seek(a.frames / a.fps);
        const end = depthKey((await s.capture('final')).data, (await s.capture('depth')).data);
        meas.seams.push({ anim: a.name, ...compareFrames(frames[0].data, end) });
      }
      rows.push({ frames });
    }
    t.render = now();
    await s.load([], { anim: model.anims[0].name });
    await s.seek(0);
    meas.deterministic = compareFrames(rows[0].frames[0].data, depthKey((await s.capture('final')).data, (await s.capture('depth')).data));
    t.verify = now();
    return { rows, meas, palette, gpu: s.gpu, captures: s.captures, t };
  } finally {
    await s.close();
  }
}

/** the prop gates (06 §5 style) */
export function propGates(model, cap, manifestText) {
  const gates = [], g = (id, tier, ok, extra = {}) => gates.push({ id, tier, ok, ...extra });
  const [w, h] = model.size;
  g('deterministic', 'T0', cap.meas.deterministic.pctDiffer === 0, cap.meas.deterministic.pctDiffer ? { first: `${cap.meas.deterministic.pctDiffer.toFixed(3)} % px differ between two loads`, fix: 'the module uses time or randomness outside the loop clock' } : {});
  const badSeam = cap.meas.seams.find((x) => x.pctDiffer > 0);
  g('seam', 'T1', !badSeam, badSeam ? { first: `${badSeam.anim}: frame T differs from frame 0 in ${badSeam.pctDiffer.toFixed(2)} % px`, fix: 'every period must divide the loop: use api.cycle(t, n) or api.T' } : {});
  let empty = null, edge = null;
  const used = new Set();
  cap.rows.forEach((r, ri) => r.frames.forEach((f, fi) => {
    let n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!f.data[i + 3]) continue;
      n++; used.add((f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]);
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && !edge) edge = `${model.anims[ri].name} frame ${fi} at (${x}, ${y})`;
    }
    if (!n && !empty) empty = `${model.anims[ri].name} frame ${fi}`;
  }));
  g('not-empty', 'T0', !empty, empty ? { first: `${empty} has no opaque px`, fix: 'paint() draws nothing in the cell (z must be nearer than the sky)' } : {});
  g('fits-cell', 'T0', !edge, edge ? { first: `opaque px on the cell border: ${edge}`, fix: 'the prop is cut off: make size larger or draw it smaller' } : {});
  const allowed = cap.palette?.length ? new Set(cap.palette) : null, foreign = allowed ? [...used].filter((c) => !allowed.has(c)) : [];
  g('palette', 'T0', used.size <= 256 && !foreign.length, { colors: used.size, budget: 256, ...(allowed ? {} : { level: 'warn', note: 'the module registered no ramps: not checked' }),
    ...(used.size > 256 ? { first: `${used.size} colours > 256` } : foreign.length ? { first: `${foreign.length} colour(s) outside the module's ramps`, fix: 'an unsnapped colour' } : {}) });
  const still = model.anims.filter((a, i) => a.frames > 1 && cap.rows[i].frames.every((f) => Buffer.compare(f.data, cap.rows[i].frames[0].data) === 0)).map((a) => a.name);
  g('frames-differ', 'T2', !still.length, still.length ? { level: 'warn', first: `${still.join(', ')}: every frame is the same`, fix: 'frame() draws nothing that changes with t, or set frames: 1' } : {});
  gates.push(manifestClean(manifestText));
  return gates;
}

const ms = (a, b) => Math.round((b - a) * 10) / 10;

/** render a prop: model, rows, sheet, manifest, gates (build, check and preview share it) */
export async function renderProp(ws, id) {
  const t0 = now();
  const model = loadProp(ws, id);
  const { png } = await loadEngine(ws.dir);
  if (!ws.project.engine) throw new PxaError('pxa.project.json has no engine block', EXIT.ENV, { hint: 'run `pxa init` in the workspace' });
  const hash = engineHash(path.join(ws.dir, '.pxa/engine'));
  const ts = now();
  const cap = await captureProp(ws, model, png);
  const sheet = packSheet(model, cap.rows);
  const pngBytes = png.encodePNG({ width: sheet.width, height: sheet.height, data: sheet.data }, { alpha: true });
  const used = new Set();
  for (let i = 0; i < sheet.data.length; i += 4) if (sheet.data[i + 3]) used.add((sheet.data[i] << 16) | (sheet.data[i + 1] << 8) | sheet.data[i + 2]);
  const { manifest, text } = makeManifest(model, sheet, { pngSha: sha256(pngBytes), palette: [...used].sort((a, b) => a - b), engine: { version: ws.project.engine.version, hash }, renderer: 'gpu', gpu: cap.gpu });
  const tg = now();
  const gates = [{ id: 'render-ok', tier: 'T0', ok: true }, ...propGates(model, cap, text)];
  const warnings = [];
  if (hash !== ws.project.engine.hash) warnings.push('.pxa/engine differs from engine.hash in pxa.project.json (pinned engine edited?)');
  for (const x of gates) if (x.level === 'warn' && (x.note || x.first)) warnings.push(`${x.id}: ${x.note ?? x.first}`);
  return { model, rows: cap.rows, sheet, pngBytes, manifest, text, gates, warnings, png, cap,
    ms: { spec: ms(t0, ts), engine: ms(ts, cap.t.engine), render: ms(cap.t.engine, cap.t.render), verify: ms(cap.t.render, cap.t.verify), gates: ms(tg, now()), encode: ms(cap.t.verify, tg) } };
}

/**
 * pxa build / check of one prop. Never throws (as buildOne / buildScene).
 * @param {any} ws @param {string} id @param {{ force?: boolean, adopt?: boolean, write?: boolean }} o
 */
export async function buildProp(ws, id, o = {}) {
  const res = { id, type: 'prop', ok: false, exit: EXIT.OK, renderer: 'gpu', backend: null, gates: [], warnings: [], outputs: [], status: null, ms: {} };
  const t0 = now();
  let r;
  try {
    r = await renderProp(ws, id);
  } catch (e) {
    if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; if (e.details) res.details = e.details; if (e.hint) res.hint = e.hint; res.status = e.code === EXIT.ENV ? 'environment error' : e.code === EXIT.USAGE ? 'spec error' : 'render failed'; }
    else { res.exit = EXIT.GATE; res.error = `render failed: ${e.message}`; res.gates.push({ id: 'render-ok', tier: 'T0', ok: false, first: e.message }); res.status = 'render failed'; }
    res.ms.total = ms(t0, now());
    return res;
  }
  res.backend = r.cap.gpu;
  res.gates = r.gates;
  res.warnings = r.warnings;
  res.size = [r.sheet.width, r.sheet.height];
  res.rows = r.model.rows.length;
  res.frames = r.model.anims.reduce((s, a) => s + a.frames, 0);
  res.ms = r.ms;
  const failed = res.gates.filter((x) => !x.ok && x.level !== 'warn');
  if (failed.length) { res.exit = EXIT.GATE; res.error = `gate ${failed[0].id} failed: ${failed[0].first ?? ''}`; res.hint = failed[0].fix; }
  const tw = now();
  const outDir = path.join(ws.outRoot, id), pngPath = path.join(outDir, `${id}.png`), manPath = path.join(outDir, `${id}.pxa.json`);
  const rel = (f) => posix(path.relative(ws.outBase, f));
  res.outputs = [rel(pngPath), rel(manPath)];
  if (o.write !== false && !failed.length) {
    try {
      const plan = planWrite(pngPath, manPath, r.pngBytes, r.manifest, o, { png: rel(pngPath), man: rel(manPath) });
      if (plan.action === 'write') { writeAtomic(pngPath, r.pngBytes); writeAtomic(manPath, r.text); }   // PNG first, manifest last (07 §3)
      res.status = plan.action === 'unchanged' ? 'unchanged' : plan.note;
    } catch (e) {
      if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; res.hint = e.hint; res.status = 'conflict'; }
      else { res.exit = EXIT.ENV; res.status = 'write failed'; res.error = `writing the prop outputs failed: ${e.code ?? ''} ${e.message}`.replace(/\s+/g, ' '); }
    }
  } else res.status = o.write === false ? 'not written (dry run)' : 'not written (gate failed)';
  res.ms.write = ms(tw, now());
  res.ms.total = ms(t0, now());
  res.ok = res.exit === EXIT.OK;
  return res;
}

/** pxa preview of a prop: build/<id>.preview.png (1× + scale× sheet on a checker) and .preview.gif (every animation) */
export async function previewProp(ws, id, o = {}) {
  const r = await renderProp(ws, id);
  const file = path.join(ws.dir, 'build', `${id}.preview.png`), rel = (f) => posix(path.relative(ws.dir, f));
  writeAtomic(file, r.png.encodePNG(contactSheet(r.sheet, o.scale ?? 4), { alpha: false }));
  const files = [rel(file)];
  let gif = null;
  if (o.gif !== false && hasFfmpeg()) {
    const gf = path.join(ws.dir, 'build', `${id}.preview.gif`);
    fs.mkdirSync(path.dirname(gf), { recursive: true });
    if (writeGif(gf, r.model, r.rows, r.png.encodePNG)) { gif = rel(gf); files.push(gif); }
  }
  const failed = r.gates.filter((g) => !g.ok && g.level !== 'warn');
  return { id, type: 'prop', files, gif, ffmpeg: hasFfmpeg(), gates: r.gates, failed: failed.map((g) => g.id), warnings: r.warnings, size: [r.sheet.width, r.sheet.height] };
}
