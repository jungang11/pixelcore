// Scene outputs (M3, 05 §13.3): one PNG per element (`<scene>__<element>.png`: a static layer cropped to its box, or
// a sheet of cells in rows with `padding` px between and around them), and the manifest `<scene>.pxa.json`
// (format "pxa-scene"): textures with their sprites (05 §5 rules: top-left px coordinates, md5 sprite ids, edge
// pivots), and the elements in draw order with parallax, depth, blend and per-frame cell + position runs.
import { PXA_VERSION, SCHEMA_VERSION, canonicalJSON, jsonHash, sha256, spriteId, hex6, pixelHash, isId } from './util.mjs';
import { checkManifestNumbers } from './pack.mjs';

export const SCENE_FORMAT = 'pxa-scene';

/**
 * Lay the cells of one element out in rows (as few rows as the texture limit allows).
 * @param {{ width: number, height: number, data: Uint8Array }[]} cells all the same size
 * @param {number} pad @param {number} maxTex
 */
export function packCells(cells, pad, maxTex) {
  const cw = cells[0].width, ch = cells[0].height;
  const cols = Math.max(1, Math.min(cells.length, Math.floor((maxTex - pad) / (cw + pad))));
  const rows = Math.ceil(cells.length / cols);
  const width = cols * (cw + pad) + pad, height = rows * (ch + pad) + pad;
  const data = new Uint8Array(width * height * 4);
  const rects = cells.map((c, k) => {
    const x = pad + (k % cols) * (cw + pad), y = pad + Math.floor(k / cols) * (ch + pad);
    for (let r = 0; r < ch; r++) data.set(c.data.subarray(r * cw * 4, (r + 1) * cw * 4), ((y + r) * width + x) * 4);
    return [x, y, cw, ch];
  });
  return { width, height, data, rects };
}

/** frames per scene frame → runs { cell, dur, at } (equal neighbours merged; sum of dur = loop frames) */
export function runsOf(frames) {
  const out = [];
  for (const fr of frames) {
    const last = out[out.length - 1];
    if (last && last.cell === fr.cell && (fr.cell < 0 || (last.at[0] === fr.at[0] && last.at[1] === fr.at[1]))) last.dur++;
    else out.push({ cell: fr.cell, dur: 1, at: fr.cell < 0 ? [0, 0] : [...fr.at] });
  }
  return out;
}

const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;   // parallax: 1/100 would move a far layer by px over a long scroll

/**
 * Textures and the manifest of a decomposed scene.
 * @param {any} model scene model (scene.mjs loadScene) @param {any[]} elements decomposition, in draw order
 * @param {{ encodePNG: Function, palette: number[], engine: { version: string, hash: string }, gpu: string, lights?: any[], glow?: any[] }} o
 *   lights / glow: scene lights (D-28, only when the spec asks for them; otherwise the manifest has no such keys)
 * @returns {{ manifest: any, text: string, files: { file: string, bytes: Uint8Array, width: number, height: number }[] }}
 */
