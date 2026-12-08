// @ts-check
// Example pxa scene (M3): a tidal mill on a harbour quay at blue hour, 640x360, a 6 s seamless loop. Origin: the S2b
// spike scene (Docs/Project/16_S2_SCENE_RESULTS.md §10), built from plan.json's layout with hand-composed surfaces.
// `pxa build harbour` renders it on the GPU and decomposes it into static layers, movers and fx (asset.json).
// Scene page contract (05 §13.1): draw into canvas#view with createApp; leave out every item named in the URL
// parameter hide=<id,id,...> (movers: wheel, smoke1..3, gull1..3; fx: rays, haze, beacon, glints). Each element has
// its own z (the decomposition splits the static play layer around the wheel by depth).
import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame, periodicEnv, bakeScene, layerStack, Z, OCC_CAST,
  rampFrom, buildPalette, registerPalette, paletteBudget, hexToLinear, mixRamps, litRamp, airRamps, veilTones,
  valueNoise, hash2, keyLight, cycle, wave, pulse, loopParticles,
  shapeRect, shapePoly, shapeFn, shapeOp, shapeEdge, shapeEllipse, formFlat, formPlane, formRound, formBevel, formRidged, formRelief,
  patternOf, paintSurface, bakeOcclusion, createSprite, skyGradient, cloudField, Plate, buildWall, buildRoof, wallOpenings,
  softField, streakField, areasFromEmitters,
  createWind, createLife, createPart, createPuffs, createPerspPlane, makeStyle,
} from './engine/pixelcore.js';
import plan from './plan.json' with { type: 'json' };

const T = 6;                                    // THE LOOP, seconds
const [W, H] = plan.size, S = setFrame(W, H), px = S.px;
const Q = new URLSearchParams(location.search);
const HIDE = new Set(String(Q.get('hide') || '').split(',').filter(Boolean));
const show = (/** @type {string} */ item) => !HIDE.has(item);
const fx = (/** @type {number} */ f) => Math.round(f * W), fy = (/** @type {number} */ f) => Math.round(f * H);
const box = (/** @type {string} */ id) => { const s = plan.shapes.find((/** @type {any} */ q) => q.id === id); const b = s.shape.box; return [fx(b[0]), fy(b[1]), fx(b[2]), fy(b[3])]; };

// ---- depth bands (z) — unique per element for the depth-key
const ZB = { far: 0.92, sea: 0.83, mid: 0.72, smoke: 0.68, gull: 0.62, millWall: 0.58, roof: 0.575, wheel: 0.50, post: 0.45, quay: Z.SURFACE };
const STACK = layerStack({ planes: [{ name: 'mid', z: ZB.mid }, { name: 'sea', z: ZB.sea }, { name: 'far', z: ZB.far }], sky: true, near: 1,
  haze: { color: 0x8a6a86, from: 0.08, to: 0.38 }, quiet: true });
const P_MID = STACK.planes[0], P_SEA = STACK.planes[1], P_FAR = STACK.planes[2];

// ---- palette (dark -> light)
const SKY = [0x070818, 0x121230, 0x2c2650, 0x4a3464, 0x784670, 0xac5c6a, 0xd88264, 0xf0ae70, 0xfad890];
const CLOUD = [0x181428, 0x2c2240, 0x503252, 0x8a4a60, 0xd07a6c, 0xffc090];
const HEAD = rampFrom([0x16142a, 0x2a2440, 0x443a5a, 0x6a5672], 7);
const SEA = rampFrom([0x121428, 0x24223e, 0x423a5a, 0x7e5a6c, 0xe8a07c], 8);
const HOUSE = rampFrom([0x2a2026, 0x5a4446, 0x8a6a62, 0xb89a88], 7);
const TILE = rampFrom([0x241c24, 0x4e3434, 0x7a4a40, 0xa86a52], 6);
const STONE = rampFrom([0x1c1a20, 0x403a40, 0x6c6264, 0x9a8c84, 0xc8b8a8], 9);
const SLATE = rampFrom([0x16161e, 0x2e2e3c, 0x4c4c5c, 0x747484], 6);
const WOOD = rampFrom([0x1e140e, 0x3e2a1c, 0x664430, 0x946646, 0xc49464], 8);
const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84], 5);
const COBBLE = rampFrom([0x1a1820, 0x3a3440, 0x5e5460, 0x8a7c80, 0xb0a098], 8);
const INK = [0x060408, 0x110d14, 0x281e26];
const GLASS = rampFrom([0x8a4a20, 0xe09050, 0xffd090, 0xfff4d8], 5);
const GULL = [0x2a2430, 0x5a4c5c, 0xd8c8c0];
const SMOKE = [0xd0a8a4, 0xa08490, 0x6e5c70];

