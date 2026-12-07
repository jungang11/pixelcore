// `pxa preview <scene>` (M3 part 2): the recomposed loop as a contact sheet and a GIF, like the character preview.
// The scene is captured and decomposed as in a build (nothing is written to the game project), then every frame is
// recomposed from the elements, so the preview shows what Unity will play, not the engine render.
//   build/<id>.preview.png  sampled frames of the loop (1×) above a strip of the elements alone (½×, on a checker)
//   build/<id>.preview.gif  the whole loop at its fps (ffmpeg on PATH; a static background has none)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadScene, captureScene, checkImage, sceneGates } from './scene.mjs';
import { makeSceneManifest } from './scene-pack.mjs';
import { recompose, roundEven } from './scene-decompose.mjs';
import { loadEngine, engineHash } from './engine.mjs';
import { hasFfmpeg } from './preview.mjs';
import { writeAtomic } from './io.mjs';
import { posix } from './util.mjs';

const C0 = [0x7c, 0x7c, 0x86], C1 = [0x96, 0x96, 0xa0], BG = [0x20, 0x20, 0x26];

function canvas(W, H, rgb = BG) {
  const d = new Uint8Array(W * H * 4);
  for (let i = 0; i < d.length; i += 4) { d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255; }
  return d;
}
/** copy an RGBA frame (w × h) into out at (ox, oy), every `step`-th px (step 2 = half size); transparent px show a checker */
function put(out, OW, src, w, h, ox, oy, step = 1, checker = false) {
  for (let y = 0; y < h / step; y++) for (let x = 0; x < w / step; x++) {
    const s = ((y * step) * w + x * step) * 4, d = ((oy + y) * OW + ox + x) * 4;
    if (src[s + 3]) { out[d] = src[s]; out[d + 1] = src[s + 1]; out[d + 2] = src[s + 2]; }
    else if (checker) { const c = (((x >> 3) + (y >> 3)) & 1) ? C1 : C0; out[d] = c[0]; out[d + 1] = c[1]; out[d + 2] = c[2]; }
    else { out[d] = 0; out[d + 1] = 0; out[d + 2] = 0; }
  }
}

/** frame indices to show: every frame up to 8, else 8 evenly spaced (0 first) */
export function sampleFrames(N, n = 8) {
  if (N <= n) return Array.from({ length: N }, (_, f) => f);
  return Array.from({ length: n }, (_, k) => Math.round((k * N) / n));
}

/** contact sheet: sampled recomposed frames, 2 per line at 1×, then every element alone at frame 0, 4 per line at ½× */
export function sceneContactSheet(elements, N, W, H) {
  const G = 8, fr = sampleFrames(N), cols = Math.min(2, fr.length), lines = Math.ceil(fr.length / cols);
  const hw = Math.ceil(W / 2), hh = Math.ceil(H / 2), ecols = 4, elines = Math.ceil(elements.length / ecols);
  const OW = Math.max(cols * (W + G), ecols * (hw + G)) + G, OH = G + lines * (H + G) + G + elines * (hh + G);
  const out = canvas(OW, OH), rc = new Uint8Array(W * H * 4);
  fr.forEach((f, k) => { recompose(elements, f, W, H, rc); put(out, OW, rc, W, H, G + (k % cols) * (W + G), G + Math.floor(k / cols) * (H + G)); });
  const top = G + lines * (H + G) + G;
  elements.forEach((e, k) => {
    // the element's first visible frame (a mover hidden at 0 shows where it first appears)
    let f = 0;
    if (e.kind !== 'static') { f = e.frames.findIndex((x) => x && x.cell >= 0); if (f < 0) f = 0; }
    recompose([e], f, W, H, rc);
    put(out, OW, rc, W, H, G + (k % ecols) * (hw + G), top + Math.floor(k / ecols) * (hh + G), 2, true);
  });
  return { width: OW, height: OH, data: out, frames: fr };
}

/**
 * What the runtime camera shows of a scrolling scene moved d px from the start (as PxaSceneParallax: each element
 * moves round(d·(1 − p)) px with the world, the view d): frame f, viewW × H.
 */
export function recomposeView(elements, f, bw, H, viewW, d, out = new Uint8Array(viewW * H * 4)) {
  const vx = Math.round((bw - viewW) / 2 + d);
  const moved = elements.map((e) => {
    const sx = roundEven(d * (1 - e.parallax[0])) - vx;
    if (e.kind === 'static') return { ...e, at: [e.at[0] + sx, e.at[1]] };
    return { ...e, frames: e.frames.map((r) => (r && r.cell >= 0 ? { ...r, at: [r.at[0] + sx, r.at[1]] } : r)) };
  });
  return recompose(moved, f, viewW, H, out);
}