export function makeSceneManifest(model, elements, o) {
  const id = model.id, files = [], textures = [], layers = [];
  elements.forEach((e, order) => {
    const file = `${id}__${e.id}.png`;
    let img, sprites, entry;
    const base = { id: e.id, kind: e.kind, order, texture: file, parallax: e.parallax.map(r4), depth: e.depth.map(r2), blend: e.blend ?? 'over' };
    if (e.kind === 'static') {
      const c = e.cells[0];
      img = c;
      const name = `${id}__${e.id}`;
      sprites = [{ name, id: spriteId(id, name), rect: [0, 0, c.width, c.height], pivot: [0, 0] }];
      entry = { ...base, sprite: name, at: [...e.at], size: [c.width, c.height] };
    } else {
      const p = packCells(e.cells, model.padding, model.maxTextureSize);
      img = p;
      sprites = p.rects.map((rect, k) => { const name = `${id}__${e.id}__${k}`; return { name, id: spriteId(id, name), rect, pivot: [0, 0] }; });
      entry = { ...base, cells: sprites.map((s) => s.name), size: [...e.size], frames: runsOf(e.frames) };
      if (e.follows) entry.follows = e.follows;
      if (e.light) entry.light = e.light;   // an fx that belongs to a scene light (D-30)
    }
    const bytes = o.encodePNG({ width: img.width, height: img.height, data: img.data }, { alpha: true });
    files.push({ file, bytes, width: img.width, height: img.height, data: img.data });
    textures.push({ file, width: img.width, height: img.height, filter: 'point', alpha: 'binary', sha256: sha256(bytes), pixels: pixelHash(img.width, img.height, img.data), sprites });
    if (e.cells[0].normal) {
      const cells = e.cells.map(c => ({ width: c.width, height: c.height, data: c.normal }));
      const n = e.kind === 'static' ? cells[0] : packCells(cells, model.padding, model.maxTextureSize);
      for (let i = 0; i < n.data.length; i += 4) if (!n.data[i + 3]) n.data.set([128, 128, 255, 0], i);
      const name = `${id}__${e.id}__normal.png`, png = o.encodePNG(n, { alpha: true });
      textures.at(-1).normal = { file: name, sha256: sha256(png) };
      files.push({ file: name, bytes: png, width: n.width, height: n.height, data: n.data });
    }
    layers.push(entry);
  });
  // scene lights (D-28): one texture per glow element (a static-like sprite at `at`), drawn just above its element
  const glow = [];
  if (model.lights) {
    for (const g of o.glow ?? []) {
      const of = layers.find((L) => L.id === g.of);
      if (!of) continue;
      const file = `${id}__${g.id}.png`, c = g.cells[0], name = `${id}__${g.id}`;
      const bytes = o.encodePNG({ width: c.width, height: c.height, data: c.data }, { alpha: true });
      files.push({ file, bytes, width: c.width, height: c.height, data: c.data });
      textures.push({ file, width: c.width, height: c.height, filter: 'point', alpha: 'binary', sha256: sha256(bytes), pixels: pixelHash(c.width, c.height, c.data),
        sprites: [{ name, id: spriteId(id, name), rect: [0, 0, c.width, c.height], pivot: [0, 0] }] });
      glow.push({ id: g.id, of: g.of, ...(g.light ? { light: g.light } : {}), order: of.order, texture: file, sprite: name, at: [...g.at], size: [c.width, c.height], px: g.px });
    }
  }
  const m = {
    format: SCENE_FORMAT,
    schema: SCHEMA_VERSION,
    generator: { name: 'pxa', version: PXA_VERSION, engine: `pixelcore ${o.engine.version}`, engineHash: o.engine.hash, renderer: 'gpu', gpu: o.gpu },
    asset: { id, type: 'scene', sourceHash: model.sourceHash },
    lighting: 'baked',
    size: [...model.size],
    ...(model.scroll ? { view: [...model.view], scroll: { x: model.scroll.x } } : {}),
    ppu: model.ppu,
    loop: { seconds: model.loop.seconds, fps: model.loop.fps, frames: model.N },   // a static background: 0 s, 1 fps, 1 frame
    textures,
    layers,
    ...(model.lights ? { halo: model.lights.halo, lights: o.lights ?? [], glow } : {}),
    palette: o.palette.map(hex6),
  };
  checkManifestNumbers(m);
  m.integrity = jsonHash(m);
  return { manifest: m, text: canonicalJSON(m), files };
}

/** true when a scene manifest is exactly what pxa wrote */
export function verifySceneIntegrity(m) {
  if (!m || typeof m !== 'object' || m.format !== SCENE_FORMAT || typeof m.integrity !== 'string') return false;
  const { integrity, ...rest } = m;
  return jsonHash(rest) === integrity;
}

/**
 * Contract checks of a scene manifest (also run on every build before writing): ids, names, rects inside textures,
 * frame runs that add up to the loop, follows / texture references. Returns a list of problems (empty = valid).
 */
