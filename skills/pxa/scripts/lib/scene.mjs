// The scene asset type (M3, 05 §13): spec → GPU captures of the scene page → decomposition (scene-decompose.mjs) →
// gates → textures + manifest (scene-pack.mjs) → atomic write with overwrite protection (05 §8, as for sheets).
import fs from 'node:fs';
import path from 'node:path';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { BANNED } from './spec.mjs';
import { loadEngine, engineHash } from './engine.mjs';
import { openScene, RUNTIME_HALO_ENV } from './scene-capture.mjs';
import { emissiveMask, sceneLights, cropGlowForScroll, lightsImage } from './scene-lights.mjs';
import { createDecomposer, recompose, compareFrames, cropForScroll, scrollCover, scrollMargin, pageEnds } from './scene-decompose.mjs';
import { makeSceneManifest, verifySceneIntegrity, sceneManifestProblems, SCENE_FORMAT } from './scene-pack.mjs';
import { manifestClean } from './gates.mjs';
import { writeAtomic, readIf } from './io.mjs';
import { PxaError, EXIT, isId, lf, jsonHash, posix, sha256, now } from './util.mjs';

/** true when assets/<id>/asset.json says type "scene" (anything unreadable is left to the character path) */
export function isSceneAsset(wsDir, id) {
  if (!isId(id)) return false;
  try {
    const t = fs.readFileSync(path.join(wsDir, 'assets', id, 'asset.json'), 'utf8');
    return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t)?.type === 'scene';
  } catch { return false; }
}

const stripNotes = (v) => {
  if (Array.isArray(v)) return v.map(stripNotes);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'notes').map(([k, x]) => [k, stripNotes(x)]));
  return v;
};

/** text files of the scene folder (sorted, POSIX relative), LF-normalised; binary files by sha256 */
export function sceneFiles(dir) {
  const out = {};
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile() && r !== 'asset.json') {
        const buf = fs.readFileSync(path.join(d, e.name));
        out[r] = /\.(m?js|json|html|css|txt|md)$/i.test(e.name) ? lf(buf.toString('utf8')) : `sha256:${sha256(buf)}`;
      }
    }
  };
  walk(dir, '');
  return out;
}

/**
 * Load and check a scene spec. Throws PxaError(USAGE) with every problem found.
 * @param {{ dir: string, defaults: any }} ws @param {string} id
 */
