// @ts-check
// RPG village, map 2: the market street on a hot late afternoon (static wide background, 05 §13.4 / §13.5; scene
// lights §13.6). Tall narrow timber-framed houses packed together with jettied upper floors, striped canopies over
// stalls of crates, pots, barrels, sacks and cloth, strings of unlit lanterns, the smithy's open forge and its smoke,
// the inn with lit windows and a hanging sign, a wide alley with a hazy warm vista of the town and the low sun. Same
// frame and layer stack as village_square (map 1): scroll x 1000, six layers at the same parallax, the road band
// y 306-340. Nothing moves. Everything on the play layer is placed in MAP px: map x 0 = the left end of the play
// layer's scroll window. Background features that must line up with a map place use vx(map x, parallax).
import {
  createApp, withUrlEnv, mergeEnv, setFrame, bakeScene, layerStack, Z, rampFrom, buildPalette, registerPalette, paletteBudget,
  hexToLinear, airRamps, mixRamps, litRamp, keyLight, hash2, valueNoise, ditherStep, shapeRect, shapePoly, shapeEllipse, shapeOp,
  formFlat, formPlane, formRound, formBevel, formRidged, patternOf, paintSurface, skyGradient, cloudField, Plate, bakeOcclusion,
  buildWall, buildRoof, ridgeline,
} from './engine/pixelcore.js';

const VW = 640, H = 360, SCROLL = 1000;
const W = Number(new URLSearchParams(location.search).get('width')) || VW, S = setFrame(W, H), px = S.px;
const OX = Math.round((W - VW) / 2);                 // the 640 px view at rest starts here
const PLAY_W = VW + 2 * Math.ceil((SCROLL + 2) / 2); // the play layer's scroll window (pxa scrollMargin(1, x))
const PL = Math.round((W - PLAY_W) / 2);             // map x 0 in bake px
const mx = (/** @type {number} */ m) => PL + m;
/** the x on a plane of parallax p that sits behind map x m when the camera is centred on m */
const vx = (/** @type {number} */ m, /** @type {number} */ p) => Math.round(W / 2 + (mx(m) - W / 2) * p);
const smooth = (/** @type {number} */ t) => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };

// ---- depth: as village_square (three planes behind the play layer, one framing plane in front)
const ZB = { village: 0.72, hills: 0.82, far: 0.92 }, PAR = { village: 0.6875, hills: 0.4375, far: 0.25 };
// the alley between the cloth shop and the fruit shop: map x ALLEY[0]..ALLEY[1], its vista centred behind ALLEY_C
const ALLEY = [900, 1050], ALLEY_C = 975;
const STACK = layerStack({ planes: [{ name: 'village', z: ZB.village }, { name: 'hills', z: ZB.hills }, { name: 'far', z: ZB.far }], sky: true, near: 1,
  haze: { color: 0xe8b47a, from: 0.18, to: 0.55 }, quiet: true });
const ZP = { pave: 0.555, back: 0.535, wall: 0.515, roof: 0.505, stall: 0.49, goods: 0.47, line: 0.497, road: Z.SURFACE, front: 0.40 };

// ---- palette (dark -> light): terracotta, ochre, deep browns
const SKY = [0xc07c4a, 0xcc8a52, 0xd89a5c, 0xe2aa68, 0xeab878, 0xf0c688, 0xf4d29a, 0xf6dcac];
const FARH = [0xb8805a, 0xc69068, 0xd2a078, 0xdcb088];
const HILLT = [0x7a4a34, 0x8e5c40, 0xa2704e, 0xb6845e, 0xc8986e];
const HAZE = [0xd8a274, 0xe2b082, 0xeabe92, 0xf0cca2];
const PLASTER = rampFrom([0x5e3420, 0x8a5230, 0xb07444, 0xcc9460, 0xe2b47e], 7);
const TIMBER = rampFrom([0x22120a, 0x3c2214, 0x5c381e, 0x7c522e, 0x9c6e42], 6);
const ROOF = rampFrom([0x4a2014, 0x7a3420, 0xa84c2c, 0xc8683c, 0xe08a54], 7);
const STONE = rampFrom([0x3e2e26, 0x664c3c, 0x8c6c54, 0xae8e70, 0xcaae8c], 9);
const COBBLE = rampFrom([0x3a2a20, 0x5e4436, 0x82624c, 0xa48466, 0xc2a482], 8);
const SOIL = rampFrom([0x4a3222, 0x704c32, 0x946a46, 0xb4885c, 0xceA676], 7);
const RED = rampFrom([0x4e1610, 0x80261a, 0xac3826, 0xcc5438, 0xe0785a], 6);
const ORANGE = rampFrom([0x5e2a10, 0x9a461a, 0xca682a, 0xe68a46, 0xf4ac6a], 6);
const MUSTARD = rampFrom([0x5e4212, 0x98701e, 0xc89830, 0xe2ba52, 0xf0d27a], 6);
const CREAM = rampFrom([0x7a5e40, 0xae9068, 0xd8bc8e, 0xeed6aa, 0xf8e8c6], 6);
const OCHRE = rampFrom([0x5a3e16, 0x8a6226, 0xb2883a, 0xd0a852, 0xe4c272], 6);   // yellow-ochre limewash
const ROSE = rampFrom([0x5a2a24, 0x84423a, 0xa85e4e, 0xc47c66, 0xda9c84], 6);    // faded red-earth plaster
const TEAL = rampFrom([0x1a2a2c, 0x2a4244, 0x3e5c5c, 0x567876], 4);              // painted shutters, the one cool accent
const CLOTH = [0x3c5a6a, 0x5a7c86, 0x6a4a7a, 0x8a6a96, 0x5a6a2a, 0x7e8a3c];
const OLIVE = rampFrom([0x262814, 0x42441e, 0x62622c, 0x868040], 5);
const GLASS = [0x1e120c, 0x341e14, 0x50301e, 0x76502e];
const IRON = [0x1c1614, 0x342a26, 0x544640, 0x76665c];
// the forge: coal (dark → glowing), flame (edge → body → inner); the brightest colour #ffcc78, as the torches of map 3
const FIRE = [0x2e120a, 0x5a1c0c, 0x8e2e10, 0xc04a16, 0xe2701e, 0xf4962e, 0xfdb64a, 0xffcc78];
const GLOW = FIRE.slice(3, 7);                                                     // lit panes, lantern glass: the fire's own oranges
const EMBER = [0x341409, 0x4c1c0c, 0x66260f];                                      // the fire's spill on the soot-dark back wall
const SMOKE = [0x5a4a44, 0x76645a, 0x968274, 0xb4a08e];
// warm late-afternoon cloud: dusky rose shade → ochre body → gold underside lit by the low sun → pale rim
const CLOUD = [0xa65c44, 0xc07050, 0xd88e5c, 0xeaac6a, 0xf6cc8a, 0xfde6b8];
const SUNDISC = [0xffbc62, 0xffdc98, 0xfff8e2];                                    // warm rim, inner ring / glow band, disc

