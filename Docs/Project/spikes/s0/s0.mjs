// S0 spike (2026-12-07): expressive range / consistency / editability on the CPU path (Node, no browser).
//
//   node Docs/Project/spikes/s0/s0.mjs <outDir> [--gif]
//
// For every sheet: fixed cells with an EDGE pivot (05 §1: figure rigs draw at (pivot.x, pivot.y − 1)), rows =
// animations, cols = frames, padding 1. Writes <id>.png (1×, alpha), <id>_4x.png (nearest, checker), optional
// <id>.gif (ffmpeg), and s0-report.json with the gates: alpha-binary, fits-cell, ground row, loop seam,
// determinism (render twice), order isolation (fresh rig per anim, shuffled order) and the shared-rig hazard.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as RIGS from './rigs.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../../..');
const E = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/assets/engine/pixelcore.js')).href);
const { encodePNG } = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);

const args = process.argv.slice(2);
const OUT = path.resolve(args.find((a) => !a.startsWith('--')) ?? path.join(HERE, 'out-full'));
const WANT_GIF = args.includes('--gif');
fs.mkdirSync(OUT, { recursive: true });
const UNIT = 1;                 // 05 §3: fixed engine frame unit for every asset
const PAD = 1, MARGIN = 24, PREVIEW = 4;
const RAMPS = RIGS.ramps(E);
const V = E.VIEWS;

// ---------------------------------------------------------------------------------------------------------------
// raster helpers
// ---------------------------------------------------------------------------------------------------------------
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const pixHash = (w, h, data) => sha(Buffer.concat([Buffer.from(`${w}x${h}:`), Buffer.from(data.buffer, data.byteOffset, data.byteLength)])).slice(0, 16);
const tri = (k) => { const f = ((k % 1) + 1) % 1; return f < 0.5 ? -1 + 4 * f : 3 - 4 * f; };   // −1..1..−1 over one cycle

/** target that only knows style() and rect() — all a figure rig's draw needs; `tint` recolours (hit flash) */
function makeTarget(buf, tint) {
  return { batch: { style() {}, rect: (x, y, w, h, c, a) => buf.rect(x, y, w, h, tint ? tint(c) : c, a) }, fx: null, time: 0 };
}

/** render one cell; drawFn(target, pivotX, pivotY) gets EDGE pivot coords inside a buffer with a margin (overflow check) */
function renderCell(cell, pivot, drawFn, tint) {
  const [w, h] = cell, W = w + 2 * MARGIN, H = h + 2 * MARGIN;
  const buf = E.createUiBuffer(W, H);
  drawFn(makeTarget(buf, tint), MARGIN + pivot[0], MARGIN + pivot[1]);
  const data = new Uint8Array(w * h * 4);
  let overflow = 0, border = 0, lowest = -1, alphaOdd = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (y * W + x) * 4, a = buf.data[s + 3];
    const cx = x - MARGIN, cy = y - MARGIN;
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) { if (a) overflow++; continue; }
    const d = (cy * w + cx) * 4;
    data[d] = buf.data[s]; data[d + 1] = buf.data[s + 1]; data[d + 2] = buf.data[s + 2]; data[d + 3] = a;
    if (a && a !== 255) alphaOdd++;
    if (a) { if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) border++; if (cy > lowest) lowest = cy; }
  }
  return { data, overflow, border, lowest, alphaOdd };
}

const rigDraw = (R) => (t, px, py) => { R.build(); R.draw(t, px, py - 1); };   // 05 §1: feet row = pivot.y − 1

/** render all frames of one animation with a FRESH rig (or a shared one) → { frames, seam } */
function renderAnim(sheet, anim, sharedRig) {
  E.setFrame(sheet.cell[0], sheet.cell[1], UNIT);
  const R = sharedRig ?? sheet.make(anim);
  const n = anim.frames, frames = [];
  const one = (i) => {
    const d = anim.draw ? anim.draw(R, i, n) : (anim.pose(R, i, n), rigDraw(R));
    return renderCell(sheet.cell, sheet.pivot, d, anim.tint ? anim.tint(i, n) : null);
  };
  for (let i = 0; i < n; i++) frames.push(one(i));
  const seam = anim.loop ? one(n) : null;     // t = T with the same rig after the last frame
  return { frames, seam };
}

