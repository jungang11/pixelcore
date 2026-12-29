// `pxa trace <id>`: from a picture that only LOOKS like pixel art (an image model's pose sheet, a scan) to real pixels.
// The figures are cut from a plain ground, their colours are found once for the whole asset, every figure is put on a true
// grid of the size the game needs, and the result is written as TEXT frames (assets/<id>/frames/<animation>.txt) that a
// person or an agent corrects by hand. The picture itself is never part of the asset.
//
// assets/<id>/trace.json:
// { "height": 72, "colours": 24, "ground": "#00b140",
//   "ramps": { "skin": 3, … }                              optional: how many steps each hue group may keep
//   "sheets": [ { "file": "<picture>", "standing": 232, "poses": [ { "name": "run", "from": 0, "count": 8, "fps": 14, "loop": true } ],
//                 "anchor": "tunic", "order": "rows" } ] }
import fs from 'node:fs';
import path from 'node:path';
import { toOklab } from './color.mjs';
import { listAssets } from './spec.mjs';
import { PxaError, EXIT, hex6 } from './util.mjs';

const lab = (r, g, b) => toOklab((r << 16) | (g << 8) | b);
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** the picture as OKLab, and which px are figure (not the ground colour, holes between the legs included) */
export function cutOut(img, ground, tolerance = 0.075) {
  const { width: W, height: H, data } = img, L = new Float32Array(W * H * 3), mask = new Uint8Array(W * H);
  const g = ground ?? cornerColour(img), G = lab(...g), green = g[1] > g[0] + 50 && g[1] > g[2] + 50;
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2], p = lab(r, green ? Math.min(gg, Math.max(r, b)) : gg, b);     // green light of the ground is taken out of the edges
    L[i * 3] = p[0]; L[i * 3 + 1] = p[1]; L[i * 3 + 2] = p[2];
    if (data[i * 4 + 3] < 128) continue;
    // on a green ground everything greener than any cloth is ground too (soft edges, shadows on it)
    mask[i] = d2(green ? lab(r, gg, b) : p, G) > tolerance ** 2 && !(green && gg > r * 1.25 && gg > b * 1.25 && gg > 60) ? 1 : 0;
  }
  return { W, H, L, mask };
}
function cornerColour({ width: W, height: H, data }) {
  const at = (x, y) => [0, 1, 2].map((k) => data[(y * W + x) * 4 + k]), c = [at(3, 3), at(W - 4, 3), at(3, H - 4), at(W - 4, H - 4)];
  return [0, 1, 2].map((k) => c.map((v) => v[k]).sort((a, b) => a - b)[1]);
}

/** the separate figures of a sheet, in reading order (rows from the top, then left to right); dust is dropped, near pieces are joined */
export function figures(cut, o = {}) {
  const { W, H, mask } = cut, id = new Int32Array(W * H), found = [], stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || id[s]) continue;
    const n = found.length + 1, b = { n, x0: W, y0: H, x1: 0, y1: 0, area: 0 };
    stack.push(s); id[s] = n;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      b.area++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx, v = y + dy, j = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && mask[j] && !id[j]) { id[j] = n; stack.push(j); } }
    }
    found.push(b);
  }
  const big = Math.max(0, ...found.map((b) => b.area)), main = found.filter((b) => b.area >= big * (o.least ?? 0.25)).map((b) => ({ ...b, ids: [b.n] }));
  // a sword or a tail of cloth that is cut off belongs to the nearest figure
  for (const b of found) {
    if (b.area >= big * (o.least ?? 0.25) || b.area < big * 0.002) continue;
    const near = main.map((m) => [Math.max(0, m.x0 - b.x1, b.x0 - m.x1) + Math.max(0, m.y0 - b.y1, b.y0 - m.y1), m]).sort((p, q) => p[0] - q[0])[0];
    if (!near || near[0] > (o.join ?? 14)) continue;
    const m = near[1]; m.ids.push(b.n); m.x0 = Math.min(m.x0, b.x0); m.x1 = Math.max(m.x1, b.x1); m.y0 = Math.min(m.y0, b.y0); m.y1 = Math.max(m.y1, b.y1);
  }
  // rows: figures whose heights overlap by half stand on one line
  const rows = [];
  for (const m of main.sort((a, b) => a.y1 - b.y1)) {
    const r = rows.find((q) => Math.min(q.y1, m.y1) - Math.max(q.y0, m.y0) > 0.4 * Math.min(q.y1 - q.y0, m.y1 - m.y0));
    if (r) { r.list.push(m); r.y0 = Math.min(r.y0, m.y0); r.y1 = Math.max(r.y1, m.y1); } else rows.push({ y0: m.y0, y1: m.y1, list: [m] });
  }
  rows.sort((a, b) => a.y0 - b.y0);
  return { id, list: rows.flatMap((r) => r.list.sort((a, b) => a.x0 - b.x0).map((m) => ({ ...m, floor: r.y1 }))) };
}

