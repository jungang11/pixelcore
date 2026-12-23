// @ts-check
// Static background template (pxa scene without a loop, 05 §13.4; `scroll` for a camera that pans, §13.5): a river valley in the morning, 640x360, in five
// parallax layers (sky, far range, hills, wood, the play ground) plus a foreground. Nothing moves: pxa captures one
// frame and splits it into one sprite per layer; Unity gets the layers with their parallax and no clip.
// To make your own: keep createApp / layerStack / bakeScene, change the palette and the stage painters. Keep every
// element at its own z, and keep time out of the page (no batch items, no fx, no time-driven light).
import {
  createApp, withUrlEnv, mergeEnv, setFrame, bakeScene, layerStack, Z, rampFrom, buildPalette, registerPalette, paletteBudget,
  hexToLinear, airRamps, mixRamps, keyLight, hash2, shapeRect, shapePoly, shapeBlob, shapeEdge, formRound, formPlane, formRelief,
  patternOf, paintSurface, skyGradient, cloudField, Plate,
} from './engine/pixelcore.js';

// a scrolling scene (asset.json `scroll`) is rendered wider than its view: pxa passes the page width as ?width=
const W = Number(new URLSearchParams(location.search).get('width')) || 640, H = 360, S = setFrame(W, H), px = S.px;
const OX = Math.round((W - 640) / 2);   // where the 640 px view starts in a wider bake: place the composition from here
const ZB = { range: 0.92, hills: 0.82, wood: 0.72, ground: Z.SURFACE };
const STACK = layerStack({ planes: [{ name: 'wood', z: ZB.wood }, { name: 'hills', z: ZB.hills }, { name: 'range', z: ZB.range }], sky: true, near: 1,
  haze: { color: 0xa8c0d8, from: 0.1, to: 0.5 }, quiet: true });

