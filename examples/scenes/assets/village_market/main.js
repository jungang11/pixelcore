// @ts-check
// RPG village, map 2: the market street on a hot late afternoon (static wide background, 05 §13.4 / §13.5; scene
// lights §13.6). Tall narrow timber-framed houses packed together with jettied upper floors, striped canopies over
// stalls of crates, pots, barrels, sacks and cloth, strings of unlit lanterns, the smithy's open forge and its smoke,
// the inn with lit windows and a hanging sign, a warm hazy alley vista. Same frame and layer stack as village_square
// (map 1): scroll x 1000, six layers at the same parallax, the road band y 306-340. Nothing moves.
// Everything on the play layer is placed in MAP px: map x 0 = the left end of the play layer's scroll window.
import {
  createApp, withUrlEnv, mergeEnv, setFrame, bakeScene, layerStack, Z, rampFrom, buildPalette, registerPalette, paletteBudget,
  hexToLinear, airRamps, mixRamps, litRamp, keyLight, hash2, valueNoise, shapeRect, shapePoly, shapeEllipse, shapeOp,
  formFlat, formPlane, formRound, formBevel, formRidged, patternOf, paintSurface, skyGradient, Plate, bakeOcclusion,
  buildWall, buildRoof, ridgeline,
} from './engine/pixelcore.js';

const VW = 640, H = 360, SCROLL = 1000;
const W = Number(new URLSearchParams(location.search).get('width')) || VW, S = setFrame(W, H), px = S.px;
const OX = Math.round((W - VW) / 2);                 // the 640 px view at rest starts here
const PLAY_W = VW + 2 * Math.ceil((SCROLL + 2) / 2); // the play layer's scroll window (pxa scrollMargin(1, x))
const PL = Math.round((W - PLAY_W) / 2);             // map x 0 in bake px
const mx = (/** @type {number} */ m) => PL + m;

// ---- depth: as village_square (three planes behind the play layer, one framing plane in front)
const ZB = { village: 0.72, hills: 0.82, far: 0.92 };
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
const CLOTH = [0x3c5a6a, 0x5a7c86, 0x6a4a7a, 0x8a6a96, 0x5a6a2a, 0x7e8a3c];
const OLIVE = rampFrom([0x262814, 0x42441e, 0x62622c, 0x868040], 5);
const GLASS = [0x1e120c, 0x341e14, 0x50301e, 0x76502e];
const IRON = [0x1c1614, 0x342a26, 0x544640, 0x76665c];
const GLOW = [0xa8401a, 0xe07028, 0xffa040, 0xffd078, 0xfff0c0];
const SMOKE = [0x5a4a44, 0x76645a, 0x968274, 0xb4a08e];