/** the colours of all figures: k-means in OKLab from a fixed start (no chance), then near twins joined */
export function palette(samples, k, o = {}) {
  const P = samples, seeds = [P[0]];
  while (seeds.length < Math.min(k, P.length)) { let best = -1, at = 0; for (let i = 0; i < P.length; i++) { let m = Infinity; for (const s of seeds) { const d = d2(P[i], s); if (d < m) m = d; } if (m > best) { best = m; at = i; } } seeds.push(P[at]); }
  let C = seeds.map((s) => [...s]), n = [];
  for (let it = 0; it < 24; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (const p of P) { let b = 0, m = Infinity; for (let c = 0; c < C.length; c++) { const d = d2(p, C[c]); if (d < m) { m = d; b = c; } } const s = S[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    n = S.map((s) => s[3]);
    C = C.map((c, i) => (S[i][3] ? [S[i][0] / S[i][3], S[i][1] / S[i][3], S[i][2] / S[i][3]] : c));
  }
  let list = C.map((c, i) => ({ c, n: n[i] })).filter((x) => x.n > P.length * (o.least ?? 0.0015));
  for (let again = true; again;) {
    again = false;
    outer: for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (d2(list[i].c, list[j].c) < (o.twin ?? 0.028) ** 2) {
      const a = list[i], b = list[j], t = a.n + b.n; a.c = a.c.map((v, q) => (v * a.n + b.c[q] * b.n) / t); a.n = t; list.splice(j, 1); again = true; break outer;
    }
  }
  return list;
}
export function labToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
}

/**
 * One figure on the true grid: each cell takes the colour that fills most of it. Dark px weigh more, so that a thin line, an
 * eye or a gap between fingers does not vanish.
 * @returns {{ w: number, h: number, px: Int16Array }} palette index or -1
 */
export function toGrid(cut, ids, id, box, scale, colours, o = {}) {
  const { W, H, L } = cut, own = new Set(ids), x0 = box.x0 + (o.phase?.[0] ?? 0), y0 = box.floor + 1 - Math.ceil((box.floor + 1 - box.y0) / scale) * scale + (o.phase?.[1] ?? 0);
  const w = Math.ceil((box.x1 + 1 - x0) / scale), h = Math.round((box.floor + 1 - y0) / scale) + (box.y1 > box.floor ? Math.ceil((box.y1 - box.floor) / scale) : 0), px = new Int16Array(w * h).fill(-1);
  const vote = new Float32Array(colours.length), ink = o.ink ?? 1.7;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const xa = Math.round(x0 + i * scale), xb = Math.max(xa + 1, Math.round(x0 + (i + 1) * scale)), ya = Math.round(y0 + j * scale), yb = Math.max(ya + 1, Math.round(y0 + (j + 1) * scale));
    vote.fill(0); let filled = 0, all = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      all++; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const q = y * W + x; if (!own.has(id[q])) continue;
      filled++; const p = [L[q * 3], L[q * 3 + 1], L[q * 3 + 2]]; let b = 0, m = Infinity;
      for (let c = 0; c < colours.length; c++) { const d = d2(p, colours[c]); if (d < m) { m = d; b = c; } }
      vote[b] += colours[b][0] < 0.33 ? ink : 1;
    }
    if (filled < all * (o.cover ?? 0.5)) continue;
    let b = 0; for (let c = 1; c < colours.length; c++) if (vote[c] > vote[b]) b = c;
    px[j * w + i] = b;
  }
  return tidyGrid({ w, h, px });
}