export function loadScene(ws, id) {
  const rel = `assets/${id}/asset.json`, dir = path.join(ws.dir, 'assets', id);
  let a;
  try { const t = fs.readFileSync(path.join(dir, 'asset.json'), 'utf8'); a = JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); } catch (e) {
    throw new PxaError(`${rel}: ${e.code === 'ENOENT' ? 'not found' : `invalid JSON (${e.message})`}`, EXIT.USAGE);
  }
  const errors = validate(loadSchema('scene'), a);
  if (errors.length) throw new PxaError(`${rel}: ${errors.length} schema error(s)`, EXIT.USAGE, { details: formatErrors(rel, errors) });
  const errs = [], E = (p, m) => errs.push(`${rel}: ${p}: ${m}`);
  if (a.id !== id) E('id', `"${a.id}" must equal the folder name "${id}"`);
  if (a.scroll && a.size[0] + scrollMargin(2, a.scroll.x) > ws.defaults.maxTextureSize) E('scroll.x', `the page would be up to ${a.size[0] + scrollMargin(2, a.scroll.x)} px wide (size + the travel × parallax up to 2), over maxTextureSize ${ws.defaults.maxTextureSize}`);
  const module = a.module ?? 'main.js';
  if (!fs.existsSync(path.join(dir, module))) E('module', `${module} not found next to asset.json`);
  // no loop = a static background: one frame (t = 0), nothing may move
  const still = !a.loop, loop = a.loop ?? { seconds: 0, fps: 1 };
  const N = still ? 1 : Math.round(loop.seconds * loop.fps);
  if (!still && Math.abs(N - loop.seconds * loop.fps) > 1e-9) E('loop', `seconds × fps must be a whole number of frames (${loop.seconds} × ${loop.fps})`);
  // an fx that follows a light (D-30) is added light in linear unless its mode says otherwise
  const movers = a.movers ?? [], fx = (a.fx ?? []).map((x) => (x.follows && !x.mode ? { ...x, mode: 'add-linear' } : x)), seen = new Set();
  if (still && (movers.length || fx.length)) E('loop', 'a scene without a loop is a static background: movers and fx need a loop');
  for (const [k, list] of [['movers', movers], ['fx', fx]]) {
    list.forEach((x, i) => {
      if (seen.has(x.id)) E(`${k}[${i}].id`, `"${x.id}" is used twice (movers and fx share the hide= ids)`);
      seen.add(x.id);
      if (k === 'movers' && x.steps !== undefined && N % x.steps) E(`${k}[${i}].steps`, `${x.steps} does not divide the ${N} loop frames (equal holds)`);
      if (k === 'movers' && seen.has(`${x.id}_light`)) E(`${k}[${i}].id`, `"${x.id}_light" is the name of its influence element`);
      if (k === 'fx' && x.follows && !a.lights) E(`${k}[${i}].follows`, `"${x.follows}" is a scene light: turn on "lights" (its band is only known then)`);
    });
  }
  // the page and the files it loads must be deterministic (05 §4.5): the same banned calls as a custom module
  const files = fs.existsSync(dir) ? sceneFiles(dir) : {};
  for (const [r, text] of Object.entries(files)) {
    if (!/\.m?js$/.test(r)) continue;
    for (const [re, what] of BANNED) {
      const m = re.exec(text);
      if (m) E(r, `line ${text.slice(0, m.index).split('\n').length}: ${what} is not allowed in a scene page (outputs must be deterministic)`);
    }
  }
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });
  const ppu = a.ppu ?? ws.defaults.ppu, padding = a.padding ?? ws.defaults.padding;
  // scene lights (D-28): off unless asked for; then halo / glow / reach with their defaults
  const lt = a.lights === true ? {} : a.lights;
  const lights = lt ? { halo: lt.halo ?? 'baked', glow: lt.glow ?? true, reach: lt.reach ?? 16 } : null;
  return {
    lights,
    // size = the bake (a scrolling scene's grows to the bake width in captureScene); view = what the camera shows
    id, type: 'scene', rel, dir, spec: a, module, size: [...a.size], view: [...a.size], scroll: a.scroll ?? null, loop, still, N, movers, fx, ppu, padding,
    maxTextureSize: ws.defaults.maxTextureSize,
    gates: { maxRecomposeError: 2, maxMemoryMB: 64, ...a.gates },
    // `layout` is the Unity layout editor's data (D-32): what it may move changes no output
    sourceHash: jsonHash({ asset: stripNotes(withoutLayout(a)), files, defaults: { padding, ppu } }),
    // what props built in this scene's light depend on: the spec without `lights` (export-only; the bake is the same)
    lightHash: jsonHash({ asset: stripNotes(withoutLights(withoutLayout(a))), files, defaults: { padding, ppu } }),
  };
}

/**
 * fx that belong to a light (spec `follows`, D-30) move with the light's band, not with the layer behind them: a lamp's
 * haze or sparks stay on the lamp when the camera moves. An `over` fx carries the px behind it, so it should be added
 * light (`add-linear`, the default for a following fx).
 */
export function followLights(model, dec) {
  for (const x of model.fx) {
    if (!x.follows) continue;
    const l = (dec.lights ?? []).find((q) => q.id === x.follows);
    if (!l) throw new PxaError(`fx ${x.id}: follows "${x.follows}", but the scene has no light with that id (lights: ${(dec.lights ?? []).map((q) => q.id).join(', ') || 'none'})`, EXIT.USAGE);
    const e = dec.elements.find((q) => q.id === x.id && q.kind === 'fx');
    if (!e) continue;   // empty fx: already warned
    e.parallax = [...l.parallax];
    e.light = l.id;
    if (e.blend === 'over') dec.warnings.push(`fx ${x.id}: follows ${l.id} but is "over": it carries the px behind it, which then move against the layer (use mode "add-linear")`);
  }
}

/** the scene spec without its `layout` key (editor data, D-32; same object when there is none) */
const withoutLayout = (a) => { if (!('layout' in a)) return a; const { layout, ...rest } = a; return rest; };
/** the scene spec without its `lights` key (same object when there is none) */
const withoutLights = ({ lights, normal, ...rest }) => rest;