function packSheet(sheet, rows) {
  const [w, h] = sheet.cell, cols = Math.max(...rows.map((r) => r.frames.length));
  const SW = cols * (w + PAD) + PAD, SH = rows.length * (h + PAD) + PAD;
  const data = new Uint8Array(SW * SH * 4);
  rows.forEach((r, ri) => r.frames.forEach((f, ci) => {
    const ox = PAD + ci * (w + PAD), oy = PAD + ri * (h + PAD);
    for (let y = 0; y < h; y++) data.set(f.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * SW + ox) * 4);
  }));
  return { width: SW, height: SH, data };
}

function preview(img, scale = PREVIEW) {
  const W = img.width * scale, H = img.height * scale, out = new Uint8Array(W * H * 4);
  const C0 = [0x7c, 0x7c, 0x86], C1 = [0x96, 0x96, 0xa0];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (((y / scale) | 0) * img.width + ((x / scale) | 0)) * 4, d = (y * W + x) * 4;
    const bg = (((x >> 3) + (y >> 3)) & 1) ? C1 : C0, a = img.data[s + 3] / 255;
    for (let c = 0; c < 3; c++) out[d + c] = Math.round(img.data[s + c] * a + bg[c] * (1 - a));
    out[d + 3] = 255;
  }
  return { width: W, height: H, data: out };
}

const writePNG = (file, img) => fs.writeFileSync(path.join(OUT, file), encodePNG({ width: img.width, height: img.height, data: img.data }, { alpha: true }));

let ffmpegOK = null;
function writeGif(sheet, rows) {
  if (!WANT_GIF) return null;
  if (ffmpegOK === null) ffmpegOK = spawnSync('ffmpeg', ['-version']).status === 0;
  if (!ffmpegOK) return null;
  const tmp = fs.mkdtempSync(path.join(OUT, `.gif_${sheet.id}_`));
  const n = Math.max(...rows.map((r) => r.frames.length));
  for (let i = 0; i < n; i++) {
    // one GIF frame = every row's frame (i mod its length), side by side
    const strip = { cell: sheet.cell };
    const img = packSheet(strip, [{ frames: rows.map((r) => r.frames[i % r.frames.length]) }]);
    fs.writeFileSync(path.join(tmp, `f_${String(i).padStart(3, '0')}.png`), encodePNG(preview(img, 3), { alpha: true }));
  }
  const gif = path.join(OUT, `${sheet.id}.gif`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(sheet.gifFps ?? 8), '-i', path.join(tmp, 'f_%03d.png'),
    '-vf', 'split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=none', '-loop', '0', gif]);
  fs.rmSync(tmp, { recursive: true, force: true });
  return r.status === 0 ? path.basename(gif) : null;
}

const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const animHash = (r) => sha(Buffer.concat(r.frames.map((f) => Buffer.from(f.data)))).slice(0, 16);
/** deterministic shuffle (mulberry32) */
function shuffled(arr, seed) {
  let s = seed >>> 0; const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a;
}

function colorsOf(img) {
  const set = new Set();
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3]) set.add((img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2]);
  return set.size;
}

const REPORT = { unit: UNIT, padding: PAD, sheets: [], extra: {} };