// ---- light: a low hot sun from the right, warm fill, deep brown darks; the forge and the inn as lamps
const SUNC = hexToLinear(0xffc890), FORGE = hexToLinear(0xff8a3c), INN = hexToLinear(0xffb060);
const AMB = [0.34, 0.25, 0.19];
// lights.levels 4: the lamps' falloff in four flat steps. With dither 0 / wobble 0 (as before) the smooth falloff went
// through the palette snap as 6-8 concentric contour rings round the forge and the inn, baked into the layers; the
// world-fixed wobble (coarse cells) bends the step edges into an uneven pool, a 0.02 seam dithers them.
// gi.emissiveGain 0: the lit panes' GI drew round blotches on the inn's upper plaster; the light round lit windows and
// out of the forge bay is painted instead (windowGlow, doorSpill)
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'market', sun: { color: SUNC, intensity: 1.0 }, ambient: { near: AMB, far: [0.62, 0.48, 0.36] },
  gi: { sky: [0.2, 0.15, 0.1], emissiveGain: 0 }, bloom: { threshold: 0.9, intensity: 0.8, radius: S.len(6), halo: 0 },
  lights: { breath: 0, dither: 0.02, wobble: 0.5, wobbleScale: px(14), levels: 4 },
  grade: { dither: 0, ditherFar: 0 }, litClamp: 0.9, emissiveGain: 0.5,
}, keyLight({ azimuth: 50, elevation: 26 }))));
const LO = { steps: 5, from: 0, to: 1, litClamp: 0.9, fill: AMB };
const forgeCore = FORGE.map((c) => c * 1.8 * 2.5);
const slice = (/** @type {number[]} */ r, /** @type {number} */ b, n = 2) => r.slice(Math.max(0, b - n), b + n + 1);
const RAMPS = [SKY, FARH, HILLT, HAZE, PLASTER, TIMBER, ROOF, STONE, COBBLE, SOIL, RED, ORANGE, MUSTARD, CREAM, OCHRE, ROSE, TEAL, CLOTH, OLIVE, GLASS, IRON, GLOW,
  FIRE, EMBER, SMOKE, CLOUD, SUNDISC,
  ...mixRamps([slice(PLASTER, 3), slice(STONE, 4), slice(ROOF, 3), slice(COBBLE, 4), slice(TIMBER, 3)], [SUNC.map((c) => c * 1.6)], LO),
  ...mixRamps([slice(STONE, 4), slice(COBBLE, 4), slice(TIMBER, 2)], [forgeCore], { ...LO, steps: 4 }),
  litRamp(slice(IRON, 2, 1), forgeCore, { ...LO, steps: 4 }),
  ...airRamps(SKY, ENV, { fogAt: [ZB.village, ZB.hills, ZB.far] }),
  ...airRamps(FARH, ENV, { fogAt: [ZB.far], sky: false }), ...airRamps(HILLT, ENV, { fogAt: [ZB.hills], sky: false }), ...airRamps(HAZE, ENV, { fogAt: [ZB.hills, ZB.far], sky: false }),
  ...airRamps(PLASTER.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(ROOF.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(TIMBER.slice(0, 4), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(STONE.slice(2, 7), ENV, { fogAt: [ZB.village], sky: false }),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('market', buildPalette({ ramps: RAMPS }));

// ---- ground lines (scene px): the house fronts stand on BASE, a flagged pavement to the kerb, the road, a front kerb
const BASE = 298, KERB = 306, ROAD_B = 340;
// the low sun: on the sky plane, just behind the alley's vista when the camera stands at the alley (it sinks into the far hills)
const SUN_XY = [vx(ALLEY_C - 30, 0.05) - px(16), 204];            // left of the far spire (not behind it) when the camera looks down the alley
const LIGHTS = /** @type {{ name: string, x: number, y: number, color: number[], intensity: number, radius: number, soft?: boolean, aspect?: number }[]} */ ([]);

// ---------------------------------------------------------------------------------------------------------------
/** @param {any} ctx  a hot late-afternoon sky: banded gradient brightening toward the low sun, long cloud streets lit
 *  gold from below, thin haze streaks across the sun (map 1 is a pastel morning, map 3 a grey overcast) */
function paintSky(ctx) {
  const L = ctx.layers.sky, [sx, sy] = SUN_XY;
  skyGradient(L, 0, 0, W, 300, SKY, { seam: 3, warp: 5, curve: 0.9, glow: { x: sx, y: sy, r: px(320), ry: px(120), steps: 3 }, seed: 1 });
  // the sun: a pale disc with a warm gold rim, in a flat halo and a low gold glow band lying across it (the haze it
  // sets into); every edge dithered, no smooth gradient
  for (let y = sy - px(26); y <= sy + px(26); y++) for (let x = sx - px(60); x <= sx + px(60); x++) {
    const d = Math.hypot((x - sx) / px(36), (y - sy) / px(22));
    if (d < 1 && ditherStep(x, y, (1 - d) * 2.2, { width: 0.5 }) >= 1) L.put(x, y, SKY[7]);
    const b = Math.hypot((x - sx) / px(56), (y - sy - px(2)) / px(8));
    if (b < 1 && ditherStep(x, y, (1 - b) * 1.6, { width: 0.6 }) >= 1) L.put(x, y, SUNDISC[1]);
    const r = Math.hypot(x - sx, y - sy);
    if (r <= px(6.5)) L.put(x, y, SUNDISC[2]);
    else if (r <= px(7.8)) L.put(x, y, SUNDISC[1]);
    else if (r <= px(9.5)) L.put(x, y, y > sy - px(6) ? SUNDISC[0] : SUNDISC[1]);   // a gold rim, its top paler (the lower limb sits in the haze)
  }
  // three cloud decks: long thin streets high up, broader banks in the middle, low haze bands near the sun.
  // Light from below (the sun is under them): gold undersides, rose-brown tops
  const decks = [
    { top: px(4), bottom: px(64), cover: 0.3, cell: [px(230), px(16)], t: { shade: 1, body: 1, lit: 2 }, seed: 31 },
    { top: px(70), bottom: px(156), cover: 0.42, cell: [px(160), px(22)], t: { shade: 1, body: 2, lit: 4, rim: 5 }, seed: 32 },
    { top: px(158), bottom: px(198), cover: 0.34, cell: [px(210), px(9)], t: { shade: 3, body: 4, lit: 5, rim: 6 }, seed: 33 },
  ];
  for (const d of decks) {
    const P = new Plate(W, H);
    cloudField(P, { top: d.top, bottom: d.bottom, cover: d.cover, cell: d.cell, tones: d.t, light: [0.25, 1], soft: 0.5, belly: px(3), seed: d.seed });
    P.flush(L, CLOUD);
  }
  // haze streaks across the sun: 1 px lines, shorter the farther from the sun's row
  for (let k = -5; k <= 5; k++) {
    if (k === 0) continue;
    const y = sy + k * px(5) + (k > 0 ? 2 : 0), len = Math.round(px(150) * (1 - Math.abs(k) / 6) * (0.75 + 0.5 * hash2(k, 1, 41)));
    const x0 = sx - Math.round(len * (0.45 + 0.2 * hash2(k, 2, 41)));
    for (let x = x0; x < x0 + len; x++) {
      const u = (x - x0) / len, edge = Math.min(u, 1 - u) * len;
      if (edge < px(10) && ((x + y) & 1)) continue;          // the ends break up into a dither
      if (Math.hypot(x - sx, y - sy) <= px(9.5)) continue;     // the disc stays whole
      L.put(x, y, Math.abs(k) <= 2 ? CLOUD[5] : CLOUD[4]);
    }
  }
}

/** a roofscape silhouette as tone indices: gables, ridges, chimneys and towers of a town seen far off;
 *  `dip` [x, half width, least scale]: the roofs there sink to `least` of their height (an open view behind the alley) */
function roofscape(/** @type {Plate} */ P, /** @type {number} */ base, /** @type {number} */ hMin, /** @type {number} */ hMax, /** @type {number} */ seed, /** @type {number[][]} */ towers, /** @type {number[] | null} */ dip = null) {
  let x = -px(10), k = 0;
  while (x < W) {
    const w = px(22) + Math.round(hash2(k, 1, seed) * px(36)), sc = dip ? dip[2] + (1 - dip[2]) * smooth(Math.abs(x + w / 2 - dip[0]) / dip[1]) : 1;
    const h = Math.round((hMin + hash2(k, 2, seed) * (hMax - hMin)) * sc), top = base - h;
    const gable = hash2(k, 3, seed) < 0.55, rh = Math.round(w * (gable ? 0.6 : 0.35) * (0.5 + 0.5 * sc));
    P.rect(x, top, w, base - top + px(40), 2);
    if (gable) P.poly([x - 2, top, x + w / 2, top - rh, x + w + 2, top], 1);
    else P.poly([x - 2, top, x + px(6), top - rh, x + w - px(6), top - rh, x + w + 2, top], 1);
    if (hash2(k, 4, seed) < 0.4) P.rect(x + Math.round(w * 0.7), top - rh - px(6), px(4), px(10), 1);
    for (let j = 0; j < 3; j++) if (hash2(k, 5 + j, seed) < 0.5) P.rect(x + px(5) + j * px(8), top + px(8) + Math.round(hash2(k, 9, seed) * px(10)), 2, 3, 1);
    x += w - Math.round(hash2(k, 6, seed) * px(4)); k++;
  }
  for (const [tx, tw, th, sp] of towers) {                 // towers and a spire rising out of the roofs
    P.rect(tx, base - th, tw, th + px(40), 2);
    P.poly([tx - 2, base - th, tx + tw / 2, base - th - sp, tx + tw + 2, base - th], 1);
    P.rect(tx + Math.round(tw / 2) - 2, base - th + px(8), 4, px(8), 1);
  }
}

/** @param {any} ctx  far: low warm hills and the town's distant roofs and towers, almost lost in the haze */
function paintFar(ctx) {
  const L = ctx.layers.far, P = new Plate(W, H);
  ridgeline(P, { base: 0.62, amp: 0.05, tone: 3, seed: 11, freq: 0.003, ridge: 0.2, slope: 1 });
  // the town's spire stands in the alley's vista, right of the sun
  const av = vx(ALLEY_C, PAR.far);
  roofscape(P, px(250), px(14), px(34), 12, [[av + px(4), px(14), px(64), px(38)], [OX + px(120), px(22), px(46), px(14)], [OX + px(620), px(20), px(56), px(18)]], [av, px(70), 0.55]);
  L.brush({ z: ZB.far, occ: 0, mat: { unlit: true } });
  P.flush(L, [FARH[1], FARH[2], FARH[3]]);
  L.brush({ mat: null });
}

/** @param {any} ctx  the nearer roofs of the town: gables and chimneys, the haze thick at their feet */
function paintHills(ctx) {
  const L = ctx.layers.hills, P = new Plate(W, H);
  // the roofs sink behind the alley (map x ~975) so the far hills, the spire and the sun show through it
  roofscape(P, px(268), px(30), px(66), 21, [[OX + px(150), px(26), px(96), px(30)], [OX + px(700), px(30), px(84), px(26)], [OX - px(120), px(24), px(74), px(22)]],
    [vx(ALLEY_C, PAR.hills), px(130), 0.28]);
  // haze lying in the street: the lower part steps into the haze ramp (tones 3..)
  for (let y = px(224); y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x; if (!P.d[i]) continue;
    const v = (y - px(224) + valueNoise(x * 0.02, y * 0.04, 23) * px(12)) / px(40);
    if (v > 0.5) P.d[i] = 3 + Math.min(3, Math.floor(v - 0.5 + ((x + y) & 1) * 0.5));
  }
  L.brush({ z: ZB.hills, occ: 0, mat: { unlit: true } });
  P.flush(L, [HILLT[1], HILLT[2], HAZE[0], HAZE[1], HAZE[2], HAZE[3]]);
  // smoke from far chimneys: faint columns leaning right
  const F = new Plate(W, H);
  for (const [sx, sy] of [[OX + px(120), px(196)], [OX + px(540), px(180)], [OX - px(240), px(200)], [OX + px(900), px(190)]]) {
    for (let k = 0; k < 16; k++) { const t = k / 16; F.ellipse(sx + Math.round(t * t * px(40)), sy - Math.round(t * px(70)), px(3) + Math.round(t * px(6)), px(2) + Math.round(t * px(4)), k < 10 ? 1 : 2); }
  }
  L.brush({ z: ZB.hills - 0.01 });
  F.flush(L, [HAZE[0], HAZE[1]]);
  L.brush({ mat: null });
}

/** @param {any} ctx  the street behind: tall houses with lit and dark windows, seen through the alley and over low roofs */
function paintVillage(ctx) {
  const L = ctx.layers.village, z = ZB.village, base = px(300), av = vx(ALLEY_C, PAR.village);
  let x = -px(20), k = 0;
  while (x < W + px(20)) {
    // behind the alley the houses are low cottages and walls (the vista over them); elsewhere tall town houses
    const w0 = px(40) + Math.round(hash2(k, 1, 61) * px(40)), low = Math.abs(x + w0 / 2 - av) < px(150);
    const w = low ? Math.min(w0, px(52)) : w0;
    const h = low ? px(22) + Math.round(hash2(k, 2, 61) * px(14)) : px(70) + Math.round(hash2(k, 2, 61) * px(60)), y = base - h;
    const plaster = hash2(k, 3, 61) < 0.6, rh = Math.round(w * (low ? 0.3 : 0.45 + hash2(k, 4, 61) * 0.3));
    L.brush({ z: z + (k % 2) * 0.006, occ: 0 });
    const ops = [];
    for (let r = 0; r < (low ? 1 : 3); r++) for (let c = 0; c < 2; c++) if (hash2(k * 7 + r, c, 62) < 0.7) ops.push({ x: Math.round(w * (0.22 + c * 0.42)), y: px(low ? 6 : 10) + r * px(26), w: px(6), h: px(low ? 7 : 9), kind: hash2(k + r, c, 63) < 0.15 ? 'lit' : 'window', color: GLOW[2], emis: 60 });
    buildWall(L, x, y, w, h, { ramp: plaster ? PLASTER : STONE, body: plaster ? 3 : 4, courses: plaster ? 'none' : 'block', pitch: px(5), side: px(5), sideOn: 'left', shadow: 1, eave: 2, deep: true, seed: 64 + k, openings: ops });
    if (plaster && !low) for (let r = 1; r < 3; r++) { L.rect(x, y + r * px(26) - 1, w, 2, TIMBER[1]); }
    buildRoof(L, { x: x - 3, y: y - rh, w: w + 6, h: rh, kind: hash2(k, 5, 61) < 0.7 ? 'pitched' : 'slope', top: [px(6), px(6)], ramp: ROOF, rows: 'shingle', deep: true, seed: 70 + k });
    if (!low && hash2(k, 6, 61) < 0.5) { const cx = x + Math.round(w * 0.3); L.brush({ z: z - 0.006 }); L.rect(cx, y - rh + px(4), px(5), px(14), STONE[3]); }
    x += w + Math.round(hash2(k, 7, 61) * px(low ? 14 : 6)); k++;
  }
  // the street floor and the haze lying in it, in front of the houses' feet
  L.brush({ z: z - 0.012, occ: 0, mat: { unlit: true } });
  for (let y = px(276); y < H; y++) for (let xx = 0; xx < W; xx++) {
    const v = (y - px(276)) / px(22) + valueNoise(xx * 0.03, y * 0.1, 66) * 0.6 - 0.3;
    if (v > 0.2) L.put(xx, y, HAZE[Math.min(3, Math.floor(v * 1.5 + ((xx + y) & 1) * 0.4))]);
  }
  L.brush({ mat: null });
}

// ---------------------------------------------------------------------------------------------------------------
// play-layer pieces (the construction vocabulary of village_square: beams, blocks, windows, doors, plaster panels)

/** a straight timber member (post, rail, brace) from (x0, y0) to (x1, y1), `w` px thick */
function beam(/** @type {any} */ P, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ w, /** @type {number} */ z, seed = 1, ramp = TIMBER, body = 2) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * w / 2, ny = (dx / L) * w / 2;
  const sh = (dx === 0 || dy === 0) ? shapeRect(Math.min(x0, x1) - (dx === 0 ? Math.floor(w / 2) : 0), Math.min(y0, y1) - (dy === 0 ? Math.floor(w / 2) : 0), dx === 0 ? w : Math.abs(dx), dy === 0 ? w : Math.abs(dy))
    : shapePoly([x0 + nx, y0 + ny, x1 + nx, y1 + ny, x1 - nx, y1 - ny, x0 - nx, y0 - ny]);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp, body, pattern: patternOf('streaks', { along: Math.abs(dx) > Math.abs(dy) ? 'u' : 'v', seed }), occ: 0, seed }, { z, ztest: false });
}

/** a stone block (chimney, pier, hearth) with courses */
function block(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, body = 4, ramp = STONE) {
  const sh = shapeRect(x, y, w, h);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp, body, pattern: patternOf('courses', { cell: [px(8), px(5)], jitter: 0.3, seed }), occ: 0, seed }, { z, ztest: false });
}

