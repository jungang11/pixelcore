// flatmap.mjs <final.png> <out.png> [albedo.png] — red: 9x9 L range < .04 (non-dark), blue: dark (L < .135); prints shares by row band
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const IMG = await import(pathToFileURL(path.join(SKILL, 'scripts/lib/image.mjs')).href);
const [inp, out] = process.argv.slice(2), a = IMG.loadImage(inp), W = a.width, H = a.height;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const L = new Float32Array(W * H);
for (let p = 0; p < W * H; p++) { const r = lin(a.data[p * 4]), g = lin(a.data[p * 4 + 1]), b = lin(a.data[p * 4 + 2]); L[p] = Math.cbrt(0.2104542553 * 0 + 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b) * 0 + Math.cbrt(0.2126 * r + 0.7152 * g + 0.0722 * b); }
const o = IMG.createImage(W, H, [0, 0, 0, 255]); let flat = 0, dark = 0; const rows = new Array(6).fill(0).map(() => [0, 0, 0]);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const p = y * W + x; let lo = 9, hi = -9;
  for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const X = Math.min(W - 1, Math.max(0, x + dx)), Y = Math.min(H - 1, Math.max(0, y + dy)); const v = L[Y * W + X]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const i = p * 4, rb = rows[Math.floor(y * 6 / H)]; rb[2]++;
  const g = Math.round(a.data[i] * 0.3 + a.data[i + 1] * 0.5 + a.data[i + 2] * 0.2) >> 1;
  o.data[i] = o.data[i + 1] = o.data[i + 2] = g;
  if (L[p] < 0.135 * 1.0) { dark++; rb[1]++; o.data[i + 2] = 200; }
  else if (hi - lo < 0.04) { flat++; rb[0]++; o.data[i] = 230; }
}
IMG.saveImage(out, o);
console.log(`flat ${(100 * flat / (W * H)).toFixed(1)} %  dark ${(100 * dark / (W * H)).toFixed(1)} %  rows(flat%/dark%): ${rows.map((r) => (100 * r[0] / r[2]).toFixed(0) + '/' + (100 * r[1] / r[2]).toFixed(0)).join('  ')}`);
