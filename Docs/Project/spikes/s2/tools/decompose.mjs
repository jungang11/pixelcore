// decompose.mjs — S2: split the captured scene into game-engine layers, recompose offline, measure.
//   node decompose.mjs <cap dir> <out dir>
// In: the runs of capture.mjs. Out: <out>/scene/ (layer PNGs, sheets, scene.json manifest), <out>/metrics.json,
// <out>/frames/ (recomposed frames, for previews). Compositing is plain 8-bit sRGB: over (binary alpha), add, multiply,
// what a Unity sprite does with the default (gamma) blend modes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL, fileURLToPath } from 'node:url';

const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const IMG = await import(pathToFileURL(path.join(SKILL, 'scripts/lib/image.mjs')).href);
const [capDir, outDir] = process.argv.slice(2).map((p) => path.resolve(p));
const FIRST = IMG.loadImage(path.join(capDir, 'full', 'final_000.png'));
const W = FIRST.width, H = FIRST.height, NPX = W * H, FPS = 30, N = 180, K = W / 480;   // K: page constants below were read at 480x270
const SC = path.join(outDir, 'scene'); fs.mkdirSync(SC, { recursive: true }); fs.mkdirSync(path.join(outDir, 'frames'), { recursive: true });
const ld = (run, view, f) => IMG.loadImage(path.join(capDir, run, `${view}_${String(f).padStart(3, '0')}.png`)).data;
const blank = (w = W, h = H) => IMG.createImage(w, h, [0, 0, 0, 0]);
const save = (name, img) => { IMG.saveImage(path.join(SC, name), img); return fs.statSync(path.join(SC, name)).size; };

// ---- depth bands: depth view grey g = 255 (1 - z); measured on the iso / item runs (see report)
const BANDS = [['sky', 0, 8], ['far', 9, 32], ['sea', 33, 56], ['mid', 57, 79], ['smoke', 80, 90], ['gull', 91, 100],
  ['back', 101, 118], ['wheel', 119, 134], ['front', 135, 199], ['fore', 200, 255]];
const BAND_OF = new Uint8Array(256).fill(255);
BANDS.forEach(([, lo, hi], i) => { for (let g = lo; g <= hi; g++) BAND_OF[g] = i; });
const BI = Object.fromEntries(BANDS.map(([n], i) => [n, i]));
/** band index per px of a depth capture (255 = empty / non-grey) */
function bandsOf(depth) {
  const b = new Uint8Array(NPX);
  for (let p = 0, i = 0; p < NPX; p++, i += 4) b[p] = depth[i] === depth[i + 1] && depth[i + 1] === depth[i + 2] ? BAND_OF[depth[i]] : 255;
  return b;
}
const Z_OF = { sky: 1.0, far: 0.92, sea: 0.83, mid: 0.72, smoke: 0.68, gull: 0.62, back: 0.575, haze: 0.57, wheel_shadow: 0.145, wheel: 0.5, front: 0.43, fore: 0.14 };
const PARALLAX = { sky: 0.05, far: 0.25, sea: 0.5, mid: 0.75, smoke: 0.75, gull: 1, back: 1, haze: 1, wheel_shadow: 1, wheel: 1, front: 1, fore: 1.1 };

// S2_MODE=over: every layer alpha-over (bloom baked into the static layers, fx and the wheel's light change as the
// final snapped colours): exact in any colour space, so a Linear Unity project shows the engine's px unchanged
const OVER = process.env.S2_MODE === 'over';
const M = { mode: OVER ? 'over' : 'mixed', bands: BANDS, layers: [], sprites: [], additive: [], checks: {} };
const manifest = { version: 0, kind: 'scene', name: 'harbour-mill-dusk', size: [W, H], loop: { seconds: 6, fps: FPS, frames: N },
  lighting: 'baked', pivot: 'top-left px of the frame', layers: [] };