/**
 * Decide what to do with existing outputs (05 §8, scene form): every listed PNG must still match the old manifest.
 * @returns {{ action: 'write' | 'unchanged', note?: string, stale: string[] }}
 */
export function planSceneWrite(outDir, manPath, files, manifest, o, show = (f) => f) {
  const manText = readIf(manPath, 'utf8');
  const exist = files.filter((f) => fs.existsSync(path.join(outDir, f.file)));
  if (manText === null) {
    if (exist.length && !o.force && !o.adopt) {
      throw new PxaError(`${show(exist[0].file)} already exists and was not written by pxa`, EXIT.CONFLICT, { hint: '--adopt takes it over (overwrites), --force ignores every protection' });
    }
    return { action: 'write', note: exist.length ? (o.force ? 'forced' : 'adopted') : 'new', stale: [] };
  }
  if (o.force) return { action: 'write', note: 'forced', stale: [] };
  let old;
  try { old = JSON.parse(manText.charCodeAt(0) === 0xfeff ? manText.slice(1) : manText); } catch {
    throw new PxaError(`${show(path.basename(manPath))} exists but is not valid JSON (damaged or edited by hand)`, EXIT.CONFLICT, { hint: 'restore it from VCS, or --force to overwrite it' });
  }
  if (!old || old.format !== SCENE_FORMAT) {
    if (o.adopt) return { action: 'write', note: 'adopted', stale: [] };
    throw new PxaError(`${show(path.basename(manPath))} exists and was not written by pxa for a scene`, EXIT.CONFLICT, { hint: '--adopt takes it over (overwrites), --force ignores every protection' });
  }
  if (!verifySceneIntegrity(old)) throw new PxaError(`${show(path.basename(manPath))} was edited by hand (integrity mismatch)`, EXIT.CONFLICT, { hint: 'restore it from VCS, or --force to overwrite' });
  const oldTex = new Map();
  for (const t of old.textures ?? []) {
    oldTex.set(t.file, t);
    if (t.normal) oldTex.set(t.normal.file, t.normal);
  }
  for (const t of oldTex.values()) {
    const b = readIf(path.join(outDir, t.file));
    if (b !== null && sha256(b) !== t.sha256) throw new PxaError(`${show(t.file)} was edited by hand (sha256 differs from the manifest)`, EXIT.CONFLICT, { hint: 'restore it, or --force to overwrite' });
  }
  for (const f of exist) if (!oldTex.has(f.file) && !o.adopt) throw new PxaError(`${show(f.file)} already exists and is not in the previous manifest`, EXIT.CONFLICT, { hint: '--adopt takes it over (overwrites), --force ignores every protection' });
  const stale = [...oldTex.keys()].filter((f) => !files.some((x) => x.file === f) && fs.existsSync(path.join(outDir, f)));
  const same = old.integrity === manifest.integrity && files.every((f) => { const b = readIf(path.join(outDir, f.file)); return b !== null && sha256(b) === sha256(f.bytes); });
  return same ? { action: 'unchanged', stale } : { action: 'write', note: 'updated', stale };
}

const ms = (a, b) => Math.round((b - a) * 10) / 10;

/**
 * Every capture of a scene build, the decomposition and the gate measurements.
 * @param {any} ws @param {any} model @param {{ decodePNG: Function }} png @param {(s: string) => void} [log]
 */