/** build, gate and write one sheet */
function runSheet(sheet) {
  const t0 = performance.now();
  const rows = sheet.anims.map((a) => renderAnim(sheet, a));
  const ms = performance.now() - t0;
  const img = packSheet(sheet, rows);
  // determinism: render everything again
  const rows2 = sheet.anims.map((a) => renderAnim(sheet, a));
  const img2 = packSheet(sheet, rows2);
  // order isolation: fresh rig per anim, animations in a shuffled order
  const order = shuffled(sheet.anims.map((_, i) => i), 7);
  const shuffledHash = new Map(order.map((i) => [i, animHash(renderAnim(sheet, sheet.anims[i]))]));
  const orderDiff = sheet.anims.filter((_, i) => shuffledHash.get(i) !== animHash(rows[i])).map((a) => a.name);
  // hazard (informative): ONE rig shared across animations, natural vs shuffled order
  let sharedDiff = null;
  if (sheet.shareable !== false) {
    E.setFrame(sheet.cell[0], sheet.cell[1], UNIT);
    const RA = sheet.make(sheet.anims[0]), hA = sheet.anims.map((a) => animHash(renderAnim(sheet, a, RA)));
    const RB = sheet.make(sheet.anims[0]), hB = new Array(sheet.anims.length);
    for (const i of order) hB[i] = animHash(renderAnim(sheet, sheet.anims[i], RB));
    sharedDiff = sheet.anims.filter((_, i) => hA[i] !== hB[i]).map((a) => a.name);
  }
  const g = {
    alphaBinary: rows.every((r) => r.frames.every((f) => f.alphaOdd === 0)),
    fitsCell: rows.every((r) => r.frames.every((f) => f.overflow === 0 && f.border === 0)),
    ground: sheet.anims.map((a, i) => ({ anim: a.name, grounded: !!a.grounded, lowest: [...new Set(rows[i].frames.map((f) => f.lowest))] }))
      .map((x) => ({ ...x, ok: !x.grounded || (x.lowest.length === 1 && x.lowest[0] === sheet.pivot[1] - 1) })),
    seam: sheet.anims.map((a, i) => (a.loop ? { anim: a.name, ok: same(rows[i].seam.data, rows[i].frames[0].data) } : null)).filter(Boolean),
    determinism: pixHash(img.width, img.height, img.data) === pixHash(img2.width, img2.height, img2.data),
    orderIsolation: orderDiff.length === 0, orderDiff, sharedRigOrderDiff: sharedDiff,
    fitsFail: rows.flatMap((r, ri) => r.frames.map((f, fi) => (f.overflow || f.border ? `${sheet.anims[ri].name}#${fi}(out ${f.overflow}, edge ${f.border})` : null))).filter(Boolean),
    emptyFrames: rows.flatMap((r, ri) => r.frames.map((f, fi) => (f.lowest < 0 ? `${sheet.anims[ri].name}#${fi}` : null))).filter(Boolean),
    dupFrames: rows.map((r, ri) => ({ anim: sheet.anims[ri].name, unique: new Set(r.frames.map((f) => sha(Buffer.from(f.data)))).size, of: r.frames.length })),
  };
  g.groundOk = g.ground.every((x) => x.ok);
  g.seamOk = g.seam.every((x) => x.ok);
  writePNG(`${sheet.id}.png`, img);
  writePNG(`${sheet.id}_4x.png`, preview(img));
  const gif = writeGif(sheet, rows);
  const entry = {
    id: sheet.id, case: sheet.case, cell: sheet.cell, pivot: sheet.pivot, size: [img.width, img.height], colors: colorsOf(img),
    rows: sheet.anims.map((a) => `${a.name}(${a.frames}${a.loop ? ',loop' : ''})`), pixels: pixHash(img.width, img.height, img.data),
    msFirstPass: Math.round(ms), gates: g, files: [`${sheet.id}.png`, `${sheet.id}_4x.png`, gif].filter(Boolean),
  };
  REPORT.sheets.push(entry);
  const flag = (b) => (b ? 'ok' : 'FAIL');
  console.log(`${sheet.id.padEnd(18)} ${String(img.width).padStart(4)}x${String(img.height).padEnd(4)} colors ${String(entry.colors).padStart(3)} ` +
    `alpha ${flag(g.alphaBinary)} fits ${flag(g.fitsCell)} ground ${flag(g.groundOk)} seam ${flag(g.seamOk)} det ${flag(g.determinism)} ` +
    `order ${flag(g.orderIsolation)} shared-rig-diff [${(sharedDiff ?? []).join(',')}] ${Math.round(ms)}ms`);
  return { rows, img };
}

// ---------------------------------------------------------------------------------------------------------------
// animation builders (biped)
// ---------------------------------------------------------------------------------------------------------------
const views = { front: V.front, side: NaN, back: V.back };
const resetHands = (p) => { p.hands[0] = p.hands[1] = p.hands[2] = p.hands[3] = NaN; };