// ---- light
const SUNC = hexToLinear(0xffc48a), SUN_I = 1.3, LAMP = hexToLinear(0xffb066), LAMP_I = 2.2, LAMP_EMIS = 110;
const AMB_NEAR = [0.05, 0.045, 0.085];
const KEY = keyLight({ azimuth: 165, elevation: 14, behind: true });
const ENV = withUrlEnv(periodicEnv(STACK.apply(mergeEnv(mergeEnv({
  palette: 'harbour',
  sun: { color: SUNC, intensity: SUN_I },
  ambient: { near: AMB_NEAR, far: [0.12, 0.10, 0.17] },
  gi: { sky: [0.04, 0.03, 0.06], emissiveGain: 2.5 },
  rim: { plane: true, width: 2, color: SUNC, gain: 0 },   // the rim plane fires on the courses' joint steps: off
  areas: [],
  bloom: { threshold: 0.9, intensity: 1.1, radius: S.len(8), halo: 0, quant: 0.05 },
  lights: { dither: 0, wobble: 0.15, breath: 0 },   // breath moves 0.7 % of the "static" px (S2 finding; pxa sets it to 0 anyway)
  grade: { dither: 0, ditherFar: 0 },
  toe: [0.02, 0.018, 0.03, 5],
  litClamp: 0.72, emissiveGain: 0.5,
}, KEY), { rim: { gain: 0 } })), T));

const toHex = (/** @type {number[]} */ c) => c.reduce((h, v) => (h << 8) | Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, Math.min(1, v)) ** (1 / 2.4) - 0.055)), 0);
const shaded = (/** @type {number[]} */ ramp, /** @type {number[]} */ k) => ramp.map((h) => toHex(hexToLinear(h).map((v, i) => Math.min(1, v * k[i]))));
const slice = (/** @type {number[]} */ r, /** @type {number} */ b, n = 2) => r.slice(Math.max(0, b - n), b + n + 1);
const lampCore = LAMP.map((c) => c * 2.2 * 3), lampHalf = lampCore.map((c) => c * 0.5);
const sunMax = SUNC.map((c) => c * SUN_I * 1.75);
const LO = { steps: 6, from: 0, to: 1, litClamp: ENV.litClamp };
const BEAM_C = 0xffc890, HAZE_C = 0xffb070;
const RAMPS = [SKY, CLOUD, HEAD, SEA, HOUSE, TILE, STONE, SLATE, WOOD, IRON, COBBLE, INK, GLASS, GULL, SMOKE,
  ...mixRamps([slice(COBBLE, 4), slice(STONE, 4), slice(WOOD, 4)], [lampHalf, lampCore], { ...LO, fill: AMB_NEAR }),
  ...mixRamps([slice(STONE, 5), slice(WOOD, 4), slice(SLATE, 3, 1)], [sunMax], { ...LO, steps: 5, fill: AMB_NEAR }),
  litRamp(slice(IRON, 2, 2), lampCore, { ...LO, steps: 4, fill: AMB_NEAR }),
  shaded(COBBLE, [0.18, 0.21, 0.30]), shaded(COBBLE, [0.26, 0.30, 0.40]), shaded(COBBLE, [0.36, 0.42, 0.52]),   // the quay in the fill: without these its tones snap to one colour
  ...airRamps(SKY, ENV, { fogAt: [ZB.mid, ZB.sea, ZB.far] }),
  ...airRamps(HEAD, ENV, { fogAt: [ZB.far, ZB.far - 0.035], sky: false }), ...airRamps(SEA, ENV, { fogAt: [ZB.sea], sky: false }),
  veilTones([SKY[3], SKY[4], SKY[5], CLOUD[2]], BEAM_C, [0.06, 0.12, 0.18], 'add'),
  veilTones([STONE[3], COBBLE[3], SEA[3], HOUSE[2]], HAZE_C, [0.08, 0.16, 0.24], 'add'),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('harbour', buildPalette({ ramps: RAMPS }));

// ---- layout (px) from the plan
const MILL = box('mill'), WHEEL = box('wheel'), QUAY_Y = fy(0.78), POST = box('lamppost'), LANT = box('lantern');
const WC = [WHEEL[0] + (WHEEL[2] >> 1), WHEEL[1] + (WHEEL[3] >> 1)], WR = WHEEL[2] >> 1;   // wheel centre, radius
const LAMP_XY = [Math.round(plan.light.lamps[0].x * W), Math.round(plan.light.lamps[0].y * H)];
const SUN_XY = [fx(0.13), fy(0.43)];
const DOORL = [MILL[0] + Math.round(MILL[2] * 0.55) - px(9), QUAY_Y - px(50)];
const HEAD_PTS = plan.shapes.find((/** @type {any} */ s) => s.id === 'headland').shape.outline.map((/** @type {number[]} */ p) => [p[0] * W, p[1] * H]);
const SEA_Y0 = fy(0.58), SEA_Y1 = QUAY_Y;
const CHIMNEYS = /** @type {number[][]} */ ([]);

/** @param {any} ctx */
function paintSky(ctx) {
  const L = ctx.layers.sky;
  skyGradient(L, 0, 0, W, SEA_Y0 + 2, SKY, { seam: 2, warp: 6, curve: 1.15, glow: { x: SUN_XY[0], y: SUN_XY[1], r: px(150), ry: px(80), steps: 2.2 }, seed: 11 });
  const P = new Plate(W, H);
  cloudField(P, { top: px(4), bottom: px(56), cover: 0.62, cell: [px(90), px(8)], tones: { shade: 0, body: 1, lit: 2, rim: 3 }, light: [-0.5, 0.8], seed: 2 });
  cloudField(P, { top: px(18), bottom: px(92), cover: 0.55, cell: [px(130), px(16)], tones: { shade: 1, body: 2, lit: 3, rim: 4 }, light: [-0.6, 0.8], seed: 4 });
  cloudField(P, { top: px(96), bottom: px(128), cover: 0.45, cell: [px(110), px(10)], tones: { shade: 2, body: 3, lit: 4, rim: 5 }, light: [-0.8, 0.5], seed: 9, x0: fx(0.3) });
  P.flush(L, CLOUD);
}

/** @param {any} ctx */
function paintFar(ctx) {
  const F = ctx.layers.far, z = ZB.far, det = P_FAR.detail;
  F.brush({ z, occ: 0, mat: { unlit: true } });   // a backlit silhouette: albedo tones + air only, so its fogged tones are exact palette entries
  const head = shapePoly(HEAD_PTS.flat());
  paintSurface(F, head, formRelief({ shape: head, round: px(20), bumps: [[0.02 / S.k, S.len(10)], [0.06 / S.k, S.len(4)]], seed: 5 }),
    { ramp: HEAD, body: 2, pattern: patternOf('clumps', { cell: px(9), gap: 0.12, seed: 6 }), detail: det, seed: 5 }, { z });
  // a nearer, lower ridge in front of the headland: one value step darker, so the hill reads as two masses
  const ridge = shapeEdge(shapePoly([0, fy(0.47), fx(0.06), fy(0.45), fx(0.14), fy(0.48), fx(0.24), fy(0.53), fx(0.34), fy(0.57), fx(0.4), fy(0.6), 0, fy(0.6)]), { kind: 'wobble', amp: 1, cell: px(10), seed: 8 });
  paintSurface(F, ridge, formRelief({ shape: ridge, round: px(14), bumps: [[0.03 / S.k, S.len(8)]], seed: 9 }),
    { ramp: HEAD, body: 1, pattern: patternOf('clumps', { cell: px(8), gap: 0.12, seed: 9 }), detail: det, seed: 9 }, { z: z - 0.035 });   // nearer: less air
  F.brush({ z: z - 0.005, occ: 0 });
  for (let i = 0; i < 160; i++) {
    const u = hash2(i, 3), v = hash2(i, 4), x = Math.round(u * fx(0.48)), top = HEAD_PTS.reduce((m, p, k) => { const q = HEAD_PTS[(k + 1) % HEAD_PTS.length]; return (p[0] <= x && q[0] > x) ? Math.min(m, p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0])) : m; }, H);
    const y = Math.round(top + px(3) + v * (SEA_Y0 - top - px(4))); if (!(y < SEA_Y0 - 1)) continue;
    const w = 2 + Math.round(hash2(i, 5) * px(5)); F.rect(x, y, w, 1, HEAD[v > 0.5 ? 1 : 2]); if (w > 3) F.rect(x + 1, y - 1, w - 2, 1, HEAD[v > 0.5 ? 2 : 3]);
  }
  // the lighthouse on the headland: a tapering white tower, a dark lantern room
  const lb = box('lighthouse'), lx = lb[0], ly = lb[1], lw = lb[2], lh = lb[3];
  const tower = shapePoly([lx + 1, ly + 5, lx + lw - 1, ly + 5, lx + lw, ly + lh, lx, ly + lh]);
  paintSurface(F, tower, formRound({ of: 'cylinder', box: [lx, ly, lw, lh], light: [-1, -0.3] }), { ramp: HEAD, body: 5, seed: 7 }, { z: z - 0.01 });
  F.brush({ z: z - 0.012, occ: 0 }); F.rect(lx + 1, ly + 1, lw - 2, 4, HEAD[1]); F.rect(lx, ly, lw, 1, HEAD[0]);
  F.brush({ mat: null });
}