export async function captureScene(ws, model, png, log = () => {}) {
  const t = { start: now() };
  const { N } = model, fps = model.loop.fps, T = model.loop.seconds, [VW, H] = model.view, sx = model.scroll?.x ?? 0;
  let W = VW;
  const items = [...model.movers.map((m) => m.id), ...model.fx.map((x) => x.id)];
  // a scrolling scene renders wider than its view (the page reads ?width=): view + the travel × the largest parallax
  const MAXP = 2, viewport = sx ? [VW + scrollMargin(MAXP, sx), H] : model.view;
  // scene lights (D-28) with halo "runtime": no engine bloom on any capture, and the page is told (halo=runtime)
  const runtimeHalo = model.lights?.halo === 'runtime', LT = !!model.lights;
  const s = await openScene({ sceneDir: model.dir, engineDir: path.join(ws.dir, '.pxa/engine'), size: model.view, viewport, params: { ...(sx ? { width: String(VW) } : {}), ...(runtimeHalo ? { halo: 'runtime' } : {}) },
    decodePNG: png.decodePNG, module: model.module, ...(runtimeHalo ? { env: RUNTIME_HALO_ENV } : {}) });
  const meas = {};
  try {
    await s.load(items);
    let info = await s.info();
    if (sx) {
      const pmax = Math.max(1, ...info.classes.filter((c) => c.kind !== 'sky').map((c) => Math.abs(c.px)));
      if (pmax > MAXP) throw new PxaError(`scroll: a layer has parallax ${pmax} (at most ${MAXP} for a scrolling scene)`, EXIT.USAGE);
      W = VW + scrollMargin(pmax, sx);
      s.resize([W, H], { width: String(W) });
      await s.load(items);
      info = await s.info();
    }
    model.size = [W, H];
    t.engine = now();
    if (!info.mask || !info.ids) {
      throw new PxaError('the pinned engine has no render mask / layer view (renderer patches P18, P19 of the pxa fork)', EXIT.ENV,
        { hint: 'run `pxa init --update-engine` in the workspace to re-pin the engine' });
    }
    const layers = info.classes.filter((c) => c.kind !== 'sky').map((c) => ({ name: c.name, id: info.ids.indexOf(c.name), parallax: [c.px, c.py] }));
    if (!layers.length) throw new PxaError('the scene page uploaded no baked layers (app.setLayers)', EXIT.GATE);
    const normal = new Set(model.spec.normal);
    const D = createDecomposer({ W, H, N, layers, normal });
    const form = async () => ({ normal: (await s.capture('normal')).data, em: emissiveMask(await s.capture('emissive')).mask });
    const at = (f) => s.seek(f / fps);
    // the static render: every item hidden; a second time at T/2 (nothing may change with time)
    await at(0);
    const base = { final: (await s.capture('final')).data, depth: (await s.capture('depth')).data, id: (await s.capture('layer')).data };
    if (LT) { const em = emissiveMask(await s.capture('emissive')); base.em = em.mask; meas.emissive = { px: em.count }; }
    D.setBase(base);
    await s.seek(model.still ? 0.5 : N / 2 / fps);   // a static background is checked half a second in
    const half = (await s.capture('final')).data;
    meas.staticStable = compareFrames(base.final, half);
    // each engine layer alone, lit by the whole scene (P19): the px other layers hide
    for (const [li, L] of layers.entries()) {
      await s.mask({ layers: [L.name], sky: li === 0, batch: false });
      await at(0);
      D.addMask(L.name, { final: (await s.capture('final')).data, depth: (await s.capture('depth')).data, id: (await s.capture('layer')).data,
        ...([...normal].some(id => id === L.name || id.startsWith(L.name + '_')) ? await form() :
          LT ? { em: emissiveMask(await s.capture('emissive')).mask } : {}) });
    }
    await s.mask(null);
    log(`static: ${layers.length} layers`);
    for (const m of model.movers) {
      const h = D.addMover(m);
      await s.load(items.filter((x) => x !== m.id));
      const ks = m.steps ? Array.from({ length: m.steps }, (_, k) => k) : Array.from({ length: N }, (_, f) => f);
      for (const k of ks) {
        await at(m.steps ? (k * N) / m.steps : k);
        D.addMoverFrame(h, k, { final: (await s.capture('final')).data, depth: (await s.capture('depth')).data, id: k === 0 ? (await s.capture('layer')).data : null,
          ...(normal.has(m.id) ? await form() : {}) });
      }
      log(`mover ${m.id}: ${ks.length} frames`);
    }
    for (const x of model.fx) {
      const h = D.addFx(x);
      await s.load(items.filter((y) => y !== x.id));
      for (let f = 0; f < N; f++) { await at(f); D.addFxFrame(h, f, (await s.capture('final')).data); }
      log(`fx ${x.id}: ${N} frames`);
    }
    const dec = D.finish();
    t.render = now();
    // the static render again after a reload: same bytes (deterministic)
    await s.load(items);
    await at(0);
    meas.deterministic = compareFrames(base.final, (await s.capture('final')).data);
    // the full scene: every frame against the recomposition, and t = T against t = 0 (seamless loop)
    await s.load([]);
    if (LT) await s.hookLights();
    const lightFrames = [];
    const per = [];
    let first = null, worst = { f: 0, pctDiffer: -1 }, check = null;
    const rc = new Uint8Array(W * H * 4);
    for (let f = 0; f <= N; f++) {
      await at(f);
      const full = (await s.capture('final')).data;
      if (LT && f < N) lightFrames.push(await s.frameLights());
      if (f === 0) first = full;
      if (f === N) { meas.seam = model.still ? { pctDiffer: 0 } : compareFrames(first, full); break; }
      recompose(dec.elements, f, W, H, rc);
      const c = compareFrames(rc, full);
      per.push(c);
      if (c.pctDiffer > worst.pctDiffer) worst = { f, ...c };
      if (f === 0) check = { full: Uint8Array.from(full), rc: Uint8Array.from(rc) };
    }
    const mean = (k) => per.reduce((a, c) => a + c[k], 0) / per.length;
    if (LT) {
      const statics = dec.elements.filter((e) => e.kind === 'static');
      const L = sceneLights({ statics, frames: lightFrames, W, H, N, reach: model.lights.reach, glow: model.lights.glow });
      dec.lights = L.lights;
      dec.glow = L.glow;
      dec.warnings.push(...L.warnings);
    }
    meas.recompose = { frames: per.length, pctDifferMean: mean('pctDiffer'), pctDifferMax: Math.max(...per.map((c) => c.pctDiffer)), pctOver8Mean: mean('pctOver8'), meanAbs: mean('mean'), maxAbs: Math.max(...per.map((c) => c.max)), worstFrame: worst.f };
    if (sx && model.scroll.layers === 'full') {
      // every layer as wide as the bake: the whole scene shows in the editor and in a wider view (no crop)
      meas.pageEnds = pageEnds(dec.elements, W);
      meas.scrollCover = scrollCover(dec.elements, W, H, VW, sx);
    } else if (sx) {
      // keep of each static layer only the columns the camera can reach; then nothing within the travel may be empty
      const c = cropForScroll(dec.elements, W, VW, sx);
      dec.elements = c.elements;
      if (c.dropped.length) dec.warnings.push(`scroll: ${c.dropped.join(', ')} lie wholly outside the camera's reach and were dropped`);
      if (dec.glow) {
        const left = dec.elements.filter((e) => e.kind === 'static').map((e) => e.id);
        const g = cropGlowForScroll(dec.glow, W, VW, sx, left);
        dec.glow = g.glow;
        if (g.dropped.length) { dec.warnings.push(`scroll: glow ${g.dropped.join(', ')} lies outside the camera's reach and was dropped`); for (const l of dec.lights) l.glow = l.glow.filter((id) => !g.dropped.includes(id)); }
        // a light whose band was dropped moves to the play plane
        for (const l of dec.lights) if (l.layer !== null && !left.includes(l.layer)) { l.layer = null; l.parallax = [1, 1]; }
      }
      meas.scrollCover = scrollCover(dec.elements, W, H, VW, sx);
    }
    for (const id of normal) if (!dec.elements.some(e => e.id === id && e.cells[0].normal))
      throw new PxaError(`normal: "${id}" must be the ID of an exported static layer or mover.`, EXIT.USAGE);
    if (LT) followLights(model, dec);   // after the scroll crop: a light whose band was dropped is on the play plane
    t.verify = now();
    return { dec, meas, info, layers, check, t, gpu: s.gpu, captures: s.captures, loads: s.loads };
  } finally {
    await s.close();
  }
}