const idle = (view, n = 4) => ({
  name: `idle_${view}`, frames: n, loop: true, grounded: true,
  pose(R, i, N) {
    const p = R.pose; p.yaw = views[view]; p.turn = 1; p.legs = 'stand';
    p.breath = tri(i / N);                       // 05 §4.2 stand: breath driven directly (S.pose('idle', k) ignores k)
    p.blink = i % N === N - 1 ? 1 : 0;           // one blink frame, not at frame 0 (seam safe)
  },
});
const walk = (view, n = 8, strides = 1, turn = 1) => ({
  name: `walk_${view}${turn < 0 ? '_l' : ''}`, frames: n, loop: true, grounded: true,
  pose(R, i, N) { const p = R.pose; p.yaw = view === 'side' ? NaN : views[view]; p.turn = turn; p.legs = 'walk'; p.stride = (strides * i) / N; },
});

/** keyed poses: each key = { hu, hv (near hand, share of H; NaN = hang), bow, lean, crouch, nod, blink, dx } */
function keyed(name, keys, view, o = {}) {
  return {
    name, frames: keys.length, loop: false, grounded: o.grounded ?? false,
    draw(R, i) {
      const k = keys[Math.min(i, keys.length - 1)], p = R.pose, H = R.H;
      p.yaw = views[view]; p.turn = 1; p.legs = 'stand'; resetHands(p);
      p.hands[0] = k.hu === undefined ? NaN : k.hu * H; p.hands[1] = k.hv === undefined ? NaN : k.hv * H;
      if (k.fu !== undefined) { p.hands[2] = k.fu * H; p.hands[3] = k.fv * H; }
      if (R.weapon) R.weapon.on = !!o.weapon;
      p.bow = k.bow ?? 0; p.lean = k.lean ?? 0; p.crouch = k.crouch ?? 0; p.nod = k.nod ?? 0; p.blink = k.blink ?? 0; p.breath = 0;
      return (t, px, py) => { R.build(); R.draw(t, px + (k.dx ?? 0), py - 1); };
    },
    tint: o.flashFrames ? (i) => (o.flashFrames.includes(i) ? flash : null) : undefined,
  };
}
/** hit flash: every colour but the outline pushed 70 % toward white (a game would do this in a shader) */
const flash = (c) => (c === RIGS.OUTLINE ? c : (((((c >> 16) & 255) * 0.3 + 178) << 16) | ((((c >> 8) & 255) * 0.3 + 178) << 8) | ((c & 255) * 0.3 + 178)));

// side attack: ready → anticipation (wind up) → strike (reach) → hold → follow-through → recover
const ATTACK_SIDE = [
  { hu: 0.22, hv: 0.42 },
  { hu: -0.16, hv: 0.92, bow: -0.15, lean: -0.08, crouch: 1 },
  { hu: 0.46, hv: 0.62, bow: 0.22, lean: 0.12 },
  { hu: 0.44, hv: 0.5, bow: 0.28, lean: 0.12 },
  { hu: 0.34, hv: 0.3, bow: 0.3, lean: 0.08, crouch: 1 },
  { hu: 0.24, hv: 0.4, bow: 0.08 },
];
// front attack (casual, camera-facing): raise overhead → chop down toward the camera
const ATTACK_FRONT = [
  { hu: 0.1, hv: 0.42 },
  { hu: 0.0, hv: 1.0, crouch: 1, nod: -0.15 },
  { hu: 0.3, hv: 0.6, bow: 0.15 },
  { hu: 0.36, hv: 0.36, bow: 0.25, crouch: 1 },
  { hu: 0.2, hv: 0.4, bow: 0.08 },
];
const HURT = [
  { hu: 0.12, hv: 0.72, fu: 0.08, fv: 0.7, bow: -0.22, lean: -0.14, nod: -0.3, blink: 1, crouch: 1, dx: -1 },
  { hu: 0.12, hv: 0.72, fu: 0.08, fv: 0.7, bow: -0.22, lean: -0.14, nod: -0.3, blink: 1, crouch: 1, dx: -2 },
  { hu: 0.18, hv: 0.5, bow: -0.08, lean: -0.06, nod: -0.1, dx: -1 },
  { hu: 0.22, hv: 0.42 },
];

