// @ts-check
// Example pxa scene (M3 part 2): a clockmaker's attic workshop at dusk, 640x360, a 6 s seamless loop. Built from
// plan.json (refkit plan --brief brief.json; plan-check clean), with the gallery's clocktower-interior-dusk as the
// bar for light and detail (studied, not copied). `pxa build workshop` decomposes it (asset.json): five gears and a
// pendulum are movers, the window beams, the dust in them and the lamp flames are fx.
// Scene page contract (05 §13.1): leave out every item named in hide=<id,id,...>. Every element has its own z.
import {
  createApp, STEP, withUrlEnv, mergeEnv, setFrame, periodicEnv, bakeScene, layerStack, Z,
  rampFrom, buildPalette, registerPalette, paletteBudget, hexToLinear, mixRamps, litRamp, airRamps, veilTones,
  hash2, keyLight, cycle, loopParticles,
  shapeRect, shapePoly, shapeFn, shapeOp, shapeEllipse, shapeEdge, formFlat, formPlane, formRound, formBevel, formRidged,
  patternOf, paintSurface, createSprite, skyGradient, cloudField, Plate, inkPost, createLife, createPart, makeStyle,
  createMasonry, createPlanks, blockNormal, BLOCK_N, textureStep, rampAt,
} from './engine/pixelcore.js';
import plan from './plan.json' with { type: 'json' };

const T = 6;                                    // THE LOOP, seconds
const [W, H] = plan.size, S = setFrame(W, H), px = S.px;
const Q = new URLSearchParams(location.search);
const HIDE = new Set(String(Q.get('hide') || '').split(',').filter(Boolean));
const show = (/** @type {string} */ item) => !HIDE.has(item);
const fx = (/** @type {number} */ f) => Math.round(f * W), fy = (/** @type {number} */ f) => Math.round(f * H);
const box = (/** @type {string} */ id) => { const s = plan.shapes.find((/** @type {any} */ q) => q.id === id); const b = s.shape.box; return [fx(b[0]), fy(b[1]), fx(b[2]), fy(b[3])]; };

// ---- depth bands (z): unique per element
// the room is on the play layer (point lights light only that layer); the town outside the window is the far plane
const ZB = { town: 0.92, wall: 0.56, beam: 0.555, shelfBack: 0.55, frame: 0.545, gear: 0.535, case: 0.524, pend: 0.515, glass: 0.512, lamp: 0.505, bench: Z.SURFACE };
const STACK = layerStack({ planes: [{ name: 'far', z: ZB.town }], sky: true, near: 1,
  haze: { color: 0x4a3050, from: 0.02, to: 0.3 }, quiet: true });

// ---- palette (dark -> light)
const SKY = [0x2a1e46, 0x3e2a5e, 0x5e3a74, 0x8a4c82, 0xb8607e, 0xe08474, 0xf6ac78, 0xffd6a0];
const ROOFS = [0x1e1630, 0x2c2040, 0x3c2a4c];
const STONE = rampFrom([0x140e1a, 0x261a2a, 0x3a2a3c, 0x54404e, 0x725a66, 0x987c84], 9);
const WOOD = rampFrom([0x1c120e, 0x34221a, 0x523424, 0x744c30, 0x9a6a40, 0xc29058], 9);
const DARKWOOD = rampFrom([0x140c0c, 0x2a1a14, 0x46281c, 0x643a26, 0x885030], 8);
const BRASS = rampFrom([0x2a180c, 0x553414, 0x86581e, 0xb4802e, 0xdaa848, 0xf4d07a], 9);
const IRON = rampFrom([0x161218, 0x28222c, 0x3e3642, 0x5a505c, 0x7c7080], 6);
const GLASS = rampFrom([0x8a4a20, 0xe09050, 0xffd090, 0xfff4d8], 5);
const PAPER = rampFrom([0x5a4a48, 0x8a7a6e, 0xbcae98, 0xe0d6c0], 5);
const INK = [0x0d090f, 0x120c14, 0x241a26];
const DUST = [0xffc890, 0xffe4b8];

// ---- light: lamps carry the room, the low sun only comes through the window (a weak key plus the beam fx)
const LAMP = hexToLinear(0xffbb78), LAMP_I = 1.35, SUNC = hexToLinear(0xff9a6a), SUN_I = 0.2;
const AMB_NEAR = [0.022, 0.015, 0.032];
const ENV = withUrlEnv(periodicEnv(STACK.apply(mergeEnv({
  palette: 'workshop',
  sun: { color: SUNC, intensity: SUN_I },
  ambient: { near: AMB_NEAR, far: [0.04, 0.03, 0.06] },
  gi: { sky: [0.015, 0.01, 0.022], emissiveGain: 1.0 },
  rim: { plane: true, width: 2, color: SUNC, gain: 0 },
  areas: [],
  bloom: { threshold: 0.9, intensity: 0.6, radius: S.len(6), halo: 0, quant: 0.05 },
  lights: { dither: 0, wobble: 0.1, breath: 0, shadow: 2, soak: 40, normal: 0.5 },
  grade: { dither: 0, ditherFar: 0 },
  toe: [0.02, 0.016, 0.026, 5],
  litClamp: 0.74, emissiveGain: 0.5,
}, keyLight({ azimuth: 150, elevation: 28 }))), T));

