// @ts-check
// RPG village, map 3: the village edge and its gate on a cool, overcast, damp day (static wide background, 05 §13.4 /
// §13.5; scene lights §13.6). Inside: the last houses, a sharpened-log palisade behind the road, a wooden watchtower;
// the timber gateway the road passes through, torches burning on its posts; outside: the road on past a mossy stone
// arch bridge over a stream, the open view to misty hills, and dark spruce forest closing in at the right.
// Same frame and layer stack as village_square / village_market: scroll x 1000, six layers at the same parallax,
// the road band y 306-340. Nothing moves. Play-layer things are placed in MAP px: map x 0 = the left end of the play
// layer's scroll window. Background features that must line up with a map place use vx(map x, parallax).
import {
  createApp, withUrlEnv, mergeEnv, setFrame, bakeScene, layerStack, Z, rampFrom, buildPalette, registerPalette, paletteBudget,
  hexToLinear, airRamps, mixRamps, keyLight, hash2, valueNoise, ditherStep, shapeRect, shapePoly, shapeEllipse, shapeEdge, shapeOp,
  formFlat, formPlane, formRound, formBevel, formRidged, patternOf, paintSurface, skyGradient, cloudField, Plate, bakeOcclusion,
  buildWall, buildRoof, crownMass, ridgeline, bladeFan,
} from './engine/pixelcore.js';

const VW = 640, H = 360, SCROLL = 1000;
const W = Number(new URLSearchParams(location.search).get('width')) || VW, S = setFrame(W, H), px = S.px;
const OX = Math.round((W - VW) / 2);                 // the 640 px view at rest starts here
const PLAY_W = VW + 2 * Math.ceil((SCROLL + 2) / 2); // the play layer's scroll window (pxa scrollMargin(1, x))
const PL = Math.round((W - PLAY_W) / 2);             // map x 0 in bake px
const mx = (/** @type {number} */ m) => PL + m;
/** the x on a plane of parallax p that sits behind map x m when the camera is centred on m */
const vx = (/** @type {number} */ m, /** @type {number} */ p) => Math.round(W / 2 + (mx(m) - W / 2) * p);

// ---- depth: as the other village maps
const ZB = { village: 0.72, hills: 0.82, far: 0.92 }, PAR = { village: 0.6875, hills: 0.4375, far: 0.25 };
const STACK = layerStack({ planes: [{ name: 'village', z: ZB.village }, { name: 'hills', z: ZB.hills }, { name: 'far', z: ZB.far }], sky: true, near: 1,
  haze: { color: 0xa4b0b0, from: 0.12, to: 0.55 }, quiet: true });
const P_VIL = STACK.planes[0];
const ZP = { verge: 0.555, bridge: 0.535, back: 0.53, pal: 0.522, wall: 0.51, roof: 0.505, tower: 0.5, gate: 0.498, prop: 0.48, bush: 0.46, road: Z.SURFACE, front: 0.40 };

// ---- palette (dark -> light): slate, grey-green, desaturated moss; the torch flames the only warm colour
const SKY = [0x56626a, 0x606c72, 0x6a767c, 0x768286, 0x828c90, 0x8e989a, 0x9aa4a4, 0xa6aeac];
const CLOUD = [0x46525a, 0x56626a, 0x6a767c, 0x808a8e, 0x96a0a2, 0xadb4b4];
const FARH = [0x5c6a6e, 0x687678, 0x748282, 0x808e8c];
const HILL = [0x34423e, 0x404e48, 0x4c5c52, 0x5a6a5e, 0x68786a];
const MIST = [0x62706a, 0x6c7a74, 0x76847e, 0x808e89, 0x8b9894];   // only a few steps over the hills: a veil, not a lake
const SPRUCE = rampFrom([0x101814, 0x18241e, 0x223028, 0x2c3c32, 0x3a4a3e], 6);
const LEAF = rampFrom([0x1c2820, 0x2a3a2a, 0x3c4e36, 0x526442, 0x6a7a52], 6);
const GRASS = rampFrom([0x262e22, 0x36422c, 0x4a5638, 0x5e6a44, 0x767e56], 8);
const MOSS = rampFrom([0x2c3820, 0x42522a, 0x5a6a34, 0x727e42], 5);
const HAY = rampFrom([0x3e3a26, 0x5a5434, 0x766e46, 0x928858], 5);
const SOIL = rampFrom([0x2a2622, 0x3c3630, 0x504840, 0x645a4e, 0x786e60], 7);
const COBBLE = rampFrom([0x2a2e30, 0x3e4444, 0x545a5a, 0x6a7270, 0x828a86], 8);
const STONE = rampFrom([0x282c2a, 0x3a3f3b, 0x50554e, 0x666b63, 0x7e8379], 9);
const LOG = rampFrom([0x1a1816, 0x2a2622, 0x3c3630, 0x504840, 0x665c50], 7);
const TIMBER = rampFrom([0x181614, 0x26231f, 0x38332d, 0x4c463d, 0x625a4e], 6);
// a dead spruce's weathered bark [dark, body, lit]: grey-brown log tones, darker than the sky behind it. Taken from LOG
// (no ramp of its own: new colours this close to the logs' would pull the palisade's and the houses' pixels onto them)
const BARK = [LOG[2], LOG[4], LOG[5]];
const ROOF = rampFrom([0x1e201e, 0x2e302c, 0x40423c, 0x54554c, 0x68685c], 7);
const WATER = [0x222e34, 0x2e3c42, 0x3c4c52, 0x50626a, 0x6a7c80, 0x8a9a9c];
const PAPER = [0x6c6c62, 0x86867a, 0x9e9e90];
const IRON = [0x18191a, 0x2a2d30, 0x40454a, 0x5a6064];
const FLAME = [0x8a3410, 0xc4561c, 0xe8802c, 0xf8a84a, 0xffcc78];