function cuteAnims() {
  return [
    idle('front'), idle('side'), idle('back'),
    walk('front'), walk('side'), walk('back'),
    keyed('attack_side', ATTACK_SIDE, 'side', { grounded: true, weapon: true }),
    keyed('attack_front', ATTACK_FRONT, 'front', { grounded: true, weapon: true }),
    keyed('hurt_side', HURT, 'side', { flashFrames: [0] }),
    keyed('hurt_front', HURT, 'front', { flashFrames: [0] }),
  ];
}

// ---------------------------------------------------------------------------------------------------------------
// A. cute casual character (+ palette variant + shape variant: identical cell, pivot and layout)
// ---------------------------------------------------------------------------------------------------------------
const CELL_A = [60, 48], PIVOT_A = [26, 46];   // 48 × 48 failed fits-cell: the sword tip leaves the cell in the strike (S0 finding)
const A_base = runSheet({ id: 'a_cute', case: 'A', cell: CELL_A, pivot: PIVOT_A, anims: cuteAnims(), make: () => RIGS.makeCute(E) });
runSheet({ id: 'a_cute_pal', case: 'A', cell: CELL_A, pivot: PIVOT_A, anims: cuteAnims(), make: () => RIGS.makeCute(E, { pal: 'green' }) });
runSheet({ id: 'a_cute_shape', case: 'A', cell: CELL_A, pivot: PIVOT_A, anims: cuteAnims(), make: () => RIGS.makeCute(E, { H: 34, head: 0.3, build: 1.25 }) });

// ---------------------------------------------------------------------------------------------------------------
// B. fantasy RPG: 4-direction humanoid + quadruped + createPlan monster
// ---------------------------------------------------------------------------------------------------------------
const CELL_B = [48, 56], PIVOT_B = [24, 54];
const B = runSheet({ id: 'b_knight_4dir', case: 'B', cell: CELL_B, pivot: PIVOT_B, make: () => RIGS.makeKnight(E),
  anims: [idle('front'), walk('front'), walk('back'), walk('side'), walk('side', 8, 1, -1)] });
{
  // drawn-left vs mirror(right): what flipX in Unity would show instead of the drawn left view
  const [w, h] = CELL_B, right = B.rows[3].frames, left = B.rows[4].frames;
  const mirror = (d) => { const o = new Uint8Array(d.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) o.set(d.subarray((y * w + x) * 4, (y * w + x) * 4 + 4), (y * w + (w - 1 - x)) * 4); return o; };
  const cx = (d) => { let s = 0, n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { s += x; n++; } return s / n; };
  const res = right.map((f, i) => {
    const m = mirror(f.data), l = left[i].data;
    let mask = 0, col = 0;
    for (let k = 0; k < m.length; k += 4) { const a = m[k + 3] > 0, b = l[k + 3] > 0; if (a !== b) mask++; else if (a && (m[k] !== l[k] || m[k + 1] !== l[k + 1] || m[k + 2] !== l[k + 2])) col++; }
    // best integer x shift of the mirrored mask onto the drawn-left mask
    let best = 0, bestN = 1e9;
    for (let s = -2; s <= 2; s++) { let n = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const xs = x - s; const a = xs >= 0 && xs < w ? m[(y * w + xs) * 4 + 3] > 0 : false; if (a !== (l[(y * w + x) * 4 + 3] > 0)) n++; } if (n < bestN) { bestN = n; best = s; } }
    return { frame: i, maskDiff: mask, colorDiff: col, centroidMirror: +cx(m).toFixed(2), centroidDrawnLeft: +cx(l).toFixed(2), bestShift: best, maskDiffAtBestShift: bestN };
  });
  REPORT.extra.flipVsDrawnLeft = res;
  console.log('flip vs drawn-left (maskDiff/colorDiff/bestShift):', res.map((r) => `${r.maskDiff}/${r.colorDiff}/${r.bestShift}`).join(' '));
}

const quadIdle = (n = 4) => ({ name: 'idle_side', frames: n, loop: true, grounded: true,
  pose(R, i, N) { const p = R.pose; p.mode = 'stand'; p.yaw = NaN; p.turn = 1; p.breath = tri(i / N); p.tail = Math.sin((2 * Math.PI * i) / N); p.blink = 0; } });