// ---- palette (dark -> light)
const SKY = [0x5a7aa8, 0x7896c0, 0x98b2d4, 0xb8cce2, 0xd8e2ec, 0xf2eee0];
const CLOUD = [0x8ea2c0, 0xb4c4d8, 0xdce4ee, 0xfaf6ee];
const ROCK = rampFrom([0x2a2e3c, 0x4a5064, 0x707a8e, 0x9ea8b8], 7);
const GRASS = rampFrom([0x1a2a18, 0x2e4a24, 0x4a6e30, 0x7a9a44, 0xb0c070], 8);
const LEAF = rampFrom([0x0e1c16, 0x1c3624, 0x2e5432, 0x4e7840, 0x7aa058], 7);
const SOIL = rampFrom([0x2a1e16, 0x4a3424, 0x6e5034, 0x9a7650], 6);
const SUNC = hexToLinear(0xfff0d8);
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'backdrop', sun: { color: SUNC, intensity: 1.2 }, ambient: { near: [0.30, 0.33, 0.40], far: [0.45, 0.5, 0.58] },
  gi: { sky: [0.2, 0.24, 0.3], emissiveGain: 1 }, bloom: { intensity: 0 }, lights: { breath: 0, dither: 0 }, grade: { dither: 0, ditherFar: 0 },
}, keyLight({ azimuth: 50, elevation: 35 }))));
const LO = { steps: 5, from: 0, to: 1, litClamp: 0.9, fill: [0.3, 0.33, 0.4] };
const RAMPS = [SKY, CLOUD, ROCK, GRASS, LEAF, SOIL,
  ...mixRamps([GRASS.slice(2, 7), SOIL.slice(1, 5)], [SUNC.map((c) => c * 1.6)], LO),
  ...airRamps(SKY, ENV, { fogAt: [ZB.range, ZB.hills, ZB.wood] }),
  ...airRamps(ROCK, ENV, { fogAt: [ZB.range], sky: false }), ...airRamps(GRASS, ENV, { fogAt: [ZB.hills, ZB.wood], sky: false }),
  ...airRamps(LEAF, ENV, { fogAt: [ZB.wood], sky: false }),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('backdrop', buildPalette({ ramps: RAMPS }));

/** a ridge line across the frame: y at x from summed sines, as polygon points down to `bottom` */
const ridge = (/** @type {number} */ y0, /** @type {number} */ amp, /** @type {number} */ seed, /** @type {number} */ bottom) => {
  const pts = [0, bottom];
  for (let x = 0; x <= W; x += 8) pts.push(x, Math.round(y0 - amp * (0.6 * Math.sin(x * 0.011 + seed) + 0.3 * Math.sin(x * 0.031 + 2 * seed) + 0.1 * Math.sin(x * 0.09 + seed))));
  pts.push(W, bottom);
  return shapePoly(pts);
};

/** @param {any} ctx */
function paintSky(ctx) {
  const L = ctx.layers.sky;
  skyGradient(L, 0, 0, W, H, SKY, { seam: 2, warp: 4, curve: 1.2, seed: 1 });
  const P = new Plate(W, H);
  cloudField(P, { top: px(20), bottom: px(90), cover: 0.5, cell: [px(110), px(14)], tones: { shade: 0, body: 1, lit: 2, rim: 3 }, light: [0.6, -0.8], seed: 2 });
  P.flush(L, CLOUD);
}

/** @param {any} ctx  far peaks, bare rock: a relief form, fogged by the stack */
function paintRange(ctx) {
  const L = ctx.layers.range, sh = ridge(px(150), px(50), 1, px(230));
  paintSurface(L, sh, formRelief({ shape: sh, round: px(24), bumps: [[0.02 / S.k, S.len(14)], [0.07 / S.k, S.len(4)]], seed: 3 }),
    { ramp: ROCK, body: 3, pattern: patternOf('cells', { cell: px(10), cracks: 0.3, seed: 3 }), seed: 3 }, { z: ZB.range });
}

/** @param {any} ctx  green hills, a grass relief */
function paintHills(ctx) {
  const L = ctx.layers.hills, sh = ridge(px(205), px(26), 4, px(270));
  paintSurface(L, sh, formRelief({ shape: sh, round: px(30), bumps: [[0.03 / S.k, S.len(10)]], seed: 5 }),
    { ramp: GRASS, body: 3, pattern: patternOf('clumps', { cell: px(8), gap: 0.1, seed: 5 }), seed: 5 }, { z: ZB.hills });
}

/** @param {any} ctx  a wood line: round crowns in rows, each its own small z step */
function paintWood(ctx) {
  const L = ctx.layers.wood;
  const NT = Math.round((46 * W) / 640);
  for (let i = 0; i < NT; i++) {
    const x = Math.round((i / NT) * W + hash2(i, 1) * px(14)), r = px(14) + Math.round(hash2(i, 2) * px(10)), y = px(268) - Math.round(hash2(i, 3) * px(10));
    const c = shapeBlob(x, y - r * 0.6, r, r * 0.9, { amp: 0.2, lobes: 6, seed: i, flat: 0.3 });
    paintSurface(L, c, formRound({ of: 'sphere', box: [x - r, y - r * 1.5, 2 * r, 1.8 * r] }), { ramp: LEAF, body: 3, pattern: patternOf('clumps', { cell: px(5), gap: 0.12, seed: i }), seed: i },
      { z: ZB.wood + (i % 3) * 0.003 });
  }
  paintSurface(L, shapeRect(0, px(262), W, px(24)), formPlane({ origin: [0, px(262)], pitch: 80, horizon: px(200) }), { ramp: GRASS, body: 2, seed: 9 }, { z: ZB.wood + 0.01 });
}

/** @param {any} ctx  the play ground: a meadow plane with a path */
function paintGround(ctx) {
  const L = ctx.layers.surface, top = px(278), plane = formPlane({ origin: [0, top], pitch: 70, horizon: px(200) });
  const g = shapeEdge(shapeRect(0, top, W, H - top), { kind: 'wobble', sides: 'top', amp: 2, cell: px(16), seed: 11 });
  paintSurface(L, g, plane, { ramp: GRASS, body: 4, pattern: patternOf('clumps', { cell: px(6), gap: 0.08, seed: 11 }), occ: 255, seed: 11 }, { z: ZB.ground });
  const path = shapePoly([OX + px(300), top, OX + px(340), top, OX + px(470), H, OX + px(330), H]);
  paintSurface(L, path, plane, { ramp: SOIL, body: 3, pattern: patternOf('marks', { amount: 0.4, seed: 12 }), occ: 255, seed: 12 }, { z: ZB.ground - 0.002, ztest: false });
}

/** @param {any} ctx  foreground: dark grass tufts at the bottom edge, no light (a frame) */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });
  for (let x = 0; x < W; x += 2) {
    const h = Math.round(px(10) + hash2(x, 21) * px(18) * (x - OX < px(160) || x - OX > px(520) ? 1 : 0.2));
    for (let y = H - h; y < H; y++) N.put(x + Math.round(((H - y) / h) * hash2(x, 22) * 3), y, y < H - h + 2 ? LEAF[2] : LEAF[1]);
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 3,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      const baked = bakeScene({ seed: 3, view: [W, H], size: [W, H], layers: STACK.layers, stages: [
        { name: 'sky', layer: 'sky', paint: paintSky }, { name: 'range', layer: 'range', paint: paintRange }, { name: 'hills', layer: 'hills', paint: paintHills },
        { name: 'wood', layer: 'wood', paint: paintWood }, { name: 'ground', layer: 'surface', paint: paintGround }, { name: 'fore', layer: 'fore', paint: paintFore },
      ] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('backdrop'); app.setLayers(baked);
    },
    update() {}, time() {}, render() {},
    inspect: () => ({ palette: BUDGET.count, still: true }),
    boxes: () => [],
  }) }, initial: 'main' });
app.start();