// ---- light: a dim, high, diffuse key from the upper left; a lot of cool fill; the torches as small lamps
const SUNC = hexToLinear(0xd8e2e6), TORCH = hexToLinear(0xff9a44);
const AMB = [0.5, 0.54, 0.56];
const ENV = withUrlEnv(STACK.apply(mergeEnv({
  palette: 'gate', sun: { color: SUNC, intensity: 0.55 }, ambient: { near: AMB, far: [0.6, 0.64, 0.66] },
  gi: { sky: [0.16, 0.18, 0.2], emissiveGain: 1.2 }, bloom: { threshold: 0.9, intensity: 0.8, radius: S.len(5), halo: 0 }, lights: { breath: 0, dither: 0.02, wobble: 0.5, wobbleScale: px(14), levels: 4 },   // as village_market: four flat steps, uneven edges (no concentric rings)
  grade: { dither: 0, ditherFar: 0 }, litClamp: 0.9, emissiveGain: 0.5,
}, keyLight({ azimuth: 125, elevation: 55 }))));
const LO = { steps: 5, from: 0, to: 1, litClamp: 0.9, fill: AMB };
const torchCore = TORCH.map((c) => c * 2.2);
const slice = (/** @type {number[]} */ r, /** @type {number} */ b, n = 2) => r.slice(Math.max(0, b - n), b + n + 1);
const RAMPS = [SKY, CLOUD, FARH, HILL, MIST, SPRUCE, LEAF, GRASS, MOSS, HAY, SOIL, COBBLE, STONE, LOG, TIMBER, ROOF, WATER, PAPER, IRON, FLAME,
  ...mixRamps([slice(GRASS, 4), slice(STONE, 4), slice(LOG, 3), slice(ROOF, 3)], [SUNC.map((c) => c * 1.2)], LO),
  ...mixRamps([slice(LOG, 3), slice(STONE, 4), slice(TIMBER, 3), slice(SOIL, 3)], [torchCore], { ...LO, steps: 4 }),
  ...airRamps(SKY, ENV, { fogAt: [ZB.village, ZB.hills, ZB.far] }),
  ...airRamps(FARH, ENV, { fogAt: [ZB.far], sky: false }), ...airRamps(HILL, ENV, { fogAt: [ZB.hills], sky: false }),
  ...airRamps(MIST, ENV, { fogAt: [ZB.hills, ZB.far, ZB.village], sky: false }),
  ...airRamps(SPRUCE.slice(0, 5), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(GRASS.slice(2, 7), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(ROOF.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }), ...airRamps(LOG.slice(1, 6), ENV, { fogAt: [ZB.village], sky: false }),
  ...airRamps(WATER.slice(2, 6), ENV, { fogAt: [ZB.village], sky: false }),
];
const BUDGET = paletteBudget({ ramps: RAMPS });
registerPalette('gate', buildPalette({ ramps: RAMPS }));

// ---- ground lines (scene px)
const GTOP = 276, BASE = 300, ROAD_T = 306, ROAD_B = 340;
const LIGHTS = /** @type {{ name: string, x: number, y: number, color: number[], intensity: number, radius: number }[]} */ ([]);

// ---------------------------------------------------------------------------------------------------------------
/** @param {any} ctx  a low grey sky: the overcast in three cloud decks, broad and dark overhead, smaller and paler low down */
function paintSky(ctx) {
  const L = ctx.layers.sky;
  skyGradient(L, 0, 0, W, 280, SKY, { seam: 3, warp: 4, curve: 0.8, glow: { x: OX + px(400), y: px(170), r: px(300), ry: px(80), steps: 1.2 }, seed: 1 });
  const decks = [
    { top: px(140), bottom: px(206), cover: 0.6, cell: [px(56), px(16)], t: { shade: 3, body: 4, lit: 5, rim: 6 }, seed: 5 },
    { top: px(70), bottom: px(158), cover: 0.6, cell: [px(84), px(26)], t: { shade: 2, body: 3, lit: 4, rim: 5 }, seed: 4 },
    { top: 0, bottom: px(92), cover: 0.74, cell: [px(120), px(36)], t: { shade: 1, body: 2, lit: 3, rim: 4 }, seed: 3 },
  ];
  for (const d of decks) {
    const P = new Plate(W, H);
    cloudField(P, { top: d.top, bottom: d.bottom, cover: d.cover, cell: d.cell, tones: d.t, light: [-0.3, -1], soft: 0.5, belly: px(5), seed: d.seed });
    P.flush(L, CLOUD);
  }
}

/**
 * A spruce as tone indices on a Plate: tiers of drooping, ragged skirts widening downward, a leader on top; the left
 * (lit) flank a tone lighter, each tier's hem a tone darker. Each tier's two sides differ in reach and droop, the tier
 * spacing wanders, and now and then a side has broken off (a short side, a bare twig past it). t = [dark, body, lit].
 * Per tree (o): `lean` px the top stands off the foot, `gap` px per tier (fewer, fuller tiers or many thin ones),
 * `droop` scale of the hanging tips, `taper` 0..1 how much of the crown is narrow (a young or crowded tree is slim to
 * the ground, an old one spreads at the foot).
 * @param {{ lean?: number, gap?: number, droop?: number, taper?: number }} [o]
 */
function spruceSil(/** @type {Plate} */ F, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ w, /** @type {number} */ seed, t = [1, 2, 3], o = {}) {
  const n = Math.max(3, Math.round(h / (o.gap ?? px(12)))), top = foot - h, gap = h / n, dk = o.droop ?? 1, tp = o.taper ?? 0.1;
  const ax = (/** @type {number} */ y) => x + Math.round((o.lean ?? 0) * (foot - y) / h);   // the stem's x at height y
  F.rect(ax(top), top - 2, 1, 4, t[1]);
  if (hash2(0, 14, seed) < 0.5) F.put(ax(top) + (hash2(0, 15, seed) < 0.5 ? -1 : 1), top - 3, t[1]);   // a leader that bends
  for (let k = 0; k < n; k++) {
    const u = (k + 1) / n, base = Math.max(1, (w / 2) * (tp + (1 - tp) * Math.pow(u, 0.9)));
    const y0 = Math.round(top + (k / n) * h * 0.9 + (k ? (hash2(k, 6, seed) - 0.5) * gap * 0.55 : 0));
    const th = Math.max(3, Math.round(gap * (1.4 + 0.55 * hash2(k, 7, seed)))), cx = ax(y0 + (th >> 1));
    for (const s of [-1, 1]) {
      const full = base * (0.72 + 0.5 * hash2(k, s < 0 ? 1 : 8, seed));
      const broken = k > 1 && k < n - 1 && full > px(8) && hash2(k, s < 0 ? 9 : 12, seed) < 0.13;
      const hw = broken ? full * 0.5 : full, droop = Math.min(1.4, (0.15 + 0.85 * hash2(k, s < 0 ? 10 : 13, seed)) * dk), R = Math.max(1, Math.round(hw));
      for (let d = 0; d <= R; d++) {
        const e = d / Math.max(1, hw), X = cx + s * d;
        const hang = droop * e * e * e * th * 0.5;                                                  // the branch tip bends down
        const yT = y0 + Math.round(Math.pow(Math.min(1, e), 1.25) * th * 0.9 + hang);              // the slope of the tier
        let yB = y0 + th + Math.round(droop * e * e * th * 0.4 - (1 - e));                          // the hem
        if (e > 0.7) yB = Math.max(yT, Math.round(yB - (yB - yT) * ((e - 0.7) / 0.3) ** 1.5));     // tapering to the tip
        for (let y = yT; y <= yB; y++) {
          const v = (y - yT) / Math.max(1, yB - yT);
          F.put(X, y, v > 0.72 && yB - yT > 2 ? t[0] : s < 0 && e > 0.38 + 0.3 * hash2(d, k, seed) ? t[2] : t[1]);
        }
        if (e > 0.25 && e < 0.9 && hash2(X, k + 31, seed) < 0.3) F.put(X, yB + 1, t[0]);            // a ragged hem, a needle tuft here and there
        if (e > 0.4 && e < 0.85 && hash2(X, k + 37, seed) < 0.1) F.put(X, yB + 2, t[0]);
      }
      if (broken) for (let d = 0, L = Math.min(px(6), Math.round(full - hw) + 2); d < L; d++) F.put(cx + s * (R + d), y0 + Math.round(th * 0.75 + d * 0.4), t[0]);   // the bare twig
    }
  }
}

/**
 * A dead spruce (a snag) as tone indices: a tapering stem leaning a little, its top snapped off in a slanting break
 * with a splinter standing on the lit side; bare branch stubs 2 px thick that leave the stem slightly down and droop at
 * the tip (short near the top, longer lower down, some broken short), the lowest part of the stem bare but for a few
 * knots; a few long cracks in the bark. t = [dark, body, lit]
 */
function snagSil(/** @type {Plate} */ F, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ lean, /** @type {number} */ seed, t = [1, 2, 3]) {
  const top = foot - h, ax = (/** @type {number} */ y) => x + Math.round(lean * (foot - y) / h);
  const w0 = Math.max(3, Math.round(h / 28)), wAt = (/** @type {number} */ y) => Math.max(2, Math.round(w0 * (1 - 0.55 * (foot - y) / h)));
  const brk = Math.max(3, Math.round(h * 0.05));
  // the break: each column of the stem ends at its own height, the lit edge longest (the splinter), the rest jagged low
  const colTop = (/** @type {number} */ i, /** @type {number} */ wd) => i === 0 ? top - brk : i === 1 && wd > 2 ? top - Math.round(brk * 0.4) : top + Math.round(hash2(i, 20, seed) * 2) - (i === wd - 1 ? 0 : 1);
  for (let y = top - brk; y <= foot; y++) {
    const wd = wAt(Math.max(top, y)), c = ax(y);
    for (let i = 0; i < wd; i++) {
      if (y < colTop(i, wd)) continue;
      const crack = i > 0 && i < wd - 1 && hash2(i + c, Math.floor((y + i * 3) / 7), seed + 3) < 0.2;
      F.put(c + i, y, i === wd - 1 || crack ? t[0] : i === 0 ? t[2] : t[1]);
    }
  }
  const stub = (/** @type {number} */ y, /** @type {number} */ s, /** @type {number} */ L, /** @type {number} */ k) => {
    const a = 0.2 + 0.25 * hash2(k, 3, seed), b = 0.25 + 0.35 * hash2(k, 6, seed), wd = wAt(y), x0 = s < 0 ? ax(y) - 1 : ax(y) + wd;
    for (let d = 0; d < L; d++) {
      const u = d / Math.max(1, L - 1), yy = y + Math.round(d * a + u * u * L * b), xx = x0 + s * d;
      if (d >= L - 1) { F.put(xx, yy, t[1]); F.put(xx, yy + 1, t[1]); continue; }   // the tip, bent down
      F.put(xx, yy, s < 0 || u < 0.5 ? t[2] : t[1]); F.put(xx, yy + 1, t[1]);       // two px: the lit top, the underside
      if (L > px(9) && u < 0.4) F.put(xx, yy + 2, t[0]);                             // a long one thicker where it leaves the stem
    }
    if (L > px(8) && hash2(k, 7, seed) < 0.55) { const d = Math.round(L * 0.55), u = d / (L - 1), xx = x0 + s * d, yy = y + Math.round(d * a + u * u * L * b); F.put(xx, yy + 2, t[0]); F.put(xx, yy + 3, t[0]); }   // a twig hanging off it
  };
  const bare = foot - Math.round(h * 0.24);
  for (let y = top + px(3), k = 0; y < bare; k++) {
    const f = (y - top) / h, s = (k % 2 ? 1 : -1) * (hash2(k, 1, seed) < 0.2 ? -1 : 1);
    let L = px(4) + Math.round((px(5) + f * px(13)) * (0.7 + 0.5 * hash2(k, 2, seed)));
    if (hash2(k, 4, seed) < 0.2) L = Math.max(px(3), Math.round(L * 0.45));                      // broken short
    stub(y, s, L, k);
    if (hash2(k, 5, seed) < 0.25) stub(y + 1, -s, Math.max(px(3), Math.round(L * 0.5)), k + 50); // a second one in the whorl
    y += px(7) + Math.round(hash2(k, 8, seed) * px(6)) + Math.round(f * px(3));
  }
  for (let k = 0; k < 3; k++) { const y = bare + px(4) + Math.round(hash2(k, 9, seed) * (foot - bare - px(14))); stub(y, k % 2 ? 1 : -1, px(2), k + 90); }   // knots low on the stem
}
/**
 * A hill plane as tone indices: a ridge line with spruce spikes on its crest and slopes, fading to mist at its foot.
 * Tones: 1..4 the hill ramp, 5.. the mist. `swell` [[x, sigma, height px], …] raises (lowers) the line round x.
 * @param {Plate} P @param {{ base: number, amp: number, seed: number, trees: number, tMin: number, tMax: number, freq: number, fade: number[], swell?: number[][] }} o
 */
function hillPlate(P, o) {
  const tops = ridgeline(P, { base: o.base, amp: o.amp, tone: 2, seed: o.seed, freq: o.freq, ridge: 0.2, slope: 1, lit: 3, litW: px(2), lightX: -1 });
  for (let x = 0; x < W; x++) {
    let d = 0;
    for (const [c, sg, a] of o.swell ?? []) d += a * Math.exp(-(((x - c) / sg) ** 2));
    d = Math.round(d);
    if (d > 0) { for (let y = tops[x] - d; y < tops[x] + px(3); y++) P.put(x, y, y < tops[x] - d + px(2) && P.get(x - 3, y) === 0 ? 3 : 2); }
    else if (d < 0) for (let y = tops[x]; y < tops[x] - d; y++) P.put(x, y, 0);
    tops[x] -= d;
  }
  for (let x = 0; x < W; x += 2) {                            // spruce spikes: dense in woods, none in the clearings
    const g = valueNoise(x * 0.012, 0.5, o.seed + 7);
    if (g < 1 - o.trees || hash2(x, 3, o.seed) > 0.55) continue;
    const h = o.tMin + Math.round(hash2(x, 4, o.seed) * (o.tMax - o.tMin)), y = tops[x] + Math.round(hash2(x, 5, o.seed) * px(10)) + 2;
    if (y > o.fade[0]) continue;
    P.poly([x - Math.round(h * 0.28), y, x, y - h, x + Math.round(h * 0.28), y], 1);
  }
  // the mist at the foot: an uneven top that rises in the folds and lets shoulders and spruce tips through, thin layers
  // over it that thicken downward (no flat band, no hard line)
  // the top: a few big swells and dips across the page, the mist rising where the crest sinks (it fills the valleys),
  // smaller billows on that, never over the crest itself
  const [f0, f1] = o.fade, n = MIST.length, span = f1 - f0, lay = px(6), edges = new Float32Array(W);
  let mean = 0; for (let x = 0; x < W; x++) mean += tops[x] / W;
  for (let x = 0; x < W; x++) {
    const big = (valueNoise(x * 0.0032, 4.5, o.seed + 18) - 0.5) * px(44), valley = Math.max(-px(10), Math.min(px(26), (tops[x] - mean) * 0.8));
    const edge = edges[x] = Math.max(tops[x] + px(5), f0 + big - valley + (valueNoise(x * 0.012, 0.5, o.seed + 9) - 0.5) * px(18) + (valueNoise(x * 0.045, 1.5, o.seed + 10) - 0.5) * px(8));
    const ph = valueNoise(x * 0.03, 2.5, o.seed + 11) * lay * 2;
    for (let y = Math.max(0, Math.floor(edge) - lay); y < H; y++) {
      const i = y * W + x;
      if (!P.d[i]) continue;
      const d = (y - edge) / span, tear = valueNoise(x * 0.06, y * 0.3, o.seed + 12) > 0.5 ? 1 : 0;   // the layers torn short
      const st = Math.sin(((y + ph) / lay) * 2 * Math.PI) * tear;
      let v = Math.min(1, d) * (n - 1) + st * 0.85 * Math.max(0, 1 - d) - 0.25;
      if (P.d[i] === 1) v -= 1.4 * Math.max(0, 1.2 - d);                // spruce tips stand dark through the thin top
      if (v <= 0) continue;
      const s = ditherStep(x, y, v, { width: 0.5 });
      if (s >= 1) P.d[i] = 4 + Math.min(n, s);
    }
  }
  // what stands out of it: low shoulders of the hill and spruce tips, each two steps darker than the mist round it (the
  // hill tones 3-4 carry on below the mist tones), their feet dissolving into it (no base line)
  const veil = (/** @type {number} */ X, /** @type {number} */ y, /** @type {number} */ f, /** @type {number} */ seed, /** @type {number} */ onHill) => {
    const c = P.get(X, y);
    if (!c || (f > 0.55 && hash2(X, y, seed) < (f - 0.55) / 0.45)) return;
    if (c >= 5) P.put(X, y, Math.max(3, c - 2)); else if (onHill) P.put(X, y, onHill);
  };
  for (let k = 0; k < Math.round(W / px(110)); k++) {
    const S = o.seed + 15, x = Math.round(hash2(k, 1, S) * W), hwL = px(20) + Math.round(hash2(k, 2, S) * px(36)), hwR = px(20) + Math.round(hash2(k, 5, S) * px(36));
    const hh = px(6) + Math.round(hash2(k, 3, S) * px(7)), yc = Math.round(edges[Math.min(W - 1, x)] + hash2(k, 4, S) * span * 0.55);
    for (let X = x - hwL; X <= x + hwR; X++) {
      const u = X < x ? (x - X) / hwL : (X - x) / hwR, t = yc - Math.round(hh * (1 - u * u) * (0.7 + 0.6 * valueNoise(X * 0.09, k, S + 1)));
      for (let y = t; y <= yc + px(4); y++) veil(X, y, (y - t) / Math.max(1, yc + px(4) - t), S + 2, 0);
    }
  }
  for (let x = 0; x < W; x += 2) {
    if (hash2(x, 6, o.seed) > 0.45 || valueNoise(x * 0.01, 3.5, o.seed + 13) < 0.3) continue;
    const h = o.tMin + Math.round(hash2(x, 8, o.seed) * (o.tMax - o.tMin)), y0 = Math.round(edges[x] + hash2(x, 7, o.seed) * span * 0.75) - h;
    for (let y = y0; y <= y0 + h; y++) { const f = (y - y0) / h, hw = Math.round(f * h * 0.28); for (let X = x - hw; X <= x + hw; X++) veil(X, y, f, o.seed + 17, 1); }
  }
  return edges;
}

/**
 * wisps come loose from the mist: short, thin, faint, a few px above its top and following it, tone indices into MIST
 * @param {Plate} F @param {Float32Array} edges @param {number} seed @param {number} count
 */
function wispsAbove(F, edges, seed, count) {
  for (let k = 0; k < count; k++) {
    const len = px(12) + Math.round(hash2(k, 1, seed) * px(40)), x0 = Math.round(hash2(k, 2, seed) * (W + len)) - len;
    const lift = px(4) + Math.round(hash2(k, 3, seed) * px(14)), tone = hash2(k, 4, seed) < 0.35 ? 3 : 2;
    for (let i = 0; i < len; i++) {
      const X = x0 + i;
      if (X < 0 || X >= W || valueNoise(X * 0.09, k * 1.3, seed + 3) < 0.3) continue;
      const u = i / len, y = Math.round(edges[X] - lift - Math.sin(u * Math.PI) * px(2));
      F.put(X, y, Math.min(u, 1 - u) * len < px(5) ? tone - 1 : tone);
    }
  }
}

/**
 * mist lying in layers: thin wisps tapering to 1 px and torn along their length (no long unbroken strip), tone indices
 * into MIST; the upper wisps the fainter ones
 */
function mistWisps(/** @type {Plate} */ F, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {number} */ seed, /** @type {number} */ count, /** @type {number[]} */ [xa, xb] = [0, W]) {
  for (let k = 0; k < count; k++) {
    const len = px(16) + Math.round(hash2(k, 1, seed) ** 1.5 * px(64)), x0 = xa + Math.round(hash2(k, 2, seed) * (xb - xa + len)) - len;
    const y = y0 + Math.round(hash2(k, 3, seed) * (y1 - y0)), low = (y - y0) / Math.max(1, y1 - y0);
    const th = low > 0.5 && hash2(k, 4, seed) < 0.5 ? 2 : 1, tone = low > 0.4 && hash2(k, 5, seed) < 0.5 ? 4 : 3;
    for (let i = 0; i < len; i++) {
      if (valueNoise((x0 + i) * 0.07, k * 1.7, seed + 3) < 0.36) continue;                   // torn
      const u = i / len, t = Math.min(u, 1 - u) * len, h = t < px(10) ? 1 : th;
      const dy = Math.round(Math.sin((x0 + i) * 0.025 + k) * 1.4);
      for (let j = 0; j < h; j++) F.put(x0 + i, y + dy + j, j === 0 && t >= px(10) ? tone : tone - 1);
    }
  }
}

/** @param {any} ctx  far: rounded misty hills, a fringe of spruce on the crests, a valley opening behind the bridge */
function paintFar(ctx) {
  const L = ctx.layers.far, P = new Plate(W, H), p = PAR.far;
  const edges = hillPlate(P, { base: 0.52, amp: 0.13, seed: 11, trees: 0.6, tMin: 3, tMax: 7, freq: 0.0022, fade: [px(228), px(262)],
    swell: [[vx(300, p), px(150), px(40)], [vx(1000, p), px(110), px(34)], [vx(1300, p), px(90), -px(10)], [vx(1650, p), px(140), px(46)]] });
  L.brush({ z: ZB.far, occ: 0, mat: { unlit: true } });
  P.flush(L, [...FARH, MIST[1], MIST[2], MIST[2], MIST[3], MIST[3]]);   // the far mist about the far hills' own value
  const F = new Plate(W, H);
  mistWisps(F, px(240), px(262), 12, Math.round(W / 60));   // inside the mist
  wispsAbove(F, edges, 13, Math.round(W / 90));             // and a few come loose over it
  L.brush({ z: ZB.far - 0.012 });
  F.flush(L, MIST);
  L.brush({ mat: null });
}

/** @param {any} ctx  near hills: darker, spruce-covered, a valley dipping behind the bridge (the open view), mist in the folds */
function paintHills(ctx) {
  const L = ctx.layers.hills, P = new Plate(W, H), p = PAR.hills;
  const edges = hillPlate(P, { base: 0.62, amp: 0.1, seed: 21, trees: 0.72, tMin: 6, tMax: 14, freq: 0.003, fade: [px(256), px(286)],
    swell: [[vx(250, p), px(140), px(30)], [vx(1200, p), px(120), -px(18)], [vx(900, p), px(90), px(16)], [vx(1680, p), px(120), px(44)]] });
  L.brush({ z: ZB.hills, occ: 0, mat: { unlit: true } });
  P.flush(L, [HILL[0], HILL[1], HILL[2], HILL[3], ...MIST]);
  const F = new Plate(W, H);
  mistWisps(F, px(266), px(282), 22, Math.round(W / 45));
  wispsAbove(F, edges, 23, Math.round(W / 60));
  L.brush({ z: ZB.hills - 0.012 });
  F.flush(L, MIST);
  L.brush({ mat: null });
}

/** @param {any} ctx  the land behind: roofs and spruces of the village beyond the palisade, then open meadow down to the stream, the forest edge */
function paintVillage(ctx) {
  const L = ctx.layers.village, z = ZB.village, p = PAR.village, base = px(290);
  // roofs of the village beyond the palisade (only their tops show over it)
  for (const [m, w, h, k] of [[60, 70, 40, 0], [190, 56, 34, 1], [330, 80, 46, 2], [470, 60, 36, 3], [600, 66, 42, 4]]) {
    const x = vx(m, p), y = base - h;
    L.brush({ z: z - 0.004, occ: 0 });
    buildWall(L, x, y, w, h, { ramp: LOG, body: 3, courses: 'none', pitch: px(4), side: px(5), sideOn: 'right', shadow: 1, eave: 2, deep: true, seed: 60 + k, openings: [] });
    buildRoof(L, { x: x - 3, y: y - px(20), w: w + px(6), h: px(22), kind: k % 2 ? 'hip' : 'slope', top: k % 2 ? [Math.round(w * 0.3), Math.round(w * 0.3)] : [px(6), px(6)], ramp: ROOF, rows: 'shingle', deep: true, seed: 70 + k });
    if (k % 2 === 0) { L.brush({ z: z - 0.008 }); L.rect(x + Math.round(w * 0.7), y - px(26), px(5), px(10), STONE[3]); }
  }
  // spruce stands: behind the village, a lone group out in the meadow, the forest edge on the right (tall, dense). Each
  // tree its own: height, width, lean, tier count, darkness (a far or thinner tree a step paler), now and then a snag
  const T = new Plate(W, H), TONES = [[1, 2, 3], [1, 1, 2], [2, 4, 5]];
  const stand = (/** @type {number} */ m0, /** @type {number} */ m1, /** @type {number} */ hMin, /** @type {number} */ hMax, /** @type {number} */ step, /** @type {number} */ seed) => {
    for (let m = m0, i = 0; m < m1; m += step + Math.round(hash2(i, 1, seed) * step * 0.6), i++) {
      const h = hMin + Math.round(hash2(i, 2, seed) * (hMax - hMin)), foot = base + px(4) - Math.round(hash2(i, 3, seed) * px(6));
      const lean = Math.round((hash2(i, 4, seed) - 0.5) * px(8)), r = hash2(i, 5, seed);
      if (r < 0.06 && h > px(60)) { snagSil(T, vx(m, p), foot, Math.round(h * 0.8), lean, seed + i, [6, 7, 8]); continue; }   // grey-brown bark, no green
      spruceSil(T, vx(m, p), foot, h, Math.round(h * (0.3 + 0.2 * hash2(i, 6, seed))), seed + i, TONES[r < 0.3 ? 1 : r < 0.55 ? 2 : 0],
        { lean, gap: px(9) + Math.round(hash2(i, 7, seed) * px(7)), droop: 0.6 + 0.8 * hash2(i, 8, seed), taper: 0.05 + 0.25 * hash2(i, 9, seed) });
    }
  };
  stand(-120, 720, px(50), px(96), 34, 300);
  stand(1000, 1060, px(26), px(40), 18, 340);
  stand(1330, 1900, px(100), px(172), 26, 360);   // tips kept clear of the 480 camera's top edge (y 90)
  stand(1290, 1340, px(50), px(80), 22, 380);
  L.brush({ z: z - 0.006, occ: 0 });
  T.flush(L, [SPRUCE[0], SPRUCE[1], SPRUCE[3], SPRUCE[2], SPRUCE[4], LOG[2], LOG[3], LOG[4]]);   // 6-8: the snags' bark (fogged log tones)
  // the meadow: its far edge rises and falls in broad swells (over the play layer's verge, so no straight line where the
  // grass starts), grass tufts standing up on it, an old rail fence along part of it (the trodden path past the milestone
  // stays on the walk plane and ends in the verge: a path drawn on across both layers would part under parallax)
  const mTop = (/** @type {number} */ X) => Math.round(base - px(22) + (valueNoise(X * 0.0045, 0.5, 93) - 0.5) * px(22) + (valueNoise(X * 0.035, 1.5, 94) - 0.5) * px(6));
  const edge = []; for (let X = 0; X <= W; X += 3) edge.push(X, mTop(X));
  const field = shapePoly([...edge, W, H, 0, H]);
  paintSurface(L, field, formPlane({ origin: [0, base - px(22)], pitch: 75, horizon: px(200) }), { ramp: GRASS, body: 3, pattern: patternOf('clumps', { cell: px(8), gap: 0.1, seed: 92 }), detail: P_VIL.detail, occ: 0, seed: 92 }, { z: z + 0.024 });
  L.brush({ z: z + 0.022, occ: 0 });
  for (let X = 0; X < W; X += px(5)) {
    if (hash2(X, 1, 95) > 0.5) continue;
    const x = X + Math.round(hash2(X, 2, 95) * px(4));
    bladeFan(L, x, mTop(x) + px(2), { n: 3 + Math.round(hash2(X, 3, 95) * 3), len: [px(3), px(7)], width: px(2), spread: 1.3, droop: 0.25, ramp: GRASS, body: 2, lightX: -1, seed: X + 95 });
  }
  for (const [m0, m1] of [[860, 1080], [1290, 1420]]) {                 // the fence: posts at uneven spacing, two rails, a few gone
    const a = vx(m0, p), b = vx(m1, p);
    let prev = -1;
    for (let X = a, k = 0; X < b; k++) {
      const ft = mTop(X) + px(6), ph = px(9) + Math.round(hash2(k, 1, 97) * px(3)), lean = hash2(k, 2, 97) < 0.25 ? (hash2(k, 3, 97) < 0.5 ? -1 : 1) : 0;
      L.brush({ z: z - 0.002, occ: 0 });
      for (let j = 0; j < ph; j++) { const xx = X + Math.round(lean * j / 4); L.put(xx, ft - j, TIMBER[3]); L.put(xx + 1, ft - j, TIMBER[1]); }
      if (prev >= 0 && hash2(k, 4, 97) > 0.18) for (const rh of [px(3), px(7)]) {
        if (rh === px(7) && hash2(k, 5, 97) < 0.25) continue;            // a top rail gone
        const y0 = mTop(prev) + px(6) - rh, y1 = ft - rh;
        for (let xx = prev + 2; xx < X; xx++) L.put(xx, Math.round(y0 + (y1 - y0) * (xx - prev) / (X - prev)), (xx & 3) ? TIMBER[2] : TIMBER[1]);
      }
      prev = X; X += px(14) + Math.round(hash2(k, 6, 97) * px(8));
    }
  }
  // the stream winding down from the valley toward the bridge
  L.brush({ z: z - 0.01, occ: 0 });
  const sx = vx(1225, p), s0 = Math.max(mTop(sx) + 1, px(272));   // its head low in the grass, not a bright post on the skyline
  for (let y = s0; y < H; y++) {
    const t = (y - s0) / (H - s0), cx = sx + Math.round(Math.sin(t * 5 + 1) * px(18) * (1 - t)), hw = 1 + Math.round(t * px(14));
    for (let X = cx - hw; X <= cx + hw; X++) L.put(X, y, Math.abs(X - cx) === hw ? GRASS[1] : y - s0 < px(8) ? WATER[2] : ((X + y * 3) % 11 === 0 ? WATER[5] : WATER[4]));   // a dark runnel at its head
  }
  // mist at the forest's feet and along the stream
  const F = new Plate(W, H);
  mistWisps(F, base - px(20), base - px(6), 31, 6, [vx(1330, p), W]);
  L.brush({ z: z - 0.014, occ: 0, mat: { unlit: true } });
  F.flush(L, MIST);
  L.brush({ mat: null });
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

/** a stone block with courses */
function block(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, body = 4) {
  const sh = shapeRect(x, y, w, h);
  paintSurface(P, sh, formBevel(sh, { width: 1, profile: 'round' }), { ramp: STONE, body, pattern: patternOf('courses', { cell: [px(8), px(5)], jitter: 0.3, seed }), occ: 0, seed }, { z, ztest: false });
}

/** a mossy boulder sitting on `foot` */
function rock(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ z, seed = 1) {
  const sh = shapeOp(shapeEllipse(x, foot - ry * 0.8, rx, ry), shapeRect(x - rx - 1, foot - 2 * ry, 2 * rx + 2, 2 * ry), 'and');
  paintSurface(P, sh, formRound({ of: 'sphere', box: [x - rx, foot - 2 * ry, 2 * rx, 2 * ry], light: [-0.6, -1] }), { ramp: STONE, body: 3, occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 });
  for (let i = -rx + 2; i < rx - 1; i++) {                    // moss on the top
    const yy = Math.round(foot - ry * 0.8 - ry * Math.sqrt(Math.max(0, 1 - (i / rx) ** 2)));
    const d = 1 + Math.round(hash2(i, 1, seed) * 2 * (1 - Math.abs(i / rx)));
    for (let j = 0; j < d; j++) if (P.has(x + i, yy + j + 1)) P.put(x + i, yy + j + 1, j === 0 ? MOSS[3] : MOSS[2]);
  }
}

/** a bush of small dark leaf clumps standing on (x, foot) */
function bush(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ rx, /** @type {number} */ ry, /** @type {number} */ z, seed = 1) {
  P.brush({ z, occ: 0 });
  crownMass(P, { x, y: foot - ry + 1, rx, ry, ramp: LEAF, body: 3, clumps: 3, gaps: 0.1, droop: 0.15, marks: 0.08, seed });
}

/** a sharpened palisade stake: a round log with a point, the point's lit facet */
function stake(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1, body = 3) {
  const tip = Math.round(w * 1.1), top = foot - h;
  const sh = shapePoly([x, foot, x, top + tip, x + w / 2, top, x + w, top + tip, x + w, foot]);
  paintSurface(P, sh, formRound({ of: 'cylinder', box: [x, top, w, h], light: [-1, -0.3] }), { ramp: LOG, body, pattern: patternOf('streaks', { along: 'v', seed }), occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.002, occ: 0 });
  for (let j = 1; j < tip; j++) { const hw = Math.round(j * w / 2 / tip); P.put(x + Math.round(w / 2) - hw, top + j, LOG[5]); if (hw > 1) P.put(x + Math.round(w / 2) - hw + 1, top + j, LOG[4]); }
}

/** a palisade of stakes from x0 to x1 standing on `foot`, two rails on the inner face, moss at the foot */
function palisade(/** @type {any} */ P, /** @type {number} */ x0, /** @type {number} */ x1, /** @type {number} */ foot, /** @type {number} */ hMin, /** @type {number} */ hMax, /** @type {number} */ z, seed = 1) {
  P.brush({ z: z + 0.004, occ: 0 });
  P.rect(x0, foot - hMin + px(8), x1 - x0, hMin - px(8), LOG[0]);       // the dark gaps between stakes
  for (let x = x0, i = 0; x < x1; i++) {
    const w = px(7) + Math.round(hash2(i, 1, seed) * px(3)), h = hMin + Math.round((valueNoise(i * 0.3, 0.5, seed) * 0.6 + hash2(i, 2, seed) * 0.4) * (hMax - hMin));
    stake(P, x, foot + 1 + Math.round(hash2(i, 3, seed) * 2), Math.min(w, x1 - x), h, z - (i % 2) * 0.001, seed + i, hash2(i, 4, seed) < 0.2 ? 2 : 3);
    x += w;
  }
  for (const ry of [foot - Math.round(hMin * 0.28), foot - Math.round(hMin * 0.78)]) beam(P, x0, ry, x1, ry, px(5), z - 0.006, seed + 90, LOG, 2);
  P.brush({ z: z - 0.004, occ: 0 });
  for (let x = x0; x < x1; x++) {                            // moss and wet soil at the foot
    const d = Math.round(1 + valueNoise(x * 0.08, 0.5, seed + 3) * 4);
    for (let j = 0; j < d; j++) P.put(x, foot - j, j === d - 1 ? MOSS[3] : MOSS[1 + (j & 1)]);
  }
}

/** a torch: a stick on an iron bracket, an iron cup; burning (`name`) also an orange-yellow flame (a small pale centre only) and a scene light. Without a name it is unlit: the game puts its own fire there. */
function torch(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ z, /** @type {string | null} */ name, intensity = 0.9) {
  beam(P, x - px(4), y + px(9), x, y + px(9), 2, z, x, IRON, 1);
  beam(P, x, y + px(16), x + 2, y + 1, 3, z - 0.002, x + 1, TIMBER, 3);
  P.brush({ z: z - 0.004, occ: 0 }); P.rect(x - 2, y - 1, px(7), 3, IRON[1]); P.rect(x - 2, y - 1, px(7), 1, IRON[3]);
  if (!name) return;
  P.brush({ z: z - 0.008, occ: 0, emis: 100 });
  const rows = [5, 5, 5, 4, 4, 4, 3, 3, 2, 2, 1, 1];
  for (const [j, w] of rows.entries()) {
    const cx = x + 1 + (j > 6 ? Math.round(Math.sin(j * 1.3 + x) * 1) : 0), yy = y - 2 - j;
    for (let i = 0; i < w; i++) {
      const X = cx - (w >> 1) + i, edge = i === 0 || i === w - 1, core = !edge && j < 5 && Math.abs(X - x - 1) <= 1;
      P.put(X, yy, j < 2 && !edge ? FLAME[3] : core ? FLAME[3] : edge ? FLAME[1] : FLAME[2]);
    }
  }
  P.put(x + 1, y - 4, FLAME[4]); P.put(x + 1, y - 5, FLAME[4]);   // the small pale centre
  P.brush({ emis: 0 });
  LIGHTS.push({ name, x: x + 1, y: y - 6, color: TORCH, intensity, radius: px(56) });
}

/** individual stones in the road: courses that grow toward the viewer; `dens(x)` the share of cobbles at x */
function cobbles(/** @type {any} */ P, /** @type {any} */ mask, /** @type {number} */ y0, /** @type {number} */ y1, /** @type {(x: number) => number} */ dens, /** @type {number} */ z, seed = 1) {
  P.brush({ z, occ: 0, nx: 0, ny: -0.6 });
  let y = y0, row = 0;
  while (y < y1) {
    const t = (y - y0) / Math.max(1, y1 - y0), rh = 4 + Math.round(t * 2);
    let x = -Math.round(hash2(row, 1, seed) * 10);
    while (x < W) {
      const sw = Math.round((5 + t * 3) + hash2(x, row, seed) * (4 + t * 3));
      if (valueNoise(x * 0.014, row * 0.11, seed + 3) < dens(x) && hash2(x, row + 7, seed) < 0.88) {
        const tone = 3 + (hash2(x, row + 3, seed) < 0.25 ? 1 : hash2(x, row + 4, seed) < 0.22 ? -1 : 0);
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

/**
 * a spruce on the play layer: a short dark trunk, the tiers over it. o: the spruceSil shape options and `tone`
 * 'dark' (a near, dense tree) or 'light' (a step back, a thinner crown) for depth
 * @param {{ lean?: number, gap?: number, droop?: number, taper?: number, tone?: 'dark' | 'light' }} [o]
 */
function spruce(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ w, /** @type {number} */ z, seed = 1, o = {}) {
  beam(P, x, foot - Math.round(h * 0.18), x, foot + 1, Math.max(3, Math.round(w * 0.09)), z + 0.004, seed, TIMBER, 1);
  const F = new Plate(W, H);
  spruceSil(F, x, foot - Math.round(h * 0.08), Math.round(h * 0.92), w, seed, [1, 2, 3], o);
  P.brush({ z, occ: 0 });
  F.flush(P, o.tone === 'dark' ? [SPRUCE[0], SPRUCE[0], SPRUCE[2]] : o.tone === 'light' ? [SPRUCE[1], SPRUCE[2], SPRUCE[4]] : [SPRUCE[0], SPRUCE[1], SPRUCE[3]]);
}

/** a dead spruce on the play layer: weathered grey-brown bark (dark against the sky, a step over the dark spruces), bare stubs */
function snag(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ h, /** @type {number} */ lean, /** @type {number} */ z, seed = 1) {
  const F = new Plate(W, H);
  snagSil(F, x, foot, h, lean, seed);
  P.brush({ z, occ: 0 });
  F.flush(P, BARK);
}

/** @param {any} ctx */
function paintPlay(ctx) {
  const P = ctx.layers.surface;
  // ---- ground: the back verge, the damp dirt road (cobbled near the gate), the front verge
  const plane = formPlane({ origin: [0, GTOP], pitch: 72, horizon: px(200) });
  // the verge's back edge humps and dips (the meadow behind shows over it in the low places), tufts stand up on it
  const vTop = (/** @type {number} */ X) => GTOP - 1 + Math.round((valueNoise(X * 0.016, 0.5, 102) - 0.5) * px(9) + (valueNoise(X * 0.11, 1.5, 103) - 0.5) * px(3));
  const vEdge = []; for (let X = 0; X <= W; X += 2) vEdge.push(X, vTop(X));
  const verge = shapePoly([...vEdge, W, ROAD_T + 2, 0, ROAD_T + 2]);
  paintSurface(P, verge, plane, { ramp: GRASS, body: 3, pattern: patternOf('clumps', { cell: px(7), gap: 0.1, seed: 101 }), occ: 0, seed: 101 }, { z: ZP.verge });
  // its back rows a step lighter, thinning out downward in a dither, so the hazy meadow behind meets it without a step
  P.brush({ z: ZP.verge - 0.001, occ: 0 });
  for (let X = 0; X < W; X++) {
    const y0 = vTop(X), n = px(4) + Math.round(valueNoise(X * 0.05, 2.5, 107) * px(5));
    for (let j = 0; j < n; j++) {
      if (!P.has(X, y0 + j)) continue;
      const d = 1 - (j + 0.5) / n, b = [0, 0.5, 0.75, 0.25][(X & 1) + 2 * ((y0 + j) & 1)];
      if (d > b + 0.12) P.put(X, y0 + j, GRASS[4]);
    }
  }
  P.brush({ z: ZP.verge - 0.004, occ: 0 });
  for (let X = 0; X < W; X += px(4)) {
    if (hash2(X, 1, 104) > 0.42) continue;
    const x = X + Math.round(hash2(X, 2, 104) * px(3));
    bladeFan(P, x, vTop(x) + px(2), { n: 3 + Math.round(hash2(X, 3, 104) * 3), len: [px(3), px(8)], width: px(2), spread: 1.3, droop: 0.2, ramp: GRASS, body: 3, lightX: -1, seed: X + 104 });
  }
  // a trodden path off the road past the milestone toward the meadow, all of it on the walk plane: it narrows and the
  // grass takes it back (ever more gaps) before the verge's back edge, a tuft standing over its end
  const pEnd = mx(1082), pY0 = vTop(pEnd) + px(7);
  P.brush({ z: ZP.verge - 0.002, occ: 0, nx: 0, ny: -0.8 });
  for (let y = pY0; y <= ROAD_T + 1; y++) {
    const t = (y - pY0) / (ROAD_T + 1 - pY0), cx = Math.round(pEnd - t * px(28) + Math.sin(t * 3) * px(3)), hw = Math.round(0.6 + t * px(4) + t * 0.4);
    const worn = t < 0.4 ? 0.1 + 0.75 * ((0.4 - t) / 0.4) ** 1.3 : 0.1;
    for (let X = cx - hw; X <= cx + hw; X++) if (hash2(X, y, 105) > worn) P.put(X, y, Math.abs(X - cx) === hw && hw > 1 ? SOIL[2] : (X * 3 + y) % 7 ? SOIL[3] : SOIL[4]);
  }
  P.brush({ z: ZP.verge - 0.006, occ: 0, nx: 0, ny: 0 });
  for (const [dx, dy, n] of [[1, 1, 5], [-px(3), px(4), 3]]) bladeFan(P, pEnd + dx, pY0 + dy, { n, len: [px(3), px(6)], width: px(2), spread: 1.3, droop: 0.2, ramp: GRASS, body: 3, lightX: -1, seed: 106 + dy });
  const road = shapeEdge(shapeEdge(shapeRect(0, ROAD_T - 2, W, ROAD_B - ROAD_T + 4), { kind: 'wobble', sides: 'top', amp: 2, cell: px(14), seed: 102 }), { kind: 'wobble', sides: 'bottom', amp: 2, cell: px(14), seed: 103 });
  paintSurface(P, road, plane, { ramp: SOIL, body: 3, pattern: patternOf('marks', { amount: 0.3, seed: 104 }), occ: 0, seed: 104 }, { z: ZP.road, ztest: false });
  const gateC = mx(890);
  cobbles(P, road, ROAD_T, ROAD_B + 2, (x) => { const d = Math.abs(x - gateC); return d < px(200) ? 0.95 : d < px(420) ? 0.5 : 0.2; }, ZP.road - 0.004, 105);
  // puddles: the sky's grey in them, a dark lip
  P.brush({ z: ZP.road - 0.006, occ: 0, nx: 0, ny: -1 });
  for (const [m, y, rx] of [[120, 322, 12], [560, 330, 9], [1080, 318, 14], [1470, 326, 11], [1590, 314, 8]]) {
    const cx = mx(m);
    for (let j = -2; j <= 2; j++) { const hw = Math.round(rx * Math.sqrt(1 - (j / 3) ** 2)); for (let i = -hw; i <= hw; i++) P.put(cx + i, y + j, j === -2 || Math.abs(i) === hw ? SOIL[0] : j < 0 ? WATER[5] : WATER[4]); }
  }
  P.brush({ nx: 0, ny: 0 });
  const front = shapeEdge(shapeRect(0, ROAD_B - 1, W, H - ROAD_B + 1), { kind: 'scallop', sides: 'top', amp: 2, cell: px(7), seed: 110 });
  paintSurface(P, front, plane, { ramp: GRASS, body: 3, pattern: patternOf('clumps', { cell: px(6), gap: 0.1, seed: 110 }), occ: 0, seed: 110 }, { z: ZP.front, ztest: false });
  P.brush({ z: ZP.front - 0.004, occ: 0 });
  for (let x = 0; x < W; x += px(6)) if (hash2(x, 1, 111) < 0.45) bladeFan(P, x + Math.round(hash2(x, 2, 111) * px(5)), ROAD_B + 2, { n: 4, len: [px(4), px(8)], width: px(2), spread: 1.4, droop: 0.2, ramp: GRASS, body: 3, lightX: -1, seed: x });
  P.brush({ z: ZP.verge - 0.004, occ: 0 });
  for (let x = 0; x < W; x += px(7)) if (hash2(x, 3, 112) < 0.4) bladeFan(P, x + Math.round(hash2(x, 4, 112) * px(5)), ROAD_T + 1, { n: 3, len: [px(3), px(6)], width: px(2), spread: 1.4, droop: 0.2, ramp: GRASS, body: 3, lightX: -1, seed: x + 7 });

  // ---- inside, left: a log cabin (its gable to the road) and a stone-and-plank house with a woodshed
  const hX = mx(14), hW = px(120), hH = px(66), hG = px(50);
  P.brush({ z: ZP.roof + 0.01, occ: 0 });
  // the gable end faces the road: two rakes meeting at the apex (no cap line down the middle), barge boards along them, crossed at the top
  buildRoof(P, { x: hX - px(9), y: BASE - hH - hG - px(8), w: hW + px(18), h: hG + px(10), kind: 'pitched', cap: 0, ramp: ROOF, rows: 'shingle', seed: 201 });
  const cab = shapeRect(hX, BASE - hH, hW, hH);
  paintSurface(P, cab, formRidged(formFlat(), { along: 'u', period: px(6), profile: 'round' }), { ramp: LOG, body: 3, pattern: patternOf('streaks', { along: 'u', seed: 202 }), occ: 0, seed: 202 }, { z: ZP.wall, ztest: false });
  const gab = shapePoly([hX + 2, BASE - hH, hX + hW / 2, BASE - hH - hG + px(6), hX + hW - 2, BASE - hH]);
  paintSurface(P, gab, formRidged(formFlat(), { along: 'v', period: px(5), profile: 'round' }), { ramp: TIMBER, body: 3, occ: 0, seed: 203 }, { z: ZP.wall - 0.002, ztest: false });
  const apX = hX + Math.round(hW / 2), apY = BASE - hH - hG + px(3);
  beam(P, hX - px(4), BASE - hH + px(1), apX + px(6), apY - px(5), px(4), ZP.wall - 0.004, 206, TIMBER, 3);
  beam(P, hX + hW + px(4), BASE - hH + px(1), apX - px(6), apY - px(5), px(4), ZP.wall - 0.005, 207, TIMBER, 2);
  P.brush({ z: ZP.wall - 0.006, occ: 0, nx: -0.3, ny: -0.6, ztest: false });   // the ridge log's end over the apex: one roof, not two halves meeting (over the roof's lifted depth)
  const rY = BASE - hH - hG - px(3);
  P.ellipse(apX, rY, px(5), px(5), LOG[1]); P.ellipse(apX, rY, px(4), px(4), LOG[4]); P.ellipse(apX - 1, rY - 1, px(2), px(2), LOG[5]); P.put(apX, rY, LOG[3]); P.put(apX + 1, rY + 1, LOG[3]);
  for (let i = -px(3); i <= px(3); i++) P.put(apX + i, rY - px(5), ROOF[5]);   // the ridge cap's lit top
  P.brush({ nx: 0, ny: 0, ztest: true });
  P.brush({ z: ZP.wall - 0.006, occ: 0 });
  for (const cx of [hX + 2, hX + hW - 3]) for (let y = BASE - hH + 3; y < BASE; y += px(6)) { P.ellipse(cx, y, 3, 3, LOG[4]); P.put(cx, y, LOG[2]); }   // the corner log ends
  beam(P, hX - 2, BASE - hH, hX + hW + 2, BASE - hH, px(4), ZP.wall - 0.008, 204, TIMBER, 2);
  doorAt(P, hX + px(18), BASE, px(26), px(58), ZP.wall);
  windowAt(P, hX + px(70), BASE - px(46), px(22), px(18), ZP.wall, true);
  windowAt(P, hX + Math.round(hW / 2) - px(6), BASE - hH - px(30), px(12), px(12), ZP.wall - 0.004, false);
  block(P, hX + hW - px(26), BASE - hH - hG - px(4), px(12), px(30), ZP.roof + 0.012, 205);
  const h2 = mx(150), h2W = px(130);
  block(P, h2, BASE - px(44), h2W, px(44), ZP.wall + 0.008, 211, 3);
  const up = shapeRect(h2 - px(3), BASE - px(86), h2W + px(6), px(43));
  paintSurface(P, up, formRidged(formFlat(), { along: 'v', period: px(6), profile: 'round' }), { ramp: LOG, body: 4, pattern: patternOf('streaks', { along: 'v', seed: 212 }), occ: 0, seed: 212 }, { z: ZP.wall + 0.004, ztest: false });
  beam(P, h2 - px(5), BASE - px(44), h2 + h2W + px(5), BASE - px(44), px(5), ZP.wall - 0.004, 213, TIMBER, 2);
  windowAt(P, h2 + px(22), BASE - px(74), px(16), px(18), ZP.wall + 0.004, false);
  windowAt(P, h2 + px(92), BASE - px(74), px(16), px(18), ZP.wall + 0.004, false);
  doorAt(P, h2 + px(52), BASE, px(26), px(40), ZP.wall + 0.008);
  P.brush({ z: ZP.roof + 0.008, occ: 0 });
  buildRoof(P, { x: h2 - px(10), y: BASE - px(86) - px(44), w: h2W + px(20), h: px(46), kind: 'slope', top: [px(4), px(10)], ramp: ROOF, rows: 'shingle', seed: 214 });
  const ws = h2 + h2W + px(4);                               // the woodshed: a pent roof on posts, firewood stacked under it
  beam(P, ws + px(2), BASE - px(52), ws + px(2), BASE + 2, px(4), ZP.prop + 0.006, 215, TIMBER, 2);
  beam(P, ws + px(54), BASE - px(44), ws + px(54), BASE + 2, px(4), ZP.prop + 0.006, 216, TIMBER, 2);
  P.brush({ z: ZP.prop + 0.004, occ: 0 });
  for (let r = 0; r < 6; r++) for (let x = ws + px(6) + (r % 2) * 3; x < ws + px(52); x += px(7)) {
    const y = BASE - px(4) - r * px(6), c = hash2(x, r, 217);
    const ox = Math.round((hash2(x, r, 218) - 0.5) * 2), rr = c < 0.3 ? 2 : 3;
    P.ellipse(x + ox, y, rr, rr, LOG[1]); P.ellipse(x + ox, y, rr - 1, rr - 1, c < 0.6 ? LOG[4] : c < 0.85 ? LOG[5] : HAY[2]); if (rr > 2) P.put(x + ox, y, LOG[3]);
  }
  P.brush({ z: ZP.prop, occ: 0 });
  buildRoof(P, { x: ws - px(4), y: BASE - px(60), w: px(64), h: px(14), kind: 'slope', top: [0, 0], rows: 'plank', ramp: TIMBER, seed: 218 });
  bush(P, mx(8), BASE + px(4), px(12), px(10), ZP.bush, 219);
  rock(P, mx(300), BASE + px(4), px(9), px(6), ZP.bush, 220);

  // ---- the palisade behind the road, the watchtower, the gateway
  const g0 = mx(826), g1 = mx(954);                         // the gate posts' centres
  palisade(P, mx(356), g0 - px(4), BASE + px(1), px(74), px(92), ZP.pal, 300);
  palisade(P, g1 + px(4), mx(1036), BASE + px(1), px(70), px(86), ZP.pal, 340);
  stake(P, mx(1034), BASE + px(2), px(11), px(100), ZP.pal - 0.004, 345, 3);     // the corner post where the wall turns away
  // in front of it, inside: a hay cart, barrels and a rack of spears, a notice board, bushes and stones
  const cx0 = mx(392);
  P.brush({ z: ZP.prop + 0.004, occ: 0 });
  crownMass(P, { x: cx0 + px(34), y: BASE - px(30), rx: px(34), ry: px(16), ramp: HAY, body: 3, clumps: 4, gaps: 0, droop: 0.3, flat: 0.4, marks: 0.1, seed: 401 });
  beam(P, cx0, BASE - px(20), cx0 + px(70), BASE - px(20), px(5), ZP.prop, 402, TIMBER, 3);
  beam(P, cx0 - px(30), BASE - px(28), cx0 + px(2), BASE - px(20), px(3), ZP.prop, 403, TIMBER, 2);
  P.brush({ z: ZP.prop - 0.006, occ: 0 });
  for (const [wx, r] of [[cx0 + px(18), px(13)], [cx0 + px(56), px(13)]]) {
    P.ellipse(wx, BASE - px(12), r, r, TIMBER[2]); P.ellipse(wx, BASE - px(12), r - 3, r - 3, TIMBER[0]);
    for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; beam(P, wx, BASE - px(12), Math.round(wx + Math.cos(a) * (r - 2)), Math.round(BASE - px(12) + Math.sin(a) * (r - 2)), 2, ZP.prop - 0.008, 404 + k, TIMBER, 3); }
    P.ellipse(wx, BASE - px(12), 3, 3, TIMBER[3]);
  }
  barrelAt(P, mx(500), BASE + px(3), px(18), px(26), ZP.prop, 410); barrelAt(P, mx(519), BASE + px(3), px(18), px(24), ZP.prop - 0.002, 411);
  for (let k = 0; k < 4; k++) {                               // spears leaning on a rail
    const sx = mx(546) + k * px(7);
    beam(P, sx, BASE + 1, sx + px(5), BASE - px(84), 2, ZP.prop + 0.002, 412 + k, TIMBER, 3);
    P.brush({ z: ZP.prop, occ: 0 }); P.poly([[sx + px(4), BASE - px(84)], [sx + px(7), BASE - px(84)], [sx + px(6), BASE - px(94)]], IRON[3]);
  }
  beam(P, mx(540), BASE - px(46), mx(578), BASE - px(46), px(3), ZP.prop, 416, TIMBER, 2);
  const nb = mx(604);                                       // the notice board: pinned sheets, no writing
  beam(P, nb, BASE - px(60), nb, BASE + 2, px(4), ZP.prop, 420, TIMBER, 2); beam(P, nb + px(44), BASE - px(60), nb + px(44), BASE + 2, px(4), ZP.prop, 421, TIMBER, 2);
  const brd = shapeRect(nb - px(4), BASE - px(56), px(52), px(28));
  paintSurface(P, brd, formBevel(brd, { width: 2, profile: 'round' }), { ramp: TIMBER, body: 3, pattern: patternOf('boards', { along: 'u', cell: [px(52), px(7)], seed: 422 }), occ: 0, seed: 422 }, { z: ZP.prop - 0.002, ztest: false });
  P.brush({ z: ZP.prop - 0.03, occ: 0 });
  for (const [px0, py0, pw, ph] of [[4, 4, 12, 15], [20, 6, 10, 12], [34, 3, 12, 18]]) {
    const sx = nb - px(4) + px(px0), sy = BASE - px(56) + px(py0);
    P.rect(sx, sy, px(pw), px(ph), PAPER[1]); P.rect(sx, sy, px(pw), 1, PAPER[2]); P.rect(sx + px(pw) - 1, sy, 1, px(ph), PAPER[0]); P.put(sx + (px(pw) >> 1), sy + 1, IRON[1]);
  }
  P.poly([[nb - px(8), BASE - px(56)], [nb + px(52), BASE - px(56)], [nb + px(46), BASE - px(64)], [nb - px(2), BASE - px(64)]], ROOF[2]);
  bush(P, mx(372), BASE + px(4), px(14), px(12), ZP.bush, 430); bush(P, mx(476), BASE + px(4), px(10), px(9), ZP.bush, 431);
  rock(P, mx(592), BASE + px(4), px(7), px(5), ZP.bush, 432);

  // the watchtower: four legs braced in two bays, a boarded platform, a lookout under a hipped roof, a ladder. Kept low
  // enough that its roof clears the 480 camera's top edge (y 90 at rest) and still stands over the gate roof
  const tX = mx(650), tW = px(88), PY = BASE - px(118), mid = Math.round((PY + px(6) + BASE - px(6)) / 2);
  for (const lx of [tX + px(9), tX + tW - px(13)]) beam(P, lx, PY - px(4), lx, BASE - px(3), px(6), ZP.tower + 0.012, 500 + lx, LOG, 1);   // back legs
  for (const lx of [tX + px(2), tX + tW - px(6)]) beam(P, lx, PY - px(52), lx, BASE + px(2), px(8), ZP.tower, 510 + lx, LOG, 2);          // front legs
  for (const [ya, yb] of [[PY + px(6), mid], [mid, BASE - px(6)]]) {
    beam(P, tX + px(5), ya, tX + tW - px(9), yb, px(4), ZP.tower - 0.004, 520 + ya, LOG, 2);
    beam(P, tX + tW - px(9), ya, tX + px(5), yb, px(4), ZP.tower - 0.003, 521 + ya, LOG, 2);
    beam(P, tX, yb, tX + tW, yb, px(4), ZP.tower - 0.005, 522 + ya, LOG, 2);
  }
  beam(P, tX - px(8), PY + 2, tX + tW + px(8), PY + 2, px(7), ZP.tower - 0.008, 530, LOG, 2);
  const rail = shapeRect(tX - px(6), PY - px(28), tW + px(12), px(28));
  paintSurface(P, rail, formRidged(formBevel(rail, { width: 1, profile: 'round' }), { along: 'v', period: px(6), profile: 'round' }), { ramp: LOG, body: 3, pattern: patternOf('streaks', { along: 'v', seed: 531 }), occ: 0, seed: 531 }, { z: ZP.tower - 0.01, ztest: false });
  beam(P, tX - px(8), PY - px(28), tX + tW + px(8), PY - px(28), px(4), ZP.tower - 0.012, 532, LOG, 3);
  P.brush({ z: ZP.tower + 0.014, occ: 0 }); P.rect(tX, PY - px(52), tW, px(24), LOG[0]);   // the shadowed lookout behind the posts
  beam(P, tX + Math.round(tW / 2), PY - px(52), tX + Math.round(tW / 2), PY - px(28), px(4), ZP.tower + 0.01, 533, LOG, 1);
  P.brush({ z: ZP.roof, occ: 0 });
  buildRoof(P, { x: tX - px(16), y: PY - px(84), w: tW + px(32), h: px(34), kind: 'hip', top: [px(52), px(52)], ramp: ROOF, rows: 'shingle', seed: 534 });
  for (let k = 0; k < 2; k++) beam(P, tX - px(18) + k * px(10), BASE + px(1), tX - px(8) + k * px(10), PY + px(2), 3, ZP.tower - 0.014, 535 + k, TIMBER, 3);   // the ladder
  for (let y = BASE - px(6); y > PY + px(6); y -= px(9)) { const t = (BASE - y) / (BASE - PY); beam(P, tX - px(18) + Math.round(t * px(10)), y, tX - px(8) + Math.round(t * px(10)), y, 2, ZP.tower - 0.016, 537 + y, TIMBER, 3); }
  torch(P, tX + tW + px(2), PY - px(38), ZP.tower - 0.02, 'torch_tower', 0.7);

  // the gateway: two heavy posts, a lintel with knee braces, a hipped shingle roof over it; both leaves swung back against the wall
  for (const [lx, side] of [[g0 - px(62), 0], [g1 + px(8), 1]]) {
    const leaf = shapeRect(lx, BASE - px(108), px(54), px(108));
    paintSurface(P, leaf, formRidged(formBevel(leaf, { width: 1, profile: 'round' }), { along: 'v', period: px(7), profile: 'round' }), { ramp: LOG, body: 3, pattern: patternOf('streaks', { along: 'v', seed: 600 + side }), occ: 0, seed: 600 + side }, { z: ZP.gate + 0.008, ztest: false });
    for (const by of [BASE - px(94), BASE - px(18)]) beam(P, lx, by, lx + px(54), by, px(6), ZP.gate + 0.004, 602 + by, TIMBER, 2);
    beam(P, lx + (side ? px(50) : px(4)), BASE - px(22), lx + (side ? px(4) : px(50)), BASE - px(90), px(5), ZP.gate + 0.005, 604 + side, TIMBER, 2);
    P.brush({ z: ZP.gate + 0.002, occ: 0 });
    for (const by of [BASE - px(94), BASE - px(18)]) { const hx = side ? lx : lx + px(34); P.rect(hx, by - 1, px(20), 3, IRON[1]); P.rect(hx, by - 1, px(20), 1, IRON[3]); }
  }
  for (const gx of [g0, g1]) beam(P, gx, BASE - px(150), gx, BASE + px(3), px(13), ZP.gate, 610 + gx, LOG, 2);
  beam(P, g0 - px(16), BASE - px(122), g1 + px(16), BASE - px(122), px(9), ZP.gate - 0.004, 620, LOG, 2);
  beam(P, g0 - px(12), BASE - px(144), g1 + px(12), BASE - px(144), px(6), ZP.gate - 0.003, 621, LOG, 3);
  for (let x = g0 + px(14); x < g1 - px(8); x += px(14)) beam(P, x, BASE - px(141), x, BASE - px(126), px(4), ZP.gate - 0.002, 622 + x, LOG, 2);
  beam(P, g0 + px(6), BASE - px(92), g0 + px(30), BASE - px(117), px(5), ZP.gate - 0.002, 640, LOG, 2);
  beam(P, g1 - px(6), BASE - px(92), g1 - px(30), BASE - px(117), px(5), ZP.gate - 0.002, 641, LOG, 2);
  P.brush({ z: ZP.roof - 0.004, occ: 0 });
  buildRoof(P, { x: g0 - px(30), y: BASE - px(184), w: g1 - g0 + px(60), h: px(38), kind: 'hip', top: [px(50), px(50)], ramp: ROOF, rows: 'shingle', seed: 642 });   // a level ridge, lower than the tower's
  torch(P, g0 - px(10), BASE - px(84), ZP.gate - 0.02, null);
  torch(P, g1 + px(9), BASE - px(84), ZP.gate - 0.02, null);
  rock(P, g1 + px(70), BASE + px(4), px(10), px(7), ZP.bush, 650);
  bush(P, g0 - px(76), BASE + px(4), px(10), px(8), ZP.bush, 651);

  // ---- outside: a milestone, the mossy arch bridge over the stream (behind the road), the culvert under the road
  block(P, mx(1092), BASE - px(24), px(12), px(26), ZP.prop, 700, 3);
  P.brush({ z: ZP.prop - 0.004, occ: 0 }); P.rect(mx(1092), BASE - px(24), px(12), 2, MOSS[3]);
  const bc = mx(1226), bh = px(106), AB = BASE - px(3);       // the arch springs on the water, a little behind the building line
  const deck = (/** @type {number} */ X) => Math.round(AB - px(45) + px(38) * ((X - bc) / bh) ** 2);
  const top = []; for (let X = bc - bh; X <= bc + bh; X += 3) top.push(X, deck(X));
  const AR = px(50), AY = px(33);                               // the near arch
  const arch = shapeEllipse(bc, AB, AR, AY);
  const body = shapeOp(shapePoly([...top, bc + bh, AB, bc - bh, AB]), arch, 'sub');
  // under the arch: the barrel vault in shade, its courses running back to the far mouth; daylight through the far
  // mouth (a misty bank); the water under it all, light where it mirrors the far mouth, with a few glints
  const FC = bc - px(4), FR = px(37), FY = px(23), WL = AB - px(8);
  const ell = (/** @type {number} */ X, /** @type {number} */ Y, /** @type {number} */ s) => ((X - bc - (FC - bc) * s) / (AR + (FR - AR) * s)) ** 2 + ((Y - AB) / (AY + (FY - AY) * s)) ** 2;
  for (let Y = AB - AY; Y <= AB; Y++) for (let X = bc - AR; X <= bc + AR; X++) {
    if (ell(X, Y, 0) > 1) continue;
    const far = ell(X, Y, 1) <= 1, inFar = far && ell(X, Y, 1) <= 0.86;
    if (Y >= WL) {                                              // the water
      // the far mouth upside down: at depth `row` its half-width is the mouth's at that height over the water (a little
      // squeezed), so the bright shape closes into an arch; each row shifted a px or two, broken ripple lines across it,
      // darker toward its sides and toward the barrel's walls
      const row = Y - WL, g = hash2((X + (Y & 1) * 2) >> 2, Y, 790), q = (AB - WL + row * 1.7) / FY, mw = q < 1 ? FR * Math.sqrt(1 - q * q) : 0;
      const off = Math.round((valueNoise(Y * 0.7, 0.5, 794) - 0.5) * px(4)), e = Math.abs(X - FC - off) / Math.max(1, mw);
      const rip = row > 0 && (row & 1) === 0 && valueNoise(X * 0.16, Y * 0.5, 795) > 0.48;
      P.brush({ z: ZP.bridge + 0.01, occ: 0, nx: 0, ny: -1 });
      let c;
      if (e < 1) {
        c = e < 0.45 && row < 4 ? WATER[4] : e < 0.78 ? WATER[3] : WATER[2];
        if (rip) c = e < 0.6 ? WATER[2] : WATER[1];
        else if (g < 0.05 && e < 0.7) c = WATER[5];
      } else {
        c = row === 0 ? STONE[0] : Math.abs(X - bc) / AR > 0.82 ? WATER[0] : WATER[1];
        if (rip && row > 0 && hash2(X, Y, 796) < 0.35) c = WATER[2];
      }
      P.put(X, Y, c);
    } else if (inFar) {                                         // daylight through the far mouth: mist, then the far bank
      const bank = Y >= WL - px(4) - Math.round(hash2(X >> 2, 1, 791) * 2);
      P.brush({ z: ZP.bridge + 0.012, occ: 0, nx: -0.2, ny: -0.8 });
      P.put(X, Y, bank ? (Y === WL - 1 ? GRASS[2] : GRASS[3]) : Y < AB - FY + px(8) ? MIST[2] : MIST[3]);
    } else if (far) {                                           // the far mouth's rim, dark against the daylight
      P.brush({ z: ZP.bridge + 0.012, occ: 0, nx: 0, ny: 0.6 });
      P.put(X, Y, STONE[0]);
    } else {                                                    // the soffit
      let lo = 0, hi = 1;
      for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (ell(X, Y, m) <= 1) lo = m; else hi = m; }
      const s = lo, cx = bc + (FC - bc) * s, th = Math.atan2((Y - AB) / (AY + (FY - AY) * s), (X - cx) / (AR + (FR - AR) * s));
      const ring = Math.floor(s * 4), fr = s * 4 - ring, ang = (th + Math.PI) / Math.PI * 11 + (ring & 1) * 0.5, af = ang - Math.floor(ang);
      const crown = Math.sin(-th), algae = Y >= WL - px(3) - Math.round(hash2(X, 2, 792) * 2);
      let c = s < 0.14 ? (X < bc ? STONE[3] : STONE[2]) : crown > 0.6 && s > 0.4 ? STONE[0] : STONE[1];
      if ((fr < 0.16 && s > 0.14) || (af < 0.09 && s > 0.14) || (s >= 0.12 && s < 0.16)) c = STONE[0];
      if (algae) c = (X + Y) & 1 ? MOSS[0] : c === STONE[0] ? STONE[0] : MOSS[1];
      P.brush({ z: ZP.bridge + 0.014, occ: 0, nx: Math.cos(th) * -0.4, ny: 0.75 });
      P.put(X, Y, c);
    }
  }
  P.brush({ nx: 0, ny: 0 });
  paintSurface(P, body, formBevel(body, { width: 2, profile: 'round' }), { ramp: STONE, body: 3, pattern: patternOf('courses', { cell: [px(11), px(6)], jitter: 0.35, seed: 702 }), occ: 0, seed: 702 }, { z: ZP.bridge, ztest: false });
  // the arch ring: voussoirs a step lighter than the spandrels, dark joints and a dark line round the extrados, a big
  // keystone standing proud of the ring, moss on the haunches
  const pt = (/** @type {number} */ a, /** @type {number} */ r) => [bc + Math.cos(a) * (AR + r), AB + Math.sin(a) * (AY + r)];
  const ringPoly = (/** @type {number} */ a0, /** @type {number} */ a1, /** @type {number} */ r0, /** @type {number} */ r1) => {
    const o = [], n = Math.max(2, Math.round((a1 - a0) * 12));
    for (let i = 0; i <= n; i++) o.push(...pt(a0 + (a1 - a0) * i / n, r1));
    for (let i = n; i >= 0; i--) o.push(...pt(a0 + (a1 - a0) * i / n, r0));
    return shapePoly(o);
  };
  paintSurface(P, ringPoly(Math.PI, 2 * Math.PI, 0, px(8)), formFlat(), { ramp: STONE, body: 1, occ: 0, seed: 709 }, { z: ZP.bridge - 0.002, ztest: false });
  const NV = 13, KS = 6;
  for (let k = 0; k < NV; k++) {
    if (k === KS) continue;
    const a0 = Math.PI + (k / NV) * Math.PI + 0.025, a1 = Math.PI + ((k + 1) / NV) * Math.PI - 0.025;
    const v = ringPoly(a0, a1, 0, px(7));
    paintSurface(P, v, formBevel(v, { width: 1, profile: 'round' }), { ramp: STONE, body: k % 2 ? 4 : 5, occ: 0, seed: 703 + k }, { z: ZP.bridge - 0.004, ztest: false });
  }
  const ka0 = Math.PI + (KS / NV) * Math.PI - 0.01, ka1 = Math.PI + ((KS + 1) / NV) * Math.PI + 0.01;
  paintSurface(P, ringPoly(ka0 - 0.03, ka1 + 0.03, 0, px(12)), formFlat(), { ramp: STONE, body: 1, occ: 0, seed: 710 }, { z: ZP.bridge - 0.005, ztest: false });
  const key = ringPoly(ka0, ka1, 0, px(11));
  paintSurface(P, key, formBevel(key, { width: 1, profile: 'round' }), { ramp: STONE, body: 6, occ: 0, seed: 711 }, { z: ZP.bridge - 0.006, ztest: false });
  P.brush({ z: ZP.bridge - 0.007, occ: 0 });
  for (let a = Math.PI + 0.12; a < 2 * Math.PI - 0.12; a += 0.012) {
    const m = valueNoise(a * 9, 0.5, 712);
    if (m < 0.5 || Math.abs(a - 1.5 * Math.PI) < 0.16) continue;
    const [ex, ey] = pt(a, px(8)), d = 1 + Math.round((m - 0.5) * 6);
    for (let j = 0; j < d; j++) P.put(Math.round(ex), Math.round(ey) - 1 + j, j === 0 ? MOSS[3] : MOSS[2]);
  }
  { const [kx, ky] = pt(1.5 * Math.PI, px(11)); P.rect(Math.round(kx) - 2, Math.round(ky), 4, 1, MOSS[3]); P.put(Math.round(kx) + 1, Math.round(ky) + 1, MOSS[2]); }
  for (let X = bc - bh; X < bc + bh; X += px(10)) beam(P, X, deck(X) - 1, Math.min(bc + bh, X + px(10)), deck(Math.min(bc + bh, X + px(10))) - 1, px(5), ZP.bridge - 0.006, 720 + X, STONE, 6);   // the coping
  P.brush({ z: ZP.bridge - 0.008, occ: 0 });
  for (let X = bc - bh; X < bc + bh; X++) {                  // moss on the coping and running down the spandrels
    const m = valueNoise(X * 0.06, 0.5, 730);
    if (m < 0.35) continue;
    const d = 1 + Math.round((m - 0.35) * 10 * (0.6 + hash2(X, 1, 731)));
    for (let j = 0; j < d; j++) if (P.has(X, deck(X) - 3 + j)) P.put(X, deck(X) - 3 + j, j === 0 ? MOSS[3] : MOSS[1 + (j % 3 === 1 ? 1 : 0)]);
  }
  rock(P, bc - bh + px(4), BASE + px(3), px(12), px(8), ZP.bush, 740); rock(P, bc + bh - px(2), BASE + px(3), px(14), px(9), ZP.bush, 741);
  rock(P, bc - px(44), BASE + px(3), px(7), px(5), ZP.bush, 742); rock(P, bc + px(47), BASE + px(4), px(8), px(5), ZP.bush, 743);
  // the stream runs out from under the arch across the verge, narrowing, and drops under the road below a stone kerb
  // (the culvert's mouth)
  P.brush({ z: ZP.bridge + 0.008, occ: 0, nx: 0, ny: -1 });
  const sEnd = ROAD_T + px(2);
  for (let Y = AB + 1; Y <= sEnd; Y++) {
    const t = (Y - AB) / (sEnd - AB), hw = Math.round(px(44) + (px(22) - px(44)) * t), c0 = bc - Math.round(px(3) * t);
    for (let X = c0 - hw; X <= c0 + hw; X++) {
      const e = Math.abs(X - c0) / hw;
      let c = e > 0.93 ? MOSS[1] : WATER[2 + ((Y + (X >> 3)) & 1)];
      if (e <= 0.93 && hash2(X, Y >> 1, 795) < 0.07) c = WATER[5];               // the current's glints, drawn out toward the viewer
      else if (e <= 0.93 && hash2(X, Y, 796) < 0.05) c = WATER[1];
      P.put(X, Y, c);
    }
  }
  const kw = px(26), kx0 = bc - px(3) - kw;
  P.brush({ z: ZP.road - 0.008, occ: 0, nx: 0, ny: -0.7 });
  for (let X = kx0 - 1; X <= kx0 + 2 * kw; X++) P.put(X, ROAD_T - px(4), WATER[0]);   // where the water drops under
  for (let X = kx0; X < kx0 + 2 * kw; X++) {
    const joint = (X - kx0) % px(13) === 0 || X === kx0 + 2 * kw - 1;
    for (let j = 0; j < px(4); j++) P.put(X, ROAD_T - px(3) + j, joint ? STONE[1] : j === 0 ? (hash2(X, 1, 797) < 0.3 ? MOSS[3] : STONE[6]) : j === px(4) - 1 ? STONE[2] : STONE[4]);
  }
  // the culvert's outlet: a stone lip along the road's front edge, the stream coming out from under it toward the viewer
  const cw = px(34);
  P.brush({ z: ZP.front - 0.006, occ: 0 });
  for (let y = ROAD_B + px(3); y < H; y++) {
    const t = (y - ROAD_B) / (H - ROAD_B), hw = Math.round(cw * (0.7 + 0.5 * t));
    for (let X = bc - hw; X <= bc + hw; X++) P.put(X, y, Math.abs(X - bc) > hw - 2 ? MOSS[1] : (X * 5 + y * 3) % 17 === 0 ? WATER[5] : y < ROAD_B + px(7) ? WATER[0] : WATER[2 + (((X >> 2) + y) & 1)]);
  }
  P.brush({ z: ZP.front - 0.008, occ: 0 }); P.ellipse(bc, ROAD_B + px(3), px(18), px(5), WATER[0]);
  beam(P, bc - cw - px(6), ROAD_B + 1, bc + cw + px(6), ROAD_B + 1, px(5), ZP.front - 0.01, 750, STONE, 5);
  rock(P, bc - cw - px(2), H + 2, px(10), px(8), ZP.front - 0.012, 751); rock(P, bc + cw + px(4), H + 2, px(12), px(9), ZP.front - 0.012, 752);
  rock(P, bc + px(8), H + 4, px(6), px(5), ZP.front - 0.014, 753);

  // ---- the right end: the road runs on into the spruce forest
  // the 480 camera's top edge is y 90 at rest: a spruce either shows its whole tip (top >= 110) or runs well out of the
  // frame through its broad crown (top <= 50), never a tip clipped by a few px
  // each tree its own: a young thin one, an old spreading giant, a dead snag, a slim dense dark one, a tall one a step
  // back (paler), a leaning one
  spruce(P, mx(1412), BASE + px(1), px(100), px(28), ZP.back, 800, { gap: px(8), taper: 0.3, lean: px(2), droop: 0.5, tone: 'light' });
  spruce(P, mx(1452), BASE - px(1), px(268), px(110), ZP.back + 0.006, 801, { gap: px(15), taper: 0.02, lean: -px(4), droop: 1.3 });
  snag(P, mx(1488), BASE + px(1), px(150), px(5), ZP.back + 0.004, 809);
  spruce(P, mx(1520), BASE + px(1), px(184), px(60), ZP.back + 0.002, 802, { gap: px(9), taper: 0.12, lean: px(3), droop: 0.6, tone: 'dark' });
  spruce(P, mx(1574), BASE - px(2), px(292), px(116), ZP.back + 0.008, 803, { gap: px(13), taper: 0.06, lean: -px(2), droop: 1, tone: 'light' });
  spruce(P, mx(1626), BASE + px(1), px(256), px(84), ZP.back + 0.003, 804, { gap: px(11), taper: 0.18, lean: px(5), droop: 1.2, tone: 'dark' });
  bush(P, mx(1490), BASE + px(4), px(14), px(9), ZP.bush, 805); bush(P, mx(1600), BASE + px(4), px(16), px(10), ZP.bush, 806);
  rock(P, mx(1548), BASE + px(4), px(9), px(6), ZP.bush, 807);
  bakeOcclusion(P, { reach: px(4), contact: 0.8, crevice: 0.5 });
}

/** a window: a timber frame, small panes; lit: a dim warm glow (a fire inside) */
function windowAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, /** @type {boolean} */ lit) {
  P.brush({ z: z - 0.004, occ: 0, emis: 0 });
  P.rect(x - 1, y - 1, w + 2, h + 2, TIMBER[1]);
  if (lit) { P.brush({ z: z - 0.006, emis: 50 }); P.rect(x + 1, y + 1, w - 2, h - 2, FLAME[1]); P.rect(x + 2, y + 2, w - 4, (h >> 1) - 2, FLAME[2]); P.brush({ emis: 0 }); }
  else { P.brush({ z: z - 0.006 }); P.rect(x + 1, y + 1, w - 2, h - 2, IRON[1]); P.rect(x + 1, y + 1, w - 2, 1, IRON[3]); }
  P.brush({ z: z - 0.008 });
  P.rect(x + (w >> 1) - 1, y + 1, 2, h - 2, TIMBER[2]); P.rect(x + 1, y + (h >> 1), w - 2, 1, TIMBER[2]);
  beam(P, x - 3, y + h + 1, x + w + 3, y + h + 1, 3, z - 0.01, x, TIMBER, 3);
}

/** a door of standing boards in a timber frame on `foot` */
function doorAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z) {
  const y = foot - h;
  beam(P, x - 3, y - 3, x - 3, foot, 4, z - 0.004, x, TIMBER, 2); beam(P, x + w + 2, y - 3, x + w + 2, foot, 4, z - 0.004, x + 1, TIMBER, 2);
  beam(P, x - 5, y - 3, x + w + 5, y - 3, 5, z - 0.006, x + 2, TIMBER, 3);
  paintSurface(P, shapeRect(x, y, w, h), formRidged(formFlat(), { along: 'v', period: px(6), profile: 'round' }), { ramp: TIMBER, body: 3, occ: 0, seed: x }, { z: z - 0.008, ztest: false });
  P.brush({ z: z - 0.03, occ: 0 });
  for (const by of [y + Math.round(h * 0.24), y + Math.round(h * 0.74)]) { P.rect(x + 1, by, w - 2, 2, IRON[1]); P.rect(x + 1, by, w - 2, 1, IRON[2]); }
}

/** a barrel standing on `foot` */
function barrelAt(/** @type {any} */ P, /** @type {number} */ x, /** @type {number} */ foot, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ z, seed = 1) {
  const sh = shapeOp(shapeEllipse(x + w / 2 - 0.5, foot - h / 2, w / 2 + 1, h / 2), shapeRect(x, foot - h + 1, w, h - 2), 'and');
  paintSurface(P, sh, formRound({ of: 'cylinder', box: [x, foot - h, w, h], light: [-1, -0.4] }), { ramp: LOG, body: 3, pattern: patternOf('boards', { along: 'v', cell: [px(4), px(30)], seed }), occ: 0, seed }, { z, ztest: false });
  P.brush({ z: z - 0.03, occ: 0 });
  for (const hy of [foot - h + 3, foot - px(4)]) { P.rect(x, hy, w, 2, IRON[1]); P.rect(x + 2, hy, w - 4, 1, IRON[2]); }
}

/** @param {any} ctx  the foreground: dark wet grass along the bottom edge, tall blades in tufts (unlit tones) */
function paintFore(ctx) {
  const N = ctx.layers.fore;
  N.brush({ mat: { unlit: true } });
  for (let x = 0; x < W; x++) { const h = 2 + Math.round(valueNoise(x * 0.15, 0.5, 1000) * 3); N.rect(x, H - h, 1, h, (x >> 1) % 3 ? GRASS[1] : GRASS[0]); }
  let x = -px(6);
  while (x < W + px(6)) {
    const g = valueNoise(x * 0.012, 0.5, 1001), tall = g > 0.62;
    if (g > 0.32) bladeFan(N, x, H + 1, { n: tall ? 7 : 4, len: tall ? [px(12), px(24)] : [px(5), px(10)], width: px(3), spread: 1.2, droop: 0.25, ramp: GRASS, body: 1, lightX: -1, seed: x });
    x += px(3) + Math.round(hash2(x, 7, 1004) * px(6));
  }
}

const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 13,
  rendererOptions: { depth: STACK.depth }, scenes: { main: (/** @type {any} */ app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      LIGHTS.length = 0;
      const baked = bakeScene({ seed: 13, view: [W, H], size: [W, H], layers: STACK.layers, stages: [
        { name: 'sky', layer: 'sky', paint: paintSky }, { name: 'far', layer: 'far', paint: paintFar }, { name: 'hills', layer: 'hills', paint: paintHills },
        { name: 'village', layer: 'village', paint: paintVillage }, { name: 'play', layer: 'surface', paint: paintPlay }, { name: 'fore', layer: 'fore', paint: paintFore },
      ] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('gate'); app.setLayers(baked);
    },
    update() {}, time() {},
    render(/** @type {any} */ r) {
      for (const l of LIGHTS) r.addLight({ name: l.name, x: l.x, y: l.y, color: l.color, intensity: l.intensity, radius: l.radius, kind: 'point', important: true });
    },
    inspect: () => ({ palette: BUDGET.count, still: true }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = /** @type {any} */ (globalThis).__px;
if (PXH) { PXH.palette = () => buildPalette({ ramps: RAMPS }); PXH.lights = () => LIGHTS.map((l) => ({ ...l, kind: 'point' })); }
app.start();
