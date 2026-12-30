// The prop asset type (M3 part 2, 05 §14): a GPU-lit object (barrel, crate, lamp, sign, plant) drawn by a small
// module on pxa's prop page (scripts/page/prop-page.js) in front of an empty sky, under a fixed key light from the
// style. The alpha is keyed on the depth view (sky = transparent). Optional idle loops (a flickering lamp, a swaying
// plant) are animations. Output: the same sprite sheet + manifest as a character (format "pxa-sheet", pack.mjs), so
// Unity imports it with the sheet path (stable sprite ids, one clip per animation).
// A prop meant for one scene (`light.from`, M3 part 4, 05 §14.4) renders in that scene's light instead: its LightEnv
// and palette read from the scene page, its lamps from where the prop stands (`light.at`), no outline, the scene's
// ppu, a scale gate against the scene's `scale.figure`, and an optional contact shadow (`shadow`).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { BANNED, loadStyle } from './spec.mjs';
import { sceneFiles, loadScene } from './scene.mjs';
import { loadEngine, engineHash } from './engine.mjs';
import { openScene, RUNTIME_HALO_ENV } from './scene-capture.mjs';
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
  for (const e of errors) if (e.path === 'normal') e.message = 'A prop cannot have a normal map. Use an object with a draw layer and set normal: true (references/vfx.md).';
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
  // a prop in a scene's light (05 §14.4): the scene must load (its spec, not its build)
  const L0 = a.light ?? {}, from = L0.from ?? null;
  let scene = null;
  if (from) {
    try { scene = loadScene(ws, from); } catch (e) { E('light.from', `scene "${from}": ${[e.message, ...(e.details ?? [])].join('; ')}`); }
    for (const k of ['intensity', 'ambient', 'warm']) if (L0[k] !== undefined) E(`light.${k}`, 'sets the standalone key light; with light.from the scene\'s light is used');
    if (scene && a.ppu !== undefined && a.ppu !== scene.ppu) E('ppu', `${a.ppu} differs from the scene's ${scene.ppu}: one prop px must be one scene px (leave ppu out)`);
  } else {
    for (const k of ['at', 'palette']) if (L0[k] !== undefined) E(`light.${k}`, 'needs light.from (a scene id)');
    if (a.height !== undefined) E('height', 'needs light.from: the scale comes from the scene\'s scale.figure');
  }
  const figure = scene?.spec.scale?.figure ?? null;
  if (scene && a.height !== undefined && !figure) E('height', `scene "${from}" has no scale.figure (the px height of a 1.75 m figure on its play plane)`);
  // default pivot: centre, 2 px above the bottom; with a shadow, high enough for the widest ellipse the cell allows
  const [w, h] = a.size, pivot = a.pivot ?? [Math.floor(w / 2), h - 2 - (a.shadow ? Math.ceil(0.15 * w * (a.shadow.spread ?? 1.15)) : 0)];
  if (pivot[0] < 1 || pivot[0] > w - 1) E('pivot[0]', `must be inside the cell (1..${w - 1})`);
  if (pivot[1] < 2 || pivot[1] > h - 1) E('pivot[1]', `must be 2..${h - 1}: the base row is pivot.y - 1 and the cell keeps a 1 px empty border`);
  // where the cell sits in the scene's frame: its pivot on `at`, else the middle
  const origin = scene ? (L0.at ? [L0.at[0] - pivot[0], L0.at[1] - pivot[1]] : [Math.floor((scene.view[0] - w) / 2), Math.floor((scene.view[1] - h) / 2)]) : null;
  if (scene && (origin[0] < 0 || origin[1] < 0 || origin[0] + w > scene.view[0] || origin[1] + h > scene.view[1]))
    E(L0.at ? 'light.at' : 'size', L0.at ? `[${L0.at}] puts the cell (${w}×${h}, pivot [${pivot}]) outside the scene's ${scene.view.join('×')} view` : `the cell ${w}×${h} is larger than the scene's ${scene.view.join('×')} view`);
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
  const ppu = scene?.ppu ?? a.ppu ?? style?.ppu ?? ws.defaults.ppu, padding = a.padding ?? ws.defaults.padding;
  const light = { intensity: 0.75, ambient: 0.34, warm: 0.3, ...a.light };
  const outline = (a.outline ?? (from ? 'none' : 'style')) === 'none' ? null : { color: style?.outline ? parseInt(String(style.outline).replace('#', ''), 16) : null };
  const shadow = a.shadow ? { mode: a.shadow.mode, alpha: a.shadow.alpha ?? 0.6, spread: a.shadow.spread ?? 1.15, offset: a.shadow.offset ?? [0, 0] } : null;
  const rows = anims.map((x) => ({ anim: { ...x, durs: new Array(x.frames).fill(1) }, view: 'side', facing: 'r', clip: x.name, prefix: `${id}__${x.name}` }));
  // the shadow sprite: one more sheet row, a sprite without a clip
  if (shadow?.mode === 'sprite') rows.push({ anim: { name: 'shadow', frames: 1, fps: 1, loop: true, durs: [1] }, sprite: true, view: 'side', facing: 'r', clip: null, prefix: `${id}__shadow` });
  // a scene with halo "runtime" (D-28) is baked without the engine bloom: its props too, so they match the layers they
  // stand on (and a change of halo rebuilds them; lightHash leaves the other light settings out)
  const runtimeHalo = scene?.lights?.halo === 'runtime';
  const sceneRef = scene ? { id: from, dir: scene.dir, module: scene.module, size: scene.view, at: L0.at ?? null, origin, palette: L0.palette ?? 'scene',
    sourceHash: runtimeHalo ? `${scene.lightHash}+halo-runtime` : (scene.lightHash ?? scene.sourceHash), ...(runtimeHalo ? { halo: 'runtime' } : {}) } : null;
  const expectH = figure && a.height !== undefined ? (figure * a.height) / 1.75 : null;
  return {
    id, type: 'prop', rel, dir, spec: a, module, size: [w, h], cell: [w, h], pivot, ppu, padding, seed: a.seed ?? 1, key, light, anims, rows,
    facing: { draw: 'right', flip: 'runtime' }, viewsDeclared: false, style: styleId, scene: sceneRef, outline, shadow, height: a.height ?? null, expectH, figure,
    sourceHash: jsonHash({ asset: stripNotes(a), files, page: sha256(lf(fs.readFileSync(PAGE, 'utf8'))), light: { key }, defaults: { padding, ppu, pivot }, outline,
      ...(sceneRef ? { scene: sceneRef.sourceHash } : {}) }),
  };
}

