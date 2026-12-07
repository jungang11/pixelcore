// @ts-check
// A quay lamppost: an iron post with a foot and a collar, a four-pane lantern with a pointed cap. The flame flickers
// (frame()): its size and the light it throws on the lantern frame and the post step through 8 frames.
import { rampFrom, hexToLinear, makeStyle, shapeRect, shapePoly, formRound, formFlat, paintSurface, propOutline } from './engine/pixelcore.js';

const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84, 0xa0a0a8], 7);
const GLASS = rampFrom([0x8a4a20, 0xe09050, 0xffd090, 0xfff4d8], 5);
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [IRON, GLASS, INK];
export const env = { ambient: { near: [0.12, 0.11, 0.17], far: [0.12, 0.11, 0.17] } };

const CX = 10, LT = 8, LB = 22;                                  // lantern top / bottom rows
const LAMP = hexToLinear(0xffb066);
const FLICK = [1, 0.82, 0.95, 0.7, 0.9, 1.05, 0.78, 0.92];       // the flame's strength, frame by frame
const S_FLAME = makeStyle({ z: 0.3, occ: 0, emis: 220, outline: null, shade: 'flat' });

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z, key = api.key;
  // the post, a foot and a collar under the lantern
  paintSurface(L, shapeRect(CX - 1, LB + 3, 3, 58 - LB - 6), formRound({ of: 'cylinder', box: [CX - 1, LB + 3, 3, 30], light: key }), { ramp: IRON, body: 3, seed: 1 }, { z });
  paintSurface(L, shapePoly([CX - 4, 58, CX - 2, 53, CX + 3, 53, CX + 5, 58]), formRound({ of: 'cylinder', box: [CX - 4, 53, 9, 6], light: key }), { ramp: IRON, body: 3, seed: 2 }, { z: z - 0.001 });
  paintSurface(L, shapeRect(CX - 3, LB + 1, 7, 2), formRound({ of: 'cylinder', box: [CX - 3, LB + 1, 7, 2], light: key }), { ramp: IRON, body: 3, seed: 3 }, { z: z - 0.002 });
  // the lantern: glass panes (emissive), iron frame, a cap
  L.brush({ z: z - 0.003, occ: 0, emis: 120 });
  L.rect(CX - 4, LT + 2, 9, LB - LT - 2, GLASS[2]); L.rect(CX - 2, LT + 4, 5, LB - LT - 6, GLASS[3]);
  L.brush({ z: z - 0.006, occ: 255, emis: 0 });
  L.rect(CX - 5, LT + 1, 1, LB - LT, IRON[2]); L.rect(CX + 5, LT + 1, 1, LB - LT, IRON[1]); L.rect(CX, LT + 2, 1, LB - LT - 2, IRON[1]);
  L.rect(CX - 5, LB, 11, 1, IRON[2]); L.rect(CX - 5, LT + 1, 11, 1, IRON[3]);
  paintSurface(L, shapePoly([CX - 6, LT + 1, CX, LT - 5, CX + 6, LT + 1]), formRound({ of: 'cone', box: [CX - 6, LT - 5, 13, 7], light: key }), { ramp: IRON, body: 3, seed: 4 }, { z: z - 0.007 });
  L.rect(CX, LT - 7, 1, 2, IRON[3]);
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(key[0]), lightY: Math.sign(key[1]) });
}

/** @param {any} r @param {number} t @param {any} api */
export function frame(r, t, api) {
  const k = api.step(t), f = FLICK[k % FLICK.length], b = r.batch;
  b.style(S_FLAME);
  const h = f > 0.95 ? 5 : f > 0.8 ? 4 : 3, cy = LB - 3;
  b.rect(CX - 1, cy - h + 1, 3, h, GLASS[3]); b.rect(CX, cy - h, 1, h + 1, GLASS[4]);
  if (k % 3 === 1) b.pixel(CX + 1, cy - h, GLASS[3]);           // the tip leans now and then
  r.addLight({ name: 'flame', x: CX + 0.5, y: LB - 5, color: LAMP, intensity: 1.6 * f, radius: 34, kind: 'point', important: true });
}