const slice = (/** @type {number[]} */ r, /** @type {number} */ b, n = 2) => r.slice(Math.max(0, b - n), b + n + 1);
const toHex = (/** @type {number[]} */ c) => c.reduce((h, v) => (h << 8) | Math.round(255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, Math.min(1, v)) ** (1 / 2.4) - 0.055)), 0);
const shaded = (/** @type {number[]} */ ramp, /** @type {number[]} */ k) => ramp.map((h) => toHex(hexToLinear(h).map((v, i) => Math.min(1, v * k[i]))));
const lampCore = LAMP.map((c) => c * LAMP_I * 2.5), lampHalf = lampCore.map((c) => c * 0.45);
const LO = { steps: 6, from: 0, to: 1, litClamp: ENV.litClamp, fill: AMB_NEAR };
const BEAM_C = 0xffb27a;
const RAMPS = [SKY, ROOFS, STONE, WOOD, DARKWOOD, BRASS, IRON, GLASS, PAPER, INK, DUST,
  ...mixRamps([slice(STONE, 4, 4)], [lampHalf, lampCore], { ...LO, steps: 9 }), ...mixRamps([slice(WOOD, 4, 3), slice(BRASS, 4)], [lampHalf, lampCore], LO),
  ...mixRamps([slice(STONE, 5), slice(WOOD, 5)], [SUNC.map((c) => c * SUN_I * 2)], { ...LO, steps: 5 }),
  ...mixRamps([STONE, WOOD], [lampCore.map((c) => c * 0.08), lampCore.map((c) => c * 0.18)], { ...LO, steps: 8 }),   // the dim wall and floor between the pools
  litRamp(slice(IRON, 3), lampCore, { ...LO, steps: 4 }),
  shaded(STONE, [0.22, 0.2, 0.3]), shaded(STONE, [0.34, 0.3, 0.42]), shaded(WOOD, [0.26, 0.22, 0.32]), shaded(BRASS, [0.3, 0.26, 0.34]),   // the fill: without these the shade snaps to one colour
  ...airRamps(ROOFS, ENV, { fogAt: [ZB.town], sky: false }),
  veilTones([STONE[3], STONE[5], WOOD[3], WOOD[5], DARKWOOD[2]], BEAM_C, [0.08, 0.16, 0.26], 'add'),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('workshop', buildPalette({ ramps: RAMPS }));

// ---- layout (px) from the plan
const WIN = box('window'), BENCH = box('bench'), CASE = box('longcase'), SHELF = box('shelves'), FRAME = box('gearframe');
const FLOOR_Y = fy(0.82), BEAM_Y = fy(0.06), BEAM_H = fy(0.05);
const WC = [WIN[0] + (WIN[2] >> 1), WIN[1] + (WIN[2] >> 1)], WR = WIN[2] >> 1;            // the window's arch: centre, radius
const inWindow = (/** @type {number} */ x, /** @type {number} */ y) => x >= WIN[0] && x < WIN[0] + WIN[2] && y < WIN[1] + WIN[3] && (y >= WC[1] || Math.hypot(x + 0.5 - WC[0], y + 0.5 - WC[1]) <= WR);
const LAMPS = plan.light.lamps.map((/** @type {any} */ l) => [Math.round(l.x * W), Math.round(l.y * H)]);
const BENCH_LAMP = LAMPS[0], HANG = LAMPS[1], CANDLE = LAMPS[2];
const SCONCES = [[fx(0.305), fy(0.15)], [fx(0.73), fy(0.14)]], FLOOR_LAMP = [fx(0.715), fy(0.79)];   // more pools: dark between them
// gears: teeth n, pitch radius 1.25 n, centre; each turns 4 teeth per loop in 30 held steps (spokes n / 4 apart)
const GEARS = [
  { id: 'gear1', n: 32, c: [270, 118], dir: 1, z: ZB.gear, ramp: BRASS, spokes: 8 },
  { id: 'gear2', n: 16, c: [330, 118], dir: -1, z: ZB.gear - 0.003, ramp: BRASS, spokes: 4 },
  { id: 'gear3', n: 24, c: [355, 161], dir: 1, z: ZB.gear - 0.006, ramp: IRON, spokes: 6 },
  { id: 'gear4', n: 12, c: [243, 166], dir: -1, z: ZB.gear - 0.009, ramp: IRON, spokes: 3 },
  { id: 'gear5', n: 20, c: [403, 134], dir: -1, z: ZB.gear - 0.012, ramp: BRASS, spokes: 5 },
];
const GSTEP = 30;
const PEND = { x: CASE[0] + (CASE[2] >> 1), y: CASE[1] + px(64), len: px(118), amp: 8 };   // pivot, rod length, degrees

/** @param {any} ctx  the dusk seen through the window: sky bands (unlit, exact colours) */
function paintSky(ctx) {
  skyGradient(ctx.layers.sky, 0, 0, W, WIN[1] + WIN[3] + 4, SKY, { seam: 2, warp: 3, curve: 0.9, seed: 3 });
  const P = new Plate(W, H);   // long lit cloud bars across the dusk
  cloudField(P, { top: WIN[1] - WR, bottom: WIN[1] + WIN[3] - px(40), cover: 0.55, cell: [px(60), px(6)], tones: { shade: 2, body: 3, lit: 5, rim: 6 }, light: [-0.6, 0.8], seed: 4, x0: WIN[0] - 4 });
  P.flush(ctx.layers.sky, SKY);
}

/** @param {any} ctx  the town under it: far roofs, chimneys, a few lit windows (unlit) */
function paintTown(ctx) {
  const L = ctx.layers.far;
  L.brush({ z: ZB.town, occ: 0, mat: { unlit: true } });
  const base = WIN[1] + WIN[3];
  for (let x = WIN[0]; x < WIN[0] + WIN[2]; x++) {
    const h1 = px(26) + Math.round(hash2(Math.floor(x / px(13)), 1) * px(22)), h2 = px(12) + Math.round(hash2(Math.floor((x + 5) / px(9)), 2) * px(14));
    L.rect(x, base - h1, 1, h1 - h2, ROOFS[1]); L.rect(x, base - h2, 1, h2, ROOFS[0]);
    if (Math.floor(x / px(13)) % 3 === 0 && x % px(13) === px(6)) L.rect(x, base - h1 - px(6), 2, px(6), ROOFS[2]);   // chimneys
  }
  for (let i = 0; i < 9; i++) {                           // lit windows in the far houses
    const x = WIN[0] + px(6) + Math.round(hash2(i, 7) * (WIN[2] - px(12))), y = base - px(6) - Math.round(hash2(i, 8) * px(16));
    L.rect(x, y, 2, 2, i % 3 ? GLASS[1] : GLASS[2]);
  }
  L.brush({ mat: null });
}

/** @param {any} ctx  the back wall: violet brick less the window, a tie beam, struts, wall shelves (play layer, occ 0) */
function paintWall(ctx) {
  const F = ctx.layers.surface, z = ZB.wall, det = 1;
  // brick by the lamp-wall recipe (light.md §13): joints deeper and darker, each brick a little out of plane, patches
  // by whole bricks, so every lamp pool breaks into steps on the courses
  const mas = createMasonry({ courses: [7, 6, 8, 6, 7], joint: 18, jitter: 5, tall: 0.15, seed: 11 }), zb = Math.round(z * 255);
  for (let y = 0; y < FLOOR_Y; y++) for (let x = 0; x < W; x++) {
    if (inWindow(x, y)) continue;
    const c = mas.at(x, y);
    blockNormal(c, 11, { tilt: 0.45 });
    F.brush({ z, occ: 0, nx: BLOCK_N.nx, ny: BLOCK_N.ny });
    F.zb = zb + (c.joint ? 3 : 0);
    F.put(x, y, c.joint ? STONE[2] : rampAt(STONE, 3 + textureStep(x, y, 11, { block: c, mid: 0, small: 0.03, big: 2 })));
  }
  F.brush({ nx: 0, ny: 0 }); void det;
  // the window: a stone surround (bevel), mullions and a transom in dark wood, a sill
  const ring = shapeFn(WIN[0] - px(7), WIN[1] - WR - px(7), WIN[2] + px(14), WIN[3] + WR + px(14), (x, y) => {
    const inner = inWindow(x, y), d = Math.hypot(x + 0.5 - WC[0], y + 0.5 - WC[1]);
    const outer = (x >= WIN[0] - px(6) && x < WIN[0] + WIN[2] + px(6) && y < WIN[1] + WIN[3] + px(2) && (y >= WC[1] || d <= WR + px(6)));
    return outer && !inner ? 1 : 0;
  });
  paintSurface(F, ring, formBevel(ring, { width: 3, profile: 'round' }), { ramp: STONE, body: 5, pattern: patternOf('courses', { cell: [px(10), px(7)], seed: 12 }), occ: 0, seed: 12 }, { z: z - 0.006 });
  F.brush({ z: z - 0.01, occ: 0 });
  const mx = WC[0], ty = WC[1] + px(10);
  F.rect(mx - 1, WIN[1] - WR, 3, WIN[3] + WR, DARKWOOD[2]); F.rect(mx - 1, WIN[1] - WR, 1, WIN[3] + WR, DARKWOOD[3]);
  F.rect(WIN[0], ty, WIN[2], 3, DARKWOOD[2]); F.rect(WIN[0], ty, WIN[2], 1, DARKWOOD[3]);
  for (const gx of [WIN[0] + Math.round(WIN[2] * 0.25), WIN[0] + Math.round(WIN[2] * 0.75)]) F.rect(gx, ty, 1, WIN[1] + WIN[3] - ty, DARKWOOD[1]);
  for (let y = ty + px(28); y < WIN[1] + WIN[3]; y += px(28)) F.rect(WIN[0], y, WIN[2], 1, DARKWOOD[1]);
  paintSurface(F, shapeRect(WIN[0] - px(9), WIN[1] + WIN[3], WIN[2] + px(18), px(5)), formBevel(shapeRect(0, 0, WIN[2] + px(18), px(5)), { width: 1, profile: 'round' }), { ramp: STONE, body: 6, occ: 0, seed: 13 }, { z: z - 0.012 });
  // the tie beam and two raking struts (the attic roof)
  const beam = shapeRect(0, BEAM_Y, W, BEAM_H);
  paintSurface(F, beam, formBevel(beam, { width: 2, profile: 'round' }), { ramp: DARKWOOD, body: 3, vary: 0.6, pattern: patternOf('boards', { cell: [px(90), BEAM_H], seed: 14 }), occ: 0, seed: 14 }, { z: ZB.beam });
  for (const [x0, x1] of [[fx(0.3), fx(0.2)], [fx(0.74), fx(0.84)]]) {
    const s = shapePoly([x0, BEAM_Y + BEAM_H, x0 + px(12), BEAM_Y + BEAM_H, x1 + px(12), FLOOR_Y, x1, FLOOR_Y]);
    paintSurface(F, s, formBevel(s, { width: 2, profile: 'round' }), { ramp: DARKWOOD, body: 2, vary: 0.6, pattern: patternOf('boards', { cell: [px(120), px(12)], along: 'v', seed: 15 }), occ: 0, seed: 15 }, { z: ZB.beam - 0.002 });
  }
  // a wall shelf left of the window with jars, and a tool rack over the bench
  F.brush({ z: ZB.shelfBack, occ: 0 });
  for (const [sx, sy, sw] of [[fx(0.3), fy(0.2), fx(0.07)], [fx(0.3), fy(0.33), fx(0.07)]]) {
    F.rect(sx, sy, sw, 3, WOOD[3]); F.rect(sx, sy + 3, sw, 1, WOOD[1]);
    for (let k = 0; k < 4; k++) {
      const jx = sx + 2 + k * Math.floor(sw / 4), jh = px(8) + Math.round(hash2(k, sy) * px(6)), c = [PAPER, GLASS, BRASS, IRON][k];
      paintSurface(F, shapeRect(jx, sy - jh, Math.floor(sw / 4) - 3, jh), formRound({ of: 'cylinder', box: [jx, sy - jh, Math.floor(sw / 4) - 3, jh] }), { ramp: c, body: c.length >> 1, occ: 0, seed: k + sy }, { z: ZB.shelfBack - 0.002 });
    }
  }
}

/** @param {any} ctx  the mid plane: the gear board, the longcase clock, the shelves of clocks, the hanging lamp */
function paintMid(ctx) {
  const M = ctx.layers.surface, det = 1;
  // the gear board: oak boards on the wall, iron studs, the gears' axle bosses (the gears are parts)
  const [gx, gy, gw, gh] = FRAME, fr = shapeRect(gx, gy, gw, gh);
  paintSurface(M, fr, formBevel(fr, { width: 3, profile: 'round' }), { ramp: DARKWOOD, body: 2, vary: 0.6, pattern: patternOf('boards', { cell: [px(70), px(9)], seed: 21 }), wear: 0.4, occ: 0, detail: det, seed: 21 }, { z: ZB.frame });
  M.brush({ z: ZB.frame - 0.002, occ: 0 });
  for (let x = gx + 4; x < gx + gw - 3; x += px(18)) for (const y of [gy + 3, gy + gh - 5]) { M.rect(x, y, 2, 2, IRON[3]); M.rect(x + 1, y + 1, 1, 1, IRON[1]); }
  // the longcase clock: a dark case with a hood, a dial, a glass door over the pendulum
  const [cx, cy, cw, ch] = CASE, body = shapeRect(cx + px(6), cy + px(48), cw - px(12), ch - px(48)), hood = shapeRect(cx, cy, cw, px(50));
  paintSurface(M, body, formBevel(body, { width: 2, profile: 'round' }), { ramp: DARKWOOD, body: 3, vary: 0.6, pattern: patternOf('boards', { cell: [px(160), px(10)], along: 'v', seed: 22 }), occ: 0, seed: 22 }, { z: ZB.case });
  paintSurface(M, hood, formBevel(hood, { width: 3, profile: 'round' }), { ramp: DARKWOOD, body: 4, pattern: patternOf('panels', { cell: [px(20), px(16)], seed: 23 }), occ: 0, seed: 23 }, { z: ZB.case - 0.002 });
  M.brush({ z: ZB.case - 0.003, occ: 0 }); M.rect(cx - 2, cy - 3, cw + 4, 3, DARKWOOD[4]); M.rect(cx + 4, cy - 6, cw - 8, 3, DARKWOOD[3]);
  const dr = px(17), dc = [cx + (cw >> 1), cy + px(25)];
  // the dial over the hood's bevel relief (ztest off): an enamel face, a chapter ring, hour marks, two hands
  paintSurface(M, shapeEllipse(dc[0], dc[1], dr, dr), formFlat(), { ramp: PAPER, body: 3, occ: 0, seed: 24 }, { z: ZB.case - 0.03, ztest: false });
  M.brush({ z: ZB.case - 0.032, occ: 0, ztest: false });
  for (let a = 0; a < 360; a += 2) { const t = (a * Math.PI) / 180; M.put(Math.round(dc[0] + Math.sin(t) * (dr - 6)), Math.round(dc[1] - Math.cos(t) * (dr - 6)), PAPER[1]); M.put(Math.round(dc[0] + Math.sin(t) * (dr + 0.5)), Math.round(dc[1] - Math.cos(t) * (dr + 0.5)), BRASS[4]); }
  for (let k = 0; k < 12; k++) { const a = (k / 12) * Math.PI * 2, r = dr - 3; M.rect(Math.round(dc[0] + Math.sin(a) * r) - (k % 3 ? 0 : 1), Math.round(dc[1] - Math.cos(a) * r) - (k % 3 ? 0 : 1), k % 3 ? 1 : 2, k % 3 ? 2 : 2, INK[1]); }
  for (let k = 0; k <= px(10); k++) M.put(dc[0] - Math.round(k * 0.45), dc[1] - k, INK[0]);
  for (let k = 0; k <= px(7); k++) M.put(dc[0] + k, dc[1] + Math.round(k * 0.3), INK[0]);
  M.brush({ ztest: true });
  for (let a = 0; a < 360; a += 4) { const r = dr + 1, t = (a * Math.PI) / 180; M.rect(Math.round(dc[0] + Math.sin(t) * r), Math.round(dc[1] - Math.cos(t) * r), 1, 1, BRASS[3]); }
  // the door: a dark interior (the pendulum swings in front of it), a brass-edged frame
  const door = [cx + px(14), cy + px(56), cw - px(28), ch - px(96)];
  M.brush({ z: ZB.case + 0.004, occ: 0 }); M.rect(door[0], door[1], door[2], door[3], DARKWOOD[0]);
  M.brush({ z: ZB.glass, occ: 0 });
  M.rect(door[0] - 2, door[1] - 2, door[2] + 4, 2, BRASS[2]); M.rect(door[0] - 2, door[1] + door[3], door[2] + 4, 2, BRASS[1]);
  M.rect(door[0] - 2, door[1], 2, door[3], BRASS[3]); M.rect(door[0] + door[2], door[1], 2, door[3], BRASS[1]);
  for (let y = door[1] + 3; y < door[1] + door[3] - 3; y += 9) M.rect(door[0] + 2, y, 1, 3, GLASS[0]);   // a glint on the glass
  // shelves of small clocks and parts
  const [sx, sy, sw, sh] = SHELF;
  paintSurface(M, shapeRect(sx, sy, sw, sh), formFlat(), { ramp: WOOD, body: 2, vary: 0.6, pattern: patternOf('boards', { cell: [px(80), px(8)], along: 'v', seed: 25 }), occ: 0, seed: 25 }, { z: ZB.case + 0.01 });
  for (let k = 0; k < 4; k++) {
    const y = sy + px(22) + k * Math.floor((sh - px(24)) / 3);
    M.brush({ z: ZB.case + 0.006, occ: 0 }); M.rect(sx, y, sw, 3, WOOD[4]); M.rect(sx, y + 3, sw, 1, WOOD[1]);
    for (let j = 0; j < 3; j++) {
      const ox = sx + 4 + j * Math.floor((sw - 6) / 3), r = px(5) + (j + k) % 2 * 2, ccx = ox + r, ccy = y - r - 1;
      if (j % 2 === k % 2) {      // a small round clock
        paintSurface(M, shapeEllipse(ccx, ccy, r, r), formRound({ of: 'sphere', box: [ccx - r, ccy - r, 2 * r, 2 * r] }), { ramp: BRASS, body: 3, occ: 0, seed: k * 3 + j }, { z: ZB.case + 0.004 });
        M.brush({ z: ZB.case + 0.002, occ: 0 }); M.rect(ccx - r + 2, ccy - r + 2, 2 * r - 3, 2 * r - 3, PAPER[3]); M.rect(ccx, ccy - r + 3, 1, r - 2, INK[1]); M.rect(ccx, ccy, r - 2, 1, INK[1]);
      } else {                    // a box of parts
        paintSurface(M, shapeRect(ox, y - px(7), 2 * r, px(7)), formBevel(shapeRect(0, 0, 2 * r, px(7)), { width: 1, profile: 'round' }), { ramp: j ? WOOD : IRON, body: 4, occ: 0, seed: k * 5 + j }, { z: ZB.case + 0.004 });
      }
    }
  }
  // the hanging lamp: a chain from the tie beam, a brass shade, the glowing glass (emissive, occ 0)
  const [hx, hy] = HANG;
  M.brush({ z: ZB.lamp, occ: 0, emis: 0 });
  for (let y = BEAM_Y + BEAM_H; y < hy - px(8); y++) M.rect(hx + (y % 4 < 2 ? 0 : 1), y, 1, 1, y % 2 ? IRON[3] : IRON[1]);
  paintSurface(M, shapePoly([hx - px(10), hy - px(1), hx - px(3), hy - px(9), hx + px(4), hy - px(9), hx + px(11), hy - px(1)]), formRound({ of: 'cone', box: [hx - px(10), hy - px(9), px(21), px(9)] }),
    { ramp: BRASS, body: 3, occ: 0, seed: 26 }, { z: ZB.lamp - 0.002 });
  M.brush({ z: ZB.lamp - 0.004, occ: 0, emis: 120 }); M.rect(hx - px(5), hy - 1, px(11), px(5), GLASS[3]); M.rect(hx - px(3), hy, px(7), px(3), GLASS[4]);
  // a candle sconce on the clock's side
  const [kx, ky] = CANDLE;
  M.brush({ z: ZB.lamp + 0.002, occ: 0, emis: 0 }); M.rect(kx - 4, ky + px(10), 9, 2, BRASS[3]); M.rect(kx - 1, ky + px(3), 3, px(7), PAPER[3]); M.rect(kx - 1, ky + px(3), 1, px(7), PAPER[2]);
  // tools hung from the tie beam and pegs: saws, hammers, coils of wire, a row of small wall clocks (contrast where
  // the lamps flatten the brick)
  M.brush({ z: ZB.gear + 0.008, occ: 0, emis: 0, ztest: false });
  for (let i = 0; i < 26; i++) {
    const x = fx(0.33) + i * px(9) + Math.round(hash2(i, 70) * px(4)); if (x > fx(0.67) && x < fx(0.79)) continue;
    const y = BEAM_Y + BEAM_H, kind = Math.floor(hash2(i, 71) * 4), len = px(8) + Math.round(hash2(i, 72) * px(12));
    M.rect(x, y, 1, 2, IRON[3]);                                                 // the peg
    if (kind === 0) { M.rect(x - 1, y + 2, 3, len, IRON[2]); M.rect(x - 1, y + 2, 1, len, IRON[4]); M.rect(x - 2, y + 2 + len, 5, 2, WOOD[4]); }   // a file
    else if (kind === 1) { M.rect(x, y + 2, 1, len, WOOD[4]); M.rect(x - 3, y + 2 + len, 7, 3, IRON[3]); M.rect(x - 3, y + 2 + len, 7, 1, IRON[4]); }   // a hammer
    else if (kind === 2) for (let a = 0; a < 360; a += 20) { const t = (a * Math.PI) / 180; M.put(Math.round(x + Math.cos(t) * 4), Math.round(y + 7 + Math.sin(t) * 4), a < 180 ? BRASS[2] : BRASS[4]); }   // a coil
    else { M.rect(x - 2, y + 2, 5, len, WOOD[2]); for (let k = 0; k < len; k += 2) M.put(x + 2, y + 2 + k, IRON[4]); M.rect(x - 2, y + 2, 5, 1, WOOD[4]); }   // a saw
  }
  M.brush({ ztest: true });
  // wall lanterns: an iron bracket and a small glass box each
  for (const [sx2, sy2] of SCONCES) {
    M.brush({ z: ZB.lamp + 0.003, occ: 0, emis: 0 });
    M.rect(sx2 - px(6), sy2 + px(9), px(12), 2, IRON[2]); M.rect(sx2 - 3, sy2 - 2, 7, 2, IRON[3]); M.rect(sx2 - 3, sy2 + px(7), 7, 2, IRON[1]);
    M.brush({ z: ZB.lamp + 0.001, occ: 0, emis: 120 }); M.rect(sx2 - 2, sy2, 5, px(7), GLASS[3]); M.rect(sx2 - 1, sy2 + 1, 3, px(7) - 2, GLASS[4]);
  }
  M.brush({ emis: 0 });
}

/** @param {any} ctx  the play plane: the floor boards, the workbench with its lamp and work */
function paintPlay(ctx) {
  const P = ctx.layers.surface, seed = 40;
  // the floor: boards in rows 3, 4, 5 … px deep toward the front (a perspective band in a side view), each board its
  // own tone step, butt joints staggered, a dark seam between rows; tipped toward the viewer (normal up)
  const FB = 3, SEAM = -2;   // the boards' base step and the seam row's offset
  for (let y = FLOOR_Y, row = 0, d = 3; y < H; y += d, row++, d = Math.min(9, 3 + row)) {
    const zr = ZB.bench + 0.04 - (0.04 * (y - FLOOR_Y)) / (H - FLOOR_Y), off = Math.round(hash2(row, 5) * px(60));
    for (let x = 0; x < W; x++) {
      const len = px(70) + d * 6, k = Math.floor((x + off) / len), joint = (x + off) % len === 0;
      const step = joint ? FB - 2 : FB + Math.round((hash2(k, row, 9) - 0.5) * 3.2) + (hash2(x >> 3, row, 10) < 0.12 ? -1 : 0);
      P.brush({ z: zr, occ: 255, nx: 0, ny: -0.55 });
      for (let j = 0; j < d && y + j < H; j++) P.put(x, y + j, j === 0 ? WOOD[Math.max(0, Math.min(8, step + SEAM))] : rampAt(WOOD, step + (j === 1 && d > 4 ? 1 : 0)));
    }
  }
  P.brush({ nx: 0, ny: 0 });
  // the skirting where the wall meets the floor
  P.brush({ z: ZB.bench + 0.021, occ: 0 }); P.rect(0, FLOOR_Y - 3, W, 3, DARKWOOD[2]); P.rect(0, FLOOR_Y - 3, W, 1, DARKWOOD[3]);
  // the bench: a thick top seen a little from above, a front apron, legs, a shelf under it
  const [bx, by, bw, bh] = BENCH, top = shapeRect(bx, by, bw, px(9));
  paintSurface(P, top, formPlane({ origin: [bx, by], pitch: 60, horizon: by - px(30) }), { ramp: WOOD, body: 5, vary: 0.6, pattern: patternOf('boards', { cell: [px(110), px(3)], seed: seed + 1 }), wear: 0.3, occ: 255, seed: seed + 1 }, { z: ZB.bench });
  const apron = shapeRect(bx, by + px(9), bw, px(12));
  paintSurface(P, apron, formBevel(apron, { width: 2, profile: 'round' }), { ramp: WOOD, body: 3, vary: 0.6, pattern: patternOf('boards', { cell: [px(80), px(6)], seed: seed + 2 }), occ: 255, seed: seed + 2 }, { z: ZB.bench - 0.002 });
  for (let k = 0; k < 3; k++) {               // drawers in the apron
    const dx = bx + px(20) + k * Math.round(bw / 3);
    P.brush({ z: ZB.bench - 0.004, occ: 0 }); P.rect(dx, by + px(11), px(40), px(8), WOOD[2]); P.rect(dx, by + px(11), px(40), 1, WOOD[1]); P.rect(dx + px(18), by + px(14), px(4), 2, BRASS[4]);
  }
  for (const lx of [bx + px(6), bx + bw - px(16)]) {
    const leg = shapeRect(lx, by + px(21), px(10), FLOOR_Y + px(14) - by - px(21));
    paintSurface(P, leg, formRound({ of: 'cylinder', box: [lx, by + px(21), px(10), FLOOR_Y] }), { ramp: WOOD, body: 2, occ: 0, seed: lx }, { z: ZB.bench - 0.001 });
  }
  P.brush({ z: ZB.bench + 0.006, occ: 0 }); P.rect(bx + px(16), FLOOR_Y - px(4), bw - px(32), px(4), WOOD[2]); P.rect(bx + px(16), FLOOR_Y - px(4), bw - px(32), 1, WOOD[3]);
  // on the bench: the lamp (an iron arm, a green-brass shade, the bulb), a clock movement, tools, a vise
  const [lx, ly] = BENCH_LAMP;
  P.brush({ z: ZB.bench - 0.01, occ: 0, emis: 0 });
  P.rect(lx - px(8), by - 3, px(16), 3, IRON[2]); P.rect(lx - 1, ly + px(4), 2, by - ly - px(4), IRON[3]);
  paintSurface(P, shapePoly([lx - px(12), ly + px(4), lx - px(5), ly - px(5), lx + px(5), ly - px(5), lx + px(12), ly + px(4)]), formRound({ of: 'cone', box: [lx - px(12), ly - px(5), px(24), px(9)] }),
    { ramp: BRASS, body: 2, occ: 0, seed: 50 }, { z: ZB.bench - 0.012 });
  P.brush({ z: ZB.bench - 0.014, occ: 0, emis: 120 }); P.rect(lx - px(7), ly + px(4), px(14), px(3), GLASS[3]); P.rect(lx - px(4), ly + px(4), px(8), px(2), GLASS[4]);
  P.brush({ emis: 0 });
  // a clock movement under repair: a plate with small wheels (static), paper drawings, a vise at the right end
  const mv = [bx + Math.round(bw * 0.45), by - px(12)];
  paintSurface(P, shapeRect(mv[0] - px(15), mv[1] - px(6), px(30), px(16)), formBevel(shapeRect(0, 0, px(30), px(16)), { width: 1, profile: 'round' }), { ramp: BRASS, body: 2, occ: 0, seed: 51 }, { z: ZB.bench - 0.008 });
  P.brush({ z: ZB.bench - 0.03, occ: 0, ztest: false });
  for (const [ox, oy, r] of [[-7, 1, 5], [5, 0, 4], [0, 6, 3]]) {          // wheels: a toothed rim, crossings, an arbor
    for (let a = 0; a < 360; a += 6) { const t = (a * Math.PI) / 180, rr = r + ((a / 6) % 2 ? 0.6 : 0); P.put(Math.round(mv[0] + ox + Math.cos(t) * rr), Math.round(mv[1] + oy + Math.sin(t) * rr), (a / 6) % 2 ? BRASS[5] : BRASS[3]); }
    P.rect(mv[0] + ox - r + 1, mv[1] + oy, 2 * r - 1, 1, BRASS[1]); P.rect(mv[0] + ox, mv[1] + oy - r + 1, 1, 2 * r - 1, BRASS[1]); P.put(mv[0] + ox, mv[1] + oy, IRON[4]);
  }
  P.brush({ ztest: true });
  P.brush({ z: ZB.bench - 0.003, occ: 0 });
  for (let k = 0; k < 3; k++) { const x = bx + px(30) + k * px(9), y = by + 1 + (k % 2); P.rect(x, y, px(12), px(6), PAPER[2 + (k % 2)]); P.rect(x + 2, y + 2, px(7), 1, PAPER[0]); }
  const vx = bx + bw - px(40);
  paintSurface(P, shapeRect(vx, by - px(14), px(22), px(14)), formBevel(shapeRect(0, 0, px(22), px(14)), { width: 2, profile: 'round' }), { ramp: IRON, body: 3, occ: 0, seed: 53 }, { z: ZB.bench - 0.007 });
  P.brush({ z: ZB.bench - 0.008, occ: 0 }); P.rect(vx + px(22), by - px(9), px(12), 2, IRON[4]); P.rect(vx + px(33), by - px(11), 2, px(6), IRON[3]);
  for (let k = 0; k < 5; k++) { const x = bx + px(250) + k * px(5); P.rect(x, by - px(5), 1, px(5), k % 2 ? IRON[4] : WOOD[4]); }   // tools in a rack
  // a lantern standing on the floor by the crate
  const [fl0, fl1] = FLOOR_LAMP;
  P.brush({ z: ZB.bench - 0.018, occ: 0, emis: 0 }); P.rect(fl0 - 4, fl1 - px(13), 9, 2, IRON[3]); P.rect(fl0 - 4, fl1 - 1, 9, 2, IRON[2]); P.rect(fl0, fl1 - px(16), 1, 3, IRON[3]);
  P.brush({ z: ZB.bench - 0.019, occ: 0, emis: 120 }); P.rect(fl0 - 3, fl1 - px(11), 7, px(10), GLASS[3]); P.rect(fl0 - 1, fl1 - px(9), 3, px(7), GLASS[4]);
  P.brush({ emis: 0 });
  // things on the floor: a crate of scrap, a coil of wire
  paintSurface(P, shapeRect(fx(0.74), FLOOR_Y - px(24), px(34), px(26)), formBevel(shapeRect(0, 0, px(34), px(26)), { width: 2, profile: 'round' }),
    { ramp: WOOD, body: 3, vary: 0.6, pattern: patternOf('boards', { cell: [px(40), px(6)], seed: 54 }), occ: 0, seed: 54 }, { z: ZB.bench - 0.016 });
}

/** @param {any} ctx  the near frame: a roof timber across the top, a post on the left, a stool's dark shape (no light) */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });
  N.rect(0, 0, W, px(20), INK[1]); N.rect(0, px(18), W, 2, INK[2]);
  for (let x = px(30); x < W; x += px(94) + (x % 11)) { N.rect(x, px(20), px(8), px(5), INK[1]); N.rect(x + 1, px(25), px(6), 1, INK[2]); }   // the joists' ends
  inkPost(N, 0, H, px(18), H, { inks: INK, cap: 0, bands: 3, light: 1, seed: 61 });
  N.rect(0, 0, px(18), H, INK[1]); N.rect(px(16), 0, 2, H, INK[2]);
  // grain on the near timbers: long lines one ink lighter, so the frame is dark but never a dead block
  for (let y = 2; y < px(18); y += 4) for (let x = 0; x < W; x++) if (hash2(x >> 4, y, 62) > 0.3) N.put(x, y + (hash2(x >> 5, y, 63) > 0.7 ? 1 : 0), INK[2]);
  for (let x = 3; x < px(15); x += 4) for (let y = px(20); y < H; y++) if (hash2(x, y >> 4, 64) > 0.3) N.put(x + (hash2(x, y >> 5, 65) > 0.7 ? 1 : 0), y, INK[2]);
  // a stool, bottom right
  const sx = fx(0.88), sy = fy(0.8);
  N.rect(sx, sy, px(70), px(7), INK[1]); N.rect(sx, sy, px(70), 1, INK[2]);
  for (const lx of [sx + px(4), sx + px(56)]) N.rect(lx, sy + px(7), px(6), H - sy, INK[1]);
  N.rect(sx + px(4), H - px(18), px(58), px(3), INK[1]);
  N.brush({ mat: null });
}

