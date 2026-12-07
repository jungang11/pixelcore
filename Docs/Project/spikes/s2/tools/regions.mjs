// regions.mjs <png> [n] — largest 4-connected single-colour regions
import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const IMG = await import(pathToFileURL(path.join(SKILL, 'scripts/lib/image.mjs')).href);
const im = IMG.loadImage(process.argv[2]), a = im.data, W = im.width, H = im.height, N = +(process.argv[3] || 6);
const lab = new Int32Array(W * H).fill(-1), regs = [];
for (let s = 0; s < W * H; s++) { if (lab[s] >= 0) continue; const c = a[s * 4] << 16 | a[s * 4 + 1] << 8 | a[s * 4 + 2]; const st = [s]; lab[s] = s; let n = 0, x0 = W, y0 = H, x1 = 0, y1 = 0;
  while (st.length) { const p = st.pop(); n++; const x = p % W, y = (p / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    for (const q of [p - 1, p + 1, p - W, p + W]) { if (q < 0 || q >= W * H || lab[q] >= 0 || Math.abs((q % W) - x) > 1) continue; if ((a[q * 4] << 16 | a[q * 4 + 1] << 8 | a[q * 4 + 2]) === c) { lab[q] = s; st.push(q); } } }
  regs.push({ pct: +(100 * n / W / H).toFixed(2), c: c.toString(16).padStart(6, '0'), box: [x0, y0, x1, y1] }); }
regs.sort((p, q) => q.pct - p.pct); for (const r of regs.slice(0, N)) console.log(JSON.stringify(r));
