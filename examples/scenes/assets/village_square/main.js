// @ts-check
// RPG village, map 1: the opening village square on an early morning (static wide background, 05 §13.4 / §13.5).
// Cool pale-blue mist, a low soft sun from the left, a pastel palette. Six layers: sky, far hills, near hills (banks of
// mist in front of, between and at the foot of them; right of the church, where the hills stand high, lobes heap up out
// of the foot bank and behind the crest), the village behind (copses, houses of many shapes, a windmill,
// mist behind the wood and in lobes round its feet), the play layer (cottages, the oak and the well, the cobbled square,
// the church, the road) and a thin foreground strip of grass and flowers. Every landmark top on the play layer stays at
// y >= 92 (the church finial 93), inside a 480x270 follow camera resting at the bottom of the scene (top edge y ~90).
// The mist is painted per depth in the colour the depth haze turns into the pastel (MISTZ), so far banks keep their hue.
// Marks on small things are 2 px or more: single px marks drop out of the frame at 1x.
// Nothing moves. The page is rendered wider than the view (`scroll`): pxa passes the bake width as ?width=.
// Everything on the play layer is placed in MAP px: map x 0 = the left end of the play layer's scroll window
// (view + margin(1, scroll.x), centred in the bake), so the layout does not depend on the other layers' parallax.
import {
  createApp, withUrlEnv, mergeEnv, setFrame, bakeScene, layerStack, Z, rampFrom, buildPalette, registerPalette, paletteBudget,
  hexToLinear, airRamps, mixRamps, keyLight, hash2, valueNoise, ditherStep, shapeRect, shapePoly, shapeEllipse, shapeEdge, shapeOp,
  formFlat, formPlane, formRound, formBevel, formRidged, patternOf, paintSurface, skyGradient, cloudField, Plate, bakeOcclusion,
  buildWall, buildRoof, treeTrunk, crownMass, ridgeline, bladeFan, fogBank, ditherThreshold,
} from './engine/pixelcore.js';

const VW = 640, H = 360, SCROLL = 1000;
const W = Number(new URLSearchParams(location.search).get('width')) || VW, S = setFrame(W, H), px = S.px;
const OX = Math.round((W - VW) / 2);                 // the 640 px view at rest starts here
const PLAY_W = VW + 2 * Math.ceil((SCROLL + 2) / 2); // the play layer's scroll window (pxa scrollMargin(1, x))
const PL = Math.round((W - PLAY_W) / 2);             // map x 0 in bake px
const mx = (/** @type {number} */ m) => PL + m;

// ---- depth: three planes behind the play layer, one framing plane in front
const ZB = { village: 0.72, hills: 0.82, far: 0.92 };
const STACK = layerStack({ planes: [{ name: 'village', z: ZB.village }, { name: 'hills', z: ZB.hills }, { name: 'far', z: ZB.far }], sky: true, near: 1,
  haze: { color: 0xc6d6e2, from: 0.14, to: 0.5 }, quiet: true });
const P_VIL = STACK.planes[0];
// play-layer depths (all parallax 1): back verge behind the buildings, buildings, things in front of them, the road
const ZP = { verge: 0.555, back: 0.53, wall: 0.51, roof: 0.505, oak: 0.49, crown: 0.47, well: 0.47, fence: 0.45, bush: 0.44, road: Z.SURFACE, front: 0.40 };

// ---- palette (dark -> light), pastel morning
const SKY = [0x9cc2d6, 0xaccbdb, 0xbcd4df, 0xcadbe0, 0xd8e2df, 0xe4e6da, 0xeee9d6, 0xf4ecd4];
const CLOUD = [0xc4d6e0, 0xd6e2e6, 0xe8eeec, 0xf6f4ec];
const FARH = [0x88a4ba, 0x98b2c4, 0xa8bece, 0xb8cad8];
const HILL = [0x5e8088, 0x709094, 0x84a2a2, 0x98b2ae, 0xaec2b8];
const MIST = [0xbccfda, 0xc8d8e0, 0xd4e0e6, 0xe0e8ea, 0xeaf0ee];
// the morning mist as it should SHOW at every depth: a lavender shade, the body, a pale rim, the lit rim, a peach rim
// on the sun's side (the colour actually painted per bank is solved below, after ENV, so the depth haze lands on these)
const MIST_T = [0xc0c0dc, 0xd0d0e6, 0xdcdce8, 0xeae6ea, 0xf2dccc];
const WARM = [0xc89a58, 0xecc47c];   // a lit window far off (the morning lamp still burning)
// mist banks at five depths: in front of the far hills' foot, between the far and near hills, in front of the near
// hills' foot (valley copses poke out of it), behind the village wood, and over the village's ground
const ZM = { far: ZB.far - 0.012, between: ZB.hills + 0.04, valley: ZB.hills - 0.012, back: ZB.village + 0.03, ground: ZB.village - 0.02 };
const LEAF = rampFrom([0x22362c, 0x3a5842, 0x587a52, 0x7c9a62, 0xa4b87c], 7);
const GRASS = rampFrom([0x34482e, 0x4e6a42, 0x6e8a54, 0x92a86a, 0xb8c88a], 8);
const SOIL = rampFrom([0x5e4a38, 0x86704e, 0xa89070, 0xc6b08e, 0xdecaa8], 7);
const COBBLE = rampFrom([0x4e4842, 0x726a62, 0x948a80, 0xb4aa9c, 0xd0c6b6], 8);
const STONE = rampFrom([0x4e463e, 0x766a5c, 0x9a8c78, 0xbcae96, 0xd8ccb4], 9);
const PLASTER = rampFrom([0x8c8068, 0xb4a888, 0xd4c8a6, 0xe8dec0, 0xf6eed6], 7);
const TIMBER = rampFrom([0x2e2420, 0x4a3a2e, 0x6a5440, 0x8a7058, 0xa88c70], 6);
const ROOF = rampFrom([0x3e3a3a, 0x5c5854, 0x7c766e, 0x9c9486, 0xb8b0a0], 7);
const SLATE = rampFrom([0x363a42, 0x50565e, 0x6c727a, 0x8a8e94, 0xa8aaac], 7);
const ROSE = rampFrom([0x4e3c40, 0x6c5458, 0x8c7074, 0xac9090, 0xc8b0aa], 7);   // dusty rose tiles (far roofs only)
const GLASS = [0x2a323e, 0x3e4a58, 0x5c6c7a, 0x8a9ea8];
const IRON = [0x2c2c32, 0x4a4a52, 0x6c6c74];
const BRONZE = [0x4a3a26, 0x7a6038, 0xa88a50];
const FLOWER = [0xe6a2a8, 0xf2dc9a, 0xf4f0e2, 0xb0a8dc, 0x94b4dc];

// ---- light: a low soft sun from the left, a lot of cool fill (mist)
const SUNC = hexToLinear(0xfff0d6);
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'village', sun: { color: SUNC, intensity: 1.0 }, ambient: { near: [0.44, 0.47, 0.54], far: [0.56, 0.6, 0.66] },
  gi: { sky: [0.16, 0.18, 0.22], emissiveGain: 1 }, bloom: { intensity: 0 }, lights: { breath: 0, dither: 0 }, grade: { dither: 0, ditherFar: 0 },
  litClamp: 0.92,
}, keyLight({ azimuth: 140, elevation: 30 }))));
const LO = { steps: 5, from: 0, to: 1, litClamp: 0.92, fill: [0.44, 0.47, 0.54] };