/** @param {any} ctx  the sea: calm bands that reflect the sky, a glitter path under the hidden sun */
function paintSea(ctx) {
  const L = ctx.layers.sea;
  L.brush({ z: ZB.sea, occ: 0, mat: { unlit: true } });
  softField(L, 0, SEA_Y0, W, SEA_Y1 - SEA_Y0, [SEA[1], SEA[2], SEA[3], SEA[4]], { cell: [px(70), px(4)], seed: 21 });
  streakField(L, 0, SEA_Y0, W, SEA_Y1 - SEA_Y0, [SEA[5], SEA[6], SEA[7]], { focus: SUN_XY[0], density: 0.5, seed: 22 });
  L.brush({ mat: null });
}

/** @param {any} ctx */
function paintMid(ctx) {
  const M = ctx.layers.mid, z = ZB.mid, base = fy(0.74);
  // the far quay wall at the houses' feet
  M.brush({ z: z + 0.01, occ: 0 });
  paintSurface(M, shapeRect(fx(0.4), base - px(10), W - fx(0.4), px(14)), formFlat(), { ramp: HOUSE, body: 1, pattern: patternOf('courses', { cell: [px(14), px(4)], seed: 31 }), detail: P_MID.detail, seed: 31 }, { z: z + 0.01 });
  // a row of houses of unequal width and height: front walls with windows, pitched roofs
  const rows = [[0.40, 0.08, 0.42], [0.48, 0.10, 0.37], [0.58, 0.08, 0.30], [0.66, 0.12, 0.27], [0.78, 0.09, 0.22], [0.87, 0.13, 0.18]];
  rows.forEach(([x0, w0, top], i) => {
    const x = fx(x0), w = fx(w0), y = fy(top) + px(14), h = base - px(10) - y;
    M.brush({ z: z - 0.004 * (i % 2), occ: 0 });
    buildWall(M, x, y, w, h, { ramp: HOUSE, body: 3 + (i % 2), courses: 'block', pitch: px(4), side: i % 3 === 0 ? px(6) : 0, sideOn: 'left', shadow: 1, eave: 2, deep: true, seed: 40 + i,
      openings: wallOpenings(w, h, { doors: i % 2, lit: 0.45, color: GLASS[2], emis: 110, seed: 50 + i }) });
    buildRoof(M, { x: x - 2, y: y - px(14), w: w + 4, h: px(14), kind: i % 3 === 1 ? 'hip' : 'pitched', ramp: TILE, rows: 'shingle', deep: true, seed: 60 + i });
    if (i % 2 === 0) { const cx = x + Math.round(w * 0.7); M.brush({ z: z - 0.006, occ: 0 }); M.rect(cx, y - px(20), px(4), px(10), HOUSE[1]); M.rect(cx - 1, y - px(21), px(4) + 2, 2, HOUSE[2]); CHIMNEYS.push([cx + px(2), y - px(21)]); }
  });
}

