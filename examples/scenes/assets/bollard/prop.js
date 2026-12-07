// @ts-check
// A cast-iron mooring bollard: a waisted post under a wide mushroom cap, a coil of hemp rope round its foot. Still.
// Sized for the harbour scene (height 0.8 m: about 29 px): the drawing below is laid out on a 1.25× grid (u, v).
import { rampFrom, shapePoly, formRound, paintSurface } from './engine/pixelcore.js';

const IRON = rampFrom([0x0c0c10, 0x1a1a20, 0x2c2c36, 0x44444e, 0x64646e], 7);   // black-painted cast iron: it stays dark under the door lamp
const RUST = rampFrom([0x2a1610, 0x5a2e1c, 0x8a4a2c], 4);
const ROPE = rampFrom([0x1c140c, 0x382a18, 0x56442a, 0x766040], 7);   // tarred hemp: darker than the lamp-lit quay it lies on
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [IRON, RUST, ROPE, INK];

const K = 1.25, CX = 17;
const X = (/** @type {number} */ u) => CX + (u - 12.5) * K, Y = (/** @type {number} */ v) => v * K;
const poly = (/** @type {number[]} */ uv) => shapePoly(uv.map((c, i) => (i % 2 ? Y(c) : X(c))));
const box = (/** @type {number} */ u, /** @type {number} */ v, /** @type {number} */ w, /** @type {number} */ h) => [Math.round(X(u)), Math.round(Y(v)), Math.round(w * K), Math.round(h * K)];

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, key = api.key, occ = api.occ;
  // the post: waisted, wider at the foot
  const r = (/** @type {number} */ v) => { const u = (v - 8) / 18; return 4.5 - 1.5 * Math.sin(u * Math.PI) + 1.5 * u * u; };
  const pts = [];
  for (let v = 8; v <= 26; v += 0.5) pts.push(12.5 + r(v), v);
  for (let v = 26; v >= 8; v -= 0.5) pts.push(12.5 - r(v), v);
  paintSurface(L, poly(pts), formRound({ of: 'cylinder', box: box(6, 8, 14, 19), light: key }), { ramp: IRON, body: 3, occ, seed: 1 }, { z });
  // the cap: a wide rounded rim with a low dome on top
  paintSurface(L, poly([4, 8, 6, 5, 19, 5, 21, 8, 19, 10, 6, 10]), formRound({ of: 'cylinder', box: box(4, 5, 18, 6), light: key }), { ramp: IRON, body: 3, occ, seed: 2 }, { z: z - 0.002 });
  paintSurface(L, poly([7, 5, 9, 3, 16, 3, 18, 5]), formRound({ of: 'cylinder', box: box(7, 3, 12, 3), light: key }), { ramp: IRON, body: 5, occ, seed: 3 }, { z: z - 0.003 });
  // rust runs under the cap
  L.brush({ z: z - 0.001, occ: 255 });
  for (const [u, len] of [[9, 4], [15, 5], [12, 3]]) for (let k = 0; k < len; k++) L.rect(Math.round(X(u)), Math.round(Y(11)) + k, 1, 1, RUST[k < 1 ? 2 : 1]);
  // the rope coil: three turns, each a rounded band across the post's foot, twist marks every 4 px
  for (const [i, v, hw] of [[0, 23, 10], [1, 20, 9], [2, 17, 8]]) {
    const u0 = 12.5 - hw, u1 = 12.5 + hw, b = box(u0, v, 2 * hw, 3.2);
    paintSurface(L, poly([u0, v + 1, u0 + 1, v, u1 - 1, v, u1, v + 1, u1 - 1, v + 3.2, u0 + 1, v + 3.2]), formRound({ of: 'cylinderX', box: [b[0], b[1], b[2] + 1, b[3] + 1], light: key }),
      { ramp: ROPE, body: 3, occ, seed: 10 + i }, { z: z - 0.004 - i * 0.002 });
    L.brush({ z: z - 0.005 - i * 0.002, occ: 255 });
    const y = Math.round(Y(v));
    for (let x = Math.round(X(u0)) + 2 + i; x < Math.round(X(u1)) - 1; x += 4) { L.rect(x, y + 1, 1, 1, ROPE[1]); L.rect(x + 1, y + 2, 1, 1, ROPE[1]); L.rect(x + 2, y + 3, 1, 1, ROPE[1]); }
    L.rect(Math.round(X(u0)) + 1, Math.round(Y(v + 3.2)), Math.round(2 * hw * K) - 1, 1, ROPE[0]);   // the turn's underside: it reads as a separate turn
  }
  api.outline(L, INK[1]);   // the style's outline on the shadow side (none in a scene's light)
}