// ---- mist colour per depth. The depth haze (env.fog) pulls a bank toward the haze colour, the more the farther it
// lies, and a far bank painted in the pastel came out grey. So each bank is painted in the colour that the haze turns
// INTO its target, solved with the palette's own airRamps (the palette then holds exactly the colours that show). The
// targets lean a little toward the haze with depth, so the banks still step back in value, but keep their hue.
const lin2hex = (/** @type {number[]} */ c) => c.reduce((h, v) => (h << 8) | Math.round(255 * Math.max(0, Math.min(1, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))), 0);
const mixHex = (/** @type {number} */ a, /** @type {number} */ b, /** @type {number} */ t) => [16, 8, 0].reduce((h, s) => (h << 8) | Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t), 0);
function unhaze(/** @type {number} */ target, /** @type {number} */ z) {
  const F = (/** @type {number[]} */ raw) => { const r = airRamps([lin2hex(raw)], ENV, { fogAt: [z], sky: false }); return hexToLinear(r[r.length - 1][0]); };
  const T = hexToLinear(target), f0 = F(T), f1 = F(T.map((v) => Math.max(0, v - 0.1)));
  const k = T.map((v, i) => Math.max(0.15, (f0[i] - f1[i]) / Math.max(1e-3, v - Math.max(0, v - 0.1))));
  let raw = T.slice();
  for (let it = 0; it < 8; it++) { const o = F(raw); raw = raw.map((v, i) => Math.max(0, Math.min(1, v + (T[i] - o[i]) / k[i]))); }
  return lin2hex(raw);
}
const mistAt = (/** @type {number} */ z, /** @type {number} */ lean) => MIST_T.map((c) => unhaze(mixHex(c, 0xcbd6e0, lean), z));
const MISTZ = { far: mistAt(ZM.far, 0.3), between: mistAt(ZM.between, 0.2), valley: mistAt(ZM.valley, 0.12), back: mistAt(ZM.back, 0.05), ground: mistAt(ZM.ground, 0) };
const RAMPS = [SKY, CLOUD, FARH, HILL, MIST, LEAF, GRASS, SOIL, COBBLE, STONE, PLASTER, TIMBER, ROOF, SLATE, ROSE, GLASS, IRON, BRONZE, FLOWER,
  ...mixRamps([GRASS.slice(2, 7), STONE.slice(3, 8), PLASTER.slice(2, 6), LEAF.slice(2, 6)], [SUNC.map((c) => c * 1.5)], LO),
  ...airRamps(SKY, ENV, { fogAt: [ZB.village, ZB.hills, ZB.far] }),
  ...airRamps(FARH, ENV, { fogAt: [ZB.far], sky: false }), ...airRamps(HILL, ENV, { fogAt: [ZB.hills], sky: false }),
  ...airRamps(MIST, ENV, { fogAt: [ZB.hills, ZB.far, ZB.village], sky: false }),
  ...(/** @type {[keyof typeof MISTZ, number][]} */ ([['far', ZM.far], ['between', ZM.between], ['valley', ZM.valley], ['back', ZM.back], ['ground', ZM.ground]])).flatMap(([k, z]) => airRamps(MISTZ[k], ENV, { fogAt: [z], sky: false })),
  ...airRamps(WARM, ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(LEAF.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(GRASS.slice(2, 7), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(ROOF.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(PLASTER.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(STONE.slice(2, 7), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(SLATE.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(ROSE.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(TIMBER.slice(1, 5), ENV, { fogAt: [ZB.village], sky: false }),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('village', buildPalette({ ramps: RAMPS }));

// ---- ground lines (scene px)
const GTOP = 276, BASE = 300, ROAD_T = 306, ROAD_B = 340;
const SUN_XY = [OX + 70, 232];

// ---------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
function paintSky(ctx) {
  const L = ctx.layers.sky;
  skyGradient(L, 0, 0, W, 290, SKY, { seam: 3, warp: 5, curve: 1.1, glow: { x: SUN_XY[0], y: SUN_XY[1], r: px(240), ry: px(120), steps: 2 }, seed: 1 });
  const P = new Plate(W, H);
  cloudField(P, { top: px(96), bottom: px(150), cover: 0.34, cell: [px(80), px(18)], tones: { shade: 1, body: 2, lit: 3, rim: 4 }, light: [-0.8, -0.5], soft: 0.9, belly: px(3), seed: 3 });
  P.flush(L, CLOUD);
}

/**
 * A wooded hill plane as tone indices: a ridge line, groups of tree crowns on its crest and slopes (a step darker,
 * a lit cap toward the sun), and the whole plane fading into mist toward its foot in dithered bands.
 * Tones: 1..4 the hill ramp, 5.. the mist.
 * `swell` [[x, sigma, height px], …] raises (or with a negative height, lowers) the line round x: the big shapes.
 * @param {Plate} P @param {{ base: number, amp: number, seed: number, trees: number, rMin: number, rMax: number, freq: number, fade: number[], mist: number, swell?: number[][] }} o
 */
function hillPlate(P, o) {
  const tops = ridgeline(P, { base: o.base, amp: o.amp, tone: 2, seed: o.seed, freq: o.freq, ridge: 0.2, slope: 1, lit: 3, litW: px(3), lightX: -1 });
  for (let x = 0; x < W; x++) {
    let d = 0;
    for (const [c, sg, a] of o.swell ?? []) d += a * Math.exp(-(((x - c) / sg) ** 2));
    d = Math.round(d);
    if (d > 0) { for (let y = tops[x] - d; y < tops[x] + px(3); y++) P.put(x, y, y < tops[x] - d + px(3) && P.get(x - 3, y) === 0 ? 3 : 2); }
    else if (d < 0) for (let y = tops[x]; y < tops[x] - d; y++) P.put(x, y, 0);
    tops[x] -= d;
  }
  for (let x = 0; x < W; x += 2) {
    const g = valueNoise(x * 0.01, 0.5, o.seed + 7);
    if (g < 1 - o.trees || hash2(x, 3, o.seed) > 0.4) continue;
    const r = o.rMin + Math.round(hash2(x, 4, o.seed) * (o.rMax - o.rMin)), y = tops[x] + Math.round(hash2(x, 5, o.seed) * px(8)) - Math.round(r * 0.4);
    if (y + r > o.fade[0] - px(4)) continue;              // no crown left standing alone in the mist
    P.ellipse(x, y, r, Math.round(r * 1.2), 1);
  }
  for (let x = 0; x < W; x += 2) {                           // lit caps on the crowns, toward the sun (left, above)
    for (let y = Math.max(1, tops[x] - px(30)); y < tops[x] + px(12); y++) {
      if (P.get(x, y) === 1 && P.get(x - 2, y - 2) !== 1 && P.get(x - 2, y - 2) !== 4) { P.put(x, y, 4); P.put(x + 1, y, 4); }
    }
  }
  // fade to mist: below o.fade[0] the tones step through the mist ramp down to o.fade[1]
  const [f0, f1] = o.fade, n = MIST.length;
  for (let y = f0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (!P.d[i]) continue;
    const v = Math.min(1, (y - f0 + valueNoise(x * 0.02, y * 0.05, o.seed + 9) * px(10) - px(5)) / (f1 - f0)) * (n - 1 + o.mist);
    if (v <= 0) continue;
    const s = ditherStep(x, y, v - 0.5, { width: 0.4 });
    if (s >= 0) P.d[i] = 5 + Math.min(n - 1, s);
  }
  return tops;
}

/** mist lying in layers: long thin wisps (2..3 px, tapering to 1 px) across a band, tone indices into MIST */
function mistWisps(/** @type {Plate} */ F, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ seed, /** @type {number} */ count) {
  for (let k = 0; k < count; k++) {
    const len = px(40) + Math.round(hash2(k, 1, seed) ** 1.5 * px(180)), x0 = Math.round(hash2(k, 2, seed) * (W + len)) - len;
    const y = y0 + Math.round(hash2(k, 3, seed) * (y1 - y0)), th = hash2(k, 4, seed) < 0.5 ? 2 : 3, tone = hash2(k, 5, seed) < 0.6 ? 5 : 4;
    for (let i = 0; i < len; i++) {
      const u = i / len, t = Math.min(u, 1 - u) * len, h = t < px(8) ? 1 : t < px(20) ? Math.min(2, th) : th;
      const dy = Math.round(Math.sin((x0 + i) * 0.02 + k) * 1.2);
      for (let j = 0; j < h; j++) F.put(x0 + i, y + dy + j - (h >> 1), j === 0 && h > 1 ? tone : Math.max(3, tone - 1));
    }
  }
}

/**
 * A bank of morning mist on layer L at depth z: rolling lobes (fogBank) whose top rises and sinks along x in big
 * swells (thick in the hollows, thin over the rises, broken where `breaks` > 0), a lit rim toward the low sun (peach
 * on the sun's side, pale further off), a lavender shade line on the lobes turned away from it, a denser, paler lower
 * part (mist lies thickest on the ground: never a dark cloud belly) and a dithered fringe of 2..3 px over the top edge
 * so the edge reads soft at 1x without any smooth blur. Tones index the ramp (MISTZ.<depth>: 1 shade, 2 body, 3 pale,
 * 4 lit, 5 sun rim).
 * @param {any} L @param {number} z
 * @param {{ top: number, depth: number, seed: number, ramp: number[], swell?: number, breaks?: number, roll?: number, cell?: number, fringe?: number, x0?: number, x1?: number }} o
 */
function mistBank(L, z, o) {
  const F = new Plate(W, H), sw = o.swell ?? px(10);
  fogBank(F, { top: o.top, depth: o.depth, seed: o.seed, roll: o.roll ?? Math.round(o.depth * 0.3), cell: o.cell ?? px(80), x0: o.x0, x1: o.x1,
    light: [-1, -0.35], wisps: 0.3, fringe: o.fringe ?? Math.round(o.depth * 0.2), tones: { deep: 4, body: 3, lit: 4, glow: 0 } });
  for (let x = 0; x < W; x++) {
    // breaks: where the noise falls under `breaks` the top sinks gradually until the bank thins out to nothing
    const g = valueNoise(x * 0.0045, 0.5, o.seed + 3), tb = o.breaks ? Math.max(0, Math.min(1, (o.breaks + 0.08 - valueNoise(x * 0.009, 1.5, o.seed + 5)) / 0.16)) : 0;
    const cut = Math.round((1 - g) * sw + tb * (o.depth * 1.6));
    let top = -1;
    for (let y = 0; y < H; y++) if (F.get(x, y)) { top = y; break; }
    if (top < 0) continue;
    for (let y = top; y < Math.min(H, top + cut); y++) F.put(x, y, 0);        // sink the top here
    let t2 = -1;
    for (let y = top; y < H; y++) if (F.get(x, y)) { t2 = y; break; }
    if (t2 < 0) continue;
    // the rim: peach on the sun's side; a lobe turned away from the sun gets a lavender shade line instead
    // (the colour per depth is solved against the haze, see MISTZ; here only where the warm and the cool parts go):
    // toward the sun a 2 px peach rim fading out with distance, away from it the body dithered into the lavender shade
    const dS = Math.abs(x - SUN_XY[0]), sun = Math.max(0, 1 - dS / px(460)), shade = Math.max(0, Math.min(1, (dS - px(520)) / px(420)));
    if (sun > 0 && ditherThreshold(x, t2, 'bayer4') < sun * 1.6) F.put(x, t2, 5);
    else if (F.get(x, t2) === 3) F.put(x, t2, 2);
    if (sun > 0 && ditherThreshold(x, t2 + 1, 'bayer4') < sun * 0.9 && F.get(x, t2 + 1)) F.put(x, t2 + 1, 5);
    if (shade > 0) for (let y = t2 + 1; y < Math.min(H, t2 + Math.round(o.depth * 0.5)); y++) if (F.get(x, y) === 3 && ditherThreshold(x, y, 'bayer4') < shade * 0.55) F.put(x, y, 2);
    // paler below: a 4 px dithered seam from the body to the dense lower mist
    const yd = t2 + Math.round(o.depth * 0.4);
    for (let y = yd; y < Math.min(H, t2 + o.depth * 1.5); y++) if (F.get(x, y) === 3 && ditherThreshold(x, y, 'bayer4') < (y - yd) / px(4)) F.put(x, y, 4);
    // a dithered fringe over the edge: the body tone, thinning out over 3 px
    for (let k = 1; k <= 3; k++) if (ditherThreshold(x, t2 - k, 'bayer4') < 0.62 - k * 0.18) F.put(x, t2 - k, 3);
  }
  L.brush({ z, occ: 0, mat: { unlit: true } });
  F.flush(L, o.ramp);
  L.brush({ mat: null });
}

/**
 * Ground mist round the village's feet as separate soft LOBES, not a band: domes of very unequal width and height
 * (some only a hand high, some tall enough to swallow a short house to its eaves or a copse to its crown's foot), in
 * clusters with open meadow between, each with a lumpy top, a lit rim on its sun side and a lavender shade line on the
 * other, a denser paler lower half, and a dithered 2..3 px fringe. Overlapping lobes keep their rims, so a cluster
 * reads as heaped puffs. Tones index `ramp` as in mistBank (MISTZ.*).
 * @param {any} L @param {number} z
 * @param {{ foot: number, seed: number, ramp: number[], tall: number[], x0?: number, x1?: number, dens?: number, wScale?: number, hScale?: number, shade?: boolean }} o
 *   tall: x (bake px) where a lobe is made tall on purpose (the feet of a few houses and copses) · x0..x1 the stretch
 *   (bake px, default the whole page; the density fades in over the first 120 px after x0) · dens added to the density ·
 *   wScale, hScale on the widths and heights (the tall ones too) · shade: the flank turned away from the sun gets a 2..3 px lavender shade band under its top
 */
function mistLobes(L, z, o) {
  const F = new Plate(W, H), seed = o.seed;
  /** @type {number[][]} */ const lobes = [];
  let x = o.x0 ?? -px(30), i = 0;
  while (x < (o.x1 ?? W + px(30))) {
    let dense = valueNoise(x * 0.0055, 3.5, seed);                           // the density along x: 0 open .. 1 thick
    if (o.dens !== undefined) dense += o.dens;
    if (o.x0 !== undefined) dense -= Math.max(0, 1 - (x - o.x0) / px(120)) * 0.5;
    const w = Math.round((px(40) + Math.round(hash2(i, 1, seed) * px(90) * (0.5 + dense))) * (o.wScale ?? 1));
    if (dense > 0.38 && hash2(i, 2, seed) < 0.3 + dense * 0.7) {
      const h = px(4) + Math.round(hash2(i, 3, seed) ** 1.6 * px(18) * (0.4 + dense) * (o.hScale ?? 1));
      lobes.push([x, w, h]);
      if (dense > 0.6 && hash2(i, 4, seed) < 0.5) lobes.push([x + Math.round(w * 0.35), Math.round(w * 0.6), h + px(5)]);   // a heap
    }
    x += Math.round(w * (0.45 + 0.5 * hash2(i, 5, seed))) + (dense < 0.4 ? px(26) : 0);
    i++;
  }
  for (const [k, tx] of o.tall.entries()) lobes.push([tx, Math.round((px(44) + Math.round(hash2(k, 6, seed) * px(30))) * (o.wScale ?? 1)), Math.round((px(22) + Math.round(hash2(k, 7, seed) * px(10))) * (o.hScale ?? 1))]);
  // draw from the lowest lobe to the tallest so the tall ones heap over the low ones, each with its own rim
  lobes.sort((a, b) => a[2] - b[2]);
  for (const [k, [cx, w, h]] of lobes.entries()) {
    const rx = w / 2;
    for (let xx = Math.floor(cx - rx); xx <= Math.ceil(cx + rx); xx++) {
      const u = (xx + 0.5 - cx) / rx;
      if (Math.abs(u) >= 1) continue;
      // a flat, lumpy top: the dome flattened, two scales of lumps riding on it
      const lump = 1 + 0.3 * (valueNoise(xx * 0.07, k * 1.7, seed + 11) - 0.5) * 2 + 0.14 * (valueNoise(xx * 0.25, k * 2.3, seed + 12) - 0.5) * 2;
      const top = Math.round(o.foot - h * (1 - u * u) ** 0.45 * lump);
      if (top >= o.foot) continue;
      // the body a low-contrast lavender, paler toward the ground; a lit rim only on the sun side
      const rim = u < -0.2 ? (Math.abs(xx - SUN_XY[0]) < px(300) ? 5 : 4) : 2;
      const yd = top + Math.max(2, Math.round((o.foot - top) * 0.5));
      // the shade flank: a lavender band under the top, 2 px at the turn, 3 px further round (never a lone px)
      const sh = o.shade && u > 0.15 ? (u > 0.45 ? 3 : 2) : 0;
      for (let y = top; y < o.foot + px(3); y++) {
        let t = y === top ? rim : 2;
        if (y < top + sh) t = 1;
        if (y > top && y >= yd && ditherThreshold(xx, y, 'bayer4') < (y - yd) / px(4)) t = 3;
        F.put(xx, y, t);
      }
      // a soft edge: three rows of thinning dither over the top
      for (let kk = 1; kk <= 3; kk++) if (ditherThreshold(xx, top - kk, 'bayer4') < 0.56 - kk * 0.16 && !F.get(xx, top - kk)) F.put(xx, top - kk, 2);
    }
  }
  L.brush({ z, occ: 0, mat: { unlit: true } });
  F.flush(L, o.ramp);
  L.brush({ mat: null });
}

/** @param {any} ctx  far hills: pale blue, tree-lined ridges, dissolving into mist */
function paintFar(ctx) {
  const L = ctx.layers.far, P = new Plate(W, H);
  hillPlate(P, { base: 0.52, amp: 0.09, seed: 11, trees: 0.6, rMin: 3, rMax: 6, freq: 0.0032, fade: [px(222), px(262)], mist: 0, swell: [[OX + px(560), px(150), px(44)], [OX + px(230), px(140), -px(14)], [OX - px(60), px(120), px(16)]] });
  L.brush({ z: ZB.far, occ: 0, mat: { unlit: true } });
  P.flush(L, [...FARH, ...MIST]);
  // the first bank: high and pale, lying in front of the far hills' foot
  mistBank(L, ZM.far, { top: px(204), depth: px(26), seed: 13, swell: px(12), cell: px(110), ramp: MISTZ.far });
  const F = new Plate(W, H);
  mistWisps(F, px(186), px(206), 12, Math.round(W / 60));
  L.brush({ z: ZM.far - 0.004, occ: 0, mat: { unlit: true } });
  F.flush(L, MIST);
  L.brush({ mat: null });
}

/** @param {any} ctx  near hills: sage-blue, wooded; mist behind them (between the two hill planes) and at their foot */
function paintHills(ctx) {
  const L = ctx.layers.hills, P = new Plate(W, H);
  hillPlate(P, { base: 0.62, amp: 0.07, seed: 21, trees: 0.7, rMin: 5, rMax: 11, freq: 0.0045, fade: [px(250), px(282)], mist: 0, swell: [[OX + px(640), px(130), px(30)], [OX + px(260), px(120), -px(12)], [OX - px(180), px(110), px(18)]] });
  L.brush({ z: ZB.hills, occ: 0, mat: { unlit: true } });
  P.flush(L, [HILL[0], HILL[1], HILL[2], HILL[3], ...MIST]);
  // the second bank lies BEHIND the near hills: it fills the valley between the planes and shows over their dips
  mistBank(L, ZM.between, { top: px(214), depth: px(40), seed: 23, swell: px(14), cell: px(100), ramp: MISTZ.between });
  // right of the church the near hills stand high and hide that bank: lobes of it heap up behind their crest there (from
  // where the camera's right end shows the church to the page's end), so the haze between the planes runs on
  const R0 = OX + px(420);
  mistLobes(L, ZM.between, { foot: px(226), seed: 29, ramp: MISTZ.between, tall: [], x0: R0, x1: W + px(30), dens: 0.2, wScale: 2.2, hScale: 0.8, shade: true });
  // valley copses standing in the mist at the hills' foot: only their crowns come out of the bank in front
  const C = new Plate(W, H);
  for (let x = 0; x < W; x += px(5)) {
    const g = valueNoise(x * 0.006, 2.5, 24);
    if (g < 0.5 || hash2(x, 1, 25) > 0.55) continue;
    const r = px(4) + Math.round(hash2(x, 2, 25) * px(5) * g), y = px(250) - Math.round((g - 0.5) * px(16)) - Math.round(hash2(x, 3, 25) * px(4));
    C.ellipse(x, y, r, Math.round(r * 1.1), 2);
    C.ellipse(x - 1, y - Math.round(r * 0.5), Math.max(1, r - 2), Math.max(1, Math.round(r * 0.5)), 3, true);
  }
  L.brush({ z: ZB.hills - 0.006, occ: 0, mat: { unlit: true } });
  C.flush(L, [HILL[1], HILL[2], HILL[3]]);
  // the third bank: in front of the hills' foot, round the copses
  mistBank(L, ZM.valley, { top: px(246), depth: px(30), seed: 27, swell: px(8), cell: px(70), ramp: MISTZ.valley });
  // and lobes rising out of that bank against the high hillside on the right, in its tint, their far flank lavender
  mistLobes(L, ZM.valley, { foot: px(252), seed: 28, ramp: MISTZ.valley, tall: [700, 800, 1060, 1160].map((v) => OX + px(v)), x0: R0, x1: W + px(30), dens: 0.3, wScale: 2.2, hScale: 1.1, shade: true });
}

/**
 * A house of the village behind: a wall (plaster, stone or dark boards), two small windows, a roof of a kind and colour
 * of its own, an optional chimney. Values alternate along the street (light plaster / mid stone / dark boards; dark
 * slate / pale weathered / dusty rose roofs) so the far village does not read as one repeated band.
 * @param {any} L @param {number} z @param {number} base
 * @param {{ x: number, w: number, h: number, wall: 'plaster' | 'stone' | 'boards', roof: 'slope' | 'pitched' | 'hip', rh: number, tile: number[], tb?: number, chim?: number, win?: number, door?: boolean, lit?: number, smoke?: boolean, seed: number }} o
 */
function farHouse(L, z, base, o) {
  // every feature at least 2 px across: single px marks drop out of the frame at 1x
  const y = base - o.h, wr = o.wall === 'plaster' ? PLASTER : o.wall === 'stone' ? STONE : TIMBER;
  const wins = [];
  const nw = o.win ?? (o.w > px(40) ? 3 : 2);
  for (let i = 0; i < nw; i++) {
    const lit = o.lit === i;                       // one window with the morning lamp still burning in it
    wins.push({ x: Math.round(o.w * (0.16 + 0.68 * (nw > 1 ? i / (nw - 1) : 0.5))) - px(2), y: Math.round(o.h * 0.28), w: px(5), h: px(6), kind: lit ? 'lit' : 'window', ...(lit ? { color: WARM[1] } : {}) });
  }
  if (o.h > px(30)) for (let i = 0; i < nw; i++) wins.push({ x: wins[i].x, y: Math.round(o.h * 0.6), w: px(5), h: px(6), kind: 'window' });
  // a door on every house that has the width for one: a barn's wide, a house's narrow, off centre
  if (o.door) wins.push({ x: Math.round(o.w * 0.5) - px(5), y: o.h - px(15), w: px(10), h: px(15), kind: 'door' });
  else if (o.w >= px(22) && o.h >= px(18)) wins.push({ x: Math.round(o.w * (o.h > px(30) ? 0.5 : 0.42)) - px(3), y: o.h - px(11), w: px(6), h: px(11), kind: 'door' });
  L.brush({ z: z - 0.004, occ: 0 });
  buildWall(L, o.x, y, o.w, o.h, { ramp: wr, body: o.wall === 'plaster' ? 4 : o.wall === 'stone' ? 4 : 2, courses: o.wall === 'plaster' ? 'none' : o.wall === 'stone' ? 'block' : 'board',
    pitch: px(4), side: px(6), sideOn: 'right', shadow: 1, eave: 2, deep: true, seed: o.seed, openings: [] });
  // the openings painted as plain blocks in front of the wall (buildWall's framed openings blur to a pale grid at this
  // size): a dark pane with a 2 px pale sill, a lit pane in two warm tones, a dark door with a 2 px lintel
  L.brush({ z: z - 0.012, occ: 0, mat: { unlit: true } });   // nearer than the deep wall, behind the hedges
  const sill = o.wall === 'plaster' ? PLASTER[2] : STONE[5];
  for (const w of wins) {
    if (w.x < 2 || w.x + Math.min(w.w, 5) > o.w - 1) continue;
    const X = o.x + w.x, Y = y + w.y;
    if (w.kind === 'door') { L.rect(X - 1, Y - 2, w.w + 2, 2, TIMBER[3]); L.rect(X, Y, w.w, w.h, TIMBER[0]); L.rect(X + w.w - 2, Y, 2, w.h, TIMBER[1]); continue; }
    if (w.kind === 'lit') { L.rect(X, Y, 4, 4, WARM[1]); L.rect(X, Y + 2, 4, 2, WARM[0]); }
    else { L.rect(X, Y, 4, 4, GLASS[0]); L.rect(X, Y, 2, 2, GLASS[1]); }
    L.rect(X - 1, Y + 4, 6, 2, sill);
  }
  L.brush({ mat: null });
  const ov = px(3);
  if (o.roof === 'pitched') buildRoof(L, { x: o.x - ov, y: y - o.rh, w: o.w + px(6) + 2 * ov, h: o.rh + 1, kind: 'pitched', ramp: o.tile, body: o.tb, rows: 'shingle', deep: true, seed: o.seed + 1 });
  else buildRoof(L, { x: o.x - ov, y: y - o.rh, w: o.w + px(6) + 2 * ov, h: o.rh + 1, kind: o.roof, top: [px(5), px(5)], ramp: o.tile, body: o.tb, rows: 'shingle', deep: true, seed: o.seed + 1 });
  if (o.chim !== undefined) {
    const cx = o.x + Math.round(o.w * o.chim), cy = y - Math.round(o.rh * (o.roof === 'pitched' ? 1 - Math.abs(o.chim - 0.5) * 1.6 : 0.85)) - px(5);
    L.brush({ z: z - 0.008 }); L.rect(cx, cy, px(4), y - cy - 2, STONE[3]); L.rect(cx, cy, px(2), y - cy - 2, STONE[4]); L.rect(cx - 1, cy - 1, px(4) + 2, 2, STONE[5]);
    if (o.smoke) smokeWisp(L, z - 0.01, cx + px(2), cy - 1, o.seed);
  }
}

/**
 * Breakfast smoke from a far chimney: one soft continuous wisp, not a column of puffs. Round blobs (2 px and up) overlap
 * every 0.6 px along a path that rises out of the stack, then bends away from the low sun and drifts sideways as it
 * climbs; the wisp swells a little, then thins and tears into shreds that get shorter toward the top. No dither and no
 * lone px (single px marks drop out of the frame at 1x): px with fewer than two neighbours are dropped. Tones from
 * MISTZ.back: a soft lavender body, a pale lit edge toward the sun (peach near it).
 * @param {any} L @param {number} z @param {number} x @param {number} y @param {number} seed
 */
function smokeWisp(L, z, x, y, seed) {
  const S = new Plate(W, H), len = px(32) + Math.round(hash2(seed, 1, 93) * px(12)), drift = px(14) + Math.round(hash2(seed, 2, 93) * px(8));
  // thinning out: the lower half one wisp, then two shreds, shorter the higher, the gaps (px along it) wider than the blobs
  const a1 = Math.round(len * (0.44 + hash2(seed, 3, 93) * 0.06)), a2 = a1 + px(8), b2 = a2 + Math.round(len * 0.12), a3 = b2 + px(7), b3 = a3 + px(3);
  const SHREDS = [[0, a1], [a2, b2], [a3, b3]];
  for (let s = 0; s <= b3; s += 0.5) {
    const t = s / len;
    if (!SHREDS.some(([a, b]) => s >= a && s <= b)) continue;
    const cx = x + drift * t ** 1.5 + Math.sin(t * 5 + seed) * 2.2 * t, cy = y - s * (1 - 0.25 * t);
    const billow = 0.7 + 0.6 * valueNoise(s * 0.3, 4.5, seed + 1);                              // the blobs it is made of
    const r = Math.max(1.1, (1.2 + 1.5 * Math.min(1, t * 2.5)) * billow - (t > 0.45 ? (t - 0.45) * 3.5 : 0));
    for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++) for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++) {
      if (Math.hypot(xx + 0.5 - cx, yy + 0.5 - cy) <= r) S.put(xx, yy, 2);
    }
  }
  const nb = (/** @type {number} */ xx, /** @type {number} */ yy) => (S.get(xx - 1, yy) ? 1 : 0) + (S.get(xx + 1, yy) ? 1 : 0) + (S.get(xx, yy - 1) ? 1 : 0) + (S.get(xx, yy + 1) ? 1 : 0);
  const x0 = x - px(6), x1 = x + Math.ceil(drift * 1.5) + px(8), y0 = y - b3 - px(4), y1 = y + px(4);
  for (let pass = 0; pass < 2; pass++) for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if (S.get(xx, yy) && nb(xx, yy) < 2) S.put(xx, yy, 0);
  const lit = Math.abs(x - SUN_XY[0]) < px(260) ? 5 : 3;
  /** @type {number[][]} */ const tone = [];
  for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
    if (S.get(xx, yy) && !S.get(xx, yy - 1) && !S.get(xx - 1, yy - 1) && S.get(xx + 1, yy)) tone.push([xx, yy, lit]);   // tops lit by the sun
  }
  for (const [xx, yy, t] of tone) S.put(xx, yy, t);
  L.brush({ z, occ: 0, mat: { unlit: true } });
  S.flush(L, MISTZ.back);
  L.brush({ mat: null });
}

/** a windmill of the village behind: a whitewashed tapering tower, a rounded cap with a curb and a finial, four lattice
 * sails standing still (two with their canvas spread, two bare frames the sky shows through), the hub boss */
function farMill(/** @type {any} */ L, /** @type {number} */ z, /** @type {number} */ x, /** @type {number} */ base, /** @type {number} */ h) {
  const top = base - h, b0 = px(13), b1 = px(8);
  const body = shapePoly([x - b0, base, x - b1, top, x + b1, top, x + b0, base]);
  paintSurface(L, body, formRound({ of: 'cone', box: [x - b0, top, 2 * b0, h], light: [-1, -0.3] }), { ramp: PLASTER, body: 3, occ: 0, seed: 1201 }, { z: z - 0.004 });
  L.brush({ z: z - 0.014, occ: 0 });
  for (const [dy, w] of [[px(10), px(4)], [px(26), px(4)]]) { L.rect(x - px(2), top + dy, w, px(6), GLASS[0]); L.rect(x - px(2), top + dy, w, 2, TIMBER[1]); }
  const gy = top + Math.round(h * 0.62), gw = Math.round(b1 + (b0 - b1) * 0.62) + px(4);
  L.rect(x - gw, gy, 2 * gw, px(2), TIMBER[2]); L.rect(x - gw, gy + px(2), 2 * gw, 2, TIMBER[0]);   // the reefing stage
  for (const sx of [x - gw, x + gw - 2]) L.rect(sx, gy + px(2), 2, px(5), TIMBER[1]);                  // its brackets
  L.rect(x - px(3), base - px(12), px(6), px(12), TIMBER[1]); L.rect(x - px(3), base - px(12), px(6), 2, TIMBER[0]);
  // the cap: a rounded hood a step darker on the far side, its ridge lit, a tail pole down to the ground
  const capW = b1 + px(5), capH = px(11);
  const cap = shapeOp(shapeEllipse(x, top, capW, capH), shapeRect(x - capW - 1, top, 2 * capW + 2, capH + 1), 'sub');
  paintSurface(L, cap, formRound({ of: 'dome', box: [x - capW, top - capH, 2 * capW, capH], light: [-1, -0.5] }), { ramp: ROOF, body: 3, occ: 0, seed: 1202 }, { z: z - 0.012 });
  L.brush({ z: z - 0.016, occ: 0 });
  L.rect(x - capW, top - 1, 2 * capW, 2, TIMBER[1]);                                                     // the cap's curb
  L.rect(x - 1, top - capH - px(3), 2, px(3), IRON[1]);                                                   // the finial
  // the sails: a 2 px stock each, a lattice frame (rails and bars 1..2 px), canvas on two of them
  const hx = x - px(3), hy = top - px(3), len = px(32), sw = px(7);
  const hub = (/** @type {number} */ k) => (k / 4) * Math.PI * 2 + 0.42;
  L.brush({ z: z - 0.02, occ: 0 });
  for (let k = 0; k < 4; k++) {
    const a = hub(k), ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca, cloth = k % 2 === 0;
    /** @type {Map<string, number>} */ const cell = new Map();
    for (let t = 0; t <= len; t += 0.5) for (let q = -1; q <= sw; q += 0.5) {
      const X = Math.round(hx + ca * t + nx * q), Y = Math.round(hy + sa * t + ny * q), key = X + ',' + Y;
      if (q < 1) { cell.set(key, 3); continue; }                                                         // the stock
      if (t < px(8)) continue;
      const rail = q > sw - 1.5 || t > len - 1.5 || t < px(8) + 1.5 || ((t - px(8)) % px(5)) < 1.5;
      const v = rail ? 2 : cloth ? 1 : 0;
      if (v && (cell.get(key) ?? 0) < v) cell.set(key, v);
    }
    for (const [key, v] of cell) { const [X, Y] = key.split(',').map(Number); L.put(X, Y, v === 3 ? TIMBER[1] : v === 2 ? TIMBER[2] : PLASTER[4]); }
  }
  L.rect(hx - 2, hy - 2, 4, 4, IRON[1]); L.rect(hx - 2, hy - 2, 2, 2, IRON[2]);
}

/** @param {any} ctx  the village behind: copses and poplars in groups, houses of many shapes, a windmill, mist round their feet */
function paintVillage(ctx) {
  const L = ctx.layers.village, z = ZB.village, base = px(286);
  // the wood: overlapping crowns of very unequal size. A slow envelope `g` groups them: tall copses where it is high,
  // low hedgerow and open meadow (the mist and hills show through) where it is low; poplars stand in twos and threes
  const env = (/** @type {number} */ x) => valueNoise(x * 0.0042, 2.5, 35);
  for (let row = 0; row < 2; row++) {
    let x = -px(20) + row * px(23), i = 0;
    while (x < W + px(30)) {
      const g = env(x), sd = 300 + row * 97 + i;
      const poplar = hash2(i, 9, sd) < (valueNoise(x * 0.012, 4.5, 36) > 0.62 ? 0.55 : 0.08);
      const open = row === 1 ? valueNoise(x * 0.007, 1.5, 33) < 0.42 : g < 0.13;
      const r = poplar ? px(6) + Math.round(hash2(i, 7, sd) * px(2)) : Math.round((px(9) + hash2(i, 2, sd) * px(row ? 10 : 14)) * (0.7 + 0.7 * g));
      if (!open) {
        const ry = poplar ? px(22) + Math.round(hash2(i, 3, sd) * px(16) * (0.6 + g)) : Math.round(r * (0.75 + hash2(i, 4, sd) * 0.3));
        const y = base - px(row ? 10 : 16) - ry + Math.round(valueNoise(x * 0.01, row, 34) * px(8)) - Math.round(hash2(i, 5, sd) * px(row ? 8 : 12) * g) - Math.round(g * px(row ? 4 : 12));
        L.brush({ z: z + (row ? 0.004 : 0.016), occ: 0 });
        if (row) L.rect(x - 1, y + ry - 2, 3, base - y - ry + 2, TIMBER[1]);
        crownMass(L, { x, y, rx: r, ry, ramp: LEAF, body: row ? (g > 0.6 ? 2 : 3) : 2, clumps: poplar ? 2 : 3, gaps: 0.1, droop: poplar ? 0.05 : 0.2, flat: poplar ? 0 : 0.1, marks: 0.05, seed: sd });
      }
      x += Math.round(r * (poplar ? 1.3 : row ? 1.35 : 1.05)) + Math.round(hash2(i, 6, sd) * px(row ? 12 : 8)) + (open ? px(row ? 24 : 14) : 0);
      i++;
    }
  }
  // the mist behind the wood: the hills' foot is hidden in it, the gaps between the crowns fill with it
  mistBank(L, ZM.back, { top: px(244), depth: px(30), seed: 37, swell: px(10), cell: px(64), ramp: MISTZ.back });
  // the village: clusters and single houses, gaps of meadow between; px from OX (the camera reaches about OX - 345 ..
  // OX + 985; the rest of the page, OX - 551 .. OX + 1191, is painted too: scroll.layers full keeps it)
  const T = { dark: [SLATE, 3], slate: [SLATE, 4], pale: [ROOF, 5], mid: [ROOF, 3], rose: [ROSE, 4], roseD: [ROSE, 3] };
  /** @type {[number, number, number, 'plaster' | 'stone' | 'boards', 'slope' | 'pitched' | 'hip', number, string, number?, boolean?][]} */
  const HOUSES = [
    // x, w, h, wall, roof, roof h, tiles, chimney at, door
    // beyond the camera's reach (scroll.layers full: the editor and a wide view show the whole page)
    [-540, 52, 22, 'boards', 'hip', 24, 'slate', undefined, true], [-470, 26, 30, 'plaster', 'pitched', 20, 'rose', 0.3], [-420, 30, 18, 'stone', 'slope', 12, 'pale'],
    [-330, 34, 20, 'stone', 'slope', 14, 'mid', 0.7],
    [-262, 24, 36, 'plaster', 'pitched', 24, 'dark'], [-240, 20, 18, 'boards', 'slope', 10, 'pale'],
    [-150, 64, 20, 'boards', 'hip', 28, 'pale', undefined, true],
    [-40, 30, 28, 'plaster', 'pitched', 22, 'rose', 0.3], [-6, 22, 16, 'stone', 'slope', 10, 'dark'],
    [70, 42, 24, 'stone', 'hip', 18, 'slate', 0.25], [118, 18, 44, 'stone', 'pitched', 18, 'slate'],
    [186, 28, 34, 'plaster', 'pitched', 24, 'mid', 0.75], [216, 36, 20, 'stone', 'slope', 16, 'rose'],
    [350, 22, 26, 'boards', 'pitched', 18, 'pale'], [400, 70, 20, 'plaster', 'slope', 16, 'dark', 0.2, true],
    [520, 34, 24, 'plaster', 'hip', 18, 'roseD', 0.6],
    [640, 46, 36, 'plaster', 'pitched', 24, 'mid', 0.3], [688, 40, 18, 'boards', 'slope', 20, 'slate'],
    [790, 26, 22, 'stone', 'pitched', 18, 'rose', 0.6],
    [860, 60, 22, 'boards', 'hip', 26, 'pale', undefined, true], [940, 30, 30, 'plaster', 'pitched', 20, 'dark', 0.7],
    [1030, 40, 24, 'stone', 'hip', 18, 'roseD', 0.7], [1100, 20, 40, 'plaster', 'pitched', 18, 'mid'], [1150, 44, 18, 'boards', 'slope', 18, 'slate'],
  ];
  for (const [k, h] of HOUSES.entries()) {
    const [hx, w, hh, wall, roof, rh, tile, chim, door] = h, [tr, tb] = T[/** @type {keyof typeof T} */ (tile)];
    // more chimneys than before (a 4 px stack with a lit side), a lamp still lit in every third house, breakfast smoke
    // from three of them: each house shows a door, a chimney or a lit window at the distance, all 2 px or more
    const ch = chim ?? (w >= 24 && roof !== 'slope' && hash2(k, 1, 77) < 0.6 ? 0.28 + hash2(k, 2, 77) * 0.44 : undefined);
    farHouse(L, z, base, { x: OX + px(hx), w: px(w), h: px(hh), wall, roof, rh: px(rh), tile: tr, tb, chim: ch, door, lit: k % 3 === 1 ? 0 : undefined, smoke: [186, 640, 940].includes(hx), seed: 60 + k * 7 });
  }
  farMill(L, z, OX + px(300), base - px(2), px(62));
  // hay ricks in the field beside the long barn
  L.brush({ z: z - 0.006, occ: 0 });
  for (const [rx, rr] of [[-172, 7], [-188, 5]]) crownMass(L, { x: OX + px(rx), y: base - px(rr) - 2, rx: px(rr + 2), ry: px(rr), ramp: SOIL, body: 4, clumps: 2, gaps: 0, droop: 0.3, flat: 0.2, marks: 0.1, seed: 1300 + rx });
  // hedges along the field edges, in front of the houses' feet
  const P = new Plate(W, H);
  for (let hx = 0; hx < W; hx += px(4)) if (valueNoise(hx * 0.008, 1.5, 81) > 0.42) P.disc(hx, base - px(3) - Math.round(hash2(hx, 1, 82) * 3), px(5) + Math.round(hash2(hx, 2, 82) * 3), hash2(hx, 3, 82) < 0.3 ? 1 : 2);
  L.brush({ z: z - 0.014, occ: 0, mat: { unlit: true } });
  P.flush(L, [LEAF[2], LEAF[3]]);
  L.brush({ mat: null });
  // ground mist round the feet of the houses, trunks and hedges: lobes of uneven height, thick in places, open in others;
  // a few are tall on purpose, so some houses sink in it to the eaves while their neighbours stand clear
  mistLobes(L, ZM.ground, { foot: px(281), seed: 39, ramp: MISTZ.ground, tall: [-457, 91, 400, 537, 803, 1050].map((v) => OX + px(v)) });
  // the meadow the village stands in (behind everything already painted on this plane)
  const field = shapeEdge(shapeRect(0, base - px(18), W, H - base + px(18)), { kind: 'wobble', sides: 'top', amp: 3, cell: px(40), seed: 92 });
  paintSurface(L, field, formPlane({ origin: [0, base - px(18)], pitch: 75, horizon: px(200) }), { ramp: GRASS, body: 4, pattern: patternOf('clumps', { cell: px(8), gap: 0.1, seed: 92 }), detail: P_VIL.detail, occ: 0, seed: 92 }, { z: z + 0.024 });
}

// ---------------------------------------------------------------------------------------------------------------
// play-layer pieces

/** a straight timber member (post, rail, brace) from (x0, y0) to (x1, y1), `w` px thick */
function beam(/** @type {any} */ P, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ w, /** @type {number} */ z, seed = 1, ramp = TIMBER, body = 2) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2;
  const sh = (dx === 0 || dy === 0) ? shapeRect(Math.min(x0, x1) - (dx === 0 ? Math.floor(w / 2) : 0), Math.min(y0, y1) - (dy === 0 ? Math.floor(w / 2) : 0), dx === 0 ? w : Math.abs(dx), dy === 0 ? w : Math.abs(dy))
    : shapePoly([x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny]);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp, body, pattern: patternOf('streaks', { along: Math.abs(dx) > Math.abs(dy) ? 'u' : 'v', seed }), occ: 0, seed }, { z, ztest: false });
}

/** a stone block (chimney, pier) with courses */
function block(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, body = 4) {
  const sh = shapeRect(x, y, w, h);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp: STONE, body, pattern: patternOf('courses', { cell: [px(8), px(5)], jitter: 0.3, seed }), occ: 0, seed }, { z, ztest: false });
}

/** a window: a timber frame, dark panes with a cross of bars, a sill, optional open shutters */
function windowAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, o = /** @type {any} */ ({})) {
  P.brush({ z: z + 0.008, occ: 0 });
  P.rect(x, y, w, h, TIMBER[1]);
  const pane = shapeRect(x + 2, y + 2, w - 4, h - 4);
  paintSurface(P, pane, formFlat(), { ramp: GLASS, body: 1, occ: 0, light: { gloss: 0.3 }, seed: x }, { z: z + 0.01, ztest: false });
  P.brush({ z: z + 0.004 });
  P.rect(x + 2, y + 2, w - 4, 2, GLASS[2]);
  P.rect(x + (w >> 1) - 1, y + 2, 2, h - 4, TIMBER[2]); P.rect(x + 2, y + (h >> 1) - 1, w - 4, 2, TIMBER[2]);
  beam(P, x - 2, y + h + 1, x + w + 2, y + h + 1, 3, z - 0.006, x, o.sill ?? TIMBER, 3);
  if (o.shutters) for (const sx of [x - Math.round(w * 0.55) - 1, x + w + 1]) {
    const sw = Math.round(w * 0.55), sh = shapeRect(sx, y, sw, h);
    paintSurface(P, sh, formRidged(formBevel(sh, { width: 1, profile: 'round' }), { along: 'u', period: 3, profile: 'round' }), { ramp: o.shutters, body: 3, occ: 0, seed: sx }, { z: z - 0.004, ztest: false });
  }
}