/** @param {any} ctx */
function paintPlay(ctx) {
  const P = ctx.layers.surface, seed = 70;
  // the quay: cobbles on a plane that recedes to the horizon, a lit coping along its edge
  const q = shapeRect(0, QUAY_Y, W, H - QUAY_Y);
  paintSurface(P, q, formPlane({ origin: [0, QUAY_Y], pitch: 70, horizon: fy(0.5) }),
    { ramp: COBBLE, body: 4, pattern: patternOf('clumps', { cell: px(7), gap: 0.1, seed }), wear: 0.45, occ: 255, light: { gloss: 0.2 }, seed }, { z: ZB.quay });
  P.brush({ z: ZB.quay - 0.001, occ: 255 });
  for (let i = 0; i < 700; i++) {
    const x = Math.round(hash2(i, 11) * (W - 3)), t = hash2(i, 12), y = Math.round(QUAY_Y + px(4) + t * t * (H - QUAY_Y - px(4)));
    const w = y > QUAY_Y + px(30) ? 3 : 2; P.rect(x, y, w, 1, COBBLE[[1, 3, 5][Math.floor(hash2(i, 13) * 3)]]);
  }
  const cope = shapeEdge(shapeRect(0, QUAY_Y - 2, W, 4), { kind: 'chip', sides: 'top', amp: 1, cell: px(9), seed });
  paintSurface(P, cope, formBevel(cope, { width: 1, profile: 'round' }), { ramp: STONE, body: 5, pattern: patternOf('courses', { cell: [px(20), 4], seed: seed + 1 }), occ: 255, seed }, { z: ZB.quay - 0.02, ztest: false });
  for (const [ex, ey, rx] of [[0.24, 0.86, 22], [0.36, 0.93, 30], [0.12, 0.95, 16]]) {
    const pd = shapeEdge(shapeEllipse(fx(ex), fy(ey), px(rx), Math.max(2, px(rx * 0.16))), { kind: 'wobble', amp: 1, cell: px(8), seed: seed + ex * 100 });
    paintSurface(P, pd, formPlane({ origin: [0, QUAY_Y], pitch: 70, horizon: fy(0.5) }), { ramp: SEA, body: 2, occ: 255, light: { receive: 0.5, gloss: 0.6 }, seed }, { z: ZB.quay, ztest: false });
  }
  // the mill: a stone front with a door and a warm window, a slate roof
  const [mx, my, mw, mh] = MILL, wall = shapeRect(mx, my, mw, QUAY_Y - my);
  paintSurface(P, wall, formBevel(wall, { width: 2, profile: 'round' }),
    { ramp: STONE, body: 4, pattern: patternOf('courses', { cell: [px(16), px(7)], jitter: 0.3, seed: seed + 2 }), wear: 0.35, occ: 0, seed: seed + 2 }, { z: ZB.millWall });
  const door = [mx + Math.round(mw * 0.55), QUAY_Y - px(40), px(20), px(40)], win = [mx + Math.round(mw * 0.22), my + px(26), px(14), px(18)];
  P.brush({ z: ZB.millWall + 0.02, occ: 0 }); P.rect(door[0], door[1], door[2], door[3], WOOD[1]);
  paintSurface(P, shapeRect(door[0] + 2, door[1] + 2, door[2] - 4, door[3] - 2), formRidged(formFlat(), { along: 'u', period: px(5), profile: 'round' }), { ramp: WOOD, body: 2, seed }, { z: ZB.millWall + 0.012, ztest: false });
  P.brush({ z: ZB.millWall + 0.01, occ: 0, emis: 100 }); P.rect(win[0], win[1], win[2], win[3], GLASS[2]);
  P.brush({ z: ZB.millWall - 0.005, occ: 0, emis: 0 }); P.rect(win[0] + (win[2] >> 1), win[1], 1, win[3], WOOD[1]); P.rect(win[0], win[1] + (win[3] >> 1), win[2], 1, WOOD[1]);
  P.rect(win[0] - 1, win[1] + win[3], win[2] + 2, 2, STONE[6]);
  const rp = plan.shapes.find((/** @type {any} */ s) => s.id === 'millroof').shape.outline.map((/** @type {number[]} */ p) => [Math.round(p[0] * W), Math.round(p[1] * H)]);
  P.brush({ z: ZB.roof, occ: 0 });
  buildRoof(P, { x: rp[0][0], y: rp[1][1], w: rp[2][0] - rp[0][0], h: rp[0][1] - rp[1][1], kind: 'pitched', ramp: SLATE, rows: 'shingle', seed: seed + 3 });
  // the wheel's axle box on the wall and its sluice channel lip
  P.brush({ z: ZB.millWall - 0.01, occ: 0 }); P.rect(WC[0] - px(7), WC[1] - px(7), px(14), px(14), IRON[2]);
  // what carries the wheel: an axle beam from the hub into the mill wall on a timber trestle standing in the channel
  // behind the coping (seen between the spokes); occ 0: fixtures never cast a black wedge
  const zt = ZB.wheel + 0.03, beam = shapeRect(WC[0] - px(16), WC[1] - px(3), MILL[0] + px(4) - (WC[0] - px(16)), px(6));
  paintSurface(P, beam, formBevel(beam, { width: 1, profile: 'round' }), { ramp: WOOD, body: 3, pattern: patternOf('boards', { cell: [px(18), px(6)], seed: seed + 5 }), occ: 0, seed: seed + 5 }, { z: zt });
  for (const lx of [WC[0] - px(16), WC[0] + px(12)]) {   // two upright posts: they read apart from the turning spokes
    const leg = shapeRect(lx, WC[1] + px(3), px(5), QUAY_Y - WC[1] - px(3));
    paintSurface(P, leg, formRound({ of: 'cylinder', box: [lx, WC[1] + px(3), px(5), QUAY_Y - WC[1] - px(3)] }), { ramp: WOOD, body: 2, occ: 0, seed: seed + 6 }, { z: zt + 0.002 });
  }
  const brace = shapeRect(WC[0] - px(18), WC[1] + px(26), px(37), px(3));
  paintSurface(P, brace, formFlat(), { ramp: WOOD, body: 1, occ: 0, seed: seed + 7 }, { z: zt + 0.003 });
  P.brush({ z: ZB.millWall - 0.012, occ: 0 }); P.rect(MILL[0], WC[1] - px(5), px(5), px(10), IRON[1]);   // the bearing plate on the wall
  // the lamp post: an iron post, a cap, the lantern's glass (emissive), occ 0 (fixtures never cast a black wedge)
  const [lx, ly] = [POST[0] + (POST[2] >> 1), POST[1]];
  paintSurface(P, shapeRect(lx - 1, ly, 3, QUAY_Y - ly), formRound({ of: 'cylinder', box: [lx - 1, ly, 3, QUAY_Y - ly] }), { ramp: IRON, body: 2, occ: 0, seed }, { z: ZB.post });
  P.brush({ z: ZB.post, occ: 0 }); P.rect(lx - 3, QUAY_Y - 4, 7, 4, IRON[1]); P.rect(lx - 2, QUAY_Y - 6, 5, 2, IRON[2]);
  const [gx, gy, gw, gh] = LANT;
  P.rect(gx, gy, gw, 2, IRON[1]); P.rect(gx + 2, gy - 2, gw - 4, 2, IRON[2]); P.rect(gx, gy + gh - 2, gw, 2, IRON[1]);
  P.brush({ z: ZB.post - 0.004, occ: 0, emis: LAMP_EMIS }); P.rect(gx + 2, gy + 2, gw - 4, gh - 4, GLASS[3]); P.rect(gx + 4, gy + 4, gw - 8, gh - 8, GLASS[4]);
  P.brush({ z: ZB.post - 0.008, occ: 0, emis: 0 }); P.rect(gx + (gw >> 1), gy + 2, 1, gh - 4, IRON[0]);
  // a door lantern on the mill: a bracket and a small glass box
  P.brush({ z: ZB.millWall - 0.008, occ: 0, emis: 0 }); P.rect(DOORL[0] - px(5), DOORL[1] - px(2), px(6), 1, IRON[1]); P.rect(DOORL[0] - 3, DOORL[1] - 2, 7, 2, IRON[1]); P.rect(DOORL[0] - 3, DOORL[1] + px(8), 7, 2, IRON[1]);
  P.brush({ z: ZB.millWall - 0.009, occ: 0, emis: LAMP_EMIS }); P.rect(DOORL[0] - 2, DOORL[1], 5, px(8), GLASS[3]); P.rect(DOORL[0] - 1, DOORL[1] + 1, 3, px(8) - 2, GLASS[4]);
  P.brush({ z: ZB.quay, occ: 255, emis: 0 });
  bakeOcclusion(P);
}