/** a scrolling scene's sheet: frame 0 seen from the camera at −x/2, 0 and +x/2 (the ends of the declared travel) */
export function scrollSheet(elements, bw, H, viewW, x) {
  const G = 8, ds = [-Math.floor(x / 2), 0, Math.floor(x / 2)], OW = G + viewW + G, OH = G + ds.length * (H + G);
  const out = canvas(OW, OH), rc = new Uint8Array(viewW * H * 4);
  ds.forEach((d, k) => { recomposeView(elements, 0, bw, H, viewW, d, rc); put(out, OW, rc, viewW, H, G, G + k * (H + G)); });
  return { width: OW, height: OH, data: out, travel: ds };
}

/** the recomposed loop as a GIF at the loop's fps; false when ffmpeg is missing or fails */
export function writeSceneGif(file, elements, N, W, H, fps, encodePNG) {
  if (!hasFfmpeg()) return false;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxa-scene-gif-'));
  try {
    const rc = new Uint8Array(W * H * 4);
    for (let f = 0; f < N; f++) {
      recompose(elements, f, W, H, rc);
      for (let i = 3; i < rc.length; i += 4) rc[i] = 255;   // empty px are black, as in the contact sheet
      fs.writeFileSync(path.join(tmp, `f_${String(f).padStart(4, '0')}.png`), encodePNG({ width: W, height: H, data: rc }, { alpha: false }));
    }
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(tmp, 'f_%04d.png'),
      '-vf', 'split[a][b];[a]palettegen=max_colors=256:stats_mode=full[p];[b][p]paletteuse=dither=none', '-loop', '0', file]);
    return r.status === 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * pxa preview of a scene: capture + decompose (no outputs written), then build/<id>.preview.png, .preview.gif and
 * .recompose.png.
 * @param {any} ws loadWorkspace() @param {string} id @param {{ gif?: boolean, log?: (s: string) => void }} o
 */
export async function previewScene(ws, id, o = {}) {
  const model = loadScene(ws, id);
  const { png } = await loadEngine(ws.dir);
  const cap = await captureScene(ws, model, png, o.log);
  const [W, H] = model.size, els = cap.dec.elements;
  const files = [], rel = (f) => posix(path.relative(ws.dir, f));
  const cs = sceneContactSheet(els, model.N, W, H);
  const pf = path.join(ws.dir, 'build', `${id}.preview.png`);
  writeAtomic(pf, png.encodePNG(cs, { alpha: false }));
  files.push(rel(pf));
  const rf = path.join(ws.dir, 'build', `${id}.recompose.png`);
  writeAtomic(rf, png.encodePNG(checkImage(cap.check, W, H), { alpha: false }));
  files.push(rel(rf));
  if (model.scroll) {
    // the view at both ends of the camera travel: no sky edge may show (gate scroll-cover)
    const sf = path.join(ws.dir, 'build', `${id}.scroll.png`);
    writeAtomic(sf, png.encodePNG(scrollSheet(els, W, H, model.view[0], model.scroll.x), { alpha: false }));
    files.push(rel(sf));
  }
  let gif = null;
  if (o.gif !== false && !model.still && hasFfmpeg()) {
    const gf = path.join(ws.dir, 'build', `${id}.preview.gif`);
    fs.mkdirSync(path.dirname(gf), { recursive: true });
    if (writeSceneGif(gf, els, model.N, W, H, model.loop.fps, png.encodePNG)) { gif = rel(gf); files.push(gif); }
  }
  // the build's gates on the same capture, so a failing scene says so (the preview is written anyway)
  const used = new Set();
  for (const e of els) for (const c of e.cells) for (let i = 0; i < c.data.length; i += 4) if (c.data[i + 3]) used.add((c.data[i] << 16) | (c.data[i + 1] << 8) | c.data[i + 2]);
  const engine = { version: ws.project.engine?.version ?? 'unpinned', hash: engineHash(path.join(ws.dir, '.pxa/engine')) };
  const packed = makeSceneManifest(model, els, { encodePNG: png.encodePNG, palette: [...used].sort((a, b) => a - b), engine, gpu: cap.gpu });
  const gates = sceneGates(model, cap, packed), failed = gates.filter((g) => !g.ok && g.level !== 'warn').map((g) => g.id);
  const R = cap.meas.recompose;
  return { id, type: 'scene', files, gif, still: model.still, ffmpeg: hasFfmpeg(), frames: model.N, sampled: cs.frames, elements: els.length,
    recompose: { pctDiffer: Math.round(R.pctDifferMean * 1000) / 1000, worstFrame: R.worstFrame }, gates, failed, warnings: cap.dec.warnings, size: [cs.width, cs.height] };
}