// ---- 1. static layers: visible px from the static render (bloom off), hidden px from the layer rendered alone
const baseNB = ld('base_nb', 'final', 0), baseNBb = bandsOf(ld('base_nb', 'depth', 0)), base = ld('base', 'final', 0);
const STATIC = [['sky', 'iso_sky', ['sky']], ['far', 'iso_far', ['far']], ['sea', 'iso_sea', ['sea']], ['mid', 'iso_mid', ['mid']],
  ['back', 'iso_surface', ['back']], ['front', 'iso_surface', ['front']], ['fore', 'iso_fore', ['fore']]];
const staticImg = {};
for (const [name, iso, bands] of STATIC) {
  const want = new Set(bands.map((b) => BI[b])), isoF = ld(iso, 'final', 0), isoB = bandsOf(ld(iso, 'depth', 0));
  const img = blank(); let vis = 0, hid = 0, isoDiffN = 0, isoDiffSum = 0, isoDiffMax = 0;
  for (let p = 0, i = 0; p < NPX; p++, i += 4) {
    if (want.has(baseNBb[p])) {
      vis++; for (let c = 0; c < 3; c++) img.data[i + c] = (OVER ? base : baseNB)[i + c]; img.data[i + 3] = 255;
      if (want.has(isoB[p])) {          // the isolation error on px both renders show
        const d = Math.max(Math.abs(isoF[i] - baseNB[i]), Math.abs(isoF[i + 1] - baseNB[i + 1]), Math.abs(isoF[i + 2] - baseNB[i + 2]));
        if (d) { isoDiffN++; isoDiffSum += d; isoDiffMax = Math.max(isoDiffMax, d); }
      }
    } else if (want.has(isoB[p]) || (name === 'sky' && isoB[p] === 255)) {
      hid++; for (let c = 0; c < 3; c++) img.data[i + c] = isoF[i + c]; img.data[i + 3] = 255;
    }
  }
  staticImg[name] = img;
  const bytes = save(`layer_${name}.png`, img);
  M.layers.push({ name, visible: vis, hiddenFilled: hid, isoVsFull: { pxDiffer: isoDiffN, pctOfVisible: +(100 * isoDiffN / Math.max(1, vis)).toFixed(2), meanMax: +(isoDiffSum / Math.max(1, isoDiffN)).toFixed(1), max: isoDiffMax }, pngBytes: bytes });
  manifest.layers.push({ id: name, type: 'static', file: `layer_${name}.png`, z: Z_OF[name], order: 0, parallax: PARALLAX[name], blend: 'alpha', rect: [0, 0, W, H] });
}

// ---- 2. bloom (static, from static emitters): base - base without bloom, additive
const bloom = blank(); let bloomN = 0, bloomNeg = 0;
for (let i = 0; i < NPX * 4; i += 4) {
  let any = 0; for (let c = 0; c < 3; c++) { const d = base[i + c] - baseNB[i + c]; if (d < 0) bloomNeg++; const v = Math.max(0, d); bloom.data[i + c] = v; any |= v; }
  if (any) { bloom.data[i + 3] = 255; bloomN++; }
}
if (!OVER) M.additive.push({ name: 'bloom', px: bloomN, negChannels: bloomNeg, pngBytes: save('add_bloom.png', bloom) });
if (!OVER) manifest.layers.push({ id: 'bloom', type: 'static', file: 'add_bloom.png', z: 0.0, parallax: 1, blend: 'add', rect: [0, 0, W, H], note: 'engine bloom of the static emitters; a game may use its own bloom instead' });