/** the scene gates (06 §5 style: id, tier, ok, first, fix) */
export function sceneGates(model, cap, packed) {
  const gates = [], g = (id, tier, ok, extra = {}) => gates.push({ id, tier, ok, ...extra });
  const { meas } = cap, pct = (v) => Math.round(v * 1000) / 1000;
  g('deterministic', 'T0', meas.deterministic.pctDiffer === 0, meas.deterministic.pctDiffer ? { first: `${pct(meas.deterministic.pctDiffer)} % px differ between two loads`, fix: 'the page uses time or randomness outside the loop clock' } : {});
  g('static-stable', 'T0', meas.staticStable.pctDiffer === 0, meas.staticStable.pctDiffer ? { first: `the static scene changes with time: ${pct(meas.staticStable.pctDiffer)} % px at t = T/2`, fix: 'turn off time-driven lighting (lights.breath, shafts.streak sway / breathe, fog.mistSpeed, sun.cookie.speed) or name the moving item in movers / fx' } : {});
  g('seam', 'T1', meas.seam.pctDiffer === 0, meas.seam.pctDiffer ? { first: `frame T differs from frame 0 in ${pct(meas.seam.pctDiffer)} % px`, fix: 'every period must divide the loop (periodicEnv, cycle(t, T, n))' } : {});
  const R = meas.recompose, lim = model.gates.maxRecomposeError;
  g('recompose', 'T1', R.pctDifferMean <= lim, { pctDiffer: pct(R.pctDifferMean), pctDifferMax: pct(R.pctDifferMax), pctOver8: pct(R.pctOver8Mean), maxAbs: R.maxAbs, limit: lim,
    ...(R.pctDifferMean > lim ? { first: `recomposed frames differ from the full render in ${pct(R.pctDifferMean)} % px (limit ${lim} %; worst frame ${R.worstFrame})`, fix: 'list every moving item in movers / fx, give each element its own z, check the influence min' } : {}) });
  // palette: every output colour is one of the page palette's (over = the final snapped colours). Added-light textures
  // (fx `add` / `add-linear`) hold light, not colours: left out
  const allowed = new Set(cap.info.palette ?? []), used = new Set(), foreign = new Set();
  const added = new Set(packed.manifest.layers.filter((L) => L.blend === 'add' || L.blend === 'add-linear').map((L) => L.texture));
  for (const t of packed.manifest.textures) if (t.normal) added.add(t.normal.file);
  for (const f of packed.files) if (!added.has(f.file)) for (let i = 0; i < f.data.length; i += 4) if (f.data[i + 3]) { const c = (f.data[i] << 16) | (f.data[i + 1] << 8) | f.data[i + 2]; used.add(c); if (cap.info.palette && !allowed.has(c)) foreign.add(c); }
  g('palette', 'T0', used.size <= 256 && foreign.size === 0, { colors: used.size, budget: 256, ...(cap.info.palette ? {} : { level: 'warn', note: 'the page has no registered palette: not checked' }),
    ...(used.size > 256 ? { first: `${used.size} colours > 256` } : foreign.size ? { first: `${foreign.size} colour(s) outside the page palette`, fix: 'an unsnapped colour (UI or a pass after the grade?)' } : {}) });
  const big = packed.files.filter((f) => Math.max(f.width, f.height) > model.maxTextureSize);
  g('texture-size', 'T0', !big.length, big.length ? { first: `${big[0].file} ${big[0].width}x${big[0].height} > ${model.maxTextureSize}`, fix: 'fewer cells (steps), a smaller influence area (influence.min), or raise defaults.maxTextureSize' } : {});
  const raw = packed.files.reduce((s, f) => s + f.width * f.height * 4, 0), mb = raw / 1048576, full = model.N * model.size[0] * model.size[1] * 4;
  g('memory', 'T1', mb <= model.gates.maxMemoryMB, { mb: Math.round(mb * 10) / 10, fullSequenceMB: Math.round((full / 1048576) * 10) / 10, ratio: Math.round((full / raw) * 10) / 10, limit: model.gates.maxMemoryMB,
    ...(mb > model.gates.maxMemoryMB ? { first: `${mb.toFixed(1)} MB of RGBA8 textures > ${model.gates.maxMemoryMB} MB`, fix: 'fewer steps or frames, a higher influence.min, or raise gates.maxMemoryMB' } : {}) });
  if (model.scroll) {
    const sc = cap.meas.scrollCover;
    const e0 = sc.edges[0], ok = sc.worst === 0 && !sc.edges.length;
    g('scroll-cover', 'T0', ok, ok ? { checked: sc.checked } : {
      first: sc.worst ? `${sc.worst} view px show no static layer with the camera moved ${sc.at} px`
        : `${e0.id} reaches the side of the view at rest but its painted band ends with the camera moved ${e0.at} px${sc.edges.length > 1 ? ` (${sc.edges.length - 1} more element(s))` : ''}`,
      fix: 'paint every layer across the whole page width (the page must take its width from ?width=), or reduce scroll.x' });
    if (model.scroll.layers === 'full') {
      const pe = cap.meas.pageEnds ?? [], p0 = pe[0];
      g('page-cover', 'T0', !pe.length, pe.length ? {
        first: `${p0.id} is painted over columns ${p0.from}..${p0.to} of 0..${model.size[0] - 1}${pe.length > 1 ? ` (${pe.length - 1} more layer(s))` : ''}`,
        fix: 'paint the layer across the whole page width (the page takes its width from ?width=), or leave scroll.layers at "reach"' } : { layers: 'full' });
    }
  }
  const probs = sceneManifestProblems(packed.manifest);
  g('names-unique', 'T0', !probs.length, probs.length ? { first: probs[0], fix: 'rename the mover / fx, or the engine layer in the page (element ids are the layer names, lower-case letters, digits and _, at most 48; split layers add _back / _front)' } : {});
  gates.push(manifestClean(packed.text));
  return gates;
}

