// @ts-check
// A cargo crate seen from the front-left and a little above: front, side and top faces as planes, horizontal boards,
// corner battens, a stencilled anchor mark. Still (one frame).
import { rampFrom, shapeRect, shapePoly, formFlat, formPlane, patternOf, paintSurface, propOutline } from './engine/pixelcore.js';

const PINE = rampFrom([0x24180e, 0x4a3220, 0x7a5434, 0xa47a4c, 0xd0a670], 8);
const BATTEN = rampFrom([0x1a120c, 0x3a281a, 0x5c4028, 0x82603c], 5);
const PAINT = [0x2a2236, 0x3c3044];
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [PINE, BATTEN, PAINT, INK];

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, x0 = 2, x1 = 22, top = 9, base = 27, dx = 7, dy = 5;   // front face [x0..x1] × [top..base], depth offset (dx, -dy)
  // side face (right, away from the key): a parallelogram
  const side = shapePoly([x1 + 1, top, x1 + 1 + dx, top - dy, x1 + 1 + dx, base - dy, x1 + 1, base]);
  paintSurface(L, side, formFlat(), { ramp: PINE, body: 2, pattern: patternOf('boards', { cell: [40, 4], along: 'u', jitter: 0.2, seed: 2 }), seed: 2 }, { z: z + 0.004 });
  // top face (toward the key, one step up)
  const topf = shapePoly([x0, top, x0 + dx, top - dy, x1 + 1 + dx, top - dy, x1 + 1, top]);
  paintSurface(L, topf, formFlat(), { ramp: PINE, body: 5, pattern: patternOf('boards', { cell: [40, 3], along: 'u', jitter: 0.25, seed: 5 }), seed: 5 }, { z: z + 0.002 });
  // front face
  paintSurface(L, shapeRect(x0, top, x1 - x0 + 1, base - top + 1), formFlat(), { ramp: PINE, body: 4, pattern: patternOf('boards', { cell: [40, 4], along: 'u', jitter: 0.3, seed: 7 }), seed: 7 }, { z });
  // battens on the front's edges and across the side
  L.brush({ z: z - 0.002, occ: 255 });
  L.rect(x0, top, 2, base - top + 1, BATTEN[3]); L.rect(x1 - 1, top, 2, base - top + 1, BATTEN[2]);
  L.rect(x0, top, x1 - x0 + 1, 2, BATTEN[3]); L.rect(x0, base - 1, x1 - x0 + 1, 2, BATTEN[2]);
  L.brush({ z: z + 0.003, occ: 255 });
  for (let i = 0; i <= dx; i++) { L.rect(x1 + 1 + i, top - Math.round((i * dy) / dx), 1, 2, BATTEN[1]); L.rect(x1 + 1 + i, base - 1 - Math.round((i * dy) / dx), 1, 2, BATTEN[1]); }
  L.rect(x1 + dx, top - dy, 2, base - top + 1, BATTEN[1]);
  // nail heads and the stencilled anchor
  L.brush({ z: z - 0.003, occ: 255 });
  for (const [nx, ny] of [[x0, top], [x1, top], [x0, base - 1], [x1, base - 1]]) L.rect(nx, ny, 1, 1, BATTEN[0]);
  const ax = 12, ay = 14;
  L.rect(ax, ay, 1, 8, PAINT[0]); L.rect(ax - 2, ay + 1, 5, 1, PAINT[0]); L.rect(ax - 1, ay - 1, 3, 1, PAINT[1]);
  L.rect(ax - 4, ay + 6, 2, 1, PAINT[0]); L.rect(ax + 3, ay + 6, 2, 1, PAINT[0]); L.rect(ax - 3, ay + 7, 7, 1, PAINT[0]);
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(api.key[0]), lightY: Math.sign(api.key[1]) });
}