// ---- helpers for animated items: per-frame cells over a fixed rect, identical frames deduplicated
function packSheet(name, cells, rect, meta) {
  const [x0, y0, w, h] = rect, uniq = new Map(), seq = [];
  for (const c of cells) { const k = crypto.createHash('sha1').update(c.data).digest('hex'); if (!uniq.has(k)) uniq.set(k, { i: uniq.size, img: c }); seq.push(uniq.get(k).i); }
  const list = [...uniq.values()], cols = Math.min(list.length, Math.max(1, Math.floor(2048 / (w + 1)))), rows = Math.ceil(list.length / cols);
  const sheet = blank(cols * (w + 1), rows * (h + 1));
  list.forEach((u, k) => IMG.blit(sheet, u.img, (k % cols) * (w + 1), Math.floor(k / cols) * (h + 1)));
  const bytes = save(`${name}.png`, sheet);
  return { file: `${name}.png`, rect, cell: [w, h], cols, padding: 1, unique: list.length, frames: seq, pngBytes: bytes, rawBytes: list.length * w * h * 4, ...meta };
}
function bboxOf(masks) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (const m of masks) for (let p = 0; p < NPX; p++) if (m[p]) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return x1 < 0 ? [0, 0, 1, 1] : [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}
function crop(src, mask, rect, alphaOf) {
  const [x0, y0, w, h] = rect, img = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y0 + y) * W + x0 + x; if (!mask[p]) continue;
    const i = p * 4, o = (y * w + x) * 4; for (let c = 0; c < 3; c++) img.data[o + c] = src[i + c]; img.data[o + 3] = alphaOf ? alphaOf(p) : 255;
  }
  return img;
}

// ---- 3. the wheel: 30 held steps, depth-keyed from the wheel run; its shadow on the static layers as a multiply layer
const SHADOW_MIN = 6, SHADOW_X0 = process.env.S2_SHADOW_X0 != null ? +process.env.S2_SHADOW_X0 : Math.round(220 * K);   // what the wheel changes on the static layers: |delta| >= 6, right of x 220 (the mill); the rest is dropped and measured
const WF = Array.from({ length: 30 }, (_, k) => k * 6);
const wheelMasks = [], shadowMasks = [], wheelF = [], wheelB = [];
for (const f of WF) {
  const fin = ld('wheel', 'final', f), b = bandsOf(ld('wheel', 'depth', f)); wheelF.push(fin); wheelB.push(b);
  const m = new Uint8Array(NPX), s = new Uint8Array(NPX);
  for (let p = 0, i = 0; p < NPX; p++, i += 4) {
    if (b[p] === BI.wheel) m[p] = 1;
    else if (Math.max(Math.abs(fin[i] - base[i]), Math.abs(fin[i + 1] - base[i + 1]), Math.abs(fin[i + 2] - base[i + 2])) >= SHADOW_MIN && (p % W) >= SHADOW_X0) s[p] = 1;
  }
  wheelMasks.push(m); shadowMasks.push(s);
}
const wheelRect = bboxOf(wheelMasks), shadowRect = bboxOf(shadowMasks);
const wheelSheet = packSheet('sheet_wheel', wheelF.map((fin, k) => crop(fin, wheelMasks[k], wheelRect)), wheelRect, { fps: 5, steps: 30 });
let brighter = 0;
const shadowCells = wheelF.map((fin, k) => {        // multiply factor per channel = with-wheel / without-wheel
  const [x0, y0, w, h] = shadowRect, img = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y0 + y) * W + x0 + x; if (!shadowMasks[k][p]) continue;
    const i = p * 4, o = (y * w + x) * 4;
    if (OVER) { for (let c = 0; c < 3; c++) img.data[o + c] = fin[i + c]; img.data[o + 3] = 255; continue; }
    for (let c = 0; c < 3; c++) { const r = base[i + c] ? fin[i + c] / base[i + c] : 1; if (r > 1) brighter++; img.data[o + c] = Math.min(255, Math.round(255 * Math.min(1, r))); }
    img.data[o + 3] = 255;
  }
  return img;
});
const brightCells = wheelF.map((fin, k) => {        // the part the wheel makes brighter (GI): additive
  const [x0, y0, w, h] = shadowRect, img = blank(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = (y0 + y) * W + x0 + x; if (!shadowMasks[k][p]) continue;
    const i = p * 4, o = (y * w + x) * 4; let any = 0;
    for (let c = 0; c < 3; c++) { const d = Math.max(0, fin[i + c] - base[i + c]); img.data[o + c] = d; any |= d; }
    if (any) img.data[o + 3] = 255;
  }
  return img;
});
const brightSheet = OVER ? null : packSheet('sheet_wheel_light', brightCells, shadowRect, { fps: 5 });
if (!OVER) M.sprites.push({ name: 'wheel_light', ...brightSheet, frames: undefined });
if (!OVER) manifest.layers.push({ id: 'wheel_light', type: 'sheet', ...pick(brightSheet), z: 0.144, parallax: 1, blend: 'add', note: 'GI the turning wheel adds (small)' });
{ let dropped = 0, droppedMax = 0; for (let k = 0; k < 30; k++) { const fin = wheelF[k], b = wheelB[k]; for (let p = 0, i = 0; p < NPX; p++, i += 4) { if (b[p] === BI.wheel || shadowMasks[k][p]) continue; const d = Math.max(Math.abs(fin[i] - base[i]), Math.abs(fin[i + 1] - base[i + 1]), Math.abs(fin[i + 2] - base[i + 2])); if (d) { dropped++; droppedMax = Math.max(droppedMax, d); } } }
  M.checks.wheelEffectDropped = { pxPerFrame: Math.round(dropped / 30), max: droppedMax }; }