export function sceneManifestProblems(m) {
  const P = [], names = new Set(), files = new Map();
  for (const t of m.textures ?? []) {
    if (!/^[a-z][a-z0-9_]*\.png$/.test(t.file) || !t.file.startsWith(`${m.asset.id}__`)) P.push(`texture file "${t.file}" is not <scene>__<element>.png`);
    if (files.has(t.file.toLowerCase())) P.push(`texture file "${t.file}" twice`);
    files.set(t.file.toLowerCase(), t);
    for (const s of t.sprites) {
      if (names.has(s.name.toLowerCase())) P.push(`sprite name "${s.name}" twice (case-insensitive)`);
      names.add(s.name.toLowerCase());
      if (s.id !== spriteId(m.asset.id, s.name)) P.push(`sprite "${s.name}": id is not md5("pxa/<scene>/<name>")`);
      const [x, y, w, h] = s.rect;
      if (x < 0 || y < 0 || w < 1 || h < 1 || x + w > t.width || y + h > t.height) P.push(`sprite "${s.name}": rect outside ${t.file}`);
    }
  }
  for (const t of files.values()) if (t.normal !== undefined) {
    const file = t.file.slice(0, -4) + '__normal.png';
    if (t.normal?.file !== file || !/^[a-f0-9]{64}$/.test(t.normal?.sha256) || files.has(file.toLowerCase()))
      P.push(`${t.file}: Invalid or duplicate normal map filename or invalid hash`);
    if (!m.layers?.some(l => l.texture === t.file && ['static', 'mover'].includes(l.kind) && l.blend === 'over'))
      P.push(`${t.file}: This layer does not support a normal map`);
  }
  const ids = new Set();
  for (const L of m.layers ?? []) {
    if (!isId(L.id)) P.push(`layer id "${L.id}" is not an id`);
    if (ids.has(L.id)) P.push(`layer id "${L.id}" twice`);
    ids.add(L.id);
    const t = files.get(String(L.texture).toLowerCase());
    if (!t) { P.push(`layer ${L.id}: texture ${L.texture} is not listed`); continue; }
    const own = new Set(t.sprites.map((s) => s.name));
    if (L.kind === 'static') { if (!own.has(L.sprite)) P.push(`layer ${L.id}: sprite ${L.sprite} is not in ${L.texture}`); continue; }
    for (const c of L.cells) if (!own.has(c)) P.push(`layer ${L.id}: cell ${c} is not in ${L.texture}`);
    const sum = L.frames.reduce((s, fr) => s + fr.dur, 0);
    if (sum !== m.loop.frames) P.push(`layer ${L.id}: frame durations add up to ${sum}, the loop has ${m.loop.frames}`);
    for (const fr of L.frames) if (fr.cell < -1 || fr.cell >= L.cells.length || !Number.isInteger(fr.dur) || fr.dur < 1) { P.push(`layer ${L.id}: bad frame ${JSON.stringify(fr)}`); break; }
    if (L.follows !== undefined && !(m.layers ?? []).some((x) => x.id === L.follows && x.kind === 'mover')) P.push(`layer ${L.id}: follows unknown mover ${L.follows}`);
    if (L.light !== undefined && (L.kind !== 'fx' || !(m.lights ?? []).some((l) => l.id === L.light))) P.push(`layer ${L.id}: light ${L.light} must be an fx's light in lights[]`);
    if (!['over', 'add', 'add-linear'].includes(L.blend ?? 'over')) P.push(`layer ${L.id}: blend "${L.blend}" is not over, add or add-linear`);
  }
  // scene lights (D-28)
  const glowIds = new Set();
  for (const g of m.glow ?? []) {
    if (glowIds.has(g.id) || ids.has(g.id)) P.push(`glow id "${g.id}" twice`);
    glowIds.add(g.id);
    const t = files.get(String(g.texture).toLowerCase());
    if (!t || !t.sprites.some((s) => s.name === g.sprite)) P.push(`glow ${g.id}: sprite ${g.sprite} is not in ${g.texture}`);
    if (!(m.layers ?? []).some((L) => L.id === g.of && L.kind === 'static')) P.push(`glow ${g.id}: of unknown static layer ${g.of}`);
  }
  const lightIds = new Set();
  for (const l of m.lights ?? []) {
    if (!isId(l.id)) P.push(`light id "${l.id}" is not an id`);
    if (lightIds.has(l.id)) P.push(`light id "${l.id}" twice`);
    lightIds.add(l.id);
    if (l.layer !== null && !(m.layers ?? []).some((L) => L.id === l.layer)) P.push(`light ${l.id}: layer ${l.layer} is not a layer`);
    for (const gid of l.glow ?? []) if (!glowIds.has(gid)) P.push(`light ${l.id}: glow ${gid} is not listed`);
    if (l.frames && l.frames.reduce((a, fr) => a + fr.dur, 0) !== m.loop.frames) P.push(`light ${l.id}: frame durations do not add up to the loop`);
  }
  for (const g of m.glow ?? []) if (g.light !== undefined && !lightIds.has(g.light)) P.push(`glow ${g.id}: light ${g.light} is not listed`);
  return P;
}