/** a gear: n teeth on a rim, `spokes` spokes, a hub; every part has relief so each turned step is re-lit */
function gearArt(/** @type {any} */ g) {
  const R = Math.round(1.25 * g.n), O = R + 4, n = 2 * O + 1, A = createSprite(n, n, { z: g.z }), c = O;
  const annulus = (/** @type {number} */ r0, /** @type {number} */ r1) => shapeFn(0, 0, n, n, (x, y) => { const d = Math.hypot(x - c, y - c); return d >= r0 && d <= r1 ? 1 : 0; });
  const teeth = shapeFn(0, 0, n, n, (x, y) => {
    const d = Math.hypot(x - c, y - c), a = Math.atan2(y - c, x - c), u = (((a / (2 * Math.PI)) * g.n) % 1 + 1) % 1;
    return d > R - 2 && d <= O && Math.abs(u - 0.5) < (d > O - 1.5 ? 0.2 : 0.27) ? 1 : 0;
  });
  paintSurface(A, teeth, formBevel(teeth, { width: 1, profile: 'round' }), { ramp: g.ramp, body: 4, occ: 0, seed: g.n }, { z: g.z + 0.001 });
  const rimW = Math.max(3, Math.round(R * 0.16)), rim = annulus(R - rimW - 1, R);
  paintSurface(A, rim, formRidged(formBevel(rim, { width: 2, profile: 'round' }), { along: 'v', period: 3, profile: 'round' }), { ramp: g.ramp, body: 4, occ: 0, seed: g.n + 1 }, { z: g.z });
  for (let k = 0; k < g.spokes; k++) {
    const a = (k / g.spokes) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), hw = Math.max(1.5, R * 0.07), r1 = R - rimW;
    const sp = shapePoly([c - sa * hw, c + ca * hw, c + ca * r1 - sa * hw, c + sa * r1 + ca * hw, c + ca * r1 + sa * hw, c + sa * r1 - ca * hw, c + sa * hw, c - ca * hw]);
    paintSurface(A, sp, formBevel(sp, { width: 1, profile: 'ridge' }), { ramp: g.ramp, body: 3, occ: 0, seed: g.n + 2 + k }, { z: g.z + 0.002 });
  }
  const hr = Math.max(3, Math.round(R * 0.22)), hub = shapeEllipse(c, c, hr, hr);
  paintSurface(A, hub, formRound({ of: 'sphere', box: [c - hr, c - hr, 2 * hr, 2 * hr] }), { ramp: g.ramp, body: 4, occ: 0, seed: g.n + 30 }, { z: g.z - 0.002 });
  const ar = Math.max(1.5, hr * 0.4);
  paintSurface(A, shapeEllipse(c, c, ar, ar), formRound({ of: 'sphere', box: [c - ar, c - ar, 2 * ar, 2 * ar] }), { ramp: IRON, body: 2, occ: 0, seed: g.n + 31 }, { z: g.z - 0.003 });
  return { art: A, pivot: [c, c] };
}