/** a pointed (lancet) window in a pale stone surround, a mullion */
function lancet(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z) {
  const arch = (/** @type {number} */ ox, /** @type {number} */ oy, /** @type {number} */ ww, /** @type {number} */ hh) => {
    const pts = [ox, oy + hh, ox, oy + ww * 0.6];
    for (let k = 1; k < 8; k++) { const t = k / 8, a = t * Math.PI; pts.push(ox + ww / 2 - Math.cos(a) * ww / 2, oy + ww * 0.6 - Math.sin(a) * ww * 0.6 - (1 - Math.abs(t - 0.5) * 2) * ww * 0.25); }
    pts.push(ox + ww, oy + ww * 0.6, ox + ww, oy + hh);
    return shapePoly(pts);
  };
  const outer = arch(x - 3, y - 3, w + 6, h + 3);
  paintSurface(P, outer, formBevel(outer, { width: 1, profile: 'round' }), { ramp: STONE, body: 6, occ: 0, seed: x }, { z: z - 0.004, ztest: false });
  const pane = arch(x, y, w, h);
  paintSurface(P, pane, formFlat(), { ramp: GLASS, body: 1, occ: 0, light: { gloss: 0.3 }, seed: x }, { z: z - 0.006, ztest: false });
  P.brush({ z: z - 0.008, occ: 0 });
  P.rect(x + (w >> 1), y + 2, 1, h - 2, STONE[3]);
  for (let yy = y + px(9); yy < y + h - 2; yy += px(8)) P.rect(x + 1, yy, w - 2, 1, STONE[3]);
}