/** a preview of frame 0: engine | recomposed | difference × 8, side by side (build/<id>.recompose.png) */
export function checkImage(check, W, H) {
  const out = new Uint8Array(W * 3 * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    for (let c = 0; c < 3; c++) {
      out[(y * W * 3 + x) * 4 + c] = check.full[i + c];
      out[(y * W * 3 + W + x) * 4 + c] = check.rc[i + c];
      out[(y * W * 3 + 2 * W + x) * 4 + c] = Math.min(255, Math.abs(check.full[i + c] - check.rc[i + c]) * 8);
    }
    for (let k = 0; k < 3; k++) out[(y * W * 3 + k * W + x) * 4 + 3] = 255;
  }
  return { width: W * 3, height: H, data: out };
}

/**
 * pxa build / check of one scene. Never throws: failures become res.exit / res.error / res.status (as buildOne).
 * @param {any} ws loadWorkspace() @param {string} id @param {{ force?: boolean, adopt?: boolean, write?: boolean, log?: (s: string) => void }} o
 */
export async function buildScene(ws, id, o = {}) {
  const res = { id, type: 'scene', ok: false, exit: EXIT.OK, renderer: 'gpu', backend: null, gates: [], warnings: [], outputs: [], status: null, ms: {} };
  const t0 = now();
  let model, cap, packed;
  try {
    model = loadScene(ws, id);
    const { png } = await loadEngine(ws.dir);
    if (!ws.project.engine) throw new PxaError('pxa.project.json has no engine block', EXIT.ENV, { hint: 'run `pxa init` in the workspace' });
    const hash = engineHash(path.join(ws.dir, '.pxa/engine'));
    if (hash !== ws.project.engine.hash) res.warnings.push('.pxa/engine differs from engine.hash in pxa.project.json (pinned engine edited?)');
    const ts = now();
    cap = await captureScene(ws, model, png, o.log);
    res.backend = cap.gpu;
    const te = now();
    // the manifest palette: every colour of the outputs, sorted
    const used = new Set();
    for (const e of cap.dec.elements) for (const c of e.cells) for (let i = 0; i < c.data.length; i += 4) if (c.data[i + 3]) used.add((c.data[i] << 16) | (c.data[i + 1] << 8) | c.data[i + 2]);
    packed = makeSceneManifest(model, cap.dec.elements, { encodePNG: png.encodePNG, palette: [...used].sort((a, b) => a - b), engine: { version: ws.project.engine.version, hash }, gpu: cap.gpu,
      ...(model.lights ? { lights: cap.dec.lights, glow: cap.dec.glow } : {}) });
    const tenc = now();
    res.gates = [{ id: 'render-ok', tier: 'T0', ok: true }, ...sceneGates(model, cap, packed)];
    const tg = now();
    res.warnings.push(...cap.dec.warnings);
    for (const gt of res.gates) if (gt.level === 'warn') res.warnings.push(`${gt.id}: ${gt.note ?? gt.first ?? ''}`);
    res.size = [...model.size];
    res.rows = packed.manifest.layers.length;
    res.frames = model.N;
    res.scene = {
      elements: packed.manifest.layers.map((L) => ({ id: L.id, kind: L.kind, order: L.order, parallax: L.parallax, depth: L.depth, cells: L.cells ? L.cells.length : 1, size: L.size })),
      ...(model.lights ? { lights: { halo: model.lights.halo, emissivePx: cap.meas.emissive?.px ?? 0, lights: packed.manifest.lights.map((l) => ({ id: l.id, kind: l.kind, at: l.at, layer: l.layer, glow: l.glow, animated: !!l.frames })), glow: packed.manifest.glow.map((g) => ({ id: g.id, of: g.of, px: g.px })) } } : {}),
      recompose: cap.meas.recompose, memory: res.gates.find((x) => x.id === 'memory'), captures: cap.captures, loads: cap.loads, notes: cap.dec.notes,
    };
    res.ms = { engine: ms(ts, cap.t.engine), spec: ms(t0, ts), render: ms(cap.t.engine, cap.t.render), verify: ms(cap.t.render, cap.t.verify), gates: ms(tenc, tg), encode: ms(te, tenc) };
    try { writeAtomic(path.join(ws.dir, 'build', `${id}.recompose.png`), png.encodePNG(checkImage(cap.check, model.size[0], model.size[1]), { alpha: false })); } catch { /* preview only */ }
    if (model.lights) {
      try {
        writeAtomic(path.join(ws.dir, 'build', `${id}.lights.png`), png.encodePNG(lightsImage(cap.dec.elements, cap.dec.glow, packed.manifest.lights, model.size[0], model.size[1]), { alpha: false }));
      } catch { /* preview only */ }
    }
  } catch (e) {
    if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; if (e.details) res.details = e.details; if (e.hint) res.hint = e.hint; res.status = e.code === EXIT.ENV ? 'environment error' : e.code === EXIT.USAGE ? 'spec error' : 'render failed'; }
    else { res.exit = EXIT.GATE; res.error = `render failed: ${e.message}`; res.gates.push({ id: 'render-ok', tier: 'T0', ok: false, first: e.message }); res.status = 'render failed'; }
    res.ms.total = ms(t0, now());
    return res;
  }
  const failed = res.gates.filter((x) => !x.ok);
  if (failed.length) { res.exit = EXIT.GATE; res.error = `gate ${failed[0].id} failed: ${failed[0].first ?? ''}`; res.hint = failed[0].fix; }
  const tw = now();
  const outDir = path.join(ws.outRoot, id), manPath = path.join(outDir, `${id}.pxa.json`);
  const rel = (f) => posix(path.relative(ws.outBase, path.join(outDir, f)));
  res.outputs = [...packed.files.map((f) => rel(f.file)), rel(`${id}.pxa.json`)];
  if (o.write !== false && !failed.length) {
    let plan;
    try { plan = planSceneWrite(outDir, manPath, packed.files, packed.manifest, o, rel); } catch (e) {
      if (e instanceof PxaError) { res.exit = e.code; res.error = e.message; res.hint = e.hint; res.status = 'conflict'; }
      else { res.exit = EXIT.ENV; res.error = `reading the existing outputs failed: ${e.message}`; res.status = 'write failed'; }
    }
    if (plan) {
      try {
        if (plan.action === 'write') {
          for (const f of packed.files) writeAtomic(path.join(outDir, f.file), f.bytes);   // textures first, manifest last (07 §3)
          writeAtomic(manPath, packed.text);
        }
        res.status = plan.action === 'unchanged' ? 'unchanged' : plan.note;
        for (const f of plan.stale) res.warnings.push(`${rel(f)} is no longer part of the scene (left in place: delete it when nothing references its sprites)`);
      } catch (e) {
        res.exit = EXIT.ENV; res.status = 'write failed';
        res.error = `writing the scene outputs failed: ${e.code ?? ''} ${e.message}`.replace(/\s+/g, ' ');
        res.hint = 'check that the output folder is writable and not locked (Unity, a virus scanner), then build again';
      }
    }
  } else res.status = o.write === false ? 'not written (dry run)' : 'not written (gate failed)';
  res.ms.write = ms(tw, now());
  res.ms.total = ms(t0, now());
  res.ok = res.exit === EXIT.OK;
  return res;
}