/** @param {any} ctx */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });   // tones from the scene's own ramps: exact palette entries, no new colours
  // the pile at the left edge: timber in shadow, grain, three iron straps, a broken warm rim on the side toward the lamp
  const pl = px(1), pw = px(20), pr = pl + pw;
  N.rect(pl, 0, pw, H, HEAD[1]); N.rect(pl, 0, 2, H, HEAD[0]);
  for (let k = 0; k < 4; k++) { const gx = pl + 4 + Math.round(hash2(k, 81) * (pw - 9)); for (let y = 0; y < H; y++) if (hash2(y >> 3, k * 7 + 1) > 0.35) N.put(gx, y, HEAD[2]); }
  for (let y = 0; y < H; y++) if (hash2(y >> 2, 83) > 0.2) N.put(pr - 1, y, WOOD[3]);
  for (const by of [fy(0.24), fy(0.55), fy(0.86)]) { N.rect(pl - 1, by, pw + 2, 3, IRON[1]); N.rect(pl + (pw >> 1), by, (pw >> 1), 1, IRON[2]); N.put(pr, by + 1, WOOD[3]); }
  // the beam overhead with its brackets and a hanging hook
  N.rect(0, 0, fx(0.42), px(12), HEAD[1]); N.rect(0, px(10), fx(0.42), px(3), HEAD[0]); N.rect(0, px(9), fx(0.42), 1, HEAD[2]); N.rect(fx(0.42) - 2, 0, 2, px(12), WOOD[3]);
  for (let x = px(46); x < fx(0.4); x += px(58) + (x % 7)) { N.rect(x, px(12), px(5), px(4), HEAD[0]); N.rect(x + 1, px(16), px(3), 1, HEAD[0]); }
  for (let y = px(13); y < px(58); y++) N.put(px(150) + Math.round(Math.sin(y * 0.35) * 0.6), y, y % 3 ? HEAD[1] : WOOD[2]);
  N.rect(px(146), px(58), px(9), px(6), HEAD[1]); N.rect(px(146), px(58), px(9), 1, WOOD[3]);
  // crates: boards with seams, a lid, corner battens, the edges toward the lamp lit
  const crate = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ sd) => {
    // boards: a dark wood face, seams between planks, a little grain along each plank
    N.rect(x, y, w, h, WOOD[1]);
    for (let j = y + px(11); j < y + h; j += px(9)) N.rect(x, j, w, 1, WOOD[0]);
    for (let j = y + 5; j < y + h; j++) for (let i = x + 4; i < x + w - 4; i++) if (hash2(i >> 2, j * 13 + sd) > 0.9) N.put(i, j, WOOD[0]);
    // the lid, the corner battens (end grain at their tops), the lamp-side rim
    N.rect(x, y, w, 3, WOOD[2]); N.rect(x, y, w, 1, WOOD[3]); N.rect(x, y + 3, w, 1, WOOD[0]);
    for (const bx of [x, x + w - 3]) { N.rect(bx, y + 4, 3, h - 4, WOOD[2]); N.put(bx + 1, y + 4, WOOD[1]); N.rect(bx, y + 5, 3, 1, WOOD[1]); }
    N.rect(x + 3, y + 4, 1, h - 4, WOOD[0]); N.rect(x + w - 4, y + 4, 1, h - 4, WOOD[0]);
    N.rect(x + w - 1, y + 1, 1, h - 1, WOOD[3]);
    // a diagonal brace: a plank like the battens, its lower edge in shadow
    const dh = Math.min(h - 6, px(22));
    for (let k = 0; k < dh; k++) {
      const bx = x + 4 + Math.round((k / dh) * (w - 12)), by = y + 5 + dh - k;
      N.put(bx - 1 < x + 4 ? bx : bx - 1, by, WOOD[0]); N.rect(bx, by, 4, 1, WOOD[2]);
    }
  };
  const cx = px(24), cy = fy(0.82);
  crate(cx, cy, px(20), H - cy, 1); crate(cx + px(20), cy, px(20), H - cy, 2); crate(cx + px(40), cy + px(16), px(24), H - cy - px(16), 3);
}