/**
 * a window: a timber frame, small dark (or lit) panes, a sill; `shape` 'square' (a grid of small panes), 'arched'
 * (a round head, leaded diamonds), 'band' (a ribbon of narrow lights between posts), 'small' (one cross); optional
 * shutters (a ramp) and a flower box (true)
 */
function windowAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, o = /** @type {any} */ ({})) {
  const shape = o.shape ?? 'square', r = shape === 'arched' ? Math.floor(w / 2) : 0, cx = x + w / 2 - 0.5;
  const inside = (/** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ grow) => Y >= y + r - grow ? X >= x - grow && X < x + w + grow && Y < y + h + grow
    : Math.hypot(X - cx, Y - (y + r)) <= r - 0.2 + grow;
  const fill = (/** @type {number} */ grow, /** @type {(X: number, Y: number) => number} */ col) => {
    for (let Y = y - grow; Y < y + h + grow; Y++) for (let X = x - grow; X < x + w + grow; X++) if (inside(X, Y, grow)) P.put(X, Y, col(X, Y));
  };
  P.brush({ z: z - 0.004, occ: 0, emis: 0 });
  fill(1, () => TIMBER[1]);
  if (o.lit) {
    P.brush({ z: z - 0.006, occ: 0, emis: 90 }); P.rect(x + 1, y + 1, w - 2, h - 2, GLOW[2]); P.rect(x + 2, y + 2, w - 4, (h >> 1) - 2, GLOW[3]);
    P.brush({ emis: 0 });
  } else if (r) {
    P.brush({ z: z - 0.006 });
    fill(-1, (X, Y) => (((X - x) + (Y - y)) % 4 === 0 || ((X - x) - (Y - y) + 400) % 4 === 0) ? GLASS[2] : Y < y + r + 2 ? GLASS[1] : GLASS[0]);
  } else {
    paintSurface(P, shapeRect(x + 1, y + 1, w - 2, h - 2), formFlat(), { ramp: GLASS, body: 1, occ: 0, light: { gloss: 0.3 }, seed: x }, { z: z - 0.006, ztest: false });
    P.brush({ z: z - 0.007 }); P.rect(x + 1, y + 1, w - 2, 1, GLASS[3]);
  }
  P.brush({ z: z - 0.008, occ: 0, emis: 0 });
  if (shape === 'square') { P.rect(x + (w >> 1) - 1, y + 1, 2, h - 2, TIMBER[2]); for (let yy = y + px(6); yy < y + h - 2; yy += px(6)) P.rect(x + 1, yy, w - 2, 1, TIMBER[2]); }
  else if (shape === 'band') {                               // posts between the lights, each light with a lit top pane
    for (let xx = x + px(9); xx < x + w - 3; xx += px(9)) { P.rect(xx - 1, y, 3, h, TIMBER[2]); P.rect(xx - 1, y, 1, h, TIMBER[3]); }
    P.rect(x + 1, y + Math.round(h * 0.38), w - 2, 1, TIMBER[3]);
    for (let xx = x + 1; xx < x + w - 1; xx++) if ((xx - x) % px(9) > 2 && (xx - x) % px(9) < px(5)) P.put(xx, y + 2, GLASS[3]);
  }
  else if (shape === 'small') { P.rect(x + (w >> 1), y + 1, 1, h - 2, TIMBER[2]); P.rect(x + 1, y + (h >> 1), w - 2, 1, TIMBER[2]); }
  else if (shape === 'arched') { P.rect(x + (w >> 1) - 1, y + r, 2, h - r - 1, TIMBER[2]); P.rect(x + 1, y + r, w - 2, 1, TIMBER[2]); }
  beam(P, x - 3, y + h + 1, x + w + 3, y + h + 1, 3, z - 0.01, x, TIMBER, 3);
  if (o.shutters) for (const sx of [x - Math.round(w * 0.5) - 2, x + w + 2]) {
    const sw = Math.round(w * 0.5), sh = shapeRect(sx, y + r, sw, h - r);
    paintSurface(P, sh, formRidged(formBevel(sh, { width: 1, profile: 'round' }), { along: 'u', period: 3, profile: 'round' }), { ramp: o.shutters, body: 3, occ: 0, seed: sx }, { z: z - 0.006, ztest: false });
  }
  if (o.box) {                                               // a flower box under the sill: red and gold blooms over leaves
    const bx0 = x - 2, bw = w + 4, by = y + h + 3;
    P.brush({ z: z - 0.012, occ: 0 });
    P.rect(bx0, by, bw, px(4), TIMBER[2]); P.rect(bx0, by, bw, 1, TIMBER[3]);
    for (let X = bx0; X < bx0 + bw; X++) {
      const hh = 2 + Math.round(hash2(X, 1, x) * 2);
      for (let j = 1; j <= hh; j++) P.put(X, by - j, j === hh && hash2(X, 2, x) < 0.55 ? (hash2(X, 3, x) < 0.6 ? RED[4] : MUSTARD[4]) : OLIVE[2 + (j & 1)]);
    }
  }
}

/** an oriel: a bay window boxed out on a carved corbel, three lights, a little pent roof over it */
function oriel(/** @type {any} */ P, /** @type {number} */ cx, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, ramp = PLASTER) {
  const x = cx - (w >> 1);
  P.brush({ z: z - 0.014, occ: 0 });
  buildRoof(P, { x: x - px(4), y: y - px(10), w: w + px(8), h: px(10), kind: 'hip', top: [px(6), px(6)], ramp: ROOF, rows: 'shingle', seed });
  paintSurface(P, shapeRect(x, y, w, h), formFlat(), { ramp, body: 4, occ: 0, seed }, { z: z - 0.014, ztest: false });
  for (let k = 0; k < 3; k++) windowAt(P, x + px(3) + k * Math.round((w - px(6)) / 3) + 1, y + px(4), Math.round((w - px(6)) / 3) - 2, h - px(10), z - 0.012, { shape: 'small' });
  beam(P, x - 2, y + h, x + w + 2, y + h, px(4), z - 0.02, seed + 1, TIMBER, 2);
  const corbel = shapePoly([x + px(2), y + h + 2, x + w - px(2), y + h + 2, cx + 2, y + h + px(14), cx - 2, y + h + px(14)]);
  paintSurface(P, corbel, formBevel(corbel, { width: 1, profile: 'round' }), { ramp: TIMBER, body: 2, occ: 0, seed: seed + 2 }, { z: z - 0.016, ztest: false });
}

/** a shop sign hung from an iron bracket: a board (rect, round or shield) with a painted emblem (no lettering) */
function shopSign(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {string} */ emblem, /** @type {string} */ board, /** @type {number} */ z, seed = 1, dir = 1) {
  const bw = px(22), bh = px(18), bx = dir > 0 ? x + px(4) : x - px(4) - bw, by = y + px(7);
  P.brush({ z, occ: 0 });
  P.rect(Math.min(x, x + dir * px(30)), y, px(30), 2, IRON[1]); P.rect(x, y, 2, px(6), IRON[1]);
  beam(P, x, y + px(8), x + dir * px(12), y + 2, 2, z, seed, IRON, 1);
  for (const rx of [bx + px(4), bx + bw - px(5)]) P.rect(rx, y + 2, 1, px(5), IRON[2]);
  const sh = board === 'round' ? shapeEllipse(bx + bw / 2, by + bh / 2, bw / 2, bh / 2)
    : board === 'shield' ? shapePoly([bx, by, bx + bw, by, bx + bw, by + bh * 0.55, bx + bw / 2, by + bh, bx, by + bh * 0.55]) : shapeRect(bx, by, bw, bh);
  paintSurface(P, sh, formBevel(sh, { width: 2, profile: 'round' }), { ramp: board === 'round' ? MUSTARD : TIMBER, body: 2, occ: 0, seed }, { z: z - 0.004, ztest: false });
  const ex = bx + (bw >> 1), ey = by + (bh >> 1);
  P.brush({ z: z - 0.03, occ: 0 });
  if (emblem === 'pot') { P.ellipse(ex, ey + 1, px(5), px(4), ROOF[3]); P.rect(ex - px(3), ey - px(5), px(6), px(3), ROOF[3]); P.rect(ex - px(4), ey - px(5), px(8), 1, ROOF[4]); P.rect(ex - px(3), ey + 1, px(6), 1, ROOF[1]); }
  else if (emblem === 'loaf') { P.ellipse(ex, ey + 1, px(7), px(4), CREAM[3]); P.rect(ex - px(6), ey + px(2), px(12), 2, CREAM[1]); for (const k of [-1, 0, 1]) P.rect(ex + k * px(4) - 1, ey - px(1), 2, 1, CREAM[1]); }
  else if (emblem === 'cloth') { P.rect(ex - px(6), ey - px(4), px(12), px(8), CLOTH[1]); P.rect(ex - px(6), ey - px(4), px(12), 2, CLOTH[0]); P.rect(ex + px(2), ey - px(4), 2, px(8), CREAM[4]); }
  else if (emblem === 'apple') { P.ellipse(ex, ey + 1, px(5), px(5), RED[3]); P.ellipse(ex - 2, ey - 1, 2, 2, RED[4]); P.rect(ex, ey - px(6), 1, px(3), TIMBER[1]); P.rect(ex + 1, ey - px(6), px(3), 2, OLIVE[3]); }
  else if (emblem === 'jug') { P.ellipse(ex, ey + 2, px(5), px(5), CREAM[3]); P.rect(ex - px(2), ey - px(6), px(4), px(4), CREAM[3]); P.rect(ex + px(4), ey - px(1), 2, px(5), CREAM[2]); P.rect(ex - px(3), ey + px(2), px(6), 1, CREAM[1]); }
}

/** a door of standing boards in a timber frame on `foot`; `lit`: a glowing fanlight over it */
function doorAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, o = /** @type {any} */ ({})) {
  const y = foot - h;
  beam(P, x - 3, y - 3, x - 3, foot, 4, z - 0.004, x, TIMBER, 2); beam(P, x + w + 2, y - 3, x + w + 2, foot, 4, z - 0.004, x + 1, TIMBER, 2);
  beam(P, x - 5, y - 3, x + w + 5, y - 3, 5, z - 0.006, x + 2, TIMBER, 3);
  paintSurface(P, shapeRect(x, y, w, h), formRidged(formFlat(), { along: 'v', period: px(6), profile: 'round' }), { ramp: o.ramp ?? TIMBER, body: 3, occ: 0, seed: x }, { z: z - 0.008, ztest: false });
  P.brush({ z: z - 0.01, occ: 0 });
  for (const by of [y + Math.round(h * 0.24), y + Math.round(h * 0.74)]) { P.rect(x + 1, by, w - 2, 2, IRON[1]); P.rect(x + 1, by, w - 2, 1, IRON[2]); }
  P.rect(x + 3, y + Math.round(h * 0.52), 3, 3, IRON[3]);
  if (o.lit) { P.brush({ z: z - 0.01, emis: 100 }); P.rect(x, y - px(12), w, px(8), GLOW[3]); P.brush({ emis: 0 }); for (let k = 1; k < 4; k++) P.rect(x + Math.round(k * w / 4), y - px(12), 1, px(8), TIMBER[1]); beam(P, x - 5, y - px(14), x + w + 5, y - px(14), 4, z - 0.006, x + 9, TIMBER, 3); }
}

/**
 * a plaster panel between timbers. `pattern`: 'braces' (posts, a rail at 0.62, a single brace in some bays), 'cross'
 * (St Andrew's crosses in alternate bays over a mid rail), 'close' (close studding over a sill rail), 'grid' (square
 * panels: two rails, knee braces in the end bays), 'chevron' (an inverted V in every bay), 'plain' (rendered: corner
 * posts, a painted band under the top)
 */