/**
 * the page files pxa serves for a prop: its page script and config. `sl` = the scene's light (sceneLight) for a prop
 * with light.from: its env and palette, and its lights moved so the scene point `at` falls on the prop's pivot.
 */
export function propPageFiles(model, sl = null) {
  const cfg = { module: model.module, size: model.size, seed: model.seed, key: model.key, light: model.light, outline: model.outline, anims: model.anims.map(({ name, frames, fps }) => ({ name, frames, fps })) };
  if (sl) {
    const [w, h] = model.size, [ox, oy] = model.scene.origin;
    // world px of the page = cell px: a scene light at view (x, y) is at (x − ox, y − oy); only `at` brings the lamps
    const lights = !model.scene.at ? [] : sl.lights.map((l) => ({ ...l, x: l.x - ox, y: l.y - oy }))
      .filter((l) => l.x + l.radius >= 0 && l.x - l.radius < w && l.y + l.radius >= 0 && l.y - l.radius < h);   // the ones that reach the cell
    cfg.scene = { id: model.scene.id, env: sl.env, colors: sl.palette, palette: model.scene.palette, lights, frame: { size: model.scene.size, origin: [ox, oy] } };
  }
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
  const sl = model.scene ? await sceneLight(ws, model.scene, png) : null;
  const s = await openScene({ sceneDir: model.dir, engineDir: path.join(ws.dir, '.pxa/engine'), size: model.scene ? model.scene.size : model.size, decodePNG: png.decodePNG, module: '__pxa/prop-page.js', extra: propPageFiles(model, sl),
    ...(model.scene?.halo === 'runtime' ? { env: RUNTIME_HALO_ENV } : {}) });
  // a view of the cell (in a scene's light the page renders the scene's frame: crop the cell at its origin)
  const grab = async (view) => {
    const c = await s.capture(view);
    if (!model.scene) return c.data;
    const [ox, oy] = model.scene.origin, out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) out.set(c.data.subarray(((oy + y) * c.width + ox) * 4, ((oy + y) * c.width + ox + w) * 4), y * w * 4);
    return out;
  };
  const keyed = async () => depthKey(await grab('final'), await grab('depth'));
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
        frames.push({ width: w, height: h, data: await keyed() });
      }
      if (a.frames > 1 && a.loop) {
        await s.seek(a.frames / a.fps);
        const end = await keyed();
        meas.seams.push({ anim: a.name, ...compareFrames(frames[0].data, end) });
      }
      rows.push({ frames });
    }
    t.render = now();
    await s.load([], { anim: model.anims[0].name });
    await s.seek(0);
    meas.deterministic = compareFrames(rows[0].frames[0].data, await keyed());
    t.verify = now();
    return { rows, meas, palette, gpu: s.gpu, captures: s.captures, t, sceneLight: sl };
  } finally {
    await s.close();
  }
}