/** The wheel art: a broad wooden rim between two iron bands, 16 paddles, 8 spokes, an iron hub. Every part has
 *  relief so each turned step is re-lit (a flat face turns as an outline only). */
function wheelArt() {
  const R = WR + px(5), n = 2 * R + 1, A = createSprite(n, n, { z: ZB.wheel }), c = R;
  const annulus = (/** @type {number} */ r0, /** @type {number} */ r1) => shapeFn(0, 0, n, n, (x, y) => { const d = Math.hypot(x - c, y - c); return d >= r0 && d <= r1 ? 1 : 0; });
  for (let k = 0; k < 16; k++) {                        // paddles first (farthest), standing out past the rim
    const a = (k / 16) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), r0 = WR - px(14), r1 = R, hw = px(3.5);
    const pad = shapePoly([c + ca * r0 - sa * hw, c + sa * r0 + ca * hw, c + ca * r1 - sa * hw, c + sa * r1 + ca * hw, c + ca * r1 + sa * hw, c + sa * r1 - ca * hw, c + ca * r0 + sa * hw, c + sa * r0 - ca * hw]);
    paintSurface(A, pad, formRidged(formBevel(pad, { width: 1, profile: 'round' }), { along: 'u', period: 3, profile: 'round' }), { ramp: WOOD, body: 3, occ: OCC_CAST, seed: 93 + k }, { z: ZB.wheel + 0.008 });
  }
  const rim = annulus(WR - px(9), WR - px(1));
  paintSurface(A, rim, formRidged(formBevel(rim, { width: 2, profile: 'round' }), { along: 'v', period: 3, profile: 'round' }), { ramp: WOOD, body: 4, pattern: patternOf('boards', { cell: [px(22), px(3)], seed: 91 }), occ: OCC_CAST, seed: 91 }, { z: ZB.wheel });
  for (const [r0, r1] of [[WR - px(1), WR + px(1)], [WR - px(10), WR - px(8)]]) { const band = annulus(r0, r1); paintSurface(A, band, formBevel(band, { width: 1, profile: 'round' }), { ramp: IRON, body: 2, occ: OCC_CAST, seed: 92 }, { z: ZB.wheel - 0.006 }); }
  for (let k = 0; k < 8; k++) {                         // spokes, behind the rim
    const a = (k / 8) * Math.PI * 2 + Math.PI / 16, ca = Math.cos(a), sa = Math.sin(a), hw = px(2.6), r1 = WR - px(8);
    const sp = shapePoly([c - sa * hw, c + ca * hw, c + ca * r1 - sa * hw, c + sa * r1 + ca * hw, c + ca * r1 + sa * hw, c + sa * r1 - ca * hw, c + sa * hw, c - ca * hw]);
    paintSurface(A, sp, formBevel(sp, { width: 1, profile: 'ridge' }), { ramp: WOOD, body: 3, occ: OCC_CAST, seed: 110 + k }, { z: ZB.wheel + 0.004 });
  }
  const hr = px(11), hub = shapeEllipse(c, c, hr, hr);
  paintSurface(A, hub, formRound({ of: 'sphere', box: [c - hr, c - hr, 2 * hr, 2 * hr] }), { ramp: WOOD, body: 2, occ: OCC_CAST, seed: 120 }, { z: ZB.wheel - 0.008 });
  const cap = shapeEllipse(c, c, px(5), px(5));
  paintSurface(A, cap, formRound({ of: 'sphere', box: [c - px(5), c - px(5), px(10), px(10)] }), { ramp: IRON, body: 3, occ: OCC_CAST, seed: 121 }, { z: ZB.wheel - 0.012 });
  return { art: A, pivot: [c, c] };
}

