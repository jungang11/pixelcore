// @ts-check
// A harbour barrel: oak staves on a cylinder form, a lid seen from above, three iron hoops. Still (one frame).
import { rampFrom, shapePoly, shapeRect, shapeEllipse, formRound, formFlat, patternOf, paintSurface, propOutline } from './engine/pixelcore.js';

const WOOD = rampFrom([0x1e140e, 0x3e2a1c, 0x664430, 0x946646, 0xc49464], 8);
const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84], 5);
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [WOOD, IRON, INK];

const CX = 12.5, TOP = 6, BASE = 29;
const radius = (/** @type {number} */ y) => 8 + 2 * Math.sin(((y - TOP) / (BASE - TOP)) * Math.PI);   // the belly

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z;
  const pts = [];
  for (let y = TOP; y <= BASE; y++) pts.push([CX + radius(y) + 0.5, y]);
  for (let y = BASE; y >= TOP; y--) pts.push([CX - radius(y) - 0.5, y]);
  const body = shapePoly(pts.flat());
  const form = formRound({ of: 'cylinder', box: [2, TOP, 22, BASE - TOP + 1], light: api.key });
  paintSurface(L, body, form, { ramp: WOOD, body: 3, pattern: patternOf('boards', { cell: [60, 4], along: 'v', jitter: 0.15, seed: 3 }), seed: 3 }, { z });
  // the lid: staves across, a darker chime ring
  const lid = shapeEllipse(CX, TOP, 8, 2.4);
  paintSurface(L, lid, formFlat(), { ramp: WOOD, body: 5, pattern: patternOf('boards', { cell: [40, 3], along: 'u', jitter: 0.2, seed: 4 }), seed: 4 }, { z: z - 0.003 });
  // three hoops on the same cylinder
  for (const hy of [TOP + 3, Math.round((TOP + BASE) / 2) - 1, BASE - 4]) {
    const r = radius(hy), x0 = Math.round(CX - r - 0.5);
    paintSurface(L, shapeRect(x0, hy, Math.round(CX + r + 0.5) - x0 + 1, 2), form, { ramp: IRON, body: 2, seed: hy }, { z: z - 0.004 });
  }
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(api.key[0]), lightY: Math.sign(api.key[1]) });
}