const quadWalk = (view, n = 8) => ({ name: `walk_${view}`, frames: n, loop: true, grounded: true,
  pose(R, i, N) { const p = R.pose; p.mode = 'walk'; p.yaw = view === 'side' ? NaN : views[view]; p.turn = 1; p.stride = i / N; p.tail = 0.3 * Math.sin((2 * Math.PI * i) / N); } });
runSheet({ id: 'b_wolf', case: 'B', cell: [64, 40], pivot: [32, 38], make: () => RIGS.makeWolf(E),
  anims: [quadIdle(), quadWalk('side'), quadWalk('front'), quadWalk('back')] });

const planIdle = (n = 4) => ({ name: 'idle_side', frames: n, loop: true, grounded: true,
  pose(R, i, N) { const p = R.pose; p.mode = 'stand'; p.breath = tri(i / N); } });
const planWalk = (n = 8) => ({ name: 'walk_side', frames: n, loop: true, grounded: true,
  pose(R, i, N) { const p = R.pose; p.mode = 'walk'; p.stride = i / N; } });
try {
  runSheet({ id: 'b_walker_plan', case: 'B', cell: [64, 48], pivot: [32, 46], make: () => RIGS.makeWalker(E), anims: [planIdle(), planWalk()] });
} catch (e) { REPORT.extra.planError = String(e && e.message); console.log('createPlan FAILED', e && e.message); }