/** px that have no equal neighbour join the commonest colour round them; single px in the air go, single holes close */
export function tidyGrid(g, rounds = 2) {
  const { w, h } = g; let px = g.px;
  for (let r = 0; r < rounds; r++) {
    const n = Int16Array.from(px);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = px[i], m = new Map(); let same = false, round = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= w || v >= h) continue; const q = px[v * w + u]; if (q === c) same = true; if (q >= 0) { round++; m.set(q, (m.get(q) ?? 0) + 1); } }
      const most = () => [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      if (c < 0) { if (round >= 7) n[i] = most(); } else if (round <= 1) n[i] = -1; else if (!same) n[i] = most();
    }
    px = n;
  }
  return { w, h, px };
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** patches of one colour smaller than `least` px join the colour they touch most; `keep(i)` protects a px (an eye) */
export function mergeSmall(g, least, keep = () => false) {
  const { w, h } = g, px = Int16Array.from(g.px), seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || px[s] < 0) continue;
    const c = px[s], list = [s], round = new Map(); seen[s] = 1; let safe = keep(s);
    for (let k = 0; k < list.length; k++) { const x = list[k] % w, y = (list[k] / w) | 0; for (const [dx, dy] of N4) { const u = x + dx, v = y + dy, j = v * w + u; if (u < 0 || v < 0 || u >= w || v >= h) continue; if (px[j] === c) { if (!seen[j]) { seen[j] = 1; list.push(j); safe ||= keep(j); } } else if (px[j] >= 0) round.set(px[j], (round.get(px[j]) ?? 0) + 1); } }
    if (list.length >= least || safe || !round.size) continue;
    const to = [...round].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; for (const i of list) px[i] = to;
  }
  return { w, h, px };
}

/**
 * One line round the figure in the dark of its own material: a rim px takes a darker step of the ramp it borders; what is left of the
 * picture's black line takes the material inside it. Thin things (a blade, a strand) keep their light.
 * @param {{ ramp: string, L: number }[]} info per colour
 */
export function edges(g, info, o = {}) {
  const { w, h } = g, px = Int16Array.from(g.px), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : g.px[y * w + x]), byRamp = {}, drop = o.drop ?? 0.16;
  info.forEach((c, i) => (byRamp[c.ramp] ??= []).push(i)); for (const r of Object.values(byRamp)) r.sort((a, b) => info[a].L - info[b].L);
  const nearest = (ramp, L) => byRamp[ramp].reduce((b, i) => (Math.abs(info[i].L - L) < Math.abs(info[b].L - L) ? i : b));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y); if (c < 0) continue;
    const open = N4.filter(([dx, dy]) => at(x + dx, y + dy) < 0); if (!open.length) continue;
    // how thick is the figure here, away from the open side?
    const deep = Math.max(...open.map(([dx, dy]) => { let n = 0; while (n < 5 && at(x - dx * n, y - dy * n) >= 0) n++; return n; })); if (deep < 4) continue;
    const inner = new Map(); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = at(x + dx, y + dy); if (q >= 0 && info[q].L > 0.24) inner.set(q, (inner.get(q) ?? 0) + (Math.abs(dx) + Math.abs(dy) < 3 ? 2 : 1)); }
    const most = inner.size ? [...inner].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : c, base = info[c].L > 0.24 ? c : most;
    const to = nearest(info[base].ramp, Math.max(0.17, info[base].L - drop)); px[y * w + x] = info[to].L < info[c].L || info[c].L <= 0.24 ? to : c;
  }
  return { w, h, px };
}