function framedPanel(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, o = /** @type {any} */ ({})) {
  const ramp = o.ramp ?? PLASTER, pat = o.pattern ?? 'braces';
  paintSurface(P, shapeRect(x, y, w, h), formFlat(), { ramp, body: o.body ?? 3, wear: { amount: 0.2, step: -1 }, occ: 0, seed }, { z, ztest: false });
  const t = px(4), bayW = { braces: 34, cross: 30, close: 10, grid: 24, chevron: 38, plain: 999 }[pat] ?? 34;
  const bays = o.bays ?? Math.max(pat === 'plain' ? 1 : 2, Math.round(w / px(bayW)));
  const bx = (/** @type {number} */ k) => x + Math.round(k * (w - t) / bays) + (t >> 1);
  const brace = (/** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ k) => beam(P, x0, y0, x1, y1, t - 1, z - 0.004, seed + 30 + k);
  for (let k = 0; k <= bays; k++) beam(P, bx(k), y, bx(k), y + h, pat === 'close' && k % bays ? t - 1 : t, z - 0.006, seed + k);
  if (pat === 'plain') {                                     // a rendered front: a painted band and a dark plinth line
    P.brush({ z: z - 0.003, occ: 0 });
    P.rect(x + t, y + px(3), w - 2 * t, px(3), ramp[1]); P.rect(x + t, y + px(3), w - 2 * t, 1, ramp[5]);
    for (let X = x + t + px(4); X < x + w - t - px(4); X += px(8)) P.rect(X, y + px(4), px(3), 1, ramp[5]);
    return;
  }
  const rail = (/** @type {number} */ f, /** @type {number} */ th = t - 1) => beam(P, x, y + Math.round(h * f), x + w, y + Math.round(h * f), th, z - 0.005, seed + 20 + Math.round(f * 10));
  if (pat === 'braces') {
    if (o.rail !== false) rail(0.62);
    for (let k = 0; k < bays; k++) {
      if (hash2(k, 1, seed) < 0.45) continue;
      const bx0 = bx(k) + (t >> 1), bx1 = bx(k + 1) - (t >> 1), left = hash2(k, 2, seed) < 0.5;
      brace(left ? bx0 : bx1, y + Math.round(h * 0.62) - 1, left ? bx1 : bx0, y + 2, k);
    }
  } else if (pat === 'cross') {
    if (o.rail !== false) rail(0.5);
    for (let k = (seed & 1); k < bays; k += 2) {
      const bx0 = bx(k) + (t >> 1), bx1 = bx(k + 1) - (t >> 1);
      brace(bx0, y + h - 2, bx1, y + 2, k); brace(bx0, y + 2, bx1, y + h - 2, k + 50);
    }
  } else if (pat === 'close') {
    if (o.rail !== false) rail(0.68, t);
  } else if (pat === 'grid') {
    rail(0.34); rail(0.67);
    for (const k of [0, bays - 1]) {
      const bx0 = bx(k) + (t >> 1), bx1 = bx(k + 1) - (t >> 1), r = Math.round((bx1 - bx0) * 0.6);
      if (k === 0) brace(bx0, y + r, bx0 + r, y + 2, k); else brace(bx1, y + r, bx1 - r, y + 2, k);
    }
  } else if (pat === 'chevron') {
    if (o.rail !== false) rail(0.56);
    for (let k = 0; k < bays; k++) {
      const bx0 = bx(k) + (t >> 1), bx1 = bx(k + 1) - (t >> 1), mid = Math.round((bx0 + bx1) / 2), ry = y + Math.round(h * 0.56) - 1;
      if ((k + seed) % 2) { brace(bx0, ry, mid, y + 2, k); brace(bx1, ry, mid, y + 2, k + 50); }
      else { brace(bx0, y + 2, mid, ry, k); brace(bx1, y + 2, mid, ry, k + 50); }
    }
  }
}

/**
 * A tall narrow town house: a ground floor (stone, or timber with a shop opening), upper floors each jettied out over
 * the one below on a heavy beam and brackets, a gable (front) or an eave-side roof. Returns { top, x0, x1 } of the top floor.
 * @param {any} P @param {number} x @param {number} w
 * Façade grammar per house: `pattern` of the timber frame (framedPanel), `win` { shape, n, w, h, shutters, box } of the
 * upper windows, `jetty` px (0 = flush), `gableStyle` 'king' (king post + raking braces) | 'boards' (weatherboarded) |
 * 'plain' (a round attic light), `hoist` (a loading door and hoist beam in the gable), `dormer` (on an eave-side roof),
 * `oriel` (a bay window on the top floor), `roofKind` 'slope' | 'hip' for an eave-side roof.
 * @param {any} P @param {number} x @param {number} w
 * @param {{ ground: number, floors: number[], jetty: number, stone?: boolean, gable?: boolean, roofH: number, z: number, seed: number,
 *   shop?: boolean, door?: number, plaster?: number[], wins?: number, lit?: boolean, chimney?: number, pattern?: string, groundPattern?: string,
 *   win?: { shape?: string, n?: number, w?: number, h?: number, shutters?: number[], box?: boolean }, gableStyle?: string, hoist?: boolean,
 *   dormer?: boolean, oriel?: boolean, roofKind?: 'slope' | 'hip' }} o
 */
function townHouse(P, x, w, o) {
  const z = o.z, seed = o.seed, plaster = o.plaster ?? PLASTER;
  // ground floor
  let y = BASE - o.ground;
  if (o.stone) { P.brush({ z: z + 0.004, occ: 0 }); buildWall(P, x, y, w, o.ground, { ramp: STONE, body: 4, courses: 'block', pitch: px(7), shadow: 1, plinth: px(4), seed, openings: [] }); }
  else framedPanel(P, x, y, w, o.ground, z + 0.004, seed, { ramp: plaster, rail: false, pattern: o.groundPattern ?? 'braces' });
  if (o.shop) {                                            // a shop opening: a dark interior behind the stall
    const sx = x + px(8), sw = w - px(16) - (o.door !== undefined ? px(40) : 0);
    paintSurface(P, shapeRect(sx, y + px(16), sw, o.ground - px(16)), formFlat(), { ramp: TIMBER, body: 1, pattern: patternOf('boards', { along: 'v', cell: [px(6), px(40)], seed }), occ: 0, seed }, { z: z + 0.002, ztest: false });
    beam(P, sx - 2, y + px(14), sx + sw + 2, y + px(14), px(5), z - 0.004, seed + 3, TIMBER, 2);
  }
  if (o.door !== undefined) doorAt(P, x + o.door, BASE, px(30), px(72), z, { lit: o.lit });
  // upper floors
  let xl = x, wl = w;
  const wi = o.win ?? {};
  for (const [i, fh] of o.floors.entries()) {
    const j = o.jetty;
    beam(P, xl - j - 2, y - 1, xl + wl + j + 2, y - 1, px(j > 0 ? 6 : 4), z - 0.012, seed + 40 + i, TIMBER, 2);   // the jetty beam (a plain rail when flush)
    if (j > 0) for (let k = 0; k <= 3; k++) {              // brackets under it, longer under a deep jetty
      const bx = xl + Math.round(k * (wl - 4) / 3) + 2;
      beam(P, bx, y + px(8) + j, bx + (k < 2 ? -j : j), y + 2, 3, z - 0.008, seed + 50 + k, TIMBER, 2);
    }
    xl -= j; wl += 2 * j; y -= fh;
    framedPanel(P, xl, y, wl, fh, z - 0.002 - i * 0.002, seed + 60 + i * 9, { ramp: plaster, pattern: o.pattern });
    const top = i === o.floors.length - 1;
    if (o.oriel && top) { oriel(P, Math.round(xl + wl / 2), y + px(14), px(40), fh - px(22), z - 0.004 - i * 0.002, seed + 90, plaster); continue; }
    const nw = wi.n ?? o.wins ?? (wl > px(120) ? 2 : 1), ww = wi.w ?? px(18), wh = Math.min(wi.h ?? px(24), fh - px(22));
    for (let k = 0; k < nw; k++) {
      const wx = xl + Math.round((k + 1) * wl / (nw + 1)) - (ww >> 1);
      windowAt(P, wx, y + Math.round((fh - wh) * 0.42), ww, wh, z - 0.006 - i * 0.002,
        { lit: o.lit && i === 0 && k === 0, shape: wi.shape, shutters: i === 0 ? wi.shutters : undefined, box: wi.box && i === 0 });
    }
  }
  // the roof
  const ov = px(7), mid = Math.round(xl + wl / 2);
  P.brush({ z: z + 0.006, occ: 0 });
  if (o.gable !== false) {
    buildRoof(P, { x: xl - ov, y: y - o.roofH - px(8), w: wl + 2 * ov, h: o.roofH + px(10), kind: 'pitched', ramp: ROOF, rows: 'shingle', seed: seed + 70 });
    const g = shapePoly([xl, y, xl + wl / 2, y - o.roofH + px(6), xl + wl, y]), gs = o.gableStyle ?? 'king';
    if (gs === 'boards') paintSurface(P, g, formRidged(formFlat(), { along: 'v', period: px(5), profile: 'round' }), { ramp: TIMBER, body: 3, occ: 0, seed }, { z: z - 0.006, ztest: false });
    else paintSurface(P, g, formFlat(), { ramp: plaster, body: 3, wear: { amount: 0.2, step: -1 }, occ: 0, seed }, { z: z - 0.006, ztest: false });
    beam(P, xl, y - 1, xl + wl, y - 1, px(5), z - 0.012, seed + 71, TIMBER, 2);
    beam(P, xl + 2, y - 2, mid, y - o.roofH + px(7), px(4), z - 0.011, seed + 75, TIMBER, 3);   // bargeboards along the verges
    beam(P, xl + wl - 2, y - 2, mid, y - o.roofH + px(7), px(4), z - 0.011, seed + 76, TIMBER, 3);
    if (gs === 'king') {
      beam(P, mid, y - o.roofH + px(14), mid, y, px(4), z - 0.01, seed + 72);
      beam(P, xl + px(6), y - 2, mid - 1, y - o.roofH + px(16), px(3), z - 0.009, seed + 73);
      beam(P, xl + wl - px(6), y - 2, mid + 1, y - o.roofH + px(16), px(3), z - 0.009, seed + 74);
      if (o.roofH > px(50) && !o.hoist) windowAt(P, mid + px(5), y - Math.round(o.roofH * 0.5), px(12), px(14), z - 0.012);
    } else if (gs === 'plain' && !o.hoist) {                 // a round attic light in a plain gable
      P.brush({ z: z - 0.012, occ: 0 });
      const cy = y - Math.round(o.roofH * 0.42);
      P.ellipse(mid, cy, px(8), px(8), TIMBER[1]); P.ellipse(mid, cy, px(6), px(6), GLASS[1]); P.rect(mid, cy - px(6), 1, px(12), TIMBER[2]); P.rect(mid - px(6), cy, px(12), 1, TIMBER[2]);
    }
    if (o.hoist) {                                           // a loading door, the hoist beam's end over it, a rope and hook
      const dy = y - Math.round(o.roofH * 0.62), dw = px(16), dh = px(20);
      paintSurface(P, shapeRect(mid - (dw >> 1), dy, dw, dh), formRidged(formFlat(), { along: 'v', period: px(4), profile: 'round' }), { ramp: TIMBER, body: 2, occ: 0, seed: seed + 77 }, { z: z - 0.013, ztest: false });
      beam(P, mid - (dw >> 1) - 2, dy + dh + 1, mid + (dw >> 1) + 2, dy + dh + 1, 3, z - 0.014, seed + 78, TIMBER, 3);
      P.brush({ z: z - 0.016, occ: 0 });
      P.rect(mid - px(3), dy - px(9), px(6), px(6), TIMBER[3]); P.rect(mid - px(3), dy - px(9), px(6), 1, TIMBER[4]); P.rect(mid - 2, dy - px(3), px(4), 1, TIMBER[1]);
      P.rect(mid, dy - px(3), 1, px(19), TIMBER[1]); P.rect(mid - 1, dy + px(16), 3, 1, IRON[2]); P.rect(mid - 1, dy + px(17), 1, 2, IRON[2]);
    }
  } else {
    buildRoof(P, { x: xl - ov, y: y - o.roofH, w: wl + 2 * ov, h: o.roofH + 2, kind: o.roofKind ?? 'slope', top: [px(o.roofKind === 'hip' ? 26 : 4), px(o.roofKind === 'hip' ? 26 : 4)], ramp: ROOF, rows: 'shingle', seed: seed + 70 });
    if (o.dormer) {                                          // a small gabled dormer standing on the slope
      const dw = px(26), dx = Math.round(xl + wl * 0.38) - (dw >> 1), dy = y - Math.round(o.roofH * 0.52);
      P.brush({ z: z + 0.002, occ: 0 });
      buildRoof(P, { x: dx - px(4), y: dy - px(12), w: dw + px(8), h: px(13), kind: 'pitched', ramp: ROOF, rows: 'shingle', seed: seed + 79 });
      paintSurface(P, shapeRect(dx, dy, dw, Math.round(o.roofH * 0.4)), formFlat(), { ramp: plaster, body: 3, occ: 0, seed: seed + 79 }, { z: z + 0.001, ztest: false });
      windowAt(P, dx + px(6), dy + px(3), dw - px(12), px(12), z - 0.002, { shape: 'small' });
    }
  }
  if (o.chimney !== undefined) { block(P, xl + o.chimney, y - o.roofH - px(14), px(12), o.roofH, z + 0.004, seed + 80); block(P, xl + o.chimney - 2, y - o.roofH - px(16), px(16), px(4), z, seed + 81, 6); }
  return { top: y, x0: xl, x1: xl + wl };
}