// ---- light: a low hot sun from the right, warm fill, deep brown darks; the forge and the inn as lamps
const SUNC = hexToLinear(0xffc890), FORGE = hexToLinear(0xff8a3c), INN = hexToLinear(0xffb060);
const AMB = [0.34, 0.25, 0.19];
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'market', sun: { color: SUNC, intensity: 1.0 }, ambient: { near: AMB, far: [0.62, 0.48, 0.36] },
  gi: { sky: [0.2, 0.15, 0.1], emissiveGain: 1.6 }, bloom: { threshold: 0.9, intensity: 0.8, radius: S.len(6), halo: 0 }, lights: { breath: 0, dither: 0, wobble: 0 },
  grade: { dither: 0, ditherFar: 0 }, litClamp: 0.9, emissiveGain: 0.5,
}, keyLight({ azimuth: 50, elevation: 26 }))));
const LO = { steps: 5, from: 0, to: 1, litClamp: 0.9, fill: AMB };
const forgeCore = FORGE.map((c) => c * 1.8 * 2.5);
const slice = (/** @type {number[]} */ r, /** @type {number} */ b, n = 2) => r.slice(Math.max(0, b - n), b + n + 1);
const RAMPS = [SKY, FARH, HILLT, HAZE, PLASTER, TIMBER, ROOF, STONE, COBBLE, SOIL, RED, ORANGE, MUSTARD, CREAM, CLOTH, OLIVE, GLASS, IRON, GLOW, SMOKE,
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
const SUN_XY = [OX + 330, 250];
const LIGHTS = /** @type {{ name: string, x: number, y: number, color: number[], intensity: number, radius: number, soft?: boolean }[]} */ ([]);

// ---------------------------------------------------------------------------------------------------------------
/** @param {any} ctx */
function paintSky(ctx) {
  skyGradient(ctx.layers.sky, 0, 0, W, 300, SKY, { seam: 3, warp: 5, curve: 0.9, glow: { x: SUN_XY[0], y: SUN_XY[1], r: px(300), ry: px(150), steps: 2.5 }, seed: 1 });
}

/** a roofscape silhouette as tone indices: gables, ridges, chimneys and towers of a town seen far off */
function roofscape(/** @type {Plate} */ P, /** @type {number} */ base, /** @type {number} */ hMin, /** @type {number} */ hMax, /** @type {number} */ seed, /** @type {number[][]} */ towers) {
  let x = -px(10), k = 0;
  while (x < W) {
    const w = px(22) + Math.round(hash2(k, 1, seed) * px(36)), h = hMin + Math.round(hash2(k, 2, seed) * (hMax - hMin)), top = base - h;
    const gable = hash2(k, 3, seed) < 0.55, rh = Math.round(w * (gable ? 0.6 : 0.35));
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
  roofscape(P, px(250), px(14), px(34), 12, [[OX + px(360), px(16), px(70), px(40)], [OX + px(120), px(22), px(46), px(14)], [OX + px(620), px(20), px(56), px(18)]]);
  L.brush({ z: ZB.far, occ: 0, mat: { unlit: true } });
  P.flush(L, [FARH[1], FARH[2], FARH[3]]);
  L.brush({ mat: null });
}

/** @param {any} ctx  the nearer roofs of the town: gables and chimneys, the haze thick at their feet */
function paintHills(ctx) {
  const L = ctx.layers.hills, P = new Plate(W, H);
  roofscape(P, px(268), px(30), px(66), 21, [[OX + px(250), px(26), px(96), px(30)], [OX + px(700), px(30), px(84), px(26)], [OX - px(120), px(24), px(74), px(22)]]);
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
  const L = ctx.layers.village, z = ZB.village, base = px(300);
  let x = -px(20), k = 0;
  while (x < W + px(20)) {
    const w = px(40) + Math.round(hash2(k, 1, 61) * px(40)), h = px(70) + Math.round(hash2(k, 2, 61) * px(60)), y = base - h;
    const plaster = hash2(k, 3, 61) < 0.6, rh = Math.round(w * (0.45 + hash2(k, 4, 61) * 0.3));
    L.brush({ z: z + (k % 2) * 0.006, occ: 0 });
    const ops = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 2; c++) if (hash2(k * 7 + r, c, 62) < 0.7) ops.push({ x: Math.round(w * (0.22 + c * 0.42)), y: px(10) + r * px(26), w: px(6), h: px(9), kind: hash2(k + r, c, 63) < 0.15 ? 'lit' : 'window', color: GLOW[2], emis: 60 });
    buildWall(L, x, y, w, h, { ramp: plaster ? PLASTER : STONE, body: plaster ? 3 : 4, courses: plaster ? 'none' : 'block', pitch: px(5), side: px(5), sideOn: 'left', shadow: 1, eave: 2, deep: true, seed: 64 + k, openings: ops });
    if (plaster) for (let r = 1; r < 3; r++) { L.rect(x, y + r * px(26) - 1, w, 2, TIMBER[1]); }
    buildRoof(L, { x: x - 3, y: y - rh, w: w + 6, h: rh, kind: hash2(k, 5, 61) < 0.7 ? 'pitched' : 'slope', top: [px(6), px(6)], ramp: ROOF, rows: 'shingle', deep: true, seed: 70 + k });
    if (hash2(k, 6, 61) < 0.5) { const cx = x + Math.round(w * 0.3); L.brush({ z: z - 0.006 }); L.rect(cx, y - rh + px(4), px(5), px(14), STONE[3]); }
    x += w + Math.round(hash2(k, 7, 61) * px(6)); k++;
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

/** a window: a timber frame, small dark (or lit) panes, a sill, optional shutters */
function windowAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, o = /** @type {any} */ ({})) {
  P.brush({ z: z - 0.004, occ: 0, emis: 0 });
  P.rect(x - 1, y - 1, w + 2, h + 2, TIMBER[1]);
  if (o.lit) {
    P.brush({ z: z - 0.006, occ: 0, emis: 90 }); P.rect(x + 1, y + 1, w - 2, h - 2, GLOW[2]); P.rect(x + 2, y + 2, w - 4, (h >> 1) - 2, GLOW[3]);
    P.brush({ emis: 0 });
  } else {
    paintSurface(P, shapeRect(x + 1, y + 1, w - 2, h - 2), formFlat(), { ramp: GLASS, body: 1, occ: 0, light: { gloss: 0.3 }, seed: x }, { z: z - 0.006, ztest: false });
    P.brush({ z: z - 0.007 }); P.rect(x + 1, y + 1, w - 2, 1, GLASS[3]);
  }
  P.brush({ z: z - 0.008, occ: 0, emis: 0 });
  P.rect(x + (w >> 1) - 1, y + 1, 2, h - 2, TIMBER[2]); for (let yy = y + px(6); yy < y + h - 2; yy += px(6)) P.rect(x + 1, yy, w - 2, 1, TIMBER[2]);
  beam(P, x - 3, y + h + 1, x + w + 3, y + h + 1, 3, z - 0.01, x, TIMBER, 3);
  if (o.shutters) for (const sx of [x - Math.round(w * 0.5) - 2, x + w + 2]) {
    const sw = Math.round(w * 0.5), sh = shapeRect(sx, y, sw, h);
    paintSurface(P, sh, formRidged(formBevel(sh, { width: 1, profile: 'round' }), { along: 'u', period: 3, profile: 'round' }), { ramp: o.shutters, body: 3, occ: 0, seed: sx }, { z: z - 0.006, ztest: false });
  }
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

/** a plaster panel between timbers: posts at both ends and at `posts`, a mid rail, braces in some bays */
function framedPanel(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, o = /** @type {any} */ ({})) {
  paintSurface(P, shapeRect(x, y, w, h), formFlat(), { ramp: o.ramp ?? PLASTER, body: o.body ?? 3, wear: { amount: 0.2, step: -1 }, occ: 0, seed }, { z, ztest: false });
  const t = px(4), bays = o.bays ?? Math.max(2, Math.round(w / px(34)));
  for (let k = 0; k <= bays; k++) beam(P, x + Math.round(k * (w - t) / bays) + (t >> 1), y, x + Math.round(k * (w - t) / bays) + (t >> 1), y + h, t, z - 0.006, seed + k);
  if (o.rail !== false) beam(P, x, y + Math.round(h * 0.62), x + w, y + Math.round(h * 0.62), t - 1, z - 0.005, seed + 20);
  for (let k = 0; k < bays; k++) {
    if (hash2(k, 1, seed) < 0.45) continue;
    const bx0 = x + Math.round(k * (w - t) / bays) + t, bx1 = x + Math.round((k + 1) * (w - t) / bays), left = hash2(k, 2, seed) < 0.5;
    beam(P, left ? bx0 : bx1, y + Math.round(h * 0.62) - 1, left ? bx1 : bx0, y + 2, t - 1, z - 0.004, seed + 30 + k);
  }
}

/**
 * A tall narrow town house: a ground floor (stone, or timber with a shop opening), upper floors each jettied out over
 * the one below on a heavy beam and brackets, a gable (front) or an eave-side roof. Returns { top, x0, x1 } of the top floor.
 * @param {any} P @param {number} x @param {number} w
 * @param {{ ground: number, floors: number[], jetty: number, stone?: boolean, gable?: boolean, roofH: number, z: number, seed: number,
 *   shop?: boolean, door?: number, plaster?: number[], wins?: number, lit?: boolean, chimney?: number }} o
 */
function townHouse(P, x, w, o) {
  const z = o.z, seed = o.seed;
  // ground floor
  let y = BASE - o.ground;
  if (o.stone) { P.brush({ z: z + 0.004, occ: 0 }); buildWall(P, x, y, w, o.ground, { ramp: STONE, body: 4, courses: 'block', pitch: px(7), shadow: 1, plinth: px(4), seed, openings: [] }); }
  else framedPanel(P, x, y, w, o.ground, z + 0.004, seed, { ramp: o.plaster ?? PLASTER, rail: false });
  if (o.shop) {                                            // a shop opening: a dark interior behind the stall
    const sx = x + px(8), sw = w - px(16) - (o.door !== undefined ? px(40) : 0);
    paintSurface(P, shapeRect(sx, y + px(16), sw, o.ground - px(16)), formFlat(), { ramp: TIMBER, body: 1, pattern: patternOf('boards', { along: 'v', cell: [px(6), px(40)], seed }), occ: 0, seed }, { z: z + 0.002, ztest: false });
    beam(P, sx - 2, y + px(14), sx + sw + 2, y + px(14), px(5), z - 0.004, seed + 3, TIMBER, 2);
  }
  if (o.door !== undefined) doorAt(P, x + o.door, BASE, px(30), px(72), z, { lit: o.lit });
  // upper floors
  let xl = x, wl = w;
  for (const [i, fh] of o.floors.entries()) {
    const j = o.jetty;
    beam(P, xl - j - 2, y - 1, xl + wl + j + 2, y - 1, px(6), z - 0.012, seed + 40 + i, TIMBER, 2);   // the jetty beam
    for (let k = 0; k <= 3; k++) {                         // brackets under it
      const bx = xl + Math.round(k * (wl - 4) / 3) + 2;
      beam(P, bx, y + px(12), bx + (k < 2 ? -j : j), y + 2, 3, z - 0.008, seed + 50 + k, TIMBER, 2);
    }
    xl -= j; wl += 2 * j; y -= fh;
    framedPanel(P, xl, y, wl, fh, z - 0.002 - i * 0.002, seed + 60 + i * 9, { ramp: o.plaster ?? PLASTER });
    const nw = o.wins ?? (wl > px(120) ? 2 : 1);
    for (let k = 0; k < nw; k++) {
      const ww = px(18), wx = xl + Math.round((k + 1) * wl / (nw + 1)) - (ww >> 1);
      windowAt(P, wx, y + px(12), ww, Math.min(px(24), fh - px(26)), z - 0.006 - i * 0.002, { lit: o.lit && i === 0 && k === 0 });
    }
  }
  // the roof
  const ov = px(7);
  P.brush({ z: z + 0.006, occ: 0 });
  if (o.gable !== false) {
    buildRoof(P, { x: xl - ov, y: y - o.roofH - px(8), w: wl + 2 * ov, h: o.roofH + px(10), kind: 'pitched', ramp: ROOF, rows: 'shingle', seed: seed + 70 });
    const g = shapePoly([xl, y, xl + wl / 2, y - o.roofH + px(6), xl + wl, y]);
    paintSurface(P, g, formFlat(), { ramp: o.plaster ?? PLASTER, body: 3, wear: { amount: 0.2, step: -1 }, occ: 0, seed }, { z: z - 0.006, ztest: false });
    beam(P, xl, y - 1, xl + wl, y - 1, px(5), z - 0.012, seed + 71, TIMBER, 2);
    beam(P, Math.round(xl + wl / 2), y - o.roofH + px(14), Math.round(xl + wl / 2), y, px(4), z - 0.01, seed + 72);
    beam(P, xl + px(6), y - 2, Math.round(xl + wl / 2) - 1, y - o.roofH + px(16), px(3), z - 0.009, seed + 73);
    beam(P, xl + wl - px(6), y - 2, Math.round(xl + wl / 2) + 1, y - o.roofH + px(16), px(3), z - 0.009, seed + 74);
    if (o.roofH > px(50)) windowAt(P, Math.round(xl + wl / 2) + px(5), y - Math.round(o.roofH * 0.5), px(12), px(14), z - 0.012);
  } else {
    buildRoof(P, { x: xl - ov, y: y - o.roofH, w: wl + 2 * ov, h: o.roofH + 2, kind: 'slope', top: [px(4), px(4)], ramp: ROOF, rows: 'shingle', seed: seed + 70 });
  }
  if (o.chimney !== undefined) { block(P, xl + o.chimney, y - o.roofH - px(14), px(12), o.roofH, z + 0.004, seed + 80); block(P, xl + o.chimney - 2, y - o.roofH - px(16), px(16), px(4), z, seed + 81, 6); }
  return { top: y, x0: xl, x1: xl + wl };
}

/** a striped canopy hung under the jetty at y: its sloping top seen from below the eave (stripes fanning out as it widens
 * toward the street), a scalloped valance, a shadow under it, two poles down to the pavement; returns the rail under it */
function canopy(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ depth, /** @type {number[][]} */ ramps, /** @type {number} */ z, seed = 1) {
  const n = Math.max(3, Math.round(w / (px(12) + hash2(seed, 1) * px(4)))), out = px(8);
  const x0 = x - out, x1 = x + w + out;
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
      const u = (X - a + 0.5) / (b - a), hh = px(3) + Math.round(Math.sqrt(Math.max(0, 1 - (2 * u - 1) ** 2)) * px(4));
      for (let j = 0; j < hh; j++) P.put(X, vy + j, j === hh - 1 ? R[1] : j === 0 ? R[3] : R[2]);
    }
  }
  // the shadow the canopy throws on the shop front under it
  P.brush({ z: z + 0.012, occ: 0 });
  for (let j = 0; j < px(6); j++) for (let X = x; X < x + w; X++) if (j < px(3) || ((X + j) & 1)) P.put(X, vy + px(6) + j, TIMBER[0]);
  beam(P, x0 + 2, vy + px(4), x0 + 2, BASE + 2, 3, z - 0.014, seed + 1, TIMBER, 2);
  beam(P, x1 - 3, vy + px(4), x1 - 3, BASE + 2, 3, z - 0.014, seed + 2, TIMBER, 2);
  return vy + px(7);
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

  // ---- house A: stone ground floor, two jettied floors, a gable
  const A = townHouse(P, mx(76), px(118), { ground: px(84), floors: [px(56), px(52)], jetty: px(6), stone: true, roofH: px(58), z: ZP.wall + 0.012, seed: 301, door: px(20), wins: 1, chimney: px(20) });
  windowAt(P, mx(76) + px(74), BASE - px(64), px(18), px(26), ZP.wall + 0.012, { shutters: TIMBER });

  // ---- the smithy: a low stone workshop, an open forge bay with a glowing hearth, a pent roof, the chimney smoking
  const sX = mx(204), sW = px(226), sH = px(104);
  P.brush({ z: ZP.wall + 0.016, occ: 0 });
  buildWall(P, sX, BASE - sH, sW, sH, { ramp: STONE, body: 4, courses: 'block', pitch: px(8), shadow: 1, eave: 2, plinth: px(5), seed: 401, openings: [] });
  const bx = sX + px(28), bw = px(104), bh = px(74);
  paintSurface(P, shapeRect(bx, BASE - bh, bw, bh), formFlat(), { ramp: TIMBER, body: 0, occ: 0, seed: 402 }, { z: ZP.wall + 0.014, ztest: false });
  beam(P, bx - 4, BASE - bh - 3, bx + bw + 4, BASE - bh - 3, px(7), ZP.wall + 0.004, 403, TIMBER, 2);
  beam(P, bx - 2, BASE - bh, bx - 2, BASE, px(5), ZP.wall + 0.004, 404, TIMBER, 2); beam(P, bx + bw + 1, BASE - bh, bx + bw + 1, BASE, px(5), ZP.wall + 0.004, 405, TIMBER, 2);
  // the hearth: a stone bed at the back, its hood rising into the chimney, the coals glowing
  const hx = bx + px(18), hw = px(46), hy = BASE - px(30);
  block(P, hx, hy, hw, px(30), ZP.wall + 0.01, 406, 2);
  const hood = shapePoly([hx + px(12), BASE - bh, hx + hw - px(12), BASE - bh, hx + hw + px(2), hy - px(24), hx - px(2), hy - px(24)]);
  paintSurface(P, hood, formBevel(hood, { width: 2, profile: 'round' }), { ramp: STONE, body: 2, pattern: patternOf('courses', { cell: [px(8), px(5)], jitter: 0.3, seed: 406 }), occ: 0, seed: 406 }, { z: ZP.wall + 0.009, ztest: false });
  beam(P, hx - px(4), hy - px(23), hx + hw + px(4), hy - px(23), px(4), ZP.wall + 0.008, 407, STONE, 3);
  P.brush({ z: ZP.wall + 0.006, occ: 0, emis: 160 });
  for (let i = 0; i < hw - 4; i++) { const hh = 2 + Math.round(hash2(i, 1, 407) * 4); P.rect(hx + 2 + i, hy - hh, 1, hh, hh > 4 ? GLOW[4] : GLOW[3]); }
  P.rect(hx + 2, hy, hw - 4, 2, GLOW[2]);
  P.brush({ emis: 0 });
  LIGHTS.push({ name: 'forge', x: hx + (hw >> 1), y: hy - px(4), color: FORGE, intensity: 1.2, radius: px(80) });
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
  const B = townHouse(P, mx(442), px(160), { ground: px(86), floors: [px(58), px(54)], jetty: px(7), roofH: px(70), z: ZP.wall, seed: 501, shop: true });
  stall(P, mx(458), px(128), 'pots', ZP.stall - 0.004, 503, canopy(P, mx(452), BASE - px(82), px(140), px(28), [RED, CREAM], ZP.stall, 502));
  const C = townHouse(P, mx(608), px(150), { ground: px(84), floors: [px(64)], jetty: px(6), stone: true, roofH: px(84), z: ZP.wall + 0.01, seed: 601, shop: true, chimney: px(110) });
  stall(P, mx(622), px(122), 'bread', ZP.stall - 0.006, 603, canopy(P, mx(616), BASE - px(78), px(134), px(28), [MUSTARD, CREAM], ZP.stall - 0.002, 602));
  const D = townHouse(P, mx(764), px(168), { ground: px(88), floors: [px(56), px(52)], jetty: px(7), roofH: px(60), gable: false, z: ZP.wall + 0.004, seed: 701, shop: true, plaster: CREAM });
  stall(P, mx(778), px(140), 'cloth', ZP.stall - 0.008, 703, canopy(P, mx(772), BASE - px(84), px(152), px(28), [ORANGE, CREAM], ZP.stall - 0.004, 702));
  // the alley (map x 940-1004): open to the street behind; a few sacks at its mouth
  sack(P, mx(944), BASE + px(2), px(14), px(16), ZP.goods, 801);
  const E = townHouse(P, mx(1006), px(146), { ground: px(84), floors: [px(60)], jetty: px(6), roofH: px(76), z: ZP.wall + 0.008, seed: 901, shop: true, plaster: PLASTER });
  stall(P, mx(1020), px(118), 'veg', ZP.stall - 0.006, 903, canopy(P, mx(1014), BASE - px(78), px(130), px(28), [RED, MUSTARD], ZP.stall - 0.002, 902));

  // ---- the inn: wide, stone below with lit windows and a lit door (the innkeeper stands about map x 1280), a hanging sign
  const iX = mx(1158), iW = px(240);
  const I = townHouse(P, iX, iW, { ground: px(88), floors: [px(60), px(56)], jetty: px(8), stone: true, roofH: px(64), gable: false, z: ZP.wall + 0.002, seed: 1001, door: px(106), lit: true, wins: 3, chimney: px(190) });
  windowAt(P, iX + px(26), BASE - px(66), px(26), px(30), ZP.wall + 0.002, { lit: true });
  windowAt(P, iX + px(176), BASE - px(66), px(26), px(30), ZP.wall + 0.002, { lit: true });
  LIGHTS.push({ name: 'inn', x: iX + px(121), y: BASE - px(80), color: INN, intensity: 0.8, radius: px(70) });
  LIGHTS.push({ name: 'innwin', x: iX + px(39), y: BASE - px(52), color: INN, intensity: 0.5, radius: px(60), soft: true });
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

  // ---- house F: narrow, tall gable, a small stall of crates
  const F = townHouse(P, mx(1404), px(126), { ground: px(84), floors: [px(56), px(50)], jetty: px(6), roofH: px(62), z: ZP.wall + 0.01, seed: 1201, shop: true, plaster: CREAM, wins: 1 });
  stall(P, mx(1418), px(98), 'veg', ZP.stall - 0.006, 1203, canopy(P, mx(1412), BASE - px(78), px(110), px(28), [CREAM, RED], ZP.stall - 0.002, 1202));
  // the right end (towards the village gate): open; a lamp post, crates
  beam(P, mx(1590), BASE - px(80), mx(1590), BASE + px(2), px(4), ZP.goods, 1301, IRON, 1);
  P.brush({ z: ZP.goods - 0.004, occ: 0 }); P.rect(mx(1584), BASE - px(92), px(13), 2, IRON[1]); P.rect(mx(1586), BASE - px(90), px(9), px(10), GLASS[3]); P.rect(mx(1584), BASE - px(80), px(13), 2, IRON[1]); P.rect(mx(1588), BASE - px(95), px(5), 3, IRON[1]);
  crate(P, mx(1556), BASE + px(3), px(22), px(16), ZP.goods, 1302); crate(P, mx(1560), BASE + px(3) - px(16), px(16), px(12), ZP.goods - 0.002, 1303);

  // ---- lantern strings along the street, from house to house
  // (high enough that the lowest lantern clears the canopies, which start at BASE - 80)
  const spans = [[A.x1 - px(4), BASE - px(150), B.x0 + px(8), BASE - px(142)], [B.x0 + px(40), BASE - px(140), C.x1 - px(24), BASE - px(146)],
    [D.x0 + px(24), BASE - px(142), E.x1 - px(14), BASE - px(138)], [I.x1 - px(10), BASE - px(146), F.x1 - px(12), BASE - px(140)]];
  spans.forEach(([x0, y0, x1, y1], k) => lanterns(P, x0, y0, x1, y1, ZP.line, 1400 + k));

  bakeOcclusion(P, { reach: px(4), contact: 0.8, crevice: 0.5 });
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
      for (const l of LIGHTS) r.addLight({ name: l.name, x: l.x, y: l.y, color: l.color, intensity: l.intensity, radius: l.radius, kind: 'point', important: !l.soft, soft: !!l.soft });
    },
    inspect: () => ({ palette: BUDGET.count, still: true }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) { PXH.palette = () => buildPalette({ ramps: RAMPS }); PXH.lights = () => LIGHTS.map((l) => ({ ...l, kind: 'point' })); }
app.start();
