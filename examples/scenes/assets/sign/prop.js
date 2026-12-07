// @ts-check
// A hanging inn sign: an iron bracket out from a wall (left), two chains, a painted board with a fish. The chains and
// the board swing together about the bracket hook (frame(): every px is sampled back into the upright board, so the
// rotated board keeps clean 1 px edges).
import { rampFrom, makeStyle, shapeRect, formRound, paintSurface, propOutline } from './engine/pixelcore.js';

const IRON = rampFrom([0x121218, 0x2c2c34, 0x4c4c56, 0x7a7a84, 0xa0a0a8], 7);
const WOOD = rampFrom([0x1e140e, 0x3e2a1c, 0x664430, 0x946646, 0xc49464], 8);
const TEAL = rampFrom([0x10202a, 0x1e3e4a, 0x2e5e66, 0x4a8484], 5);
const GOLD = [0x6a4a1a, 0xb08a3a, 0xe0c070];
const INK = [0x060408, 0x110d14, 0x281e26];
export const ramps = [IRON, WOOD, TEAL, GOLD, INK];

const HOOK = [19, 7], BW = 24, BH = 15, DROP = 8;     // hook px, board size, hook → board top
const S_BOARD = makeStyle({ z: 0.44, occ: 255, emis: 0, outline: null, shade: 'flat' });

/** the upright board's colour at (u, v) (0..BW-1, 0..BH-1), or -1 */
function boardAt(/** @type {number} */ u, /** @type {number} */ v) {
  if (u < 0 || v < 0 || u >= BW || v >= BH) return -1;
  if ((u === 0 || u === BW - 1) && (v === 0 || v === BH - 1)) return -1;            // rounded corners
  if (u === 0 || v === 0) return WOOD[5];                                             // lit edge (key from the upper left)
  if (u === BW - 1 || v === BH - 1) return WOOD[1];
  if (u === 1 || v === 1 || u === BW - 2 || v === BH - 2) return GOLD[1];           // a gilt border
  // the fish: an ellipse body, a tail, an eye
  const fx = (u - 10.5) / 6.5, fy = (v - 7) / 3.2;
  if (fx * fx + fy * fy <= 1) return v < 6 ? GOLD[2] : GOLD[1];
  if (u >= 17 && u <= 20 && Math.abs(v - 7) <= (u - 16) * 0.9) return GOLD[1];
  if (u === 6 && v === 6) return INK[0];
  return (u + 2 * v) % 7 === 0 ? TEAL[2] : TEAL[(v < 5 ? 3 : 2)];
}

/** @param {any} L @param {any} api */
export function paint(L, api) {
  const z = api.z;
  // the wall plate and the bracket arm with a scroll under it
  paintSurface(L, shapeRect(1, 2, 2, 12), formRound({ of: 'cylinder', box: [1, 2, 2, 12], light: api.key }), { ramp: IRON, body: 3, seed: 1 }, { z });
  paintSurface(L, shapeRect(3, 5, 30, 2), formRound({ of: 'cylinderX', box: [3, 5, 30, 2], light: api.key }), { ramp: IRON, body: 3, seed: 2 }, { z: z - 0.001 });
  L.brush({ z: z - 0.002, occ: 255 });
  for (let i = 0; i < 9; i++) L.rect(3 + i, 7 + Math.round(5 * Math.sin((i / 8) * Math.PI * 0.5)), 1, 1, IRON[2]);   // the brace
  L.rect(32, 4, 2, 4, IRON[3]);
  propOutline(L, INK[1], { sides: 'shadow', lightX: Math.sign(api.key[0]), lightY: Math.sign(api.key[1]) });
}

/** @param {any} r @param {number} t @param {any} api */
export function frame(r, t, api) {
  const a = (4 * Math.PI / 180) * Math.sin(2 * Math.PI * api.cycle(t)), c = Math.cos(a), s = Math.sin(a), b = r.batch;
  b.style(S_BOARD);
  // board space: u across from the hook's column (chains at u = 3 and BW - 4), v down from the hook
  const R = Math.ceil(Math.hypot(BW, DROP + BH)) + 1;
  for (let y = HOOK[1]; y <= HOOK[1] + R; y++) for (let x = HOOK[0] - R; x <= HOOK[0] + R; x++) {
    // inverse rotation about the hook
    const dx = x + 0.5 - HOOK[0], dy = y + 0.5 - HOOK[1], bx = c * dx + s * dy, by = -s * dx + c * dy;
    const u = Math.floor(bx + BW / 2), v = Math.floor(by - DROP);
    let col = boardAt(u, v);
    if (col < 0 && by >= 0 && by < DROP && (u === 3 || u === BW - 4)) col = (Math.floor(by) % 2) ? IRON[3] : IRON[1];   // the chains
    if (col >= 0) b.pixel(x, y, col);
  }
}
