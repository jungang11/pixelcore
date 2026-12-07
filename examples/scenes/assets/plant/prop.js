// @ts-check
// A potted fan palm: a terracotta pot with a lip (baked), seven fronds drawn per frame as 2 px strokes whose tips sway
// with the breeze (each frond its own phase, more at the tip than at the root).
import { rampFrom, makeStyle, shapePoly, shapeRect, formRound, paintSurface, propOutline } from './engine/pixelcore.js';

const TERRA = rampFrom([0x2a1410, 0x5a2a1c, 0x8a4a30, 0xb47050, 0xd89a74], 7);
const LEAF = rampFrom([0x0e1a16, 0x1c3a2a, 0x2e5a36, 0x4a7e44, 0x7aa65a], 7);
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [TERRA, LEAF, INK];

const ROOT = [16, 23];
// fronds: base angle (deg, 0 = right, -90 = up), length, phase, tone
const FRONDS = [[-160, 14, 0.0, 2], [-130, 15, 0.15, 3], [-105, 15, 0.3, 4], [-80, 15, 0.45, 4], [-55, 15, 0.6, 3], [-25, 14, 0.75, 2], [-92, 11, 0.9, 5]];
const S_LEAF = makeStyle({ z: 0.44, occ: 255, emis: 0, outline: null, shade: 'flat' });

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z;
  paintSurface(L, shapePoly([9, 26, 23, 26, 21, 38, 11, 38]), formRound({ of: 'cylinder', box: [9, 26, 15, 13], light: api.key }), { ramp: TERRA, body: 3, seed: 1 }, { z });
  paintSurface(L, shapeRect(8, 23, 17, 3), formRound({ of: 'cylinder', box: [8, 23, 17, 3], light: api.key }), { ramp: TERRA, body: 4, seed: 2 }, { z: z - 0.001 });
  L.brush({ z: z - 0.002, occ: 255 });
  L.rect(10, 23, 13, 1, TERRA[1]);                         // the soil seen over the lip
  L.rect(15, 21, 2, 3, LEAF[1]);                           // the trunk stub
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(api.key[0]), lightY: Math.sign(api.key[1]) });
}

/** @param {any} r @param {number} t @param {any} api */
export function frame(r, t, api) {
  const b = r.batch;
  b.style(S_LEAF);
  for (const [deg, len, ph, tone] of FRONDS) {
    const sway = 7 * Math.sin(2 * Math.PI * (api.cycle(t) + ph)) + 3;   // degrees at the tip, a steady lean with the wind
    let x = ROOT[0], y = ROOT[1];
    for (let k = 1; k <= len; k++) {
      const u = k / len, ang = ((deg + sway * u * u) * Math.PI) / 180 + 0.5 * u * u * Math.sign(Math.cos((deg * Math.PI) / 180));   // droops toward its side
      const nx = ROOT[0] + Math.cos(ang) * k, ny = ROOT[1] + Math.sin(ang) * k + 3 * u * u;   // and under its weight
      const px = Math.round(nx), py = Math.round(ny);
      if (px === Math.round(x) && py === Math.round(y)) continue;
      x = nx; y = ny;
      b.pixel(px, py, LEAF[Math.min(6, tone + (k < 4 ? -1 : 0))]);
      if (k > 3 && k < len - 1) b.pixel(px, py + 1, LEAF[Math.max(1, tone - 2)]);   // the frond's shaded underside: 2 px wide
      if (k > 4 && k % 2 === 0 && k < len - 1) b.pixel(px + (Math.cos(ang) > 0 ? 1 : -1), py + 2, LEAF[Math.max(1, tone - 1)]);   // leaflets
    }
  }
}