const shadowSheet = packSheet('sheet_wheel_shadow', shadowCells, shadowRect, { fps: 5 });
M.sprites.push({ name: 'wheel', ...wheelSheet, frames: undefined, seq: wheelSheet.frames.length });
M.sprites.push({ name: 'wheel_shadow', ...shadowSheet, frames: undefined, brighterChannels: brighter, pxPerFrameMean: Math.round(shadowMasks.reduce((s, m) => s + m.reduce((a, v) => a + v, 0), 0) / 30) });
manifest.layers.push({ id: 'wheel_shadow', type: 'sheet', ...pick(shadowSheet), z: Z_OF.wheel_shadow, parallax: 1, blend: OVER ? 'alpha' : 'multiply', note: OVER ? 'the px the wheel relights (shadow and GI), final colours' : 'the lamp light the wheel blocks, on the mill wall and quay' });
manifest.layers.push({ id: 'wheel', type: 'sheet', ...pick(wheelSheet), z: Z_OF.wheel, parallax: 1, blend: 'alpha', note: '1/8 turn per loop (the wheel is 8-fold): 30 held steps, 6 frames each at 30 fps' });
function pick(s) { return { file: s.file, rect: s.rect, cell: s.cell, cols: s.cols, padding: s.padding, fps: s.fps, unique: s.unique, frames: s.frames }; }

