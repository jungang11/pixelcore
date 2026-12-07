// @ts-check
// A cast-iron mooring bollard: a waisted post under a wide mushroom cap, a coil of hemp rope round its foot. Still.
import { rampFrom, shapePoly, shapeRect, formRound, paintSurface, propOutline } from './engine/pixelcore.js';

const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84, 0xa0a0a8], 7);
const RUST = rampFrom([0x2a1610, 0x5a2e1c, 0x8a4a2c], 4);
const ROPE = rampFrom([0x3a2c1a, 0x6e5a38, 0xa08a5a, 0xcab884], 7);
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [IRON, RUST, ROPE, INK];

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, cx = 12.5, key = api.key;
  // the post: waisted, wider at the foot
  const r = (/** @type {number} */ y) => { const u = (y - 8) / 18; return 4.5 - 1.5 * Math.sin(u * Math.PI) + 1.5 * u * u; };
  const pts = [];
  for (let y = 8; y <= 26; y++) pts.push([cx + r(y), y]);
  for (let y = 26; y >= 8; y--) pts.push([cx - r(y), y]);
  paintSurface(L, shapePoly(pts.flat()), formRound({ of: 'cylinder', box: [6, 8, 14, 19], light: key }), { ramp: IRON, body: 3, seed: 1 }, { z });
  // the cap: a wide rounded rim with a low dome on top
  paintSurface(L, shapePoly([4, 8, 6, 5, 19, 5, 21, 8, 19, 10, 6, 10]), formRound({ of: 'cylinder', box: [4, 5, 18, 6], light: key }), { ramp: IRON, body: 3, seed: 2 }, { z: z - 0.002 });
  paintSurface(L, shapePoly([7, 5, 9, 3, 16, 3, 18, 5]), formRound({ of: 'cylinder', box: [7, 3, 12, 3], light: key }), { ramp: IRON, body: 5, seed: 3 }, { z: z - 0.003 });
  // rust runs under the cap
  L.brush({ z: z - 0.001, occ: 255 });
  for (const [x, len] of [[9, 3], [15, 4], [12, 2]]) for (let k = 0; k < len; k++) L.rect(x, 11 + k, 1, 1, RUST[k < 1 ? 2 : 1]);
  // the rope coil: three turns, each a rounded band across the post's foot, twist marks every 3 px
  for (const [i, y, hw] of [[0, 23, 10], [1, 20, 9], [2, 17, 8]]) {
    const x0 = Math.round(cx - hw), x1 = Math.round(cx + hw);
    paintSurface(L, shapePoly([x0, y + 1, x0 + 1, y, x1 - 1, y, x1, y + 1, x1 - 1, y + 3, x0 + 1, y + 3]), formRound({ of: 'cylinderX', box: [x0, y, x1 - x0 + 1, 4], light: key }),
      { ramp: ROPE, body: 3, seed: 10 + i }, { z: z - 0.004 - i * 0.002 });
    L.brush({ z: z - 0.005 - i * 0.002, occ: 255 });
    for (let x = x0 + 2 + i; x < x1 - 1; x += 3) { L.rect(x, y + 1, 1, 1, ROPE[1]); L.rect(x + 1, y + 2, 1, 1, ROPE[1]); }
  }
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(key[0]), lightY: Math.sign(key[1]) });
}