function bake() {
  return bakeScene({ seed: 5, view: [W, H], size: [W, H], layers: STACK.layers, stages: [
    { name: 'sky', layer: 'sky', paint: paintSky },
    { name: 'town', layer: 'far', paint: paintTown },
    { name: 'wall', layer: 'surface', paint: paintWall },
    { name: 'mid', layer: 'surface', paint: paintMid },
    { name: 'play', layer: 'surface', paint: paintPlay },
    { name: 'fore', layer: 'fore', paint: paintFore },
  ] });
}

// ---- per-frame things
const S_PEND = makeStyle({ z: ZB.pend, occ: 0, emis: 0, emisGI: null, outline: null, shade: 'round' });
const MOTES = loopParticles({ count: 44, life: 3, T, seed: 9 });
// the low sun through the three window lights: soft streaky slabs falling right and down onto the bench (veil plumes)
const BEAMV = { levels: 3, cell: [px(8), px(70)], grain: 0.45, edge: 0.97, dither: 0.3, turn: 'axis', wrap: 2, seed: 7 };
const BEAMS = [0.22, 0.5, 0.78].map((u, i) => ({ x: WIN[0] + Math.round(WIN[2] * u), y: WIN[1] + Math.round(WIN[3] * (0.3 + 0.12 * i)), len: px(300 - 40 * i), al: 0.11 - 0.015 * i }));

