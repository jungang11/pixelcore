// A turned frame (key `spin`, in turns, + = forward): a roll, a flip, a fall. Turning px art by plain sampling breaks its
// lines, so the frame is first enlarged 8 × with Scale2x (which follows edges and invents no colour), then sampled back
// at the angle: every colour stays one of the frame's own. The turned figure is set down on the ground row again.

/** Scale2x of a packed RGBA image (0 = empty) */
function scale2x(a, w, h) {
  const out = new Uint32Array(w * h * 4), W = w * 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const p = a[y * w + x], up = y ? a[(y - 1) * w + x] : 0, dn = y < h - 1 ? a[(y + 1) * w + x] : 0, l = x ? a[y * w + x - 1] : 0, r = x < w - 1 ? a[y * w + x + 1] : 0;
    const o = y * 2 * W + x * 2, split = up !== dn && l !== r;
    out[o] = split && l === up ? l : p; out[o + 1] = split && up === r ? r : p;
    out[o + W] = split && l === dn ? l : p; out[o + W + 1] = split && dn === r ? r : p;
  }
  return out;
}

/**
 * Turn a rendered cell in place about the middle of what it shows.
 * @param {{ data: Uint8Array, border: number, lowest: number, overflow: number, opaque: number }} cell
 * @param {number} w @param {number} h @param {number} turns + = forward for a figure facing `facing`
 * @param {number} facing 1 right, -1 left @param {number} ground the row the lowest px stands on
 */
export function spinCell(cell, w, h, turns, facing, ground) {
  const frac = turns - Math.floor(turns);
  if (frac < 1e-6) return;
  const src = new Uint32Array(w * h), d = cell.data;
  let x0 = w, x1 = -1, y0 = h, y1 = -1;
  for (let i = 0; i < w * h; i++) if (d[i * 4 + 3]) {
    src[i] = ((d[i * 4] << 24) | (d[i * 4 + 1] << 16) | (d[i * 4 + 2] << 8) | d[i * 4 + 3]) >>> 0;
    const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return;
  // only the figure itself turns: bits that do not touch it are dropped
  const seen = new Uint8Array(w * h); let best = [];
  for (let i = 0; i < w * h; i++) {
    if (!src[i] || seen[i]) continue;
    const comp = [i]; seen[i] = 1;
    for (let c = 0; c < comp.length; c++) for (const o of [-1, 1, -w, w, -w - 1, -w + 1, w - 1, w + 1]) { const j = comp[c] + o; if (j >= 0 && j < w * h && src[j] && !seen[j] && Math.abs((j % w) - (comp[c] % w)) <= 1) { seen[j] = 1; comp.push(j); } }
    if (comp.length > best.length) best = comp;
  }
  const keep = new Set(best);
  x0 = w; x1 = -1; y0 = h; y1 = -1;
  for (let i = 0; i < w * h; i++) { if (!keep.has(i)) { src[i] = 0; continue; } const x = i % w, y = (i / w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  let big = src, bw = w, bh = h;
  for (let k = 0; k < 3; k++) { big = scale2x(big, bw, bh); bw *= 2; bh *= 2; }
  const cx = (x0 + x1 + 1) / 2, cy = (y0 + y1 + 1) / 2, an = 2 * Math.PI * frac * facing, c = Math.cos(an), s = Math.sin(an);
  const out = new Uint32Array(w * h);
  let low = -1;
  // read back from a larger field than the cell, so what leaves it is counted, not lost
  const M = Math.max(w, h), hit = [];
  for (let y = -M; y < h + M; y++) for (let x = -M; x < w + M; x++) {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy, sx = Math.floor((cx + dx * c + dy * s) * 8), sy = Math.floor((cy - dx * s + dy * c) * 8);
    if (sx < 0 || sy < 0 || sx >= bw || sy >= bh) continue;
    const v = big[sy * bw + sx];
    if (v) { hit.push([x, y, v]); if (y > low) low = y; }
  }
  const down = ground - low;
  let overflow = 0, border = 0;
  for (const [x, yy, v] of hit) {
    const y = yy + down;
    if (x < 0 || y < 0 || x >= w || y >= h) { overflow++; continue; }
    out[y * w + x] = v;
    if (x === 0 || y === 0 || x === w - 1 || y === h - 1) border++;
  }
  for (let i = 0; i < w * h; i++) { const v = out[i]; d[i * 4] = v >>> 24; d[i * 4 + 1] = (v >>> 16) & 255; d[i * 4 + 2] = (v >>> 8) & 255; d[i * 4 + 3] = v & 255; }
  cell.overflow = overflow; cell.border = border; cell.lowest = ground; cell.opaque = hit.length - overflow;
}
