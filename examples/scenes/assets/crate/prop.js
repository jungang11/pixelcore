// @ts-check
// A cargo crate seen from the front-left and a little above: front, side and top faces as planes, horizontal boards,
// corner battens, a stencilled anchor mark. Still (one frame). Sized for the harbour scene (height 0.8 m: about 29 px).
import { rampFrom, shapeRect, shapePoly, formFlat, patternOf, paintSurface } from './engine/pixelcore.js';

const PINE = rampFrom([0x24180e, 0x4a3220, 0x7a5434, 0xa47a4c, 0xd0a670], 8);
const BATTEN = rampFrom([0x1a120c, 0x3a281a, 0x5c4028, 0x82603c], 5);
const PAINT = [0x2a2236, 0x3c3044];
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [PINE, BATTEN, PAINT, INK];

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, occ = api.occ, x0 = 4, x1 = 29, top = 11, base = 34, dx = 9, dy = 6;   // front face [x0..x1] × [top..base], depth offset (dx, -dy)
  // side face (right, away from the key): a parallelogram
  const side = shapePoly([x1 + 1, top, x1 + 1 + dx, top - dy, x1 + 1 + dx, base - dy, x1 + 1, base]);
  paintSurface(L, side, formFlat(), { ramp: PINE, body: 2, pattern: patternOf('boards', { cell: [50, 5], along: 'u', jitter: 0.2, seed: 2 }), occ, seed: 2 }, { z: z + 0.004 });
  // top face (toward the key, one step up)
  const topf = shapePoly([x0, top, x0 + dx, top - dy, x1 + 1 + dx, top - dy, x1 + 1, top]);
  paintSurface(L, topf, formFlat(), { ramp: PINE, body: 5, pattern: patternOf('boards', { cell: [50, 4], along: 'u', jitter: 0.25, seed: 5 }), occ, seed: 5 }, { z: z + 0.002 });
  // front face
  paintSurface(L, shapeRect(x0, top, x1 - x0 + 1, base - top + 1), formFlat(), { ramp: PINE, body: 4, pattern: patternOf('boards', { cell: [50, 5], along: 'u', jitter: 0.3, seed: 7 }), occ, seed: 7 }, { z });
  // battens on the front's edges and across the side
  L.brush({ z: z - 0.002, occ: 255 });
  L.rect(x0, top, 3, base - top + 1, BATTEN[3]); L.rect(x1 - 2, top, 3, base - top + 1, BATTEN[2]);
  L.rect(x0, top, x1 - x0 + 1, 3, BATTEN[3]); L.rect(x0, base - 2, x1 - x0 + 1, 3, BATTEN[2]);
  L.brush({ z: z + 0.003, occ: 255 });
  for (let i = 0; i <= dx; i++) { L.rect(x1 + 1 + i, top - Math.round((i * dy) / dx), 1, 3, BATTEN[1]); L.rect(x1 + 1 + i, base - 2 - Math.round((i * dy) / dx), 1, 3, BATTEN[1]); }
  L.rect(x1 + dx - 1, top - dy, 3, base - top + 1, BATTEN[1]);
  // nail heads and the stencilled anchor
  L.brush({ z: z - 0.003, occ: 255 });
  for (const [nx, ny] of [[x0 + 1, top + 1], [x1 - 1, top + 1], [x0 + 1, base - 1], [x1 - 1, base - 1]]) L.rect(nx, ny, 1, 1, BATTEN[0]);
  const ax = 16, ay = 17;
  L.rect(ax, ay, 2, 10, PAINT[0]); L.rect(ax - 3, ay + 1, 8, 1, PAINT[0]); L.rect(ax - 1, ay - 2, 4, 2, PAINT[1]);
  L.rect(ax - 5, ay + 7, 2, 2, PAINT[0]); L.rect(ax + 5, ay + 7, 2, 2, PAINT[0]); L.rect(ax - 4, ay + 9, 10, 1, PAINT[0]);
  api.outline(L, INK[1]);   // the style's outline on the shadow side (none in a scene's light)
}