/** @param {any} r @param {number} t */
function drawFrame(r, t) {
  const f = r.fx;
  if (show('beams')) {
    f.style({ blend: 'add', lit: false, gain: 1, z: 0.3, air: true }).veilStyle(BEAMV);
    for (const B of BEAMS) f.plume(B.x, B.y, B.x + B.len * 0.86, B.y + B.len * 0.5, px(14), px(38), BEAM_C, B.al, 0, 0.6, 0, 0);   // still air: the motes carry the motion
  }
  if (show('motes')) {                               // dust turning slowly in the beam
    f.style({ blend: 'add', lit: false, gain: 1.3, z: 0.3, air: true });
    MOTES.each(t, (/** @type {number} */ i, /** @type {number} */ age, /** @type {number} */ r1, /** @type {number} */ r2) => {
      const s = r1 * 0.9 + 0.05, mx = WIN[0] + WIN[2] * 0.5 + s * px(300) + Math.sin((age + r2) * 6.283) * px(4), my = WIN[1] + WIN[3] * 0.4 + s * px(170) + (r2 - 0.5) * px(60) - age * px(14);
      f.pixel(Math.round(mx), Math.round(my), DUST[i % 2], 0.55 * Math.sin(age * Math.PI));
    });
  }
  if (show('flames')) {                              // the candle and the lamp bulbs breathe a little: stepped, small
    const k = Math.floor(cycle(t, T, 12) * 4);
    f.style({ blend: 'add', lit: false, gain: 1, z: 0.25, air: false });
    const [kx, ky] = CANDLE;
    f.rect(kx - 1, ky + px(3) - 3 - (k % 2), 3, 3 + (k % 2), GLASS[3], 0.9); f.pixel(kx + (k === 2 ? 1 : 0), ky + px(3) - 4 - (k % 2), GLASS[4], 1);
  }
  if (show('pendulum')) {                            // the pendulum: three swings per loop, a brass rod and bob
    const a = (PEND.amp * Math.PI / 180) * Math.sin(2 * Math.PI * cycle(t, T, 3)), sx = Math.sin(a), cx = Math.cos(a), b = r.batch;
    const ex = PEND.x + sx * PEND.len, ey = PEND.y + cx * PEND.len;
    b.style(S_PEND);
    b.line(PEND.x, PEND.y, ex, ey, 2, BRASS[3]);
    b.circle(Math.round(ex), Math.round(ey), px(8), BRASS[4]);
    b.circle(Math.round(ex), Math.round(ey), px(4), BRASS[5]);
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 5,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => {
    /** @type {any} */ let life = null;
    /** @type {any[]} */ const parts = [];
    // steps keyed on whole ticks: GSTEP held steps per loop, each gear 4 teeth per loop (back to step 0 at the seam)
    const place = (/** @type {number} */ t) => {
      const k = Math.floor(Math.round(t / STEP) / (T * 60 / GSTEP)) % GSTEP;
      for (const p of parts) p.part.turnTo(p.g.dir * k * (48 / p.g.n));
    };
    return {
      camera: { x: 0, y: 0 },
      enter() {
        const baked = bake();
        app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('workshop'); app.setLayers(baked);
        life = createLife({ view: [W, H], seed: 5, loop: T });
        for (const g of GEARS) if (show(g.id)) {
          const A = gearArt(g);
          parts.push({ g, part: life.add(createPart({ layer: baked.buffers.surface, name: 'surface', art: A.art, x: g.c[0], y: g.c[1], pivot: A.pivot, angles: Math.round(7.5 * g.n) })) });
        }
        place(0); life.update(0, { x: 0, y: 0 });
      },
      update() {},
      time(/** @type {number} */ t) { life.reset(); place(t); life.update(0, { x: 0, y: 0 }); },
      render(/** @type {any} */ r) {
        place(r.time);
        life.draw(r.batch, 0, r.camera); life.draw(r.batch, 1); life.drawFx(r.fx); life.lights(r);
        drawFrame(r, r.time);
        r.addLight({ name: 'bench', x: BENCH_LAMP[0], y: BENCH_LAMP[1] + px(6), color: LAMP, intensity: LAMP_I, radius: px(110), kind: 'point', important: true });
        r.addLight({ name: 'hang', x: HANG[0], y: HANG[1] + px(3), color: LAMP, intensity: LAMP_I * 0.9, radius: px(110 * 0.9), kind: 'point', important: true });
        for (const [i, [sx2, sy2]] of SCONCES.entries()) r.addLight({ name: `sconce${i}`, x: sx2, y: sy2 + px(4), color: LAMP, intensity: LAMP_I * 0.7, radius: px(80), kind: 'point' });
        r.addLight({ name: 'floor', x: FLOOR_LAMP[0], y: FLOOR_LAMP[1] - px(6), color: LAMP, intensity: LAMP_I * 0.8, radius: px(90), kind: 'point' });
        r.addLight({ name: 'candle', x: CANDLE[0], y: CANDLE[1], color: LAMP, intensity: 1.6, radius: px(90), kind: 'point' });
        r.addLight({ name: 'landing', x: BENCH[0] + px(150), y: BENCH[1] - px(6), color: SUNC, intensity: 0.7, radius: px(90), kind: 'point', soft: true, aspect: 0.4, gi: 0.25 });   // where the beam lands
      },
      inspect: () => ({ palette: BUDGET.count, loop: T, hide: [...HIDE] }),
      boxes: () => GEARS.map((g) => { const O = Math.round(1.25 * g.n) + 4; return { name: g.id, x: g.c[0] - O, y: g.c[1] - O, w: 2 * O + 1, h: 2 * O + 1 }; }),
    };
  } }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) PXH.lights = () => [{ name: 'bench', x: BENCH_LAMP[0], y: BENCH_LAMP[1], radius: px(150), kind: 'point', intensity: LAMP_I, color: LAMP, emis: 120 }];
app.start();