function bake() {
  const stages = [
    { name: 'sky', layer: 'sky', paint: paintSky },
    { name: 'far', layer: 'far', paint: paintFar },
    { name: 'sea', layer: 'sea', paint: paintSea },
    { name: 'mid', layer: 'mid', paint: paintMid },
    { name: 'play', layer: 'surface', paint: paintPlay },
    { name: 'fore', layer: 'fore', paint: paintFore },
  ];
  return bakeScene({ seed: 7, view: [W, H], size: [W, H], layers: STACK.layers, stages });
}

// ---- per-frame things
const GULLS = [{ cx: fx(0.34), cy: fy(0.2), a: px(34), b: px(9), ph: 0, n: 1 }, { cx: fx(0.24), cy: fy(0.27), a: px(26), b: px(7), ph: 0.45, n: 1 }, { cx: fx(0.52), cy: fy(0.12), a: px(20), b: px(5), ph: 0.7, n: 2 }];
const S_GULL = makeStyle({ z: ZB.gull, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'flat' });
const MOTES = loopParticles({ count: 26, life: 3, T, seed: 5 });
const RAYV = { levels: 3, cell: [px(10), px(90)], grain: 0.4, edge: 0.98, dither: 0.3, turn: 'axis', wrap: 2, seed: 7 };
const HAZEV = { levels: 3, cell: [px(20), px(16)], grain: 0.3, edge: 1, dither: 0.6, wrap: 6, seed: 8 };
const BEACON = { x: 0, y: 0 };