// ---- 4. smoke and gulls: per item a fixed cell that follows it (trimmed, with a per-frame offset)
const spF = [], spB = [];
for (let f = 0; f < N; f++) { spF.push(ld('sprites', 'final', f)); spB.push(bandsOf(ld('sprites', 'depth', f))); }
function items(band, centres) {
  const per = centres.map(() => []);
  for (let f = 0; f < N; f++) {
    const ms = centres.map(() => new Uint8Array(NPX));
    for (let p = 0; p < NPX; p++) if (spB[f][p] === BI[band]) {
      const x = p % W, y = (p / W) | 0; let best = 0, bd = 1e9;
      centres.forEach(([cx, cy, sx, sy], k) => { const d = ((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2; if (d < bd) { bd = d; best = k; } });
      ms[best][p] = 1;
    }
    ms.forEach((m, k) => per[k].push(m));
  }
  return per;
}
function trimmed(name, masks, src, z, parallax, fps) {
  const boxes = masks.map((m) => bboxOf([m])), cw = Math.max(...boxes.map((b) => b[2])), ch = Math.max(...boxes.map((b) => b[3]));
  const cells = masks.map((m, f) => { const [x, y] = boxes[f]; return crop(src[f], m, [x, y, cw, ch]); });
  const s = packSheet(name, cells, [0, 0, cw, ch], { fps });
  const offsets = boxes.map((b) => [b[0], b[1]]);
  M.sprites.push({ name, cell: s.cell, unique: s.unique, pngBytes: s.pngBytes, rawBytes: s.rawBytes });
  manifest.layers.push({ id: name, type: 'sheet', file: s.file, cell: s.cell, cols: s.cols, padding: 1, fps, unique: s.unique, frames: s.frames, offsets, z, parallax, blend: 'alpha' });
  return { boxes, cw, ch, masks };
}
// centres from frame 0 clusters: smoke by chimney x, gulls by ellipse centre (page constants at 480x270)
const smokeX = []; { const cols = new Uint32Array(W); for (let f = 0; f < N; f += 10) for (let p = 0; p < NPX; p++) if (spB[f][p] === BI.smoke) cols[p % W]++;
  let run = null; for (let x = 0; x < W; x++) { if (cols[x] && !run) run = [x, x]; else if (cols[x]) run[1] = x; else if (run && x - run[1] > 8) { smokeX.push((run[0] + run[1]) / 2); run = null; } } if (run) smokeX.push((run[0] + run[1]) / 2); }
const smokeItems = items('smoke', smokeX.map((x) => [x, 60 * K, 1, 50 * K]));
smokeItems.forEach((ms, k) => trimmed(`sheet_smoke${k + 1}`, ms, spF, Z_OF.smoke, PARALLAX.smoke, FPS));
const gullItems = items('gull', [[163, 54, 26, 8], [115, 73, 20, 6], [250, 32, 15, 5]].map((g) => g.map((v) => v * K)));
gullItems.forEach((ms, k) => trimmed(`sheet_gull${k + 1}`, ms, spF, Z_OF.gull, PARALLAX.gull, FPS));
const spriteMask = (f) => { const m = new Uint8Array(NPX); for (let p = 0; p < NPX; p++) if (spB[f][p] === BI.smoke || spB[f][p] === BI.gull) m[p] = 1; return m; };
// light the smoke and gulls change on the static layers (they cast nothing by design: check)
let spriteSide = 0; for (let f = 0; f < N; f += 15) { const m = spriteMask(f); for (let p = 0, i = 0; p < NPX; p++, i += 4) if (!m[p] && (spF[f][i] !== base[i] || spF[f][i + 1] !== base[i + 1] || spF[f][i + 2] !== base[i + 2])) spriteSide++; }
M.checks.spriteSideEffectPx = spriteSide;

// ---- 5. fx: each item alone minus the static render. rays/haze/beacon additive, glints alpha marks
const FX = { rays: { blend: 'add', z: Z_OF.sky - 0.001, parallax: PARALLAX.sky }, haze: { blend: 'add', z: Z_OF.haze, parallax: 1 },
  beacon: { blend: 'add', z: 0.0, parallax: PARALLAX.far }, glints: { blend: 'alpha', z: Z_OF.sea - 0.01, parallax: PARALLAX.sea } };
if (OVER) for (const o of Object.values(FX)) o.blend = 'alpha';
const fxFrames = {};
for (const [X, o] of Object.entries(FX)) {
  const fr = [], masks = []; let neg = 0;
  for (let f = 0; f < N; f++) {
    const a = ld(`fx_${X}`, 'final', f), img = blank(), m = new Uint8Array(NPX);
    for (let p = 0, i = 0; p < NPX; p++, i += 4) {
      if (a[i] === base[i] && a[i + 1] === base[i + 1] && a[i + 2] === base[i + 2]) continue;
      m[p] = 1;
      if (o.blend === 'add') for (let c = 0; c < 3; c++) { const d = a[i + c] - base[i + c]; if (d < 0) neg++; img.data[i + c] = Math.max(0, d); }
      else for (let c = 0; c < 3; c++) img.data[i + c] = a[i + c];
      img.data[i + 3] = 255;
    }
    fr.push(img); masks.push(m);
  }
  const rect = bboxOf(masks), cells = fr.map((img) => { const [x0, y0, w, h] = rect, c = blank(w, h); for (let y = 0; y < h; y++) c.data.set(img.data.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x0 + w) * 4), y * w * 4); return c; });
  const s = packSheet(`fx_${X}`, cells, rect, { fps: FPS });
  M.additive.push({ name: X, blend: o.blend, rect, unique: s.unique, negChannels: neg, pngBytes: s.pngBytes, rawBytes: s.rawBytes });
  manifest.layers.push({ id: X, type: 'sheet', ...pick(s), fps: FPS, z: o.z, parallax: o.parallax, blend: o.blend });
  const repl = masks.map((m, f) => crop(ld(`fx_${X}`, 'final', f), m, rect));
  fxFrames[X] = { cells, rect, seq: s.frames, repl };
}
// rays alternative: ONE static additive image x a per-frame opacity (the rays only breathe)
{
  const { cells } = fxFrames.rays, n = cells[0].data.length, mean = new Float64Array(n);
  for (const c of cells) for (let i = 0; i < n; i++) mean[i] += c.data[i] / N;
  const meanImg = { width: cells[0].width, height: cells[0].height, data: Uint8ClampedArray.from(mean, (v, i) => (i % 4 === 3 ? (v > 0 ? 255 : 0) : Math.round(v))) };
  const k = cells.map((c) => { let num = 0, den = 0; for (let i = 0; i < n; i += 4) for (let ch = 0; ch < 3; ch++) { num += c.data[i + ch] * mean[i + ch]; den += mean[i + ch] ** 2; } return den ? num / den : 0; });
  fxFrames.raysStatic = { img: meanImg, k };
  M.additive.push({ name: 'rays_static_x_opacity', pngBytes: save('add_rays_static.png', /** @type {any} */ ({ ...meanImg, data: new Uint8Array(meanImg.data) })), opacity: { min: +Math.min(...k).toFixed(3), max: +Math.max(...k).toFixed(3) } });
}