/** a door of standing boards in a timber (or stone) frame, its foot on `foot` */
function doorAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, o = /** @type {any} */ ({})) {
  const y = foot - h, fr = o.frame ?? TIMBER, half = w >> 1;
  if (o.arch) {
    const sur = shapeOp(shapeRect(x - 4, y + half, w + 8, h - half), shapeEllipse(x + w / 2 - 0.5, y + half, half + 4, half + 4), 'or');
    paintSurface(P, sur, formBevel(sur, { width: 2, profile: 'round' }), { ramp: fr, body: 6, pattern: patternOf('courses', { cell: [px(7), px(6)], seed: x }), occ: 0, seed: x }, { z: z - 0.004, ztest: false });
  } else {
    beam(P, x - 3, y - 3, x - 3, foot, 4, z - 0.004, x, fr, 2); beam(P, x + w + 2, y - 3, x + w + 2, foot, 4, z - 0.004, x + 1, fr, 2);
    beam(P, x - 5, y - 3, x + w + 5, y - 3, 5, z - 0.006, x + 2, fr, 3);
  }
  const leaf = o.arch ? shapeOp(shapeRect(x, y + half, w, h - half), shapeEllipse(x + w / 2 - 0.5, y + half, half, half), 'or') : shapeRect(x, y, w, h);
  paintSurface(P, leaf, formRidged(formFlat(), { along: 'v', period: px(6), profile: 'round' }), { ramp: TIMBER, body: 3, occ: 0, seed: x }, { z: z - 0.008, ztest: false });
  P.brush({ z: z - 0.01, occ: 0 });
  for (const by of [y + Math.round(h * 0.24), y + Math.round(h * 0.74)]) { P.rect(x + 1, by, w - 2, 2, IRON[1]); P.rect(x + 1, by, w - 2, 1, IRON[2]); }
  P.rect(x + w - 7, y + Math.round(h * 0.52), 3, 3, IRON[2]);
  if (o.step) beam(P, x - 6, foot + 1, x + w + 6, foot + 1, 3, z - 0.012, x + 3, STONE, 5);
}