// ---------------------------------------------------------------------------------------------------------------
// D. items / UI (CPU, createUiBuffer): sword icon (figure kit), potion (PixelBuf prop kit), button ×2, 9-slice panel
// ---------------------------------------------------------------------------------------------------------------
function swordIcon() {
  E.setFrame(32, 32, UNIT);
  const fig = E.createFigure({ size: [48, 48], outline: RIGS.OUTLINE, light: RIGS.KEY, selout: false, root: [24, 40], parts: {
    grip: { ramp: RAMPS.leather }, guard: { ramp: RAMPS.gold, finish: 'metal', base: 3 }, blade: { ramp: RAMPS.steel, finish: 'metal', base: 3 },
    pommel: { ramp: RAMPS.gold, finish: 'gloss' } } });
  const P = fig.part, rot = -Math.PI / 4;
  fig.begin({ rot });
  fig.capsule(0, 2, 0, 7, 1.2, 1.2, P.grip);
  fig.capsule(-4, 8, 4, 8, 1.1, 1.1, P.guard);
  fig.poly([-1.8, 1.8, 1.8, 0, -1.8], [9, 9, 22, 25, 22], 5, P.blade);
  fig.ellipse(0, 1, 1.6, 1.6, P.pommel);
  fig.finish();
  const bb = fig.bounds(0, 0, new Float64Array(4));   // centre the drawn box in the 32 × 32 icon
  const r = renderCell([32, 32], [0, 0], (t, px, py) => fig.draw(t.batch, px + Math.round(16 - bb[0] - bb[2] / 2), py + Math.round(16 - bb[1] - bb[3] / 2)));
  return { width: 32, height: 32, data: r.data, alphaOdd: r.alphaOdd, overflow: r.overflow };
}
function potionIcon() {
  // paint/prop.js primitives into a PixelBuf, then PixelBuf (albedo + z byte) → RGBA
  const s = E.createSprite(16, 16);
  const G = RAMPS.topRed, GL = RAMPS.steel;
  s.ellipse(8, 10, 5, 5, E.rampAt(G, 2)); s.ellipse(7, 9, 3, 3, E.rampAt(G, 3)); s.rect(6, 2, 4, 4, E.rampAt(GL, 3)); s.rect(6, 1, 4, 1, E.rampAt(RAMPS.leather, 2));
  s.put(6, 8, E.rampAt(G, 4)); s.put(6, 9, E.rampAt(G, 4));
  E.propOutline(s, RIGS.OUTLINE, {});
  const data = new Uint8Array(16 * 16 * 4); let alphaOdd = 0;
  for (let i = 0; i < 256; i++) { if (!s.aux[i * 4]) continue; data[i * 4] = s.albedo[i * 4]; data[i * 4 + 1] = s.albedo[i * 4 + 1]; data[i * 4 + 2] = s.albedo[i * 4 + 2]; data[i * 4 + 3] = 255; }
  return { width: 16, height: 16, data, alphaOdd };
}
function uiSheet() {
  E.setFrame(160, 96, UNIT);
  const theme = E.createUiTheme({ fill: 0x2a2236, fillAlpha: 1, frame: 0xc8a860, frameLo: 0x7a5a30, inner: 0x140f1c, accent: 0xf0d890, cell: 0x3a3048, text: 0xf0e8d8 });
  return { theme, sw: swordIcon(), po: potionIcon() };
}
{
  const { theme, sw, po } = uiSheet();
  // separate clean sheets: icons and UI widgets
  writePNG('d_icon_sword.png', sw); writePNG('d_icon_sword_4x.png', preview(sw, 8));
  writePNG('d_icon_potion.png', po); writePNG('d_icon_potion_4x.png', preview(po, 8));
  const ui = E.createUiBuffer(160, 80);
  E.panel(ui, 1, 1, 48, 40, theme.panels.window);
  E.panel(ui, 52, 1, 104, 56, theme.panels.window);
  E.drawButton(ui, 2, 61, 46, 14, 'START', 'idle', theme);
  E.drawButton(ui, 52, 61, 46, 14, 'START', 'press', theme);
  E.drawButton(ui, 104, 61, 46, 14, 'START', 'hover', theme);
  const uiImg = { width: 160, height: 80, data: new Uint8Array(ui.data.buffer) };
  writePNG('d_ui.png', uiImg); writePNG('d_ui_4x.png', preview(uiImg));
  let odd = 0, oddWhere = new Set();
  for (let y = 0; y < 80; y++) for (let x = 0; x < 160; x++) { const a = ui.data[(y * 160 + x) * 4 + 3]; if (a && a !== 255) { odd++; oddWhere.add(y >= 60 ? 'button' : 'panel'); } }

  // 9-slice check: render the panel small (S) and large (L); rebuild L from S by keeping the 4 corners (border px)
  // and stretching edges/centre with nearest sampling. Equal pixels = the procedural panel is a true 9-slice.
  const nine = (border) => {
    const S = E.createUiBuffer(24, 24), L = E.createUiBuffer(80, 56);
    E.panel(S, 0, 0, 24, 24, theme.panels.window); E.panel(L, 0, 0, 80, 56, theme.panels.window);
    const [bl, bb, br, bt] = border; let diff = 0;
    const map = (v, n, a, b, N) => (v < a ? v : v >= N - b ? n - (N - v) : a + ((v - a) % Math.max(1, n - a - b)));
    for (let y = 0; y < 56; y++) for (let x = 0; x < 80; x++) {
      const sx = map(x, 24, bl, br, 80), sy = map(y, 24, bt, bb, 56);
      const s = (sy * 24 + sx) * 4, d = (y * 80 + x) * 4;
      for (let c = 0; c < 4; c++) if (S.data[s + c] !== L.data[d + c]) { diff++; break; }
    }
    return diff;
  };
  const tries = {};
  for (const b of [2, 3, 6, 7]) tries[b] = nine([b, b, b, b]);
  // window panel without the corner ornament (cut 1, inner line)
  const plain = { ...theme.panels.window, ornament: false };
  const ninePlain = (b) => { const S = E.createUiBuffer(24, 24), L = E.createUiBuffer(80, 56); E.panel(S, 0, 0, 24, 24, plain); E.panel(L, 0, 0, 80, 56, plain);
    let diff = 0; const map = (v, n, a, N) => (v < a ? v : v >= N - a ? n - (N - v) : a); for (let y = 0; y < 56; y++) for (let x = 0; x < 80; x++) { const s = (map(y, 24, b, 56) * 24 + map(x, 24, b, 80)) * 4, d = (y * 80 + x) * 4; for (let c = 0; c < 4; c++) if (S.data[s + c] !== L.data[d + c]) { diff++; break; } } return diff; };
  const triesPlain = {}; for (const b of [1, 2, 3]) triesPlain[b] = ninePlain(b);
  // the ornament panel needs >= 24 px each way (ui.js:296): below that it silently drops the ornament
  const small = E.createUiBuffer(20, 20); E.panel(small, 0, 0, 20, 20, theme.panels.window);
  const smallImg = { width: 20, height: 20, data: new Uint8Array(small.data.buffer) };
  REPORT.extra.ui = { alphaNonBinaryPx: odd, alphaNonBinaryIn: [...oddWhere], nineSliceDiffByBorder_ornament: tries, nineSliceDiffByBorder_plain: triesPlain,
    swordColors: colorsOf(sw), potionColors: colorsOf(po), swordAlphaOdd: sw.alphaOdd, swordOverflow: sw.overflow, smallPanelColors: colorsOf(smallImg) };
  console.log('UI:', JSON.stringify(REPORT.extra.ui));
}

