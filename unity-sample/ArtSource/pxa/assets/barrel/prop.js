// @ts-check
// A harbour barrel: oak staves on a cylinder form, a lid seen from above, three iron hoops. Still (one frame).
// Sized for the harbour scene (asset.json height 0.95 m: about 35 px against its 64 px figure).
import { rampFrom, shapePoly, shapeRect, shapeEllipse, formRound, formFlat, patternOf, paintSurface } from './engine/pixelcore.js';

const WOOD = rampFrom([0x1e140e, 0x3e2a1c, 0x664430, 0x946646, 0xc49464], 8);
const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84], 5);
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [WOOD, IRON, INK];

const CX = 18.5, TOP = 6, BASE = 39;
const radius = (/** @type {number} */ y) => 11 + 2.8 * Math.sin(((y - TOP) / (BASE - TOP)) * Math.PI);   // the belly

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, occ = api.occ;   // occ: solid in a scene's light (lamps light its near side, as the scene's own solids)
  const pts = [];
  for (let y = TOP; y <= BASE; y++) pts.push([CX + radius(y) + 0.5, y]);
  for (let y = BASE; y >= TOP; y--) pts.push([CX - radius(y) - 0.5, y]);
  const body = shapePoly(pts.flat());
  const form = formRound({ of: 'cylinder', box: [3, TOP, 32, BASE - TOP + 1], light: api.key });
  paintSurface(L, body, form, { ramp: WOOD, body: 3, pattern: patternOf('boards', { cell: [80, 5], along: 'v', jitter: 0.15, seed: 3 }), occ, seed: 3 }, { z });
  // the lid: staves across, a darker chime ring
  const lid = shapeEllipse(CX, TOP, 11, 3.3);
  paintSurface(L, lid, formFlat(), { ramp: WOOD, body: 5, pattern: patternOf('boards', { cell: [56, 4], along: 'u', jitter: 0.2, seed: 4 }), occ, seed: 4 }, { z: z - 0.003 });
  // three hoops on the same cylinder
  for (const hy of [TOP + 4, Math.round((TOP + BASE) / 2) - 1, BASE - 6]) {
    const r = radius(hy), x0 = Math.round(CX - r - 0.5);
    paintSurface(L, shapeRect(x0, hy, Math.round(CX + r + 0.5) - x0 + 1, 3), form, { ramp: IRON, body: 2, occ, seed: hy }, { z: z - 0.004 });
  }
  api.outline(L, INK[1]);   // the style's outline on the shadow side (none in a scene's light)
}