const sceneLights = new Map();
/**
 * The light of a scene, read from its page at t = 0 with everything shown (05 §14.4): its LightEnv as set (not the
 * engine defaults), its palette, and the frame's lights in world px. One page load per scene and engine per process.
 * @returns {Promise<{ env: Record<string, any>, palette: number[], lights: any[] }>}
 */
export async function sceneLight(ws, ref, png) {
  const engineDir = path.join(ws.dir, '.pxa/engine'), k = `${ref.sourceHash}|${engineHash(engineDir)}`;
  if (sceneLights.has(k)) return sceneLights.get(k);
  let s;
  try {
    s = await openScene({ sceneDir: ref.dir, engineDir, size: ref.size, decodePNG: png.decodePNG, module: ref.module,
      ...(ref.halo === 'runtime' ? { env: RUNTIME_HALO_ENV, params: { halo: 'runtime' } } : {}) });
    await s.load([]);
    await s.seek(0);
    const info = await s.info(), l = await s.light();
    if (!info.palette?.length) throw new PxaError(`registers no palette (its env has no palette name): a prop cannot take its colours`, EXIT.USAGE);
    // halo "runtime": the prop page takes the scene's env without the bloom and breath, as the scene's layers were baked
    const env = ref.halo === 'runtime' ? { ...l.env, bloom: { ...(l.env?.bloom ?? {}), enabled: false }, lights: { ...(l.env?.lights ?? {}), breath: 0 } } : l.env;
    const out = { env, palette: info.palette, lights: l.lights };
    sceneLights.set(k, out);
    return out;
  } catch (e) {
    // say which page failed: the scene's (light.from), not the prop's
    if (e instanceof PxaError) throw new PxaError(`light.from scene "${ref.id}": ${e.message}`, e.code, { details: e.details, hint: e.hint });
    throw new Error(`light.from scene "${ref.id}": ${e.message}`);
  } finally {
    await s?.close();
  }
}

const luma = (c) => 0.2126 * ((c >> 16) & 255) + 0.7152 * ((c >> 8) & 255) + 0.0722 * (c & 255);

/**
 * A contact shadow for a prop frame: an ellipse centred on the base row under the prop's base (the widest opaque run
 * of its 3 lowest rows) × spread, height 0.3 × width; inner 55 % at alpha, the rim at alpha / 2, in `color`.
 * @returns {{ data: Uint8Array, clipped: boolean, base: number, rx: number, ry: number } | null} null = an empty frame
 */
export function contactShadow(f, w, h, sh, color) {
  let yb = -1;
  for (let y = h - 1; y >= 0 && yb < 0; y--) for (let x = 0; x < w; x++) if (f[(y * w + x) * 4 + 3] === 255) { yb = y; break; }
  if (yb < 0) return null;
  let x0 = w, x1 = -1;
  for (let y = Math.max(0, yb - 2); y <= yb; y++) for (let x = 0; x < w; x++) if (f[(y * w + x) * 4 + 3] === 255) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  const cx = (x0 + x1 + 1) / 2 + sh.offset[0], cy = yb + 0.5 + sh.offset[1];
  const rx = Math.max(1.5, ((x1 - x0 + 1) / 2) * sh.spread), ry = Math.max(1.5, rx * 0.3);
  const data = new Uint8Array(w * h * 4), a1 = Math.round(sh.alpha * 255), a2 = Math.round(sh.alpha * 127.5);
  let clipped = false;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
    const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2;
    if (d > 1) continue;
    if (x < 1 || y < 1 || x > w - 2 || y > h - 2) { clipped = true; continue; }   // the cell keeps its 1 px empty border
    const i = (y * w + x) * 4;
    data[i] = (color >> 16) & 255; data[i + 1] = (color >> 8) & 255; data[i + 2] = color & 255; data[i + 3] = d <= 0.55 ? a1 : a2;
  }
  return { data, clipped, base: yb, rx, ry };
}

/** add the shadow to the captured rows: baked under every frame, or one more row (the shadow sprite) */
export function applyShadow(model, cap) {
  if (!model.shadow) return null;
  const [w, h] = model.size, pal = cap.palette?.length ? cap.palette : [0];
  const color = pal.reduce((m, c) => (luma(c) < luma(m) ? c : m), pal[0]);   // the darkest palette colour
  const sh = contactShadow(cap.rows[0].frames[0].data, w, h, model.shadow, color);
  if (!sh) {
    if (model.shadow.mode === 'sprite') cap.rows.push({ frames: [{ width: w, height: h, data: new Uint8Array(w * h * 4) }] });   // keep rows = model.rows (the shadow gate fails)
    return null;
  }
  if (model.shadow.mode === 'sprite') cap.rows.push({ frames: [{ width: w, height: h, data: sh.data }] });
  else for (const r of cap.rows) for (const f of r.frames) {
    for (let i = 0; i < f.data.length; i += 4) if (!f.data[i + 3] && sh.data[i + 3]) f.data.set(sh.data.subarray(i, i + 4), i);
  }
  return { color, clipped: sh.clipped, rx: sh.rx, ry: sh.ry };
}