// ---- 6. recompose every frame and compare with the full render
const ORDER = manifest.layers.slice().sort((a, b) => b.z - a.z);
function recompose(f, o = {}) {
  const out = new Uint8Array(NPX * 4);
  const over = (img, x0 = 0, y0 = 0) => { for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const s = (y * img.width + x) * 4; if (!img.data[s + 3]) continue; const X = x0 + x, Y = y0 + y; if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const d = (Y * W + X) * 4; out[d] = img.data[s]; out[d + 1] = img.data[s + 1]; out[d + 2] = img.data[s + 2]; out[d + 3] = 255; } };
  const add = (img, x0 = 0, y0 = 0, k = 1) => { for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const s = (y * img.width + x) * 4; if (!img.data[s + 3]) continue; const d = ((y0 + y) * W + x0 + x) * 4; for (let c = 0; c < 3; c++) out[d + c] = Math.min(255, out[d + c] + Math.round(img.data[s + c] * k)); } };
  const mul = (img, x0, y0) => { for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) { const s = (y * img.width + x) * 4; if (!img.data[s + 3]) continue; const d = ((y0 + y) * W + x0 + x) * 4; for (let c = 0; c < 3; c++) out[d + c] = Math.round(out[d + c] * img.data[s + c] / 255); } };
  const step = Math.floor(f / 6) % 30;
  for (const L of ORDER) {
    if (o.skip && o.skip.has(L.id)) continue;
    if (L.type === 'static') { (L.blend === 'add' ? add : over)(L.id === 'bloom' ? bloom : staticImg[L.id]); continue; }
    if (L.id === 'wheel') over(wheelSheetCells[step], wheelRect[0], wheelRect[1]);
    else if (L.id === 'wheel_shadow') (L.blend === 'alpha' ? over : mul)(shadowCells[step], shadowRect[0], shadowRect[1]);
    else if (L.id === 'wheel_light') add(brightCells[step], shadowRect[0], shadowRect[1]);
    else if (L.id.startsWith('sheet_smoke') || L.id.startsWith('sheet_gull')) { const it = ITEM[L.id]; over(it.cells[f], it.boxes[f][0], it.boxes[f][1]); }
    else if (FX[L.id]) {
      const F = fxFrames[L.id];
      if (L.id === 'rays' && o.raysStatic) add(fxFrames.raysStatic.img, F.rect[0], F.rect[1], fxFrames.raysStatic.k[f]);
      else if (o.fxReplace) over(F.repl[f], F.rect[0], F.rect[1]);
      else (FX[L.id].blend === 'add' ? add : over)(F.cells[f], F.rect[0], F.rect[1]);
    }
  }
  return out;
}
const wheelSheetCells = wheelF.map((fin, k) => crop(fin, wheelMasks[k], wheelRect));
const ITEM = {};
smokeItems.forEach((ms, k) => { const boxes = ms.map((m) => bboxOf([m])), cw = Math.max(...boxes.map((b) => b[2])), ch = Math.max(...boxes.map((b) => b[3])); ITEM[`sheet_smoke${k + 1}`] = { boxes, cells: ms.map((m, f) => crop(spF[f], m, [boxes[f][0], boxes[f][1], cw, ch])) }; });
gullItems.forEach((ms, k) => { const boxes = ms.map((m) => bboxOf([m])), cw = Math.max(...boxes.map((b) => b[2])), ch = Math.max(...boxes.map((b) => b[3])); ITEM[`sheet_gull${k + 1}`] = { boxes, cells: ms.map((m, f) => crop(spF[f], m, [boxes[f][0], boxes[f][1], cw, ch])) }; });