/** the eye of a face of a few px: the darkest place of the picture inside the topmost skin, one or two px, always kept */
export function findEye(cut, ids, id, box, scale, g, skin, dark) {
  if (!skin.size) return []; const { w, h } = g, own = new Set(ids), y0 = box.floor + 1 - h * scale;
  let top = -1; for (let i = 0; i < w * h && top < 0; i++) if (skin.has(g.px[i])) top = (i / w) | 0; if (top < 0 || top > h * 0.45) return [];
  const face = []; for (let y = top; y < Math.min(h, top + 9); y++) for (let x = 0; x < w; x++) if (skin.has(g.px[y * w + x])) face.push([x, y]); if (face.length < 8) return [];
  const xs = face.map((p) => p[0]), xa = Math.min(...xs), xb = Math.max(...xs); let best = null;
  for (let y = top; y < top + 6; y++) for (let x = xa; x <= xb; x++) {
    const near = N4.filter(([dx, dy]) => skin.has(g.px[(y + dy) * w + x + dx])).length; if (near < 2 || !skin.has(g.px[(y + 1) * w + x])) continue;
    let n = 0, all = 0; for (let v = Math.round(y0 + y * scale); v < Math.round(y0 + (y + 1) * scale); v++) for (let u = Math.round(box.x0 + x * scale); u < Math.round(box.x0 + (x + 1) * scale); u++) { const q = v * cut.W + u; if (u < 0 || v < 0 || u >= cut.W || v >= cut.H || !own.has(id[q])) continue; all++; if (cut.L[q * 3] < 0.36) n++; }
    const share = all ? n / all : 0; if (share > 0.14 && (!best || share > best[2])) best = [x, y, share];
  }
  if (!best) return []; const [x, y] = best; g.px[y * w + x] = dark; return [y * w + x];
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+*=%&@$?!';
/** colours sorted into ramps by hue, dark to light; names say what they look like */
export function toRamps(list) {
  const items = list.map(({ c, n }, i) => { const C = Math.hypot(c[1], c[2]), h = (Math.atan2(c[2], c[1]) * 180 / Math.PI + 360) % 360; return { i, c, n, C, h, group: C < 0.022 ? 'grey' : HUES.find(([, a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b))[0] }; });
  const ramps = {}, keys = {}, char = new Array(list.length); let next = 0;
  for (const name of [...new Set(items.map((x) => x.group))].sort()) {
    const g = items.filter((x) => x.group === name).sort((a, b) => a.c[0] - b.c[0]);
    const hex = g.map((x) => hex6((([r, gg, b]) => (r << 16) | (gg << 8) | b)(labToRgb(x.c))));
    ramps[name] = { keys: hex.length > 1 ? hex : [hex[0], hex[0]], steps: Math.max(2, hex.length) };
    g.forEach((x, k) => { const ch = LETTERS[next++]; keys[ch] = `${name}:${k}`; char[x.i] = ch; });
  }
  return { ramps, keys, char };
}
const HUES = [['red', 350, 38], ['brown', 38, 78], ['yellow', 78, 115], ['green', 115, 170], ['teal', 170, 220], ['blue', 220, 290], ['violet', 290, 350]];

/** frames as text: "@ <n> at <x> <y>" (top left, px from the pivot, y down), then the rows */
export function framesToText(head, frames) {
  return `# ${head}\n` + frames.map((f, i) => `@ ${i} at ${f.at[0]} ${f.at[1]}\n${f.rows.join('\n')}\n`).join('\n');
}
export function textToFrames(text, where = 'frames') {
  const out = []; let f = null;
  String(text).replace(/\r\n?/g, '\n').split('\n').forEach((l, i) => {
    if (l.startsWith('@')) { const m = /^@\s*(\d+)\s+at\s+(-?\d+)\s+(-?\d+)\s*$/.exec(l); if (!m || +m[1] !== out.length) throw new PxaError(`${where}:${i + 1}: expected "@ ${out.length} at <x> <y>"`, EXIT.USAGE); out.push(f = { at: [+m[2], +m[3]], rows: [] }); }
    else if (l.trim() === '' || (l.startsWith('#') && !f)) { /* between frames */ }
    else if (!f) throw new PxaError(`${where}:${i + 1}: rows before the first "@"`, EXIT.USAGE);
    else f.rows.push(l.trimEnd());
  });
  return out;
}
const trimmed = (g, char) => {
  const rows = []; let x0 = g.w, x1 = -1, y0 = g.h, y1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y * g.w + x] >= 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = y0; y <= y1; y++) { let r = ''; for (let x = x0; x <= x1; x++) { const c = g.px[y * g.w + x]; r += c < 0 ? '.' : char[c]; } rows.push(r); }
  return { rows, x0, y0, x1, y1 };
};

/**
 * @param {any} png codec @param {string} dir asset folder @param {any} conf trace.json @param {(p: string) => string} file finds a picture
 * @param {{ ramps: any, keys: Record<string, string> } | null} fixed colours of an earlier trace: new sheets are put into them, so that letters keep their meaning
 * @returns the style ramps, the keys and the frames of every animation
 */