/** a gable seen face on: plaster with exposed timber framing, the roof's two barge edges over it */
function gableTimber(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ gh, /** @type {number} */ z, seed = 1) {
  // the roof first (wider, farther): what shows of it is a band of shingles along both slopes
  const ov = px(8);
  P.brush({ z: z + 0.01, occ: 0 });
  buildRoof(P, { x: x - ov, y: y - gh - px(9), w: w + 2 * ov, h: gh + px(11), kind: 'pitched', ramp: ROOF, rows: 'shingle', seed, deep: false });
  // the gable triangle + the wall below it: plaster
  const wall = shapePoly([x, y + h, x, y, x + w / 2, y - gh + px(4), x + w, y, x + w, y + h]);
  paintSurface(P, wall, formFlat(), { ramp: PLASTER, body: 3, wear: { amount: 0.18, step: -1 }, occ: 0, seed }, { z, ztest: false });
  // framing: sill beam, corner posts, a tie beam at the eave, a mid rail, braces, and the gable's king post and struts
  const t = px(5);
  beam(P, x, y + h - 2, x + w, y + h - 2, t, z - 0.008, seed + 1);
  beam(P, x + 2, y - 2, x + 2, y + h, t, z - 0.008, seed + 2); beam(P, x + w - 3, y - 2, x + w - 3, y + h, t, z - 0.008, seed + 3);
  beam(P, x, y, x + w, y, t, z - 0.009, seed + 4);
  beam(P, x, y + Math.round(h * 0.42), x + px(30), y + Math.round(h * 0.42), t - 1, z - 0.007, seed + 8);
  beam(P, x + px(4), y + px(3), x + px(28), y + Math.round(h * 0.42) - 1, t - 1, z - 0.006, seed + 9);
  beam(P, Math.round(x + w / 2), y - px(12), Math.round(x + w / 2), y, t - 1, z - 0.007, seed + 5);
  beam(P, Math.round(x + w / 2) - px(22), y - 2, Math.round(x + w / 2) - 2, y - gh + px(22), t - 1, z - 0.006, seed + 6);
  beam(P, Math.round(x + w / 2) + px(22), y - 2, Math.round(x + w / 2) + 2, y - gh + px(22), t - 1, z - 0.006, seed + 7);
}

/** a bush of small leaf clumps standing on (x, foot) */
function bush(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ z, seed = 1, flowers = 0) {
  P.brush({ z, occ: 0 });
  crownMass(P, { x, y: foot - ry + 1, rx, ry, ramp: LEAF, body: 3, clumps: 3, gaps: 0.1, droop: 0.1, marks: 0.08, seed });
  if (flowers) {
    P.brush({ z: z - 0.006, occ: 0 });
    for (let i = 0; i < flowers; i++) {
      const a = hash2(i, 1, seed) * Math.PI, r = Math.sqrt(hash2(i, 2, seed)) * 0.85;
      const fx = Math.round(x + Math.cos(a) * rx * r), fy = Math.round(foot - ry + 1 - Math.sin(a) * ry * r * 0.9);
      if (P.has(fx, fy)) P.rect(fx, fy, 2, 2, FLOWER[Math.floor(hash2(i, 3, seed) * 3)]);
    }
  }
}