/** a striped canopy hung under the jetty at y: its sloping top seen from below the eave (stripes fanning out as it widens
 * toward the street), a valance (`valance` 'scallop' | 'straight' with a tassel fringe | 'zigzag' pennants; `stripe` px
 * per stripe), a shadow under it, two poles down to the pavement; returns the rail under it */
function canopy(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ depth, /** @type {number[][]} */ ramps, /** @type {number} */ z, seed = 1, o = /** @type {{ valance?: string, stripe?: number }} */ ({})) {
  const n = Math.max(3, Math.round(w / (o.stripe ?? px(12) + hash2(seed, 1) * px(4)))), out = px(8);
  const x0 = x - out, x1 = x + w + out, val = o.valance ?? 'scallop';
  for (let j = 0; j < depth; j++) {
    const t = j / Math.max(1, depth - 1), a = x - out * t, b = x + w + out * t;
    P.brush({ z: z - t * 0.01, occ: 0 });
    for (let X = Math.floor(a); X < Math.ceil(b); X++) {
      const u = (X + 0.5 - a) / (b - a); if (u < 0 || u >= 1) continue;
      const k = Math.min(n - 1, Math.floor(u * n)), R = ramps[k & 1], edge = Math.abs(u * n - Math.round(u * n)) * (b - a) / n < 0.6;
      const tone = j < 2 ? 2 : t < 0.35 ? 4 : t < 0.8 ? 3 : 2;
      P.put(X, y + j, edge && j > 1 ? R[Math.max(1, tone - 1)] : R[tone]);
    }
  }
  // the valance: one scallop per stripe, a step darker, facing the viewer
  const vy = y + depth;
  P.brush({ z: z - 0.012, occ: 0 });
  for (let k = 0; k < n; k++) {
    const a = x0 + Math.round(k * (x1 - x0) / n), b = x0 + Math.round((k + 1) * (x1 - x0) / n), R = ramps[k & 1];
    for (let X = a; X < b; X++) {
      const u = (X - a + 0.5) / (b - a);
      const hh = val === 'straight' ? px(5) : val === 'zigzag' ? px(2) + Math.round((1 - Math.abs(2 * u - 1)) * px(7)) : px(3) + Math.round(Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) * px(4));
      for (let j = 0; j < hh; j++) P.put(X, vy + j, j === hh - 1 ? R[1] : j === 0 ? R[3] : R[2]);
      if (val === 'straight' && (X - x0) % px(4) === 1) { P.put(X, vy + hh, ramps[1][1]); P.put(X, vy + hh + 1, ramps[1][2]); }   // the fringe
    }
  }
  // the shadow the canopy throws on the shop front under it
  P.brush({ z: z + 0.012, occ: 0 });
  for (let j = 0; j < px(6); j++) for (let X = x; X < x + w; X++) if (j < px(3) || ((X + j) & 1)) P.put(X, vy + px(6) + j, TIMBER[0]);
  beam(P, x0 + 2, vy + px(4), x0 + 2, BASE + 2, 3, z - 0.014, seed + 1, TIMBER, 2);
  beam(P, x1 - 3, vy + px(4), x1 - 3, BASE + 2, 3, z - 0.014, seed + 2, TIMBER, 2);
  return vy + px(7);
}

/** a wooden pent awning instead of cloth: boards running down the slope on two brackets, posts, its shadow; returns the rail under it */
function plankAwning(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ z, seed = 1) {
  P.brush({ z, occ: 0 });
  buildRoof(P, { x: x - px(6), y, w: w + px(12), h: px(16), kind: 'slope', top: [px(3), px(3)], rows: 'plank', ramp: TIMBER, seed });
  beam(P, x - px(6), y + px(16), x + w + px(6), y + px(16), px(4), z - 0.006, seed + 3, TIMBER, 3);
  for (const bx of [x + px(4), x + w - px(4)]) beam(P, bx, y + px(30), bx + (bx < x + w / 2 ? -px(8) : px(8)), y + px(16), 3, z - 0.004, seed + bx, TIMBER, 2);
  P.brush({ z: z + 0.012, occ: 0 });
  for (let j = 0; j < px(5); j++) for (let X = x; X < x + w; X++) if (j < px(2) || ((X + j) & 1)) P.put(X, y + px(19) + j, TIMBER[0]);
  beam(P, x - px(4), y + px(18), x - px(4), BASE + 2, 3, z - 0.014, seed + 1, TIMBER, 2);
  beam(P, x + w + px(3), y + px(18), x + w + px(3), BASE + 2, 3, z - 0.014, seed + 2, TIMBER, 2);
  return y + px(26);
}

/** goods: a crate, a barrel, a pot, a sack, a basket, each standing on `foot` */
function crate(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1) {
  const sh = shapeRect(x, foot - h, w, h);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp: TIMBER, body: 3, pattern: patternOf('boards', { along: 'u', cell: [px(30), px(5)], seed }), occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 }); P.rect(x, foot - h, 2, h, TIMBER[2]); P.rect(x + w - 2, foot - h, 2, h, TIMBER[2]); P.rect(x, foot - h, w, 1, TIMBER[4]);
}
function barrel(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1) {
  const sh = shapeOp(shapeEllipse(x + w / 2 - 0.5, foot - h / 2, w / 2 + 1, h / 2), shapeRect(x, foot - h + 1, w, h - 2), 'and');
  paintSurface(P, sh, formRound({ of: 'cylinder', box: [x, foot - h, w, h], light: [1, -0.4] }), { ramp: TIMBER, body: 3, pattern: patternOf('boards', { along: 'v', cell: [px(4), px(30)], seed }), occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 });
  for (const hy of [foot - h + 3, foot - px(4)]) { P.rect(x, hy, w, 2, IRON[1]); P.rect(x + 2, hy, w - 4, 1, IRON[2]); }
  P.rect(x + 2, foot - h, w - 4, 1, TIMBER[4]);
}
function pot(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ z, seed = 1, ramp = ROOF) {
  const r = Math.round(h * 0.36), cy = foot - Math.round(h * 0.4);
  const sh = shapeOp(shapeEllipse(x, cy, r, Math.round(h * 0.4)), shapeRect(x - Math.round(r * 0.45), foot - h, Math.round(r * 0.9), Math.round(h * 0.4)), 'or');
  paintSurface(P, sh, formRound({ of: 'cylinder', box: [x - r, foot - h, 2 * r, h], light: [1, -0.4] }), { ramp, body: 3, occ: 0, light: { gloss: 0.25 }, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 }); P.rect(x - Math.round(r * 0.55), foot - h, Math.round(r * 1.1) + 1, 2, ramp[5]); P.rect(x - r + 2, cy - 1, 2 * r - 3, 1, ramp[2]);
}
function sack(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1) {
  const sh = shapeOp(shapeEllipse(x + w / 2, foot - h * 0.45, w / 2, h * 0.45), shapePoly([x + w * 0.3, foot - h * 0.6, x + w * 0.42, foot - h, x + w * 0.58, foot - h, x + w * 0.7, foot - h * 0.6]), 'or');
  paintSurface(P, sh, formRound({ of: 'sphere', box: [x, foot - h, w, h], light: [1, -0.6] }), { ramp: CREAM, body: 2, occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 }); P.rect(Math.round(x + w * 0.38), Math.round(foot - h * 0.78), Math.round(w * 0.26), 1, TIMBER[2]);
}
function basket(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, fill = ORANGE, seed = 1) {
  P.brush({ z: z - 0.002, occ: 0 });
  for (let k = 0; k < Math.round(w / 3); k++) { const fx = x + 1 + k * 3, fy = foot - h - 1 - Math.round(hash2(k, 1, seed) * 2); P.rect(fx, fy, 3, 3, fill[3]); P.put(fx, fy, fill[4]); }
  const sh = shapePoly([x, foot - h, x + w, foot - h, x + w - 2, foot, x + 2, foot]);
  paintSurface(P, sh, formRidged(formFlat(), { along: 'u', period: 2, profile: 'round' }), { ramp: MUSTARD, body: 2, occ: 0, seed }, { z, ztest: false });
}

/** a stall under a canopy: a counter of boards, goods on it and before it, cloth or pans hanging from the frame */
function stall(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ w, /** @type {string} */ kind, /** @type {number} */ z, seed = 1, hang = BASE - px(48)) {
  const ch = px(30), cy = BASE - ch;
  paintSurface(P, shapeRect(x, cy, w, ch), formFlat(), { ramp: TIMBER, body: 2, pattern: patternOf('boards', { along: 'u', cell: [px(40), px(6)], seed }), occ: 0, seed }, { z: z + 0.004, ztest: false });
  beam(P, x - 2, cy, x + w + 2, cy, px(4), z, seed + 1, TIMBER, 4);
  let gx = x + px(4);
  while (gx < x + w - px(8)) {                             // goods on the counter
    const r = hash2(gx, 1, seed);
    if (kind === 'pots') { const h = px(12) + Math.round(r * px(10)); pot(P, gx + px(5), cy - 1, h, z - 0.004, gx, r < 0.3 ? STONE : ROOF); gx += px(12); }
    else if (kind === 'bread') { basket(P, gx, cy - 1, px(16), px(6), z - 0.004, r < 0.5 ? MUSTARD : ORANGE, gx); gx += px(19); }
    else if (kind === 'cloth') { const c = CLOTH[Math.floor(r * CLOTH.length) & ~1]; P.brush({ z: z - 0.004, occ: 0 }); P.rect(gx, cy - px(8), px(14), px(8), c); P.rect(gx, cy - px(8), px(14), 2, CLOTH[(Math.floor(r * CLOTH.length) | 1) % CLOTH.length]); gx += px(16); }
    else { basket(P, gx, cy - 1, px(14), px(5), z - 0.004, r < 0.5 ? RED : OLIVE, gx); gx += px(17); }
  }
  // hanging from the canopy's rail, under the valance
  P.brush({ z: z - 0.006, occ: 0 });
  for (let hx = x + px(6); hx < x + w - px(6); hx += px(10) + Math.round(hash2(hx, 2, seed) * px(8))) {
    const r = hash2(hx, 3, seed), hy = hang;
    if (kind === 'cloth' || r < 0.3) { const c = CLOTH[Math.floor(r * CLOTH.length)], len = px(10) + Math.round(r * px(8)); P.rect(hx, hy, px(6), len, c); P.rect(hx + px(6) - 1, hy, 1, len, TIMBER[1]); P.rect(hx, hy, px(6), 1, TIMBER[2]); }
    else if (r < 0.65) { P.rect(hx + 2, hy, 1, px(4), TIMBER[1]); P.ellipse(hx + 2, hy + px(8), px(4), px(4), IRON[1]); P.rect(hx - 1, hy + px(5), px(4), 1, IRON[2]); P.put(hx, hy + px(7), IRON[3]); }
    else { P.rect(hx + 2, hy, 1, px(3), TIMBER[1]); for (let k = 0; k < 4; k++) P.rect(hx + (k % 2) * 2, hy + px(3) + k * 3, 3, 3, k % 2 ? CREAM[4] : CREAM[3]); }
  }
  // goods on the pavement in front
  const k0 = Math.round(hash2(seed, 5) * 3);
  if (k0 === 0) { barrel(P, x - px(10), BASE + px(3), px(18), px(26), z - 0.01, seed + 5); sack(P, x + w - px(6), BASE + px(3), px(16), px(18), z - 0.012, seed + 6); }
  else if (k0 === 1) { crate(P, x - px(8), BASE + px(3), px(22), px(16), z - 0.01, seed + 7); crate(P, x - px(5), BASE + px(3) - px(16), px(18), px(12), z - 0.012, seed + 8); sack(P, x + w - px(4), BASE + px(3), px(15), px(17), z - 0.012, seed + 9); }
  else { sack(P, x - px(12), BASE + px(3), px(16), px(18), z - 0.012, seed + 10); barrel(P, x + w - px(4), BASE + px(3), px(18), px(26), z - 0.01, seed + 11); basket(P, x + w - px(26), BASE + px(3), px(16), px(8), z - 0.014, RED, seed + 12); }
}