export function trace(png, dir, conf, file = (p) => path.resolve(dir, p), fixed = null) {
  const parse = (s) => (s ? [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16)) : null), sheets = conf.sheets.map((s) => {
    let img; try { img = png.decodePNG(fs.readFileSync(file(s.file))); } catch (e) { throw new PxaError(`trace.json: ${s.file}: ${e.message}`, EXIT.USAGE); }
    const cut = cutOut(img, parse(s.ground ?? conf.ground), s.tolerance ?? conf.tolerance), f = figures(cut, s);
    return { s, cut, f };
  });
  // the colours: an even sample of every figure of every sheet, so that a small sheet counts as much as a big one
  const samples = [];
  for (const { cut, f } of sheets) { const all = []; for (let i = 0; i < cut.mask.length; i++) if (cut.mask[i] && f.id[i]) all.push(i); const step = Math.max(1, Math.floor(all.length / (24000 / sheets.length))); for (let k = 0; k < all.length; k += step) { const q = all[k] * 3; samples.push([cut.L[q], cut.L[q + 1], cut.L[q + 2]]); } }
  let named, colours;
  if (fixed) {
    const char = Object.keys(fixed.keys);
    colours = char.map((c) => { const [r, k] = fixed.keys[c].split(':'); return toOklab(parseInt(fixed.ramps[r].keys[+k].slice(1), 16)); });
    named = { ramps: fixed.ramps, keys: fixed.keys, char };
  } else { const list = palette(samples, conf.colours ?? 24, conf); colours = list.map((x) => x.c); named = toRamps(list); }
  const anims = [], notes = [], info = colours.map((c, i) => ({ ramp: named.keys[named.char[i]].split(':')[0], L: c[0] })), darkest = info.reduce((b, c, i) => (c.L < info[b].L ? i : b), 0);
  const skin = new Set(conf.skin ? colours.flatMap((c, i) => (Math.sqrt(d2(c, lab(...parse(conf.skin)))) < 0.11 ? [i] : [])) : []);
  for (const { s, cut, f } of sheets) {
    const scale = s.standing / conf.height;
    notes.push(`${s.file}: ${f.list.length} figures, 1 px = ${scale.toFixed(2)} px of the picture`);
    for (const p of s.poses) {
      // floor: 'row' (the line the figures of a row stand on), 'own' (each on its lowest px: jumps, the game lifts them), or a number
      // (px of the middle of the body over the feet line: a somersault turns about its middle)
      const list = f.list.slice(p.from ?? 0, (p.from ?? 0) + p.count).map((b) => (p.floor === undefined || p.floor === 'row' ? b : { ...b, floor: b.y1 }));
      if (list.length < p.count) throw new PxaError(`trace.json: "${p.name}" wants ${p.count} figures from ${p.from ?? 0}, ${s.file} has ${f.list.length}`, EXIT.USAGE);
      const grids = list.map((b) => {
        let g = toGrid(cut, b.ids, f.id, b, scale, colours, { ...conf, ...s });
        const eye = new Set(findEye(cut, b.ids, f.id, b, scale, g, skin, darkest));
        g = mergeSmall(g, conf.least ?? 3, (i) => eye.has(i));
        if (conf.edges !== false) g = edges(g, info, { drop: conf.edge });
        return { b, g };
      });
      const mark = p.anchor ?? s.anchor ?? conf.anchor, set = new Set(list.length && mark ? Object.keys(named.keys).filter((c) => named.keys[c].startsWith(mark + ':')).map((c) => named.char.indexOf(c)) : []);
      anims.push({ ...p, frames: grids.map(({ b, g }, i) => {
        const t = trimmed(g, named.char);
        // across: the middle of the anchor's colour (a tunic) stands on the pivot; without one, the middle of the figure
        let sum = 0, n = 0; if (set.size) for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (set.has(g.px[y * g.w + x])) { sum += x; n++; }
        const mid = n ? sum / n : (t.x0 + t.x1) / 2, up = Math.round((b.floor + 1 - b.y0) / scale), shift = p.shift?.[i] ?? [0, 0];
        const lift = typeof p.floor === 'number' ? Math.round(p.floor - (t.y1 - t.y0 + 1) / 2) : 0;
        return { at: [t.x0 - Math.round(mid) + shift[0], -g.h + t.y0 + shift[1] - lift], rows: t.rows, up };
      }) });
    }
  }
  return { ...named, colours, anims, notes };
}

/**
 * `pxa trace <id>`: assets/<id>/trace.json -> styles/<style>.json (once), assets/<id>/frames/<name>.txt and asset.json.
 * Frames that exist are kept (they may hold corrections by hand) unless they are named in `only` or `force` is set.
 */