/** a picket fence from x0 to x1, its pickets on `foot` */
function fence(/** @type {any} */ P, /** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ z, seed = 1) {
  for (let x = x0, i = 0; x <= x1 - 3; x += px(7), i++) {
    const post = i % 4 === 0, hh = h - (post ? 0 : px(3)) - Math.round(hash2(i, 1, seed) * 2);
    beam(P, x, foot - hh, x, foot, post ? 4 : 3, z - (post ? 0.004 : 0), seed + i, TIMBER, post ? 2 : 3);
    if (!post) { P.brush({ z: z - 0.002, occ: 0 }); P.put(x - 1, foot - hh - 1, TIMBER[3]); P.put(x, foot - hh - 1, TIMBER[3]); }
  }
  for (const ry of [foot - Math.round(h * 0.72), foot - Math.round(h * 0.3)]) beam(P, x0 - 2, ry, x1 + 2, ry, 3, z + 0.004, seed + 50, TIMBER, 2);
}

/**
 * A broad tree: a flared trunk, limbs that fork toward a dome of separate leaf clumps (the gaps show the limbs),
 * the back clumps a step darker and farther, the front ones lighter and nearer.
 * @param {any} P @param {number} x @param {number} foot
 * @param {{ h: number, w: number, span: number, tall: number, n: number, z: number, seed: number, lean?: number, r?: number, gaps?: number }} o
 */
function bigTree(P, x, foot, o) {
  const seed = o.seed;
  P.brush({ z: o.z, occ: 0 });
  const tr = treeTrunk(P, { x, y: foot, h: o.h, w: o.w, ramp: TIMBER, top: Math.round(o.w * 0.62), lean: o.lean ?? 0, bend: Math.round(o.w * 0.15), flare: Math.round(o.w * 0.55), flareH: Math.round(o.w * 0.9), limbs: 0, seed });
  const [tx, ty] = tr.top;
  const rc = o.r ?? Math.round(o.span * 0.34), cx0 = tx, cy0 = ty - o.tall * 0.4, ax = o.span, ay = o.tall * 0.5;
  /** @type {number[][]} */ const cl = [];
  for (let i = 0; i < o.n; i++) {                     // clumps filling the crown's ellipse (a sunflower spiral, jittered)
    const t = Math.sqrt((i + 0.5) / o.n), a = i * 2.39996 + seed * 0.37 + (hash2(i, 1, seed) - 0.5) * 0.5;
    const ex = Math.cos(a) * t, ey = Math.sin(a) * t;
    const r = Math.round(rc * (0.78 + 0.4 * hash2(i, 3, seed)) * (1.12 - 0.3 * t));
    cl.push([cx0 + ex * ax * 0.8, cy0 + ey * ay * 0.72 + ex * ex * ay * 0.22, r, t]);   // the sides hang a little lower
  }
  // limbs: from the trunk's top, forking up and out, ending inside the lower clumps
  const w0 = Math.max(3, Math.round(o.w * 0.42));
  for (let k = 0; k < 4; k++) {
    const u = (k + 0.5) / 4 - 0.5, ex = cx0 + u * ax * (1.05 + 0.2 * hash2(k, 5, seed)), ey = cy0 + ay * (0.1 + 0.25 * Math.abs(u) + 0.15 * hash2(k, 6, seed));
    const mxp = tx + (ex - tx) * 0.45, myp = ty - (ty - ey) * 0.7;   // a bend: up first, then out
    for (const [[x0, y0, a0], [x1, y1, a1]] of [[[tx, ty + 2, w0], [mxp, myp, Math.max(2, w0 - 2)]], [[mxp, myp, Math.max(2, w0 - 2)], [ex, ey, 2]]]) {
      const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const limb = shapePoly([x0 + nx * a0 / 2, y0 + ny * a0 / 2, x1 + nx * a1 / 2, y1 + ny * a1 / 2, x1 - nx * a1 / 2, y1 - ny * a1 / 2, x0 - nx * a0 / 2, y0 - ny * a0 / 2]);
      paintSurface(P, limb, formBevel(limb, { width: 1, profile: 'round' }), { ramp: TIMBER, body: 2, pattern: patternOf('streaks', { seed }), occ: 0, seed }, { z: o.z + 0.004 });
    }
  }
  // clumps: the inner (deeper) ones first, a step darker and farther, the outer ones over them
  const order = cl.map((c, i) => i).sort((a, b) => cl[a][3] - cl[b][3]);
  for (const [k, i] of order.entries()) {
    const [cx, cy, r, t] = cl[i];
    P.brush({ z: o.z - 0.006 - k * 0.001, occ: 0 });
    crownMass(P, { x: Math.round(cx), y: Math.round(cy), rx: r, ry: Math.round(r * 0.8), ramp: LEAF, body: t < 0.5 ? 2 : 3, clumps: 3, gaps: o.gaps ?? 0.12, droop: 0.2, marks: 0.05, seed: seed + 10 + i });
  }
  return tr;
}

/** individual stones of a cobbled ground: courses that grow toward the viewer, lit tops, dark joints */
function cobbles(/** @type {any} */ P, /** @type {any} */ mask, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ density, /** @type {number} */ z, seed = 1) {
  P.brush({ z, occ: 0, nx: 0, ny: -0.6 });
  let y = y0, row = 0;
  while (y < y1) {
    const t = (y - y0) / Math.max(1, y1 - y0), rh = 4 + Math.round(t * 2);
    let x = -Math.round(hash2(row, 1, seed) * 10);
    while (x < W) {
      const sw = Math.round((5 + t * 3) + hash2(x, row, seed) * (4 + t * 3));
      const g = valueNoise(x * 0.012, row * 0.09, seed + 3);
      if (g < density && hash2(x, row + 7, seed) < 0.9) {
        const tone = 3 + (hash2(x, row + 3, seed) < 0.25 ? 1 : hash2(x, row + 4, seed) < 0.2 ? -1 : 0);
        for (let j = 0; j < rh - 1; j++) for (let i = 0; i < sw - 1; i++) {
          if ((i === 0 || i === sw - 2) && (j === 0 || j === rh - 2)) continue;       // round the corners
          const X = x + i, Y = y + j, mi = (Y - mask.y) * mask.w + (X - mask.x);
          if (X < mask.x || Y < mask.y || X >= mask.x + mask.w || Y >= mask.y + mask.h || !mask.m[mi]) continue;
          P.put(X, Y, COBBLE[j === 0 ? tone + 2 : j === rh - 2 ? tone - 1 : tone]);
        }
      }
      x += sw;
    }
    y += rh; row++;
  }
  P.brush({ nx: 0, ny: 0 });
}

/** @param {any} ctx */
function paintPlay(ctx) {
  const P = ctx.layers.surface;
  // ---- ground: the back verge (grass seen from above), the dirt road with cobbles, the front verge
  const plane = formPlane({ origin: [0, GTOP], pitch: 72, horizon: px(200) });
  const verge = shapeEdge(shapeRect(0, GTOP - 2, W, ROAD_T - GTOP + 4), { kind: 'scallop', sides: 'top', amp: 2, cell: px(9), seed: 101 });
  paintSurface(P, verge, plane, { ramp: GRASS, body: 4, pattern: patternOf('clumps', { cell: px(7), gap: 0.1, seed: 101 }), occ: 0, seed: 101 }, { z: ZP.verge });
  const road = shapeEdge(shapeEdge(shapeRect(0, ROAD_T - 2, W, ROAD_B - ROAD_T + 4), { kind: 'wobble', sides: 'top', amp: 2, cell: px(14), seed: 102 }), { kind: 'wobble', sides: 'bottom', amp: 2, cell: px(14), seed: 103 });
  paintSurface(P, road, plane, { ramp: SOIL, body: 3, pattern: patternOf('marks', { amount: 0.25, seed: 104 }), occ: 0, seed: 104 }, { z: ZP.road, ztest: false });
  cobbles(P, road, ROAD_T, ROAD_B + 2, 0.55, ZP.road - 0.004, 105);
  // the square: paved from the road back to the verge, its back edge ragged
  const sq = shapeEdge(shapePoly([mx(690), ROAD_T + 4, mx(716), GTOP + px(9), mx(950), GTOP + px(9), mx(978), ROAD_T + 4]), { kind: 'chip', amp: 2, cell: px(5), share: 0.6, seed: 108 });
  paintSurface(P, sq, plane, { ramp: SOIL, body: 2, occ: 0, seed: 108 }, { z: ZP.road - 0.002, ztest: false });
  cobbles(P, sq, GTOP + px(9), ROAD_T + 6, 1.1, ZP.road - 0.006, 109);
  const front = shapeEdge(shapeRect(0, ROAD_B - 1, W, H - ROAD_B + 1), { kind: 'scallop', sides: 'top', amp: 2, cell: px(7), seed: 110 });
  paintSurface(P, front, plane, { ramp: GRASS, body: 4, pattern: patternOf('clumps', { cell: px(6), gap: 0.1, seed: 110 }), occ: 0, seed: 110 }, { z: ZP.front, ztest: false });
  // tufts along the verges' edges
  P.brush({ z: ZP.front - 0.004, occ: 0 });
  for (let x = 0; x < W; x += px(6)) {
    if (hash2(x, 1, 111) < 0.45) bladeFan(P, x + Math.round(hash2(x, 2, 111) * px(5)), ROAD_B + 2, { n: 4, len: [px(4), px(8)], width: px(2), spread: 1.4, droop: 0.2, ramp: GRASS, body: 4, lightX: -1, seed: x });
  }
  P.brush({ z: ZP.verge - 0.004, occ: 0 });
  for (let x = 0; x < W; x += px(7)) {
    if (hash2(x, 3, 112) < 0.4) bladeFan(P, x + Math.round(hash2(x, 4, 112) * px(5)), ROAD_T + 1, { n: 3, len: [px(3), px(6)], width: px(2), spread: 1.4, droop: 0.2, ramp: GRASS, body: 4, lightX: -1, seed: x + 7 });
  }

  // ---- the left end: a stand of trees, a hedge and a fence end closing the map
  bigTree(P, mx(-36), BASE - px(6), { h: px(80), w: px(20), span: px(76), tall: px(140), n: 14, z: ZP.back - 0.006, seed: 201, lean: px(6) });
  bigTree(P, mx(30), BASE - px(2), { h: px(70), w: px(13), span: px(48), tall: px(118), n: 10, z: ZP.back - 0.002, seed: 205, lean: -px(5) });
  bigTree(P, mx(66), BASE + px(3), { h: px(60), w: px(11), span: px(36), tall: px(96), n: 8, z: ZP.oak, seed: 202, lean: -px(3) });
  for (let k = 0; k < 7; k++) bush(P, mx(-6 + k * 13), BASE + px(5), px(16) + Math.round(hash2(k, 1, 206) * px(8)), px(18) + Math.round(hash2(k, 2, 206) * px(14)), ZP.bush - k * 0.001, 207 + k, k % 3 ? 0 : 3);
  for (let k = 0; k < 3; k++) beam(P, mx(74 + k * 9), BASE - px(22), mx(74 + k * 9), BASE + px(3), 4, ZP.fence, 220 + k, TIMBER, 2);
  for (const ry of [BASE - px(16), BASE - px(6)]) beam(P, mx(70), ry, mx(96), ry, 3, ZP.fence + 0.004, 224, TIMBER, 2);

  // ---- the hero's cottage (spawn at its door): a timber-framed plaster gable and a stone wing with the chimney
  const cA = mx(104), cW = px(118), wallH = px(92), cY = BASE - wallH;
  gableTimber(P, cA, cY, cW, wallH, px(56), ZP.wall, 301);
  doorAt(P, cA + px(46), BASE, px(30), px(72), ZP.wall, { step: true });
  windowAt(P, cA + px(92), cY + px(30), px(14), px(20), ZP.wall, { shutters: TIMBER });
  windowAt(P, cA + Math.round(cW / 2) - px(7), cY - px(34), px(14), px(14), ZP.wall);
  const sX = cA + cW, sW = px(74), sH = px(78);
  P.brush({ z: ZP.wall + 0.012, occ: 0 });
  buildWall(P, sX, BASE - sH, sW, sH, { ramp: STONE, body: 4, courses: 'block', pitch: px(7), shadow: 1, eave: 2, plinth: px(5), seed: 302, openings: [] });
  windowAt(P, sX + px(28), BASE - sH + px(24), px(16), px(20), ZP.wall + 0.012, { shutters: TIMBER });
  P.brush({ z: ZP.roof + 0.012, occ: 0 });
  buildRoof(P, { x: sX - px(4), y: BASE - sH - px(40), w: sW + px(10), h: px(42), kind: 'slope', top: [px(2), px(16)], ramp: ROOF, rows: 'shingle', seed: 303 });
  const chX = sX + px(38);
  block(P, chX, BASE - sH - px(64), px(13), px(40), ZP.roof + 0.006, 304);
  block(P, chX - px(2), BASE - sH - px(66), px(17), px(4), ZP.roof + 0.002, 305, 6);
  bush(P, cA - px(4), BASE + px(2), px(12), px(10), ZP.bush, 306, 5);
  bush(P, sX + sW - px(2), BASE + px(3), px(16), px(12), ZP.bush, 307, 6);

  // ---- the garden: a picket fence in front of a vegetable plot
  P.brush({ z: ZP.fence + 0.012, occ: 0 });
  for (let r = 0; r < 3; r++) for (let x = mx(304) + r * px(5); x < mx(398); x += px(12)) {
    const y = BASE - px(4) - r * px(6);
    crownMass(P, { x, y, rx: px(5), ry: px(4), ramp: GRASS, body: 4 - (r % 2), clumps: 2, gaps: 0, droop: 0, marks: 0.05, seed: x + r });
  }
  fence(P, mx(296), mx(404), BASE + px(3), px(26), ZP.fence, 401);

  // ---- the oak and the well
  const oakX = mx(492);
  bigTree(P, oakX, BASE - px(3), { h: px(78), w: px(30), span: px(128), tall: px(140), n: 19, r: px(38), gaps: 0.24, z: ZP.oak, seed: 501, lean: px(4) });
  P.brush({ z: ZP.oak - 0.002, occ: 0 });                 // roots running into the grass
  for (const [dx, len] of [[-1, 18], [-1, 10], [1, 14], [1, 22]]) {
    const rx = oakX + dx * px(10), r = shapePoly([rx, BASE - px(10), rx + dx * px(len), BASE - 1, rx + dx * px(len) - dx * px(3), BASE + 1, rx - dx * px(4), BASE - px(2)]);
    paintSurface(P, r, formBevel(r, { width: 1, profile: 'round' }), { ramp: TIMBER, body: 2, occ: 0, seed: len }, { z: ZP.oak - 0.002 });
  }
  const wX = mx(624), wW = px(56), wH = px(30);
  P.brush({ z: ZP.well, occ: 0 });
  const wall = shapeRect(wX, BASE - wH, wW, wH);
  paintSurface(P, wall, formRound({ of: 'cylinder', box: [wX, BASE - wH, wW, wH], light: [-1, -0.4] }), { ramp: STONE, body: 4, pattern: patternOf('courses', { cell: [px(11), px(6)], jitter: 0.3, seed: 503 }), occ: 0, seed: 503 }, { z: ZP.well });
  beam(P, wX - 1, BASE - wH, wX + wW + 1, BASE - wH, px(4), ZP.well - 0.008, 504, STONE, 6);
  beam(P, wX + px(6), BASE - wH - px(54), wX + px(6), BASE - wH, px(5), ZP.well - 0.006, 505);
  beam(P, wX + wW - px(7), BASE - wH - px(54), wX + wW - px(7), BASE - wH, px(5), ZP.well - 0.006, 506);
  beam(P, wX + px(4), BASE - wH - px(36), wX + wW - px(3), BASE - wH - px(36), px(3), ZP.well - 0.01, 507, TIMBER, 3);
  P.brush({ z: ZP.well - 0.014, occ: 0 });
  P.rect(wX + (wW >> 1), BASE - wH - px(34), 1, px(18), TIMBER[1]);
  P.rect(wX + (wW >> 1) - px(4), BASE - wH - px(17), px(9), px(8), IRON[1]); P.rect(wX + (wW >> 1) - px(4), BASE - wH - px(17), px(9), 2, IRON[2]);
  beam(P, wX + wW + px(1), BASE - wH - px(36), wX + wW + px(8), BASE - wH - px(30), px(2), ZP.well - 0.012, 508, IRON, 1);
  P.brush({ z: ZP.well - 0.016, occ: 0 });
  buildRoof(P, { x: wX - px(12), y: BASE - wH - px(78), w: wW + px(24), h: px(26), kind: 'pitched', ramp: ROOF, rows: 'shingle', seed: 509 });
  bush(P, mx(574), BASE + px(3), px(14), px(9), ZP.bush, 510, 5);

  // ---- the square: open paving; a stone trough of flowers and a bench at its back edge
  block(P, mx(760), GTOP + px(1), px(48), px(9), ZP.back, 601, 4);
  bush(P, mx(784), GTOP + px(2), px(24), px(8), ZP.back - 0.006, 602, 12);
  beam(P, mx(862), GTOP + px(4), mx(904), GTOP + px(4), px(3), ZP.back, 603, TIMBER, 3);
  beam(P, mx(866), GTOP + px(4), mx(866), GTOP + px(13), px(3), ZP.back, 604, TIMBER, 2); beam(P, mx(900), GTOP + px(4), mx(900), GTOP + px(13), px(3), ZP.back, 605, TIMBER, 2);
  beam(P, mx(862), GTOP - px(5), mx(904), GTOP - px(5), px(3), ZP.back, 606, TIMBER, 3);
  beam(P, mx(866), GTOP - px(5), mx(866), GTOP + px(4), px(2), ZP.back, 607, TIMBER, 2); beam(P, mx(900), GTOP - px(5), mx(900), GTOP + px(4), px(2), ZP.back, 608, TIMBER, 2);

  P.brush({ z: ZP.verge - 0.006, occ: 0 });
  for (let k = 0; k < 40; k++) {
    const fx = mx(706) + Math.round(hash2(k, 1, 609) * px(250)), fy = GTOP + px(2) + Math.round(hash2(k, 2, 609) * px(7));
    if (fx > mx(752) && fx < mx(816) || fx > mx(856) && fx < mx(910)) continue;
    P.rect(fx, fy, 2, 2, FLOWER[Math.floor(hash2(k, 3, 609) * 4)]); P.put(fx, fy + 2, GRASS[2]);
  }

  // ---- the neighbour's house: stone ground floor, a timbered plaster upper floor, a low hipped roof (kept low: the
  // church tower beside it is the one tall thing in the camera)
  const nX = mx(984), nW = px(160), nY = BASE - px(104);
  P.brush({ z: ZP.wall, occ: 0 });
  buildWall(P, nX, BASE - px(52), nW, px(52), { ramp: STONE, body: 4, courses: 'block', pitch: px(7), shadow: 1, plinth: px(5), seed: 701, openings: [] });
  const up = shapeRect(nX - px(3), nY, nW + px(6), px(52));
  paintSurface(P, up, formFlat(), { ramp: PLASTER, body: 3, wear: { amount: 0.18, step: -1 }, occ: 0, seed: 702 }, { z: ZP.wall - 0.004, ztest: false });
  for (let k = 0; k <= 4; k++) beam(P, nX - px(2) + Math.round(k * (nW + px(3)) / 4), nY, nX - px(2) + Math.round(k * (nW + px(3)) / 4), nY + px(52), px(4), ZP.wall - 0.01, 703 + k);
  for (const k of [1, 2]) beam(P, nX - px(2) + Math.round(k * (nW + px(3)) / 4) + px(4), nY + px(48), nX - px(2) + Math.round((k + 1) * (nW + px(3)) / 4) - px(4), nY + px(6), px(3), ZP.wall - 0.008, 720 + k);
  beam(P, nX - px(4), nY + px(51), nX + nW + px(4), nY + px(51), px(5), ZP.wall - 0.012, 708);
  beam(P, nX - px(4), nY + 1, nX + nW + px(4), nY + 1, px(4), ZP.wall - 0.012, 709);
  windowAt(P, nX + px(14), nY + px(16), px(16), px(20), ZP.wall - 0.004, { shutters: TIMBER });
  windowAt(P, nX + px(130), nY + px(16), px(16), px(20), ZP.wall - 0.004, { shutters: TIMBER });
  windowAt(P, nX + px(112), BASE - px(40), px(18), px(20), ZP.wall, {});
  windowAt(P, nX + px(20), BASE - px(40), px(14), px(18), ZP.wall, {});
  doorAt(P, nX + px(60), BASE, px(30), px(70), ZP.wall, { step: true });
  P.brush({ z: ZP.roof, occ: 0 });
  buildRoof(P, { x: nX - px(12), y: nY - px(34), w: nW + px(24), h: px(36), kind: 'hip', ramp: ROOF, rows: 'shingle', seed: 710 });
  block(P, nX + px(32), nY - px(46), px(12), px(22), ZP.roof - 0.004, 711);
  block(P, nX + px(30), nY - px(48), px(16), px(4), ZP.roof - 0.008, 712, 6);
  bush(P, nX - px(14), BASE + px(3), px(16), px(13), ZP.bush, 713, 6);
  bush(P, nX + nW + px(12), BASE + px(3), px(20), px(15), ZP.bush, 714, 4);

  // ---- the church: a tall slender bell tower (stepped buttress, a narrow belfry, a clock, a tall lancet, corner
  // pinnacles, a needle spire running out into a thin iron finial), a basilica nave (buttresses, lancets, clerestory),
  // a steep narrow porch gable. The whole landmark stays inside the 480x270 follow camera (top edge at y ~90): the
  // finial ends at y 93. It reads tall by being the one vertical in the camera: the tower a value darker than the
  // nave and the sky behind it, the spire darker still, everything round it (nave, porch, the neighbour's eaves) low.
  const tX = mx(1210), tW = px(42), tTop = px(146), tS = px(6), tC = tX + ((tW + tS) >> 1);
  P.brush({ z: ZP.wall + 0.004, occ: 0 });
  buildWall(P, tX, tTop, tW, BASE - tTop, { ramp: STONE, body: 2, courses: 'block', pitch: px(8), side: tS, sideOn: 'right', shadow: 1, plinth: px(6), seed: 801, openings: [] });
  // a stepped buttress up the tower's lit corner
  for (const [y0, w0] of [[BASE - px(64), px(7)], [BASE - px(120), px(5)]]) {
    block(P, tX - w0, y0, w0, BASE - y0, ZP.wall - 0.004, 816 + w0, 4);
    beam(P, tX - w0 - 1, y0, tX, y0, px(3), ZP.wall - 0.006, 818 + w0, STONE, 6);
  }
  // the belfry: a narrow round-arched opening, dark inside, a small bell hanging in it
  const bw = px(14), bh = px(30), bx = tX + ((tW - bw) >> 1), by = tTop + px(10), bc = bx + (bw >> 1);
  const bel = shapeOp(shapeRect(bx, by + (bw >> 1), bw, bh - (bw >> 1)), shapeEllipse(bx + bw / 2 - 0.5, by + (bw >> 1), bw / 2, bw / 2), 'or');
  paintSurface(P, bel, formFlat(), { ramp: STONE, body: 0, occ: 0, seed: 802 }, { z: ZP.wall - 0.002, ztest: false });
  P.brush({ z: ZP.wall - 0.006, occ: 0 });
  P.rect(bc - 1, by + 2, 2, px(6), IRON[1]);
  const bell = shapePoly([bc - px(3), by + px(8), bc + px(3), by + px(8), bc + px(4), by + px(17), bc + px(6), by + px(20), bc - px(6), by + px(20), bc - px(4), by + px(17)]);
  paintSurface(P, bell, formRound({ of: 'cylinder', box: [bc - px(6), by + px(8), px(12), px(12)], light: [-1, -0.3] }), { ramp: BRONZE, body: 1, occ: 0, light: { gloss: 0.4 }, seed: 803 }, { z: ZP.wall - 0.008, ztest: false });
  beam(P, bx - px(3), by + bh + 1, bx + bw + px(3), by + bh + 1, px(4), ZP.wall - 0.006, 804, STONE, 6);
  beam(P, tX - px(3), tTop + px(46), tX + tW + tS + px(3), tTop + px(46), px(4), ZP.wall - 0.006, 805, STONE, 6);
  // the clock: a pale dial in a stone ring, the hands at seven (2 px wide: single px marks drop out at 1x)
  const ckX = tX + (tW >> 1), ckY = tTop + px(60), ckR = px(7);
  const ring = shapeEllipse(ckX, ckY, ckR + 2, ckR + 2), dial = shapeEllipse(ckX, ckY, ckR - 1, ckR - 1);
  paintSurface(P, ring, formBevel(ring, { width: 1, profile: 'round' }), { ramp: STONE, body: 6, occ: 0, seed: 820 }, { z: ZP.wall - 0.006, ztest: false });
  paintSurface(P, dial, formFlat(), { ramp: PLASTER, body: 4, occ: 0, seed: 821 }, { z: ZP.wall - 0.008, ztest: false });
  /** @type {number[][]} */ const ink = [];
  for (let k = 0; k < px(5); k++) ink.push([ckX, ckY - k]);
  for (let k = 1; k < px(4); k++) { const hx = ckX - (k > 2 ? 2 : 1); ink.push([hx, ckY + k], [hx + 1, ckY + k]); }
  P.brush({ z: ZP.wall - 0.01, occ: 0, ztest: false });
  for (const [ix, iy] of ink) P.put(ix, iy, IRON[0]);
  P.brush({ ztest: true });
  // a tall narrow lancet under the clock, then a second string course
  lancet(P, tX + (tW >> 1) - px(4), tTop + px(80), px(8), px(34), ZP.wall);
  beam(P, tX - px(3), BASE - px(32), tX + tW + tS + px(3), BASE - px(32), px(3), ZP.wall - 0.006, 830, STONE, 6);
  // the parapet, four tall corner pinnacles, the needle spire between them, the finial
  beam(P, tX - px(4), tTop, tX + tW + tS + px(4), tTop, px(6), ZP.wall - 0.006, 806, STONE, 6);
  block(P, tX - px(2), tTop - px(8), tW + tS + px(4), px(6), ZP.wall - 0.004, 822, 3);
  P.brush({ z: ZP.roof - 0.002, occ: 0 });
  // the needle spire: a slender slate cone from the parapet to y 100, shingled by courses
  const spB = tTop - px(4), spT = px(100), spW = px(7);
  const spire = shapePoly([tC - spW, spB, tC - 1, spT, tC + 1, spT, tC + spW, spB]);
  paintSurface(P, spire, formRound({ of: 'cone', box: [tC - spW, spT, 2 * spW, spB - spT], light: [-1, -0.3] }), { ramp: SLATE, body: 2, pattern: patternOf('courses', { cell: [px(5), px(4)], jitter: 0.2, seed: 807 }), occ: 0, seed: 807 }, { z: ZP.roof - 0.002 });
  for (const pxL of [tX - px(4), tX + tW + tS - px(2)]) {
    block(P, pxL, tTop - px(18), px(6), px(12), ZP.wall - 0.008, 824 + pxL, 4);
    P.brush({ z: ZP.roof - 0.01, occ: 0 });
    buildRoof(P, { x: pxL - 1, y: tTop - px(30), w: px(8), h: px(13), kind: 'pitched', ramp: SLATE, body: 2, rows: 'none', seed: 826 + pxL });
  }
  // the finial: an iron rod out of the spire's tip, a knop, a cross; its tip at y 93
  P.brush({ z: ZP.roof - 0.03, occ: 0 });
  P.rect(tC - 1, px(93), 2, px(11), IRON[1]); P.rect(tC - px(3), px(96), px(6), 2, IRON[1]); P.rect(tC - 2, px(101), 4, 2, IRON[2]);
  // the nave as a basilica: a low aisle wall with tall lancets between stepped buttresses, a lean-to aisle roof, and
  // over it a set-back clerestory with a row of small lancets under a steep main roof: a tall narrow section
  const nvX = tX + tW + tS, nvW = px(204), nvH = px(64), clB = BASE - nvH - px(12), clH = px(24), clT = clB - clH;
  P.brush({ z: ZP.wall + 0.03, occ: 0 });
  buildWall(P, nvX, clT, nvW, clH + px(4), { ramp: STONE, body: 3, courses: 'block', pitch: px(8), shadow: 1, eave: 2, seed: 831, openings: [] });
  for (let k = 0; k < 6; k++) lancet(P, nvX + px(92) + k * px(19), clT + px(5), px(6), px(14), ZP.wall + 0.03);
  // the main roof kept quiet so the eye goes on to the tower: few odd slates, a lit ridge with a dark line under it,
  // and two courses of paler slate laid across it (banded slating) that break the mass into thirds
  const rfX = nvX - px(2), rfY = clT - px(30), rfW = nvW + px(8), rfH = px(32), rfP = px(4), rfTab = Math.round(rfP * 1.5 + 1);
  P.brush({ z: ZP.roof + 0.03, occ: 0 });
  buildRoof(P, { x: rfX, y: rfY, w: rfW, h: rfH, kind: 'slope', top: [px(1), px(6)], ramp: SLATE, body: 3, rows: 'shingle', pitch: rfP, vary: 0.14, worn: 0.015, seed: 809 });
  P.brush({ z: ZP.roof + 0.03 - 0.016, occ: 0, ztest: false, nx: 0, ny: -0.6 });
  for (const c of [2, 5]) for (let r = 1; r < rfP; r++) {                     // course c from the eave, above its butt row
    const j = rfH - 1 - (c * rfP + r), t = j / (rfH - 1), y = rfY + j;
    const xl = Math.max(nvX + 1, Math.round(rfX + px(1) * (1 - t))), xr = Math.round(rfX + rfW - px(6) * (1 - t));
    for (let X = xl; X < xr; X++) {
      const q = X - rfX + ((c & 1) ? rfTab >> 1 : 0) + ((hash2(c, 5, 809) * 2) | 0), ti = Math.floor(q / rfTab);
      P.put(X, y, SLATE[q - ti * rfTab === 0 && hash2(ti, c, 814) < 0.75 ? 3 : 4]);       // the tab joints as in buildRoof
    }
  }
  P.brush({ nx: 0, ny: -0.85 });
  P.rect(nvX + 1, rfY - 2, rfX + rfW - px(6) - nvX - 1, 3, SLATE[5]);                           // the ridge
  P.brush({ nx: 0, ny: 0.4 });
  P.rect(nvX + 1, rfY + 1, rfX + rfW - px(6) - nvX - 1, 2, SLATE[1]);                           // its shadow line
  P.brush({ ztest: true, nx: 0, ny: 0 });
  P.brush({ z: ZP.wall + 0.02, occ: 0 });
  buildWall(P, nvX, BASE - nvH, nvW, nvH, { ramp: STONE, body: 4, courses: 'block', pitch: px(8), shadow: 1, eave: 2, plinth: px(6), seed: 808, openings: [] });
  for (const lx of [118, 164]) lancet(P, nvX + px(lx), BASE - nvH + px(10), px(10), px(38), ZP.wall + 0.02);
  for (const bxN of [102, 146, 192]) {
    block(P, nvX + px(bxN), BASE - nvH + px(12), px(6), nvH - px(12), ZP.wall + 0.012, 840 + bxN, 5);
    block(P, nvX + px(bxN) - 1, BASE - px(28), px(6) + 2, px(28), ZP.wall + 0.008, 850 + bxN, 5);
    beam(P, nvX + px(bxN) - 1, BASE - nvH + px(12), nvX + px(bxN) + px(6), BASE - nvH + px(12), px(2), ZP.wall + 0.006, 860 + bxN, STONE, 6);
  }
  P.brush({ z: ZP.roof + 0.02, occ: 0 });
  buildRoof(P, { x: nvX - px(4), y: clB - px(2), w: nvW + px(12), h: BASE - nvH - clB + px(4), kind: 'slope', top: [0, px(4)], ramp: SLATE, rows: 'shingle', seed: 832 });
  // the porch: a steep narrow gable that rises over the nave's eave
  const poX = nvX + px(18), poW = px(68), poH = px(72);
  P.brush({ z: ZP.wall - 0.008, occ: 0 });
  buildWall(P, poX, BASE - poH, poW, poH, { ramp: STONE, body: 5, courses: 'block', pitch: px(8), shadow: 1, plinth: px(6), seed: 810, openings: [] });
  doorAt(P, poX + px(18), BASE, px(32), px(60), ZP.wall - 0.008, { arch: true, step: true, frame: STONE });
  P.brush({ z: ZP.roof - 0.012, occ: 0 });
  buildRoof(P, { x: poX - px(6), y: BASE - poH - px(44), w: poW + px(12), h: px(46), kind: 'pitched', ramp: SLATE, rows: 'shingle', seed: 811 });
  P.brush({ z: ZP.roof - 0.03, occ: 0 });
  P.rect(poX + (poW >> 1) - 1, BASE - poH - px(52), 2, px(9), IRON[1]); P.rect(poX + (poW >> 1) - px(3), BASE - poH - px(49), px(6), 2, IRON[1]);
  bush(P, nvX + nvW - px(14), BASE + px(3), px(20), px(14), ZP.bush, 812, 3);
  bush(P, tX - px(6), BASE + px(3), px(14), px(10), ZP.bush, 813);
  // a low churchyard wall to the right
  block(P, nvX + nvW + px(10), BASE - px(16), mx(1532) - (nvX + nvW + px(10)), px(16), ZP.fence, 814, 4);
  block(P, nvX + nvW + px(8), BASE - px(19), mx(1534) - (nvX + nvW + px(8)), px(4), ZP.fence - 0.004, 815, 6);

  // ---- the right end: the road goes on (exit to map 2); a fingerpost pointing on, a lone tree, open meadow
  beam(P, mx(1590), BASE - px(58), mx(1590), BASE + px(2), px(5), ZP.fence, 901);
  const arm = shapePoly([mx(1584), BASE - px(55), mx(1612), BASE - px(55), mx(1618), BASE - px(51), mx(1612), BASE - px(47), mx(1584), BASE - px(47)]);
  paintSurface(P, arm, formBevel(arm, { width: 1, profile: 'round' }), { ramp: TIMBER, body: 3, pattern: patternOf('streaks', { along: 'u', seed: 902 }), occ: 0, seed: 902 }, { z: ZP.fence - 0.006, ztest: false });
  bigTree(P, mx(1676), BASE - px(2), { h: px(64), w: px(13), span: px(46), tall: px(104), n: 9, z: ZP.back, seed: 903 });
  bush(P, mx(1550), BASE + px(3), px(18), px(11), ZP.bush, 904, 5);
  bakeOcclusion(P, { reach: px(4), contact: 0.8, crevice: 0.5 });
}

/** @param {any} ctx  the foreground: a thin strip of grass blades and wildflowers along the bottom edge (unlit tones) */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });
  // an unbroken low fringe (2..5 px) so the strip never ends inside the camera's travel (gate scroll-cover)
  for (let x = 0; x < W; x++) { const h = 2 + Math.round(valueNoise(x * 0.15, 0.5, 1000) * 3); N.rect(x, H - h, 1, h, (x >> 1) % 3 ? GRASS[3] : GRASS[2]); }
  let x = -px(6);
  while (x < W + px(6)) {
    const g = valueNoise(x * 0.015, 0.5, 1001), tall = g > 0.6;
    if (g > 0.28) {
      bladeFan(N, x, H + 1, { n: tall ? 6 : 4, len: tall ? [px(10), px(20)] : [px(5), px(9)], width: px(3), spread: 1.3, droop: 0.2, ramp: GRASS, body: 3, lightX: -1, seed: x });
      if (tall && hash2(x, 3, 1003) > 0.45) {
        const fx = x + Math.round((hash2(x, 4, 1003) - 0.5) * px(8)), fy = H - px(12) - Math.round(hash2(x, 5, 1003) * px(9));
        N.rect(fx, fy + 2, 1, H - fy, GRASS[2]);
        const c = FLOWER[Math.floor(hash2(x, 6, 1003) * FLOWER.length)];
        N.rect(fx - 1, fy, 3, 2, c); N.put(fx, fy - 1, c);
      }
    }
    x += px(3) + Math.round(hash2(x, 7, 1004) * px(6));
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 5,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      const baked = bakeScene({ seed: 5, view: [W, H], size: [W, H], layers: STACK.layers, stages: [
        { name: 'sky', layer: 'sky', paint: paintSky }, { name: 'far', layer: 'far', paint: paintFar }, { name: 'hills', layer: 'hills', paint: paintHills },
        { name: 'village', layer: 'village', paint: paintVillage }, { name: 'play', layer: 'surface', paint: paintPlay }, { name: 'fore', layer: 'fore', paint: paintFore },
      ] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('village'); app.setLayers(baked);
    },
    update() {}, time() {}, render() {},
    inspect: () => ({ palette: BUDGET.count, still: true }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) PXH.palette = () => buildPalette({ ramps: RAMPS });
app.start();