function compare(a, b) {
  let n = 0, n8 = 0, sum = 0, max = 0;
  const heat = new Uint8Array(NPX);
  for (let p = 0, i = 0; p < NPX; p++, i += 4) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    sum += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3;
    if (d) { n++; heat[p] = Math.min(255, d); } if (d > 8) n8++; if (d > max) max = d;
  }
  return { pctDiffer: 100 * n / NPX, pctOver8: 100 * n8 / NPX, mean: sum / NPX, max, heat };
}
const VARIANTS = { decomposed: {}, raysStatic: { raysStatic: true }, noShadowLayer: { skip: new Set(['wheel_shadow', 'wheel_light']) }, fxReplace: { fxReplace: true }, noBloomLayer: { skip: new Set(['bloom']) },
  staticOnly: { skip: new Set(['wheel', 'wheel_shadow', 'sheet_smoke1', 'sheet_smoke2', 'sheet_smoke3', 'sheet_gull1', 'sheet_gull2', 'sheet_gull3', 'rays', 'haze', 'beacon', 'glints', 'wheel_light']) } };
const res = Object.fromEntries(Object.keys(VARIANTS).map((k) => [k, []]));
const heatMax = new Uint8Array(NPX);
for (let f = 0; f < N; f++) {
  const full = ld('full', 'final', f);
  for (const [k, o] of Object.entries(VARIANTS)) {
    if (k !== 'decomposed' && f % 5) continue;
    const rc = recompose(f, o), c = compare(rc, full);
    res[k].push({ f, pctDiffer: c.pctDiffer, pctOver8: c.pctOver8, mean: c.mean, max: c.max });
    if (k === 'decomposed') {
      for (let p = 0; p < NPX; p++) if (c.heat[p] > heatMax[p]) heatMax[p] = c.heat[p];
      if (f % 6 === 0) IMG.saveImage(path.join(outDir, 'frames', `rc_${String(f).padStart(3, '0')}.png`), { width: W, height: H, data: rc });
    }
  }
}
const summ = (a) => ({ frames: a.length, pctDifferMean: +(a.reduce((s, r) => s + r.pctDiffer, 0) / a.length).toFixed(3), pctDifferMax: +Math.max(...a.map((r) => r.pctDiffer)).toFixed(3),
  pctOver8Mean: +(a.reduce((s, r) => s + r.pctOver8, 0) / a.length).toFixed(3), meanAbs: +(a.reduce((s, r) => s + r.mean, 0) / a.length).toFixed(4), maxAbs: Math.max(...a.map((r) => r.max)) });
