// A normal map for a drawn sheet, so that the lights of a 2D engine model the figure instead of only tinting it. Made from the
// finished pixels alone: the outline is blown up like a cushion, every region of one hue has a small bulge of its own (a cape
// stands off the tunic, a belt off both), and what the artist drew lighter stands a little higher. Deterministic, no engine.
// Encoding: RGB = (n + 1) / 2, x right, y UP, alpha as the sheet; empty px point at the viewer.
import { toOklab } from './color.mjs';

const CAP = { body: 9, part: 4 }, HIGH = { body: 7, part: 2.2, tone: 1.6 }, FLAT = 1.35;

/** distance in px (chamfer) from every px of a mask to its outside, at most `cap` */
function inside(mask, w, h, cap) {
  const W = w + 2, D = new Float32Array(W * (h + 2));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) D[(y + 1) * W + x + 1] = 1e3;
  const pass = (y0, y1, dy, x0, x1, dx) => { for (let y = y0; y !== y1; y += dy) for (let x = x0; x !== x1; x += dx) { const i = y * W + x; if (D[i]) D[i] = Math.min(D[i], D[i - dy * W] + 1, D[i - dx] + 1, D[i - dy * W - dx] + 1.41, D[i - dy * W + dx] + 1.41); } };
  pass(1, h + 1, 1, 1, w + 1, 1); pass(h, 0, -1, w, 0, -1);
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) out[y * w + x] = Math.min(cap, D[(y + 1) * W + x + 1]);
  return out;
}
const dome = (d, cap) => Math.sqrt(Math.max(0, 1 - (1 - d / cap) ** 2));

/** @param {Uint8Array} data RGBA of one cell @returns {Uint8Array} RGBA normal map of the cell */
export function normalsOf(data, w, h) {
  const n = w * h, mask = new Uint8Array(n), H = new Float32Array(n), region = new Int16Array(n).fill(-1), seen = new Map(), out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    out.set([128, 128, 255, 0], i * 4);
    if (!data[i * 4 + 3]) continue;
    mask[i] = 1; const c = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2]; let r = seen.get(c);
    if (!r) { const [L, a, b] = toOklab(c), C = Math.hypot(a, b); r = { L, g: C < 0.03 ? 0 : 1 + Math.floor((((Math.atan2(b, a) / Math.PI + 2) % 2) / 2) * 9) }; seen.set(c, r); }
    region[i] = r.g; H[i] = r.L * HIGH.tone;
  }
  const body = inside(mask, w, h, CAP.body); for (let i = 0; i < n; i++) if (mask[i]) H[i] += dome(body[i], CAP.body) * HIGH.body;
  for (const g of new Set([...seen.values()].map((r) => r.g))) {
    const m = new Uint8Array(n); let count = 0; for (let i = 0; i < n; i++) if (region[i] === g) { m[i] = 1; count++; }
    if (count < 12) continue;
    const d = inside(m, w, h, CAP.part); for (let i = 0; i < n; i++) if (m[i]) H[i] += dome(d[i], CAP.part) * HIGH.part;
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : H[y * w + x]);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!mask[i]) continue;
    const nx = -(at(x + 1, y) - at(x - 1, y)) / 2, ny = (at(x, y + 1) - at(x, y - 1)) / 2, l = Math.hypot(nx, ny, FLAT), e = (v) => Math.round((v / l + 1) * 127.5);
    out.set([e(nx), e(ny), e(FLAT), 255], i * 4);
  }
  return out;
}

/** the map of a whole sheet, cell by cell (cells never see each other) */
export function normalSheet(model, sheet) {
  const [w, h] = model.cell, data = new Uint8Array(sheet.width * sheet.height * 4), cell = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) data.set([128, 128, 255, 0], i);
  model.rows.forEach((r, ri) => { for (let f = 0; f < r.anim.frames; f++) {
    const [ox, oy] = sheet.layout.rect(ri, f);
    for (let y = 0; y < h; y++) cell.set(sheet.data.subarray(((oy + y) * sheet.width + ox) * 4, ((oy + y) * sheet.width + ox + w) * 4), y * w * 4);
    const nm = normalsOf(cell, w, h);
    for (let y = 0; y < h; y++) data.set(nm.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * sheet.width + ox) * 4);
  } });
  return data;
}