/** a string of unlit lanterns sagging between two anchors */
function lanterns(/** @type {any} */ P, /** @type {number} */ x0, /** @type {number} */ y0, /** @type {number} */ x1, /** @type {number} */ y1, /** @type {number} */ z, seed = 1) {
  const sag = Math.round((x1 - x0) * 0.1);
  P.brush({ z, occ: 0 });
  const yAt = (/** @type {number} */ x) => { const t = (x - x0) / (x1 - x0); return Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)); };
  for (let x = x0; x <= x1; x++) P.put(x, yAt(x), TIMBER[1]);
  const n = Math.max(1, Math.round((x1 - x0) / px(44)));
  for (let k = 1; k <= n; k++) {
    const lx = Math.round(x0 + (k - 0.5) * (x1 - x0) / n), ly = yAt(lx);
    P.brush({ z: z - 0.004, occ: 0 });
    P.rect(lx, ly, 1, px(5), IRON[1]);
    P.rect(lx - 3, ly + px(5), 7, 2, IRON[1]); P.rect(lx - 2, ly + px(5) + 2, 5, px(7), GLASS[3]); P.rect(lx - 1, ly + px(5) + 3, 1, px(5), GLOW[0]);
    P.rect(lx - 3, ly + px(5) + 2 + px(7), 7, 2, IRON[1]); P.put(lx, ly + px(5) + 4 + px(7), IRON[2]);
    P.rect(lx - 3, ly + px(5) + 2, 1, px(7), IRON[1]); P.rect(lx + 3, ly + px(5) + 2, 1, px(7), IRON[1]);
  }
}

/** smoke rising from (x, y) and drifting right: puffs that grow and pale, broken into wisps at the top */
function smoke(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ len, /** @type {number} */ z, seed = 1) {
  const F = new Plate(W, H);
  for (let k = 0; k < 26; k++) {
    const t = k / 26, cx = x + Math.round(t * t * len * 0.7 + Math.sin(t * 7 + seed) * px(4)), cy = y - Math.round(t * len);
    if (t > 0.6 && hash2(k, 1, seed) < 0.4) continue;
    const r = px(3) + Math.round(t * px(9)), tone = t < 0.25 ? 1 : t < 0.55 ? 2 : t < 0.8 ? 3 : 4;
    F.ellipse(cx, cy, r, Math.round(r * 0.8), tone);
    if (r > 4) F.ellipse(cx - Math.round(r * 0.3), cy - Math.round(r * 0.3), Math.round(r * 0.5), Math.round(r * 0.4), Math.min(4, tone + 1), true);
  }
  P.brush({ z, occ: 0, mat: { unlit: true } });
  F.flush(P, SMOKE);
  P.brush({ mat: null });
}