M.recompose = Object.fromEntries(Object.entries(res).map(([k, a]) => [k, summ(a)]));
// where the error sits: max over the loop, by depth band of the full render at frame 0
const fullB0 = bandsOf(ld('full', 'depth', 0)), byBand = {};
for (let p = 0; p < NPX; p++) if (heatMax[p]) { const b = BANDS[fullB0[p]]?.[0] ?? 'empty'; byBand[b] = (byBand[b] || 0) + 1; }
M.recompose.errorPxByBand = byBand;
{ const h = blank(); for (let p = 0; p < NPX; p++) { const v = heatMax[p]; h.data[p * 4] = v ? Math.min(255, 64 + v * 8) : 0; h.data[p * 4 + 1] = v ? Math.min(255, v * 4) : 0; h.data[p * 4 + 2] = 0; h.data[p * 4 + 3] = 255; } IMG.saveImage(path.join(outDir, 'heat_max.png'), h); }

// ---- 7. a flickering lamp as an additive layer: off + k x (on - off), against real renders at 1.1 and 1.9 (palette fixed)
if (fs.existsSync(path.join(capDir, 'lamp_off'))) {
  const off = ld('lamp_off', 'final', 0), lampL = new Int16Array(NPX * 4);
  let neg = 0; for (let i = 0; i < NPX * 4; i++) { lampL[i] = base[i] - off[i]; if (i % 4 !== 3 && lampL[i] < 0) neg++; }
  const pred = (k) => { const o = new Uint8Array(NPX * 4); for (let i = 0; i < NPX * 4; i++) o[i] = i % 4 === 3 ? 255 : Math.max(0, Math.min(255, Math.round(off[i] + k * Math.max(0, lampL[i])))); return o; };
  const lampPx = lampL.reduce((s, v, i) => s + (i % 4 === 0 && (v || lampL[i + 1] || lampL[i + 2]) ? 1 : 0), 0);
  M.lampLayer = { px: lampPx, pctFrame: +(100 * lampPx / NPX).toFixed(2), negChannels: neg,
    at1_1: (({ heat, ...r }) => r)(compare(pred(1.1 / 1.5), ld('lamp_11', 'final', 0))), at1_9: (({ heat, ...r }) => r)(compare(pred(1.9 / 1.5), ld('lamp_19', 'final', 0))),
    realChangePx_1_1: (({ heat, ...r }) => r)(compare(base, ld('lamp_11', 'final', 0))) };
}

// ---- 8. memory: decomposed vs a full-frame sequence (RGBA8 uncompressed in GPU memory; PNG on disk)
const files = fs.readdirSync(SC).filter((f) => f.endsWith('.png'));
let raw = 0, png = 0;
for (const f of files) { const im = IMG.loadImage(path.join(SC, f)); raw += im.width * im.height * 4; png += fs.statSync(path.join(SC, f)).size; }
const fullSeq = N * NPX * 4;
M.memory = { decomposedRawBytes: raw, decomposedPngBytes: png, files: files.length, fullSequenceRawBytes: fullSeq, ratio: +(fullSeq / raw).toFixed(1),
  fullSequence15fps: fullSeq / 2, fullSeqPngBytes: fs.readdirSync(path.join(capDir, 'full')).filter((f) => f.startsWith('final_')).reduce((s, f) => s + fs.statSync(path.join(capDir, 'full', f)).size, 0) };
M.capture = JSON.parse(fs.readFileSync(path.join(capDir, 'capture.json'), 'utf8'));
fs.writeFileSync(path.join(SC, 'scene.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(outDir, 'metrics.json'), JSON.stringify(M, null, 1));
console.log(JSON.stringify({ layers: M.layers, recompose: M.recompose, lamp: M.lampLayer, memory: M.memory, additive: M.additive, sprites: M.sprites, checks: M.checks }, null, 1));