/** drawn height of a frame: from its top opaque row to its base row (opaque = alpha 255: a baked shadow is not the prop) */
export function drawnHeight(f, w, h) {
  let top = -1, bot = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (f[(y * w + x) * 4 + 3] === 255) { if (top < 0) top = y; bot = y; break; }
  return top < 0 ? 0 : bot - top + 1;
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
      if ((x === 0 || y === 0 || x === w - 1 || y === h - 1) && !edge) edge = `${model.rows[ri].anim.name} frame ${fi} at (${x}, ${y})`;
    }
    if (!n && !empty) empty = `${model.rows[ri].anim.name} frame ${fi}`;
  }));
  g('not-empty', 'T0', !empty, empty ? { first: `${empty} has no opaque px`, fix: 'paint() draws nothing in the cell (z must be nearer than the sky)' } : {});
  g('fits-cell', 'T0', !edge, edge ? { first: `opaque px on the cell border: ${edge}`, fix: 'the prop is cut off: make size larger or draw it smaller' } : {});
  const allowed = cap.palette?.length ? new Set(cap.palette) : null, foreign = allowed ? [...used].filter((c) => !allowed.has(c)) : [];
  g('palette', 'T0', used.size <= 256 && !foreign.length, { colors: used.size, budget: 256, ...(allowed ? {} : { level: 'warn', note: 'the module registered no ramps: not checked' }),
    ...(used.size > 256 ? { first: `${used.size} colours > 256` } : foreign.length ? { first: `${foreign.length} colour(s) outside the module's ramps`, fix: 'an unsnapped colour' } : {}) });
  if (model.expectH) {
    const d = cap.drawnH, e = model.expectH, off = Math.abs(d - e) / e;
    g('scale', 'T1', off <= 0.12, { drawn: d, expected: Math.round(e * 10) / 10, ...(off > 0.12 ? { first: `drawn ${d} px tall, expected ${Math.round(e)} px (height ${model.height} m × figure ${model.figure} px / 1.75 m) ± 12 %`, fix: 'draw the prop at the expected size (and fit size / pivot), or correct height' } : {}) });
  }
  if (model.shadow) g('shadow', 'T0', !!cap.shadow && !cap.shadow.clipped, !cap.shadow ? { first: 'no opaque px to put a shadow under' } : cap.shadow.clipped ? { first: `the shadow ellipse (${Math.round(2 * cap.shadow.rx)}×${Math.round(2 * cap.shadow.ry)} px) is cut by the cell border`, fix: 'more room under and beside the base: larger size, pivot higher, or a smaller shadow.spread' } : {});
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
  cap.drawnH = drawnHeight(cap.rows[0].frames[0].data, model.size[0], model.size[1]);
  cap.shadow = applyShadow(model, cap);
  const sheet = packSheet(model, cap.rows);
  const pngBytes = png.encodePNG({ width: sheet.width, height: sheet.height, data: sheet.data }, { alpha: true });
  const used = new Set();
  for (let i = 0; i < sheet.data.length; i += 4) if (sheet.data[i + 3]) used.add((sheet.data[i] << 16) | (sheet.data[i + 1] << 8) | sheet.data[i + 2]);
  const extra = {};
  if (model.scene) extra.light = { from: model.scene.id, ...(model.scene.at ? { at: [...model.scene.at] } : {}) };
  if (cap.shadow) extra.shadow = model.shadow.mode === 'sprite' ? { mode: 'sprite', sprite: `${id}__shadow`, blend: 'over', below: true } : { mode: 'baked', blend: 'over' };
  const { manifest, text } = makeManifest(model, sheet, { pngSha: sha256(pngBytes), palette: [...used].sort((a, b) => a - b), engine: { version: ws.project.engine.version, hash }, renderer: 'gpu', gpu: cap.gpu,
    ...(cap.shadow ? { alpha: 'soft' } : {}), extra });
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
    // the animations only: a shadow sprite row is no clip
    const keep = r.model.rows.map((x, i) => (x.sprite ? -1 : i)).filter((i) => i >= 0);
    if (writeGif(gf, { ...r.model, rows: keep.map((i) => r.model.rows[i]) }, keep.map((i) => r.rows[i]), r.png.encodePNG)) { gif = rel(gf); files.push(gif); }
  }
  const failed = r.gates.filter((g) => !g.ok && g.level !== 'warn');
  return { id, type: 'prop', files, gif, ffmpeg: hasFfmpeg(), gates: r.gates, failed: failed.map((g) => g.id), warnings: r.warnings, size: [r.sheet.width, r.sheet.height] };
}