/** cobbles of the street: courses that grow toward the viewer, lit tops, dark joints */
function cobbles(/** @type {any} */ P, /** @type {any} */ mask, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ z, seed = 1) {
  P.brush({ z, occ: 0, nx: 0, ny: -0.6 });
  let y = y0, row = 0;
  while (y < y1) {
    const t = (y - y0) / Math.max(1, y1 - y0), rh = 4 + Math.round(t * 2);
    let x = -Math.round(hash2(row, 1, seed) * 10);
    while (x < W) {
      const sw = Math.round((5 + t * 3) + hash2(x, row, seed) * (4 + t * 3));
      if (hash2(x, row + 7, seed) < 0.94) {
        const tone = 3 + (hash2(x, row + 3, seed) < 0.22 ? 1 : hash2(x, row + 4, seed) < 0.22 ? -1 : 0);
        for (let j = 0; j < rh - 1; j++) for (let i = 0; i < sw - 1; i++) {
          if ((i === 0 || i === sw - 2) && (j === 0 || j === rh - 2)) continue;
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
  // ---- ground: flagged pavement before the houses, the kerb, the cobbled road, a front kerb strip
  const plane = formPlane({ origin: [0, BASE], pitch: 72, horizon: px(200) });
  const pave = shapeRect(0, BASE - px(14), W, KERB - BASE + px(14));
  paintSurface(P, pave, plane, { ramp: STONE, body: 4, pattern: patternOf('tiles', { cell: [px(18), px(5)], seed: 101 }), occ: 0, seed: 101 }, { z: ZP.pave });
  const road = shapeRect(0, KERB, W, ROAD_B - KERB + 2);
  paintSurface(P, road, plane, { ramp: SOIL, body: 2, occ: 0, seed: 102 }, { z: ZP.road, ztest: false });
  cobbles(P, road, KERB + 1, ROAD_B + 2, ZP.road - 0.004, 103);
  beam(P, 0, KERB, W, KERB, 3, ZP.road - 0.008, 104, STONE, 5);           // the kerb's lit edge
  const front = shapeRect(0, ROAD_B + 1, W, H - ROAD_B - 1);
  paintSurface(P, front, plane, { ramp: STONE, body: 3, pattern: patternOf('tiles', { cell: [px(22), px(7)], seed: 105 }), occ: 0, seed: 105 }, { z: ZP.front, ztest: false });
  beam(P, 0, ROAD_B + 1, W, ROAD_B + 1, 2, ZP.front - 0.004, 106, STONE, 5);

  // ---- the left end (from the village square): open; a bollard, a water trough, a barrel
  block(P, mx(30), BASE - px(18), px(10), px(20), ZP.goods, 201, 5);
  block(P, mx(-40), BASE - px(14), px(56), px(16), ZP.goods, 202, 4);
  barrel(P, mx(48), BASE + px(3), px(18), px(26), ZP.goods, 203);

  // ---- house A: stone ground floor, close-studded upper floors with teal shutters, a weatherboarded gable
  const A = townHouse(P, mx(76), px(118), { ground: px(84), floors: [px(56), px(50)], jetty: px(5), stone: true, roofH: px(58), z: ZP.wall + 0.012, seed: 301, door: px(20), chimney: px(20),
    pattern: 'close', win: { n: 2, w: px(14), h: px(22), shutters: TEAL }, gableStyle: 'boards' });
  windowAt(P, mx(76) + px(74), BASE - px(64), px(18), px(26), ZP.wall + 0.012, { shutters: TIMBER });

  // ---- the smithy: a low stone workshop, an open forge bay with a glowing hearth, a pent roof, the chimney smoking
  const sX = mx(204), sW = px(226), sH = px(104);
  P.brush({ z: ZP.wall + 0.016, occ: 0 });
  buildWall(P, sX, BASE - sH, sW, sH, { ramp: STONE, body: 4, courses: 'block', pitch: px(8), shadow: 1, eave: 2, plinth: px(5), seed: 401, openings: [] });
  const bx = sX + px(28), bw = px(104), bh = px(74);
  paintSurface(P, shapeRect(bx, BASE - bh, bw, bh), formFlat(), { ramp: TIMBER, body: 0, occ: 0, seed: 402 }, { z: ZP.wall + 0.014, ztest: false });
  beam(P, bx - 4, BASE - bh - 3, bx + bw + 4, BASE - bh - 3, px(7), ZP.wall + 0.004, 403, TIMBER, 2);
  beam(P, bx - 2, BASE - bh, bx - 2, BASE, px(5), ZP.wall + 0.004, 404, TIMBER, 2); beam(P, bx + bw + 1, BASE - bh, bx + bw + 1, BASE, px(5), ZP.wall + 0.004, 405, TIMBER, 2);
  // the hearth: a stone bed at the back, its hood rising into the chimney, a mound of coals and an orange fire on it.
  // The warmth is in the art (the coals' and the spill's value steps); the forge light only adds to it
  const hx = bx + px(18), hw = px(46), hy = BASE - px(30), fcx = hx + hw / 2, fcy = hy - px(6);
  // the fire's spill on the soot-dark back wall: three warm steps with dithered edges, climbing under the hood and
  // ragged (a low noise bends its edge: no clean disc)
  P.brush({ z: ZP.wall + 0.013, occ: 0 });
  for (let y = BASE - bh; y < BASE; y++) for (let x = bx; x < bx + bw; x++) {
    const up = y < fcy ? 0.8 : 1, d = Math.hypot((x - fcx) / px(40), (y - fcy) / (px(30) / up)) * (0.85 + 0.3 * valueNoise(x / px(9), y / px(7), 408));
    if (d >= 1) continue;
    const s = ditherStep(x, y, (1 - d) * 3.1, { width: 0.5 });
    if (s > 0) P.put(x, y, EMBER[Math.min(2, s - 1)]);
  }
  block(P, hx, hy, hw, px(30), ZP.wall + 0.01, 406, 2);
  P.brush({ z: ZP.wall + 0.0095, occ: 0 });                  // the hearth's lip lit by the fire
  P.rect(hx + 1, hy, hw - 2, 2, FIRE[2]); P.rect(hx + 1, hy + 2, hw - 2, 1, FIRE[1]);
  // the ash pit: one low, wide mouth left of centre with a sloping head, a ragged band of embers at its back (one
  // line, no separate spots), grey ash spilling over its lip and drifting right across the floor
  const apx = hx + px(6), apy = BASE - px(12), apw = px(20), aph = px(8);
  for (let j = 0; j < aph; j++) for (let i = 0; i < apw; i++) {
    if (i < 3 - j || i > apw - 1 - Math.max(0, 4 - j * 2)) continue;   // the head: a short slope left, a longer one right
    const ember = j >= aph - 3 - (hash2(i >> 1, 1, 420) < 0.45 ? 1 : 0) - (i > apw * 0.55 ? 1 : 0);
    const t = !ember ? (j < 2 ? 0 : 1) : 2 + (hash2(i, j, 421) < 0.35 && j < aph - 1 ? 1 : 0);
    P.brush({ z: ZP.wall + 0.0095, occ: 0, emis: t >= 3 ? 40 : t === 2 ? 15 : 0 });
    P.put(apx + i, apy + j, FIRE[t]);
  }
  P.brush({ z: ZP.wall + 0.009, occ: 0, emis: 0 });
  for (let i = -px(2); i < apw + px(12); i++) {               // the ash lip and its drift on the floor
    const u = (i + px(2)) / (apw + px(14)), h = Math.max(0, Math.round((1 - u) * 3 * Math.sin(Math.PI * Math.min(1, u * 1.6)) + hash2(i, 2, 422) * 1.2));
    for (let j = 0; j < h; j++) P.put(apx + i, BASE - 1 - j, j === h - 1 ? SMOKE[3] : SMOKE[1 + (hash2(i, j, 423) < 0.5 ? 1 : 0)]);
  }
  // a coal bucket at the hearth's left foot, a poker leaning on its left side (iron)
  const bkx = hx - px(14);
  paintSurface(P, shapePoly([bkx, BASE - px(9), bkx + px(10), BASE - px(9), bkx + px(9), BASE, bkx + 1, BASE]), formRound({ of: 'cylinder', box: [bkx, BASE - px(9), px(10), px(9)], light: [1, -0.4] }),
    { ramp: IRON, body: 2, occ: 0, seed: 424 }, { z: ZP.wall + 0.008, ztest: false });
  P.brush({ z: ZP.wall + 0.0075, occ: 0 });
  P.rect(bkx, BASE - px(9), px(10), 1, IRON[3]); P.rect(bkx + 1, BASE - px(10), px(8), 1, FIRE[0]); P.rect(bkx + 2, BASE - px(11), px(3), 1, FIRE[0]);
  for (let k = 0; k < 2; k++) P.rect(bkx + 1, BASE - px(9) + px(3) + k * px(3), px(8), 1, IRON[1]);
  beam(P, hx - px(3), BASE, hx + px(4), hy - px(6), 2, ZP.wall + 0.007, 425, IRON, 2);
  P.brush({ z: ZP.wall + 0.0065, occ: 0 }); P.rect(hx + px(3), hy - px(8), px(3), 2, IRON[2]);
  const hood = shapePoly([hx + px(12), BASE - bh, hx + hw - px(12), BASE - bh, hx + hw + px(2), hy - px(24), hx - px(2), hy - px(24)]);
  paintSurface(P, hood, formBevel(hood, { width: 2, profile: 'round' }), { ramp: STONE, body: 2, pattern: patternOf('courses', { cell: [px(8), px(5)], jitter: 0.3, seed: 406 }), occ: 0, seed: 406 }, { z: ZP.wall + 0.009, ztest: false });
  beam(P, hx - px(4), hy - px(23), hx + hw + px(4), hy - px(23), px(4), ZP.wall + 0.008, 407, STONE, 3);
  P.brush({ z: ZP.wall + 0.0075, occ: 0 }); P.rect(hx - px(3), hy - px(21), hw + px(6), 1, FIRE[2]);   // the hood's underside catching the fire
  // the coals: a low mound, dark ash on its crown and at its ends, glowing orange in the middle (lumps, dark seams)
  const cx0 = hx + px(3), cw = hw - px(6), mound = (/** @type {number} */ u) => 2 + Math.round(Math.sin(Math.PI * u) * px(3));
  for (let i = 0; i < cw; i++) {
    const u = (i + 0.5) / cw, hm = mound(u), heat = 1 - Math.abs(2 * u - 1) ** 1.4;
    for (let j = 0; j < hm; j++) {
      const lump = hash2(Math.floor((i + (j & 2)) / 3), j >> 1, 418), seam = (i + (j >> 1) * 2) % 3 === 0;
      const t = Math.max(0, Math.min(4, Math.round(heat * 3.3 + lump * 1.2 - 0.4 - (j === hm - 1 ? 1.2 : 0) - (seam ? 1.3 : 0))));
      P.brush({ z: ZP.wall + 0.007, occ: 0, emis: t >= 3 ? 60 : t === 2 ? 25 : 0 });
      P.put(cx0 + i, hy - 1 - j, FIRE[t]);
    }
  }
  // the fire: tongues of orange with a yellow inside, tips breaking off; a pale centre of 2 px only (brightest #ffcc78)
  P.brush({ z: ZP.wall + 0.006, occ: 0, emis: 100 });
  const tongues = [[0.18, 0.4, 4], [0.32, 0.68, 6], [0.48, 1, 8], [0.63, 0.78, 6], [0.78, 0.48, 4], [0.9, 0.26, 3]];
  let core = [0, 0];
  for (const [k, [u, hs, w0]] of tongues.entries()) {
    const fx = Math.round(cx0 + u * cw), fh = Math.round(px(15) * hs * (0.85 + 0.3 * hash2(k, 1, 419))), fb = hy - mound(u);
    for (let j = 0; j < fh; j++) {
      const v = j / fh, half = Math.max(0, Math.round((w0 / 2) * (1 - v ** 1.2))), lean = Math.round(Math.sin(v * 2.6 + k) * v * 1.6);
      for (let i = -half; i <= half; i++) {
        const edge = Math.abs(i) === half || v > 0.8, inner = Math.abs(i) <= half - 2 && v < 0.55;
        P.put(fx + i + lean, fb - j, edge ? FIRE[4] : inner ? FIRE[6] : FIRE[5]);
      }
    }
    if (k % 2 === 0 && fh > 4) P.put(fx + Math.round(Math.sin(2.6 + k) * 1.6), fb - fh - 2, FIRE[4]);   // a flame tip breaking off
    if (hs === 1) core = [fx, fb];
  }
  P.put(core[0], core[1] - 2, FIRE[7]); P.put(core[0], core[1] - 3, FIRE[7]);
  P.brush({ emis: 0 });
  // the pool stays inside the bay (outer step ~1.07 × radius: short of the jambs and the lintel); the light thrown out
  // of the doorway onto the pavement and the road is painted (doorSpill, at the end), so no disc edge lands on the
  // façade or the road
  LIGHTS.push({ name: 'forge', x: Math.round(fcx), y: fcy, color: FORGE, intensity: 1.0, radius: px(36) });
  // tools on the wall, a grindstone, the pent roof over the bay
  P.brush({ z: ZP.wall + 0.012, occ: 0 });
  for (let k = 0; k < 5; k++) { const tx = bx + px(74) + k * px(5); P.rect(tx, BASE - bh + px(12), 1, px(16) + (k % 2) * px(5), IRON[2]); P.rect(tx - 1, BASE - bh + px(12), 3, 2, IRON[1]); }
  P.brush({ z: ZP.roof + 0.016, occ: 0 });
  buildRoof(P, { x: sX - px(6), y: BASE - sH - px(44), w: sW + px(12), h: px(46), kind: 'slope', top: [px(4), px(4)], ramp: ROOF, rows: 'shingle', seed: 408 });
  P.brush({ z: ZP.stall, occ: 0 });
  buildRoof(P, { x: bx - px(10), y: BASE - bh - px(20), w: bw + px(20), h: px(16), kind: 'slope', top: [0, 0], rows: 'plank', ramp: TIMBER, seed: 409 });
  beam(P, bx - px(6), BASE - bh - px(4), bx - px(6), BASE + 2, px(4), ZP.stall + 0.002, 410, TIMBER, 2);
  beam(P, bx + bw + px(6), BASE - bh - px(4), bx + bw + px(6), BASE + 2, px(4), ZP.stall + 0.002, 411, TIMBER, 2);
  const chX = sX + px(42);
  block(P, chX, BASE - sH - px(86), px(20), px(60), ZP.roof + 0.004, 412);
  block(P, chX - 2, BASE - sH - px(88), px(24), px(5), ZP.roof, 413, 6);
  smoke(P, chX + px(10), BASE - sH - px(92), px(120), ZP.roof - 0.01, 414);
  // the anvil on its stump and the quench tub, out on the pavement
  const ax = mx(296);
  barrel(P, ax, BASE + px(3), px(16), px(14), ZP.goods - 0.004, 415);
  P.brush({ z: ZP.goods - 0.008, occ: 0 });
  const anvil = shapePoly([ax - px(6), BASE - px(18), ax + px(22), BASE - px(18), ax + px(18), BASE - px(14), ax + px(12), BASE - px(14), ax + px(12), BASE - px(11), ax + px(4), BASE - px(11), ax + px(4), BASE - px(14), ax, BASE - px(14)]);
  paintSurface(P, anvil, formBevel(anvil, { width: 1, profile: 'round' }), { ramp: IRON, body: 1, occ: 0, light: { gloss: 0.5 }, seed: 416 }, { z: ZP.goods - 0.008, ztest: false });
  P.brush({ z: ZP.goods - 0.009, occ: 0 }); P.rect(ax - px(4), BASE - px(18), px(24), 1, IRON[3]);
  barrel(P, mx(392), BASE + px(3), px(22), px(20), ZP.goods - 0.004, 417);
  P.brush({ z: ZP.goods - 0.006, occ: 0 }); P.rect(mx(394), BASE + px(3) - px(20), px(18), 2, GLASS[1]);

  // ---- the market: houses with shops, canopies and stalls (the merchant stands about map x 820)
  // Every façade has its own grammar (frame pattern, windows, jetty, colour, height, roof, shop dressing):
  // B the potter (ochre, St Andrew's crosses, deep jetty, a ribbon window, a hoist gable), C the baker (stone + rose
  // plaster, square panels, arched leaded windows with flower boxes, a tall plain gable), D the draper (cream, chevron
  // braces, small windows, a hipped eave roof with a dormer), E the fruiterer (low, rendered ochre, an oriel, a plank awning)
  const B = townHouse(P, mx(442), px(160), { ground: px(86), floors: [px(56), px(50)], jetty: px(10), roofH: px(66), z: ZP.wall, seed: 501, shop: true, plaster: OCHRE,
    pattern: 'cross', groundPattern: 'close', win: { shape: 'band', n: 1, w: px(46), h: px(20) }, hoist: true });
  stall(P, mx(458), px(128), 'pots', ZP.stall - 0.004, 503, canopy(P, mx(452), BASE - px(82), px(140), px(28), [RED, CREAM], ZP.stall, 502));
  shopSign(P, B.x0 + px(14), BASE - px(86) - px(40), 'pot', 'round', ZP.line, 504, 1);
  const C = townHouse(P, mx(608), px(150), { ground: px(84), floors: [px(66)], jetty: px(4), stone: true, roofH: px(84), z: ZP.wall + 0.01, seed: 601, shop: true, chimney: px(118), plaster: ROSE,
    pattern: 'grid', win: { shape: 'arched', n: 2, w: px(16), h: px(30), box: true }, gableStyle: 'plain' });
  stall(P, mx(622), px(122), 'bread', ZP.stall - 0.006, 603, canopy(P, mx(616), BASE - px(78), px(134), px(28), [MUSTARD, CREAM], ZP.stall - 0.002, 602, { valance: 'straight', stripe: px(22) }));
  shopSign(P, C.x1 - px(10), BASE - px(84) - px(36), 'loaf', 'rect', ZP.line, 604, -1);
  const D = townHouse(P, mx(764), px(136), { ground: px(88), floors: [px(54), px(46)], jetty: px(8), roofH: px(56), gable: false, roofKind: 'hip', dormer: true, z: ZP.wall + 0.004, seed: 701, shop: true, plaster: CREAM,
    pattern: 'chevron', groundPattern: 'grid', win: { shape: 'small', n: 3, w: px(12), h: px(14) } });
  stall(P, mx(776), px(110), 'cloth', ZP.stall - 0.008, 703, canopy(P, mx(770), BASE - px(84), px(122), px(28), [ORANGE, CREAM], ZP.stall - 0.004, 702, { valance: 'zigzag', stripe: px(9) }));
  shopSign(P, D.x1 - px(8), BASE - px(88) - px(36), 'cloth', 'shield', ZP.line, 704, -1);
  // the alley (map x 900-1054): wide open to the town behind, the far roofs, the spire and the low sun; a sack and a
  // crate at its mouth, against the walls
  sack(P, mx(908), BASE + px(2), px(14), px(16), ZP.goods, 801);
  crate(P, mx(1034), BASE + px(3), px(16), px(12), ZP.goods, 802);
  const E = townHouse(P, mx(1054), px(96), { ground: px(84), floors: [px(46)], jetty: 0, roofH: px(44), z: ZP.wall + 0.008, seed: 901, shop: true, plaster: OCHRE,
    pattern: 'plain', groundPattern: 'plain', oriel: true, gableStyle: 'boards' });
  stall(P, mx(1064), px(76), 'veg', ZP.stall - 0.006, 903, plankAwning(P, mx(1060), BASE - px(84), px(84), ZP.stall - 0.002, 902));
  shopSign(P, E.x0 + px(8), BASE - px(84) - px(34), 'apple', 'round', ZP.line, 904, 1);

  // ---- the inn: wide, stone below with lit windows and a lit door (the innkeeper stands about map x 1280), a hanging sign
  const iX = mx(1158), iW = px(240);
  const I = townHouse(P, iX, iW, { ground: px(88), floors: [px(60), px(56)], jetty: px(8), stone: true, roofH: px(64), gable: false, z: ZP.wall + 0.002, seed: 1001, door: px(106), lit: true, wins: 3, chimney: px(190) });
  windowAt(P, iX + px(26), BASE - px(66), px(26), px(30), ZP.wall + 0.002, { lit: true });
  windowAt(P, iX + px(176), BASE - px(66), px(26), px(30), ZP.wall + 0.002, { lit: true });
  // both pools lie low and wide (aspect < 1) on the threshold and the bench under the window: light falling out of the
  // door and the window onto the pavement, no disc on the wall. The windows' light on the walls is painted
  // (windowGlow, at the end). A lit crack under the door: the inn light's own emitter, so it keeps the play band
  // (a light takes the band of its nearest emitter; without it a lit window of the village behind was nearer)
  P.brush({ z: ZP.wall - 0.012, occ: 0, emis: 60 }); P.rect(iX + px(108), BASE - 1, px(26), 1, GLOW[2]); P.brush({ emis: 0 });
  LIGHTS.push({ name: 'inn', x: iX + px(121), y: BASE - px(4), color: INN, intensity: 0.7, radius: px(38), aspect: 0.4 });
  LIGHTS.push({ name: 'innwin', x: iX + px(39), y: BASE - px(16), color: INN, intensity: 0.5, radius: px(26), aspect: 0.5, soft: true });
  // the sign: an iron bracket out from the wall, a board on two rings, a tankard painted on it (no lettering)
  const sy = BASE - px(118), sx0 = iX + px(60);
  P.brush({ z: ZP.line, occ: 0 });
  P.rect(sx0 - px(40), sy, px(42), 2, IRON[1]); beam(P, sx0 - px(6), sy + 2, sx0, sy + px(14), 2, ZP.line, 1101, IRON, 1);
  P.rect(sx0 - px(36), sy + 2, 1, px(5), IRON[2]); P.rect(sx0 - px(10), sy + 2, 1, px(5), IRON[2]);
  const board = shapeRect(sx0 - px(42), sy + px(7), px(38), px(26));
  paintSurface(P, board, formBevel(board, { width: 2, profile: 'round' }), { ramp: TIMBER, body: 2, pattern: patternOf('boards', { along: 'u', cell: [px(40), px(6)], seed: 1102 }), occ: 0, seed: 1102 }, { z: ZP.line - 0.004, ztest: false });
  P.brush({ z: ZP.line - 0.008, occ: 0 });
  P.rect(sx0 - px(42), sy + px(7), px(38), 1, IRON[1]); P.rect(sx0 - px(42), sy + px(32), px(38), 1, IRON[0]); P.rect(sx0 - px(42), sy + px(7), 1, px(26), IRON[1]); P.rect(sx0 - px(5), sy + px(7), 1, px(26), IRON[0]);
  const tx = sx0 - px(30), ty = sy + px(12);
  P.brush({ z: ZP.line - 0.03 });   // in front of the board's bevel relief
  P.rect(tx, ty, px(12), px(15), MUSTARD[3]); P.rect(tx, ty, px(12), 2, CREAM[4]); P.rect(tx + px(12), ty + px(3), px(4), 2, MUSTARD[2]); P.rect(tx + px(14), ty + px(3), 2, px(8), MUSTARD[2]); P.rect(tx + px(12), ty + px(10), px(4), 2, MUSTARD[2]);
  for (const k of [0, 1]) { P.rect(tx + px(3) + k * px(5), ty + px(3), 1, px(11), MUSTARD[1]); }
  // barrels by the inn's door, a bench
  barrel(P, iX + px(148), BASE + px(3), px(18), px(26), ZP.goods, 1103); barrel(P, iX + px(166), BASE + px(3), px(18), px(26), ZP.goods - 0.002, 1104); barrel(P, iX + px(157), BASE + px(3) - px(26), px(18), px(24), ZP.goods - 0.004, 1105);
  beam(P, iX + px(14), BASE - px(14), iX + px(64), BASE - px(14), px(4), ZP.goods, 1106, TIMBER, 3);
  beam(P, iX + px(18), BASE - px(12), iX + px(18), BASE + 2, 3, ZP.goods + 0.002, 1107); beam(P, iX + px(60), BASE - px(12), iX + px(60), BASE + 2, 3, ZP.goods + 0.002, 1108);

  // ---- house F: narrow, tall rose gable, St Andrew's crosses, flower boxes, a pottery stall under a red-orange canopy
  const F = townHouse(P, mx(1404), px(126), { ground: px(84), floors: [px(58), px(52)], jetty: px(6), roofH: px(66), z: ZP.wall + 0.01, seed: 1201, shop: true, plaster: ROSE,
    pattern: 'cross', groundPattern: 'close', win: { n: 1, w: px(20), h: px(26), box: true } });
  stall(P, mx(1418), px(98), 'pots', ZP.stall - 0.006, 1203, canopy(P, mx(1412), BASE - px(78), px(110), px(28), [ORANGE, RED], ZP.stall - 0.002, 1202, { stripe: px(10) }));
  shopSign(P, F.x1 - px(10), BASE - px(84) - px(38), 'jug', 'shield', ZP.line, 1204, -1);
  // the right end (towards the village gate): open; a lamp post, crates
  beam(P, mx(1590), BASE - px(80), mx(1590), BASE + px(2), px(4), ZP.goods, 1301, IRON, 1);
  P.brush({ z: ZP.goods - 0.004, occ: 0 }); P.rect(mx(1584), BASE - px(92), px(13), 2, IRON[1]); P.rect(mx(1586), BASE - px(90), px(9), px(10), GLASS[3]); P.rect(mx(1584), BASE - px(80), px(13), 2, IRON[1]); P.rect(mx(1588), BASE - px(95), px(5), 3, IRON[1]);
  crate(P, mx(1556), BASE + px(3), px(22), px(16), ZP.goods, 1302); crate(P, mx(1560), BASE + px(3) - px(16), px(16), px(12), ZP.goods - 0.002, 1303);

  // ---- lantern strings along the street, from house to house
  // (high enough that the lowest lantern clears the canopies, which start at BASE - 80)
  // (none across the alley: its vista stays open)
  const spans = [[A.x1 - px(4), BASE - px(150), B.x0 + px(8), BASE - px(142)], [B.x0 + px(40), BASE - px(140), C.x0 + px(36), BASE - px(146)],
    [C.x0 + px(70), BASE - px(146), D.x1 - px(20), BASE - px(142)], [I.x1 - px(10), BASE - px(146), F.x1 - px(12), BASE - px(140)]];
  spans.forEach(([x0, y0, x1, y1], k) => lanterns(P, x0, y0, x1, y1, ZP.line, 1400 + k));

  // ---- painted light: the forge's glow thrown out of the doorway, the inn's windows on their walls
  doorSpill(P, Math.round(fcx), fcy, bx, bx + bw, BASE - px(2), ROAD_B + px(2));
  for (const [wx, wy, ww, wh, k] of [[iX + px(26), BASE - px(66), px(26), px(30), 2], [iX + px(176), BASE - px(66), px(26), px(30), 2],
    [iX + px(106), BASE - px(84), px(30), px(8), 1], [iX + px(47), BASE - px(133), px(18), px(24), 1]]) windowGlow(P, wx, wy, ww, wh, k);   // ground windows, fanlight, the lit upstairs window
  bakeOcclusion(P, { reach: px(4), contact: 0.8, crevice: 0.5 });
}

/** warm an existing px toward the fire's orange by `k` steps: painted light (the albedo carries it, a scene light only adds) */
function warmPx(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ k) {
  if (k <= 0 || !P.has(x, y)) return;
  const i = (y * P.w + x) * 4, a = P.albedo, m = 0.17 * k, g = 1 + 0.04 * k, F = [0xf4, 0x96, 0x2e];
  const c = (/** @type {number} */ j) => Math.min(255, Math.round((a[i + j] + (F[j] - a[i + j]) * m) * g));
  P.tint(x, y, (c(0) << 16) | (c(1) << 8) | c(2));
}

/** light from (lx, ly) thrown through an opening x0..x1 whose sill is the row `top`, on the rows top..y1: a trapezoid
 *  between the jambs' shadow lines, fading toward the viewer, in two warm steps with dithered edges */
function doorSpill(/** @type {any} */ P, /** @type {number} */ lx, /** @type {number} */ ly, /** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ top, /** @type {number} */ y1) {
  for (let Y = top; Y < y1; Y++) {
    const s = (Y - ly) / (BASE - ly), xl = lx + (x0 - lx) * s, xr = lx + (x1 - lx) * s, t = (Y - top) / (y1 - top);
    for (let X = Math.floor(xl) - px(10); X <= Math.ceil(xr) + px(10); X++) {
      const e = Math.min(smooth((X - xl) / px(16) + 0.5), smooth((xr - X) / px(16) + 0.5));
      const c = Math.max(0, 1 - Math.abs(X - lx) / ((xr - xl) / 2 + px(12)));
      warmPx(P, X, Y, ditherStep(X, Y, e * (1 - t) ** 1.2 * (0.55 + 0.45 * c) * 2.2, { width: 0.6 }));
    }
  }
}

/** window-cast light: a soft rectangle round a lit window (the glass left as it is), longer below the sill, its edge
 *  dithered; `steps` 1 or 2 */
function windowGlow(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, steps = 2) {
  const side = px(7), below = px(16);
  for (let Y = y - side; Y < y + h + below; Y++) for (let X = x - side; X < x + w + side; X++) {
    if (X > x && X < x + w - 1 && Y > y && Y < y + h - 1) continue;
    const dx = Math.max(x - X, X - (x + w - 1), 0) / side, dy = Y < y ? (y - Y) / side : Y > y + h - 1 ? (Y - (y + h - 1)) / below : 0;
    warmPx(P, X, Y, ditherStep(X, Y, (1 - Math.max(dx, dy)) * steps * 1.1, { width: 0.6 }));
  }
}

/** @param {any} ctx  the foreground: a low strip of the near kerb, straw and a few cobbles along the bottom edge (unlit tones) */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });
  // an unbroken low lip (2..4 px) so the strip never ends inside the camera's travel (gate scroll-cover)
  for (let x = 0; x < W; x++) { const h = 2 + Math.round(valueNoise(x * 0.12, 0.5, 1000) * 2); N.rect(x, H - h, 1, h, (x >> 2) % 3 ? COBBLE[1] : COBBLE[2]); N.put(x, H - h, COBBLE[3]); }
  for (let x = 0; x < W; x += px(5)) {
    const g = valueNoise(x * 0.02, 0.5, 1001);
    if (g < 0.55) continue;
    const sw = px(7) + Math.round(hash2(x, 1, 1002) * px(6)), sh = px(4) + Math.round(hash2(x, 2, 1002) * px(3));
    N.rect(x, H - sh, sw, sh, COBBLE[2]); N.rect(x + 1, H - sh, sw - 2, 1, COBBLE[4]); N.rect(x, H - 1, sw, 1, COBBLE[0]);
    if (hash2(x, 3, 1002) < 0.4) for (let k = 0; k < 5; k++) N.rect(x + sw + k * 2, H - 3 - (k % 3), 2, 1, MUSTARD[3 + (k % 2)]);
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 9,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      LIGHTS.length = 0;
      const baked = bakeScene({ seed: 9, view: [W, H], size: [W, H], layers: STACK.layers, stages: [
        { name: 'sky', layer: 'sky', paint: paintSky }, { name: 'far', layer: 'far', paint: paintFar }, { name: 'hills', layer: 'hills', paint: paintHills },
        { name: 'village', layer: 'village', paint: paintVillage }, { name: 'play', layer: 'surface', paint: paintPlay }, { name: 'fore', layer: 'fore', paint: paintFore },
      ] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('market'); app.setLayers(baked);
    },
    update() {}, time() {},
    render(/** @type {any} */ r) {
      for (const l of LIGHTS) r.addLight({ name: l.name, x: l.x, y: l.y, color: l.color, intensity: l.intensity, radius: l.radius, kind: 'point', important: !l.soft, soft: !!l.soft, aspect: l.aspect ?? 1 });
    },
    inspect: () => ({ palette: BUDGET.count, still: true }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) { PXH.palette = () => buildPalette({ ramps: RAMPS }); PXH.lights = () => LIGHTS.map((l) => ({ ...l, kind: 'point' })); }
app.start();
