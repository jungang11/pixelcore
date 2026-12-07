// unitycmp.mjs <unity captures dir> <engine cap dir> <node recompose dir> — Unity frames vs engine frames (and vs the Node recompose)
// Unity readback is bottom-up? Detected: the frame is flipped when row 0 matches the engine's last row better.
import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL, fileURLToPath } from 'node:url';
const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const IMG = await import(pathToFileURL(path.join(SKILL, 'scripts/lib/image.mjs')).href);
const [udir, cap, rc] = process.argv.slice(2);
const FR = [0, 37, 60, 90, 121, 150, 179];
const down = (im, k) => { if (k === 1) return im; const o = IMG.createImage(im.width / k, im.height / k, [0, 0, 0, 255]); for (let y = 0; y < o.height; y++) for (let x = 0; x < o.width; x++) { const s = ((y * k + (k >> 1)) * im.width + x * k + (k >> 1)) * 4, d = (y * o.width + x) * 4; for (let c = 0; c < 4; c++) o.data[d + c] = im.data[s + c]; } return o; };
const blockUniform = (im, k) => { if (k === 1) return 100; let ok = 0, n = 0; for (let y = 0; y < im.height; y += k) for (let x = 0; x < im.width; x += k) { n++; const s = (y * im.width + x) * 4; let same = true; for (let dy = 0; dy < k && same; dy++) for (let dx = 0; dx < k; dx++) { const q = ((y + dy) * im.width + x + dx) * 4; if (im.data[q] !== im.data[s] || im.data[q + 1] !== im.data[s + 1] || im.data[q + 2] !== im.data[s + 2]) { same = false; break; } } if (same) ok++; } return 100 * ok / n; };
const flipY = (im) => { const o = IMG.createImage(im.width, im.height, [0, 0, 0, 255]); for (let y = 0; y < im.height; y++) o.data.set(im.data.subarray((im.height - 1 - y) * im.width * 4, (im.height - y) * im.width * 4), y * im.width * 4); return o; };
function cmp(a, b) { let n = 0, n8 = 0, s = 0, mx = 0; const N = a.width * a.height; for (let i = 0; i < N * 4; i += 4) { const d = Math.max(Math.abs(a.data[i] - b.data[i]), Math.abs(a.data[i + 1] - b.data[i + 1]), Math.abs(a.data[i + 2] - b.data[i + 2])); if (d) n++; if (d > 8) n8++; s += d; if (d > mx) mx = d; } return { pct: 100 * n / N, pct8: 100 * n8 / N, mean: s / N, max: mx }; }
const out = {};
for (const [v, k] of [['native', 1], ['hd', 3], ['hdgamma', 3]]) {
  const rows = [];
  for (const f of FR) {
    const p = path.join(udir, `${v}_${String(f).padStart(3, '0')}.png`); if (!fs.existsSync(p)) continue;
    const raw = IMG.loadImage(p), eng = IMG.loadImage(path.join(cap, 'full', `final_${String(f).padStart(3, '0')}.png`));
    let u = down(raw, k); const c0 = cmp(u, eng), c1 = cmp(flipY(u), eng); const flipped = c1.mean < c0.mean; if (flipped) u = flipY(u);
    const r = { f, flipped, blocks: +blockUniform(raw, k).toFixed(2), vsEngine: flipped ? c1 : c0 };
    const rcp = path.join(rc, `rc_${String(f).padStart(3, '0')}.png`); if (fs.existsSync(rcp)) r.vsNode = cmp(u, IMG.loadImage(rcp));
    IMG.saveImage(path.join(udir, `n_${v}_${String(f).padStart(3, '0')}.png`), u);
    rows.push(r);
  }
  const avg = (sel) => +(rows.reduce((s, r) => s + sel(r), 0) / rows.length).toFixed(3);
  out[v] = { frames: rows.length, blocksUniformPct: avg((r) => r.blocks), vsEngine: { pct: avg((r) => r.vsEngine.pct), pct8: avg((r) => r.vsEngine.pct8), mean: avg((r) => r.vsEngine.mean), max: Math.max(...rows.map((r) => r.vsEngine.max)) },
    vsNode: (() => { const q = rows.filter((r) => r.vsNode); return q.length ? { frames: q.map((r) => r.f), pct: +(q.reduce((s, r) => s + r.vsNode.pct, 0) / q.length).toFixed(4), pct8: +(q.reduce((s, r) => s + r.vsNode.pct8, 0) / q.length).toFixed(4), max: Math.max(...q.map((r) => r.vsNode.max)) } : null; })(), flipped: rows.map((r) => r.flipped) };
}
console.log(JSON.stringify(out, null, 1));
fs.writeFileSync(path.join(udir, 'compare.json'), JSON.stringify(out, null, 1));