// ---------------------------------------------------------------------------------------------------------------
// E. one seamless tile (wrap test: 2×2 placement vs a direct render of the 2T × 2T area)
// ---------------------------------------------------------------------------------------------------------------
{
  E.setFrame(32, 32, UNIT);
  const T = 32, ST = RAMPS.steel;
  const tileFrom = (pat, idOf) => {
    const img = { width: T, height: T, data: new Uint8Array(T * T * 4) };
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const c = pat.at(x, y), d = (y * T + x) * 4;
      const step = c.joint ? 0 : c.edge > 0 ? 3 : c.edge < 0 ? 1 : 2 + (idOf(c) < 0.3 ? 1 : 0);
      const col = E.rampAt(ST, step);
      img.data[d] = (col >> 16) & 255; img.data[d + 1] = (col >> 8) & 255; img.data[d + 2] = col & 255; img.data[d + 3] = 255;
    }
    return img;
  };
  // panels: 16 × 8 grid, running bond (offset 0.5), no jitter → period (16, 16) divides T = 32
  const panels = E.createPanels({ w: 16, h: 8, offset: 0.5, jitter: 0, seam: 1, bevel: 1, rivet: 0, seed: 3 });
  // tone per panel from its index WRAPPED to the tile (the pattern's own id is a hash of the unwrapped index)
  const wrapId = (c) => { const col = (((Math.floor((c.cx) / 16) % 2) + 2) % 2), row = ((c.row % 4) + 4) % 4; return ((col * 7 + row * 3) % 5) / 5; };
  const tile = tileFrom(panels, wrapId);
  const masonry = E.createMasonry({ courses: [8, 8, 8, 8], joint: 16, jitter: 4, tall: 0.2, seed: 3 });
  const tileM = tileFrom({ at: (x, y) => ({ ...masonry.at(x, y), edge: 0 }) }, (c) => c.id);
  const wrapTest = (pat, tileImg) => {
    // joint mask of the 2×2 tiling vs the pattern sampled directly over 2T × 2T
    let diff = 0;
    for (let y = 0; y < 2 * T; y++) for (let x = 0; x < 2 * T; x++) {
      const tiled = tileImg.data[((y % T) * T + (x % T)) * 4] === ((E.rampAt(ST, 0) >> 16) & 255) && tileImg.data[((y % T) * T + (x % T)) * 4 + 1] === ((E.rampAt(ST, 0) >> 8) & 255);
      const direct = pat.at(x, y).joint === 1;
      if (tiled !== direct) diff++;
    }
    return diff;
  };
  const twoByTwo = (img) => { const o = { width: 2 * T, height: 2 * T, data: new Uint8Array(4 * T * T * 4) }; for (let y = 0; y < 2 * T; y++) for (let x = 0; x < 2 * T; x++) o.data.set(img.data.subarray(((y % T) * T + (x % T)) * 4, ((y % T) * T + (x % T)) * 4 + 4), (y * 2 * T + x) * 4); return o; };
  writePNG('e_tile_panels.png', tile); writePNG('e_tile_panels_2x2_4x.png', preview(twoByTwo(tile)));
  writePNG('e_tile_masonry_2x2_4x.png', preview(twoByTwo(tileM)));
  REPORT.extra.tile = { size: T, panelsJointMaskDiff2x2: wrapTest(panels, tile), masonryJointMaskDiff2x2: wrapTest(masonry, tileM), masonryPeriodY: masonry.period };
  console.log('tile:', JSON.stringify(REPORT.extra.tile));
}

fs.writeFileSync(path.join(OUT, 's0-report.json'), JSON.stringify(REPORT, null, 1).replace(/\r\n/g, '\n') + '\n');
console.log('report:', path.basename(OUT) + '/s0-report.json');