export async function traceAsset(ws, id, png, o = {}) {
  const dir = path.join(ws.dir, 'assets', id), at = (f) => path.join(dir, f), json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw new PxaError(`${path.basename(f)}: ${e.message}`, EXIT.USAGE); } };
  const conf = json(at('trace.json')); if (!conf) throw new PxaError(`assets/${id}/trace.json not found`, EXIT.USAGE, { hint: 'it names the pictures, the height in the game and which figure is which animation: references/drawing.md, "From a picture"' });
  const styleId = conf.style ?? id, styleFile = path.join(ws.dir, 'styles', `${styleId}.json`), spec = json(at('asset.json'));
  const style = !o.palette && spec?.keys ? json(styleFile) : null;
  const fixed = style ? { ramps: style.ramps, keys: spec.keys } : null;
  if (!fixed && !o.palette && fs.existsSync(styleFile)) {
    throw new PxaError(`styles/${styleId}.json already exists`, EXIT.CONFLICT, { hint: 'choose another style name in trace.json or use --palette to replace the style' });
  }
  const t = trace(png, dir, conf, undefined, fixed), said = [...t.notes], out = spec ?? { schema: 1, id, type: 'sprite', style: styleId, cell: [96, 96], pivot: [48, 92], keys: t.keys, animations: [] };
  if (o.palette) {
    const shared = [];
    for (const other of listAssets(ws)) {
      if (other === id) continue;
      try {
        const text = fs.readFileSync(path.join(ws.dir, 'assets', other, 'asset.json'), 'utf8');
        if ((JSON.parse(text.replace(/^\uFEFF/, '')).style ?? ws.defaults.style) === styleId) shared.push(other);
      } catch { said.push(`warn: could not check style of ${other}`); }
    }
    if (shared.length) said.push(`warn: --palette replaces style ${styleId}, also used by ${shared.join(', ')}`);
  }
  if (!fixed) {
    fs.mkdirSync(path.dirname(styleFile), { recursive: true });
    fs.writeFileSync(styleFile, JSON.stringify({ schema: 1, id: styleId, ppu: 32, tier: 'hd', proportion: 'normal', outline: conf.outline ?? '#14121c', light: [-0.55, -0.83], unit: 1, paletteBudget: 64, bloom: 'off', ramps: t.ramps }, null, 2) + '\n');
    out.keys = t.keys; said.push(`styles/${styleId}.json: ${t.colours.length} colours`);
  }
  fs.mkdirSync(at('frames'), { recursive: true });
  for (const a of t.anims) {
    const f = at(`frames/${a.name}.txt`), has = fs.existsSync(f);
    if (has && !o.force && !o.only?.includes(a.name)) { said.push(`${a.name}: kept (corrected by hand? --only ${a.name} or --force takes it from the picture again)`); continue; }
    if (o.only && !o.only.includes(a.name)) continue;
    fs.writeFileSync(f, framesToText(`${a.name}: ${a.frames.length} drawn frame(s); one letter = one px (asset.json "keys")`, a.frames));
    said.push(`${a.name}: ${a.frames.length} frame(s), ${Math.max(...a.frames.map((q) => q.rows.length))} px high${a.pool ? ' (pool: animations take frames from it by "file" and "order")' : ''}`);
    if (a.pool) continue;
    const old = out.animations.find((x) => x.name === a.name), mine = { name: a.name, fps: a.fps ?? 12, ...(a.order ? { order: a.order } : {}), ...(a.durs ? { durs: a.durs } : {}), loop: a.loop ?? false };
    if (old) Object.assign(old, { ...mine, ...(old.order || old.durs ? { order: old.order, durs: old.durs } : {}) }); else out.animations.push(mine);
  }
  // the cell holds every frame with a border of one px (even sizes; the pivot stays in the middle of the feet)
  let l = 0, r = 0, u = 0, d = 0;
  for (const file of new Set([...out.animations.map((a) => a.file ?? `frames/${a.name}.txt`), ...t.anims.map((a) => `frames/${a.name}.txt`)])) { let list; try { list = textToFrames(fs.readFileSync(at(file), 'utf8')); } catch { continue; } for (const f of list) { l = Math.max(l, -f.at[0]); r = Math.max(r, f.at[0] + Math.max(...f.rows.map((q) => q.length))); u = Math.max(u, -f.at[1]); d = Math.max(d, f.at[1] + f.rows.length); } }
  const even = (n) => n + (n & 1); out.pivot = [l + 2, u + 2]; out.cell = [even(l + r + 4), even(u + Math.max(0, d) + 4)];
  fs.writeFileSync(at('asset.json'), JSON.stringify(out, null, 2) + '\n');
  return { said, cell: out.cell, pivot: out.pivot };
}