/** @param {any} r @param {number} t */
function drawFrame(r, t) {
  const b = r.batch;
  if (GULLS.some((g, i) => show(`gull${i + 1}`))) {    // gulls soaring in slow ellipses, wings in 3 poses
    b.style(S_GULL);
    for (const [i, g] of GULLS.entries()) {
      if (!show(`gull${i + 1}`)) continue;
      const u = cycle(t, T, g.n, g.ph), a = u * Math.PI * 2, x = Math.round(g.cx + g.a * Math.cos(a)), y = Math.round(g.cy + g.b * Math.sin(a));
      const pose = Math.floor(cycle(t, T, 6 * g.n, g.ph) * 4) % 4, up = pose === 1 ? -1 : pose === 3 ? 1 : 0, dir = Math.sin(a) > 0 ? -1 : 1;
      b.rect(x - 1, y, 3, 1, GULL[1]); b.rect(x - 3, y + up, 2, 1, GULL[0]); b.rect(x + 2, y + up, 2, 1, GULL[0]);
      b.rect(x - 4, y + up * 2 + (up ? 0 : 1), 1, 1, GULL[0]); b.rect(x + 4, y + up * 2 + (up ? 0 : 1), 1, 1, GULL[0]);
      b.pixel(x + dir, y, GULL[2]);
    }
  }
  const f = r.fx;
  if (show('rays')) {                                  // crepuscular rays from behind the headland, only over open sky
    f.style({ blend: 'add', lit: false, gain: 1, z: Z.SKY, air: true }).veilStyle(RAYV);
    for (const [ax, ay, w0, w1, al] of [[fx(0.42), -px(4), px(16), px(46), 0.12], [fx(0.25), -px(20), px(12), px(34), 0.1]])
      f.plume(SUN_XY[0], SUN_XY[1], ax, ay, w0, w1, BEAM_C, al * (1 + 0.2 * wave(t, T, 1)), 0, 0.6, 0, 0);
  }
  if (show('haze')) {                                  // the lamp's air: a soft cone of warm light falling from the lantern, gone before the ground
    f.style({ blend: 'add', lit: false, gain: 1, z: ZB.millWall - 0.01, air: true }).veilStyle(HAZEV);
    f.plume(LAMP_XY[0], LAMP_XY[1] + px(4), LAMP_XY[0], LAMP_XY[1] + px(64), px(6), px(26), HAZE_C, 0.16, 0, 1, 0, (t / T) * HAZEV.wrap * HAZEV.cell[1]);
    f.style({ blend: 'add', lit: false, gain: 1.4, z: ZB.post - 0.01, air: true });
    MOTES.each(t, (/** @type {number} */ i, /** @type {number} */ age, /** @type {number} */ r1, /** @type {number} */ r2) => {
      const mx = LAMP_XY[0] + (r1 - 0.5) * px(34) + Math.sin((age + r2) * 6.283) * 2, my = LAMP_XY[1] + px(4) + age * px(60) - px(10);
      f.pixel(Math.round(mx), Math.round(my), GLASS[3], 0.7 * (1 - age));
    });
  }
  if (show('beacon')) {                                // the lighthouse lamp: two blinks per loop
    const lb = box('lighthouse'); BEACON.x = lb[0] + (lb[2] >> 1); BEACON.y = lb[1] + 3;
    const lit = pulse(t, T, 2, 0.1, 0.25) ? 1 : 0;
    f.style({ blend: 'add', lit: false, gain: 1, z: 0, air: false });
    if (lit) { f.rect(BEACON.x - 1, BEACON.y - 1, 2, 2, GLASS[4], 1); f.rect(BEACON.x - 4, BEACON.y - 1, 8, 1, GLASS[2], 0.35); }
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 7,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => {
    /** @type {any} */ let life = null, wheel = null, sea = null;
    const WSTEP = 30, WANG = 8 * WSTEP;                // 30 steps per 1/8 turn (the wheel's symmetry): k = 30 frames in the loop
    // steps keyed on whole ticks (float time lags a step at some boundaries: 1.2 / 6 * 30 = 5.999…)
    const place = (/** @type {number} */ t) => { if (wheel) wheel.turnTo((Math.floor(Math.round(t / STEP) / (T * 60 / WSTEP)) % WSTEP) * (360 / WANG)); };
    return {
      camera: { x: 0, y: 0 },
      enter() {
        const baked = bake();
        app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('harbour'); app.setLayers(baked);
        const wind = createWind({ x: S.len(8), gust: S.len(12), seed: 3, loop: T });
        life = createLife({ wind, view: [W, H], seed: 7, loop: T });
        if (show('wheel')) { const A = wheelArt(); wheel = life.add(createPart({ layer: baked.buffers.surface, name: 'surface', art: A.art, x: WC[0], y: WC[1], pivot: A.pivot, angles: WANG })); }
        for (const [i, [cx, cy]] of CHIMNEYS.entries()) if (show(`smoke${i + 1}`)) life.add(   // world px at its own z (with plane: it takes the plane's z)
          createPuffs({ x: cx, y: cy, preset: 'smoke', colors: SMOKE, z: ZB.smoke, seed: cx }));
        if (show('glints')) sea = life.add(createPerspPlane({ horizonY: SEA_Y0 + 2, baseY: SEA_Y1, pFar: P_SEA.parallax, pNear: P_SEA.parallax, z: ZB.sea - 0.02, on: [ZB.sea - 0.02, ZB.sea + 0.02],
          marks: { kind: 'crest', count: 14, colors: [SEA[6], SEA[5]], len: [2, 8], period: [2, 3] }, view: [W, H], loop: T, seed: 4 }));
        place(0); life.update(0, { x: 0, y: 0 });
      },
      update() {},
      time(/** @type {number} */ t) { life.reset(); const n = Math.round(t / STEP) % Math.round(T / STEP); for (let i = 0; i < n; i++) life.update(STEP, { x: 0, y: 0 }); place(t); life.update(0, { x: 0, y: 0 }); },
      render(/** @type {any} */ r) {
        place(r.time);
        life.draw(r.batch, 0, r.camera); life.draw(r.batch, 1); life.drawFx(r.fx); life.lights(r);
        drawFrame(r, r.time);
        r.addLight({ name: 'lamp', x: LAMP_XY[0], y: LAMP_XY[1], color: LAMP, intensity: LAMP_I, radius: px(230), kind: 'point', important: true });
        r.addLight({ name: 'door', x: DOORL[0], y: DOORL[1] + px(4), color: LAMP, intensity: 1.6, radius: px(170), kind: 'point', important: true });
        r.addLight({ name: 'window', x: MILL[0] + Math.round(MILL[2] * 0.22) + px(7), y: MILL[1] + px(35), color: LAMP, intensity: 0.35, radius: px(60), kind: 'point', soft: true });
      },
      inspect: () => ({ palette: BUDGET.count, loop: T, hide: [...HIDE] }),
      boxes: () => [{ name: 'wheel', x: WC[0] - WR - px(4), y: WC[1] - WR - px(4), w: 2 * WR + px(8) + 1, h: 2 * WR + px(8) + 1 }],
    };
  } }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) {
  PXH.lights = () => [{ name: 'lamp', x: LAMP_XY[0], y: LAMP_XY[1], radius: px(150), kind: 'point', intensity: LAMP_I, color: LAMP, emis: LAMP_EMIS }];
  PXH.palette = () => buildPalette({ ramps: RAMPS });
  PXH.zbands = () => ZB;
}
app.start();
