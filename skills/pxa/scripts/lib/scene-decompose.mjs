// Scene decomposition (M3, 05 §13; method: Docs/Project/16 §3, decisions D-25 / D-27). CPU only: it takes RGBA
// captures (any source: the GPU session of scene-capture.mjs, or synthetic images in tests) and splits the loop into
// output elements, each drawn "over" (binary alpha) in one fixed order:
//   static     one per engine layer, split around the movers that sit inside its depth range (`<layer>_back` /
//              `<layer>_front`, …). Visible px come from the static render (every item hidden), px hidden behind other
//              layers from the masked render of that layer (renderer patch P19: lighting of the whole scene)
//   mover      an item that moves (asset.json movers): its px = where depth or layer id differ from the static render.
//              `steps`: captured once per held step; otherwise every frame. Cells are deduplicated; a mover whose
//              per-frame box is much smaller than its path gets a trimmed cell and a per-frame position
//   influence  what a mover changes on the static layers (shadow, light), as the final colours (D-27 "over")
//   fx         an fx item (asset.json fx): the px it changes in the final colour (default) or the added light (`add`)
// Depth is the engine's depth view (grey g = 255 · (1 − z), larger = nearer); layer ids are the 'layer' view (P18).
// Memory: frames are kept as sparse px lists, never as whole loops.

/** max |Δ| over r, g, b of two RGBA px */
const dmax = (a, i, b, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2]));

/** sparse frame: px indices and their RGBA (or added light) */
function sparse(idx, data) {
  const n = idx.length, rgba = new Uint8Array(n * 4);
  for (let k = 0; k < n; k++) { const i = idx[k] * 4; rgba[k * 4] = data[i]; rgba[k * 4 + 1] = data[i + 1]; rgba[k * 4 + 2] = data[i + 2]; rgba[k * 4 + 3] = 255; }
  return { idx: Uint32Array.from(idx), rgba };
}

/** bounding box [x, y, w, h] of a sparse frame (null when empty) */
function bboxOf(sp, W) {
  if (!sp.idx.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const p of sp.idx) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1 - x0 + 1, y1 - y0 + 1];
}

/** a w × h cell holding the px of `sp` that fall into the rectangle at (x0, y0) */
function cellOf(sp, W, x0, y0, w, h) {
  const data = new Uint8Array(w * h * 4);
  for (let k = 0; k < sp.idx.length; k++) {
    const p = sp.idx[k], x = (p % W) - x0, y = ((p / W) | 0) - y0;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    data.set(sp.rgba.subarray(k * 4, k * 4 + 4), (y * w + x) * 4);
  }
  return { width: w, height: h, data };
}

const keyOf = (data) => { let h1 = 0x811c9dc5 | 0, h2 = 0x12345 | 0; for (let i = 0; i < data.length; i++) { h1 = Math.imul(h1 ^ data[i], 16777619); h2 = Math.imul(h2 + data[i], 2654435761); } return `${data.length}:${h1 >>> 0}:${h2 >>> 0}`; };

/**
 * Cells and per-frame placement of an animated element from its sparse frames (one per scene frame; null = empty).
 * Fixed rectangle (the union box) unless the union is more than `trim` × the largest frame box: then the cell is that
 * largest box and every frame says where it is (a gull crossing the sky).
 * @returns {{ cells: any[], frames: { cell: number, at: [number, number] }[], trimmed: boolean, size: [number, number] } | null}
 */
export function cellsOf(frames, W, o = {}) {
  const boxes = frames.map((sp) => (sp ? bboxOf(sp, W) : null)), real = boxes.filter(Boolean);
  if (!real.length) return null;
  const ux0 = Math.min(...real.map((b) => b[0])), uy0 = Math.min(...real.map((b) => b[1]));
  const ux1 = Math.max(...real.map((b) => b[0] + b[2])), uy1 = Math.max(...real.map((b) => b[1] + b[3]));
  const cw = Math.max(...real.map((b) => b[2])), ch = Math.max(...real.map((b) => b[3]));
  const trimmed = (ux1 - ux0) * (uy1 - uy0) > (o.trim ?? 4) * cw * ch;
  const [w, h] = trimmed ? [cw, ch] : [ux1 - ux0, uy1 - uy0];
  const cells = [], seen = new Map(), out = [];
  frames.forEach((sp, f) => {
    const b = boxes[f];
    if (!b) { out.push({ cell: -1, at: trimmed ? [0, 0] : [ux0, uy0] }); return; }
    const at = /** @type {[number, number]} */ (trimmed ? [b[0], b[1]] : [ux0, uy0]);
    const c = cellOf(sp, W, at[0], at[1], w, h), k = keyOf(c.data);
    const same = (seen.get(k) ?? []).find((i) => Buffer.compare(cells[i].data, c.data) === 0);   // the key is a hash: compare bytes
    if (same !== undefined) { out.push({ cell: same, at }); return; }
    seen.set(k, [...(seen.get(k) ?? []), cells.length]);
    out.push({ cell: cells.length, at });
    cells.push(c);
  });
  return { cells, frames: out, trimmed, size: [w, h] };
}

/**
 * @param {{ W: number, H: number, N: number, layers: { name: string, id: number, parallax: [number, number] }[] }} scene
 *   layers far → near; id = the 'layer' view byte of that layer
 */
export function createDecomposer(scene) {
  const { W, H, N } = scene, NPX = W * H;
  const layers = scene.layers;
  const byId = new Map(layers.map((l, i) => [l.id, i]));
  /** layer index of a 'layer' view byte: 0 (sky / nothing) belongs to the farthest layer, unknown / 255 → -1 */
  const ownerOf = (v) => (v === 0 ? 0 : byId.has(v) ? byId.get(v) : -1);
  let base = null;
  const masks = new Map(), movers = [], fxs = [], warnings = [];
  const notes = { ambiguousPx: 0, maskVisibleDiffer: {} };

  return {
    /** the static render (every item hidden): final, depth, layer ids at frame 0 */
    setBase(b) { base = b; },
    /** the masked render of one engine layer (final, depth, layer ids) */
    addMask(name, m) { masks.set(name, m); },
    /**
     * a mover: spec { id, steps?, parallax?, influence?: { min } | false }. Frames are added with addMoverFrame.
     * @returns {number} handle
     */
    addMover(spec) { movers.push({ spec, frames: [], lo: 255, hi: 0, owner: new Map() }); return movers.length - 1; },
    /** one captured frame of a mover (capture index k: frame k of the loop, or step k) */
    addMoverFrame(h, k, cap) {
      const m = movers[h], minI = m.spec.influence === false ? Infinity : (m.spec.influence?.min ?? 1);
      const mov = [], inf = [];
      for (let p = 0, i = 0; p < NPX; p++, i += 4) {
        if (cap.depth[i] !== base.depth[i] || (cap.id && cap.id[i] !== base.id[i])) {
          mov.push(p);
          const g = cap.depth[i]; if (g < m.lo) m.lo = g; if (g > m.hi) m.hi = g;
          if (cap.id) { const v = cap.id[i]; m.owner.set(v, (m.owner.get(v) ?? 0) + 1); }
        } else if (dmax(cap.final, i, base.final, i) >= minI) inf.push(p);
      }
      m.frames[k] = { mov: sparse(mov, cap.final), inf: sparse(inf, cap.final) };
    },
    /** an fx item: spec { id, z?, mode?: 'over' | 'add' } */
    addFx(spec) { fxs.push({ spec, frames: [] }); return fxs.length - 1; },
    /** one frame of an fx item rendered over the static scene */
    addFxFrame(h, f, final) {
      const x = fxs[h], add = x.spec.mode === 'add', idx = [];
      for (let p = 0, i = 0; p < NPX; p++, i += 4) if (dmax(final, i, base.final, i) > 0) idx.push(p);
      const sp = sparse(idx, final);
      if (add) for (let k = 0; k < idx.length; k++) for (let c = 0; c < 3; c++) sp.rgba[k * 4 + c] = Math.max(0, final[idx[k] * 4 + c] - base.final[idx[k] * 4 + c]);
      x.frames[f] = sp;
    },
    /** split, order and pack every element. Returns { elements, warnings, notes } */
    finish() {
      if (!base) throw new Error('decompose: no static render');
      const elements = [];
      // ---- static px per engine layer: visible from the static render, hidden from the masked render
      const own = new Int16Array(NPX).fill(-1), g0 = new Uint8Array(NPX);
      for (let p = 0, i = 0; p < NPX; p++, i += 4) { own[p] = ownerOf(base.id[i]); g0[p] = base.depth[i]; }
      const moverRanges = movers.filter((m) => m.frames.some(Boolean) && m.hi >= m.lo).map((m) => [m.lo, m.hi]);
      layers.forEach((L, li) => {
        const vis = [], hid = [], gv = [], gh = [];
        for (let p = 0; p < NPX; p++) if (own[p] === li) { vis.push(p); gv.push(g0[p]); }
        const mk = masks.get(L.name);
        let differ = 0;
        if (mk) {
          for (let p = 0, i = 0; p < NPX; p++, i += 4) {
            const o = ownerOf(mk.id[i]);
            if (o !== li) continue;
            if (own[p] === li) { if (dmax(mk.final, i, base.final, i)) differ++; }
            else { hid.push(p); gh.push(mk.depth[i]); }
          }
          notes.maskVisibleDiffer[L.name] = differ;
        }
        if (!vis.length && !hid.length) return;
        let lo = 255, hi = 0;
        for (const g of gv) { if (g < lo) lo = g; if (g > hi) hi = g; }
        for (const g of gh) { if (g < lo) lo = g; if (g > hi) hi = g; }
        // movers inside this layer's depth range split it (merged when they overlap)
        const cuts = moverRanges.filter(([a, b]) => a <= hi && b >= lo).sort((a, b) => a[0] - b[0]);
        const merged = [];
        for (const r of cuts) { const t = merged[merged.length - 1]; if (t && r[0] <= t[1]) t[1] = Math.max(t[1], r[1]); else merged.push([...r]); }
        const slabOf = (g) => { let s = 0; for (const [a, b] of merged) { if (g > b) s++; else { if (g >= a) notes.ambiguousPx++; break; } } return s; };
        const slabs = Array.from({ length: merged.length + 1 }, () => ({ px: [], from: [], lo: 255, hi: 0 }));
        const put = (p, g, src) => { const s = slabs[slabOf(g)]; s.px.push(p); s.from.push(src); if (g < s.lo) s.lo = g; if (g > s.hi) s.hi = g; };
        vis.forEach((p, k) => put(p, gv[k], 0));
        hid.forEach((p, k) => put(p, gh[k], 1));
        const used = slabs.filter((s) => s.px.length);
        used.forEach((s, k) => {
          const id = used.length === 1 ? L.name : used.length === 2 ? `${L.name}_${k ? 'front' : 'back'}` : `${L.name}_${k + 1}`;
          const sp = { idx: Uint32Array.from(s.px), rgba: new Uint8Array(s.px.length * 4) };
          s.px.forEach((p, j) => { const src = s.from[j] ? mk.final : base.final, i = p * 4; sp.rgba.set([src[i], src[i + 1], src[i + 2], 255], j * 4); });
          const b = bboxOf(sp, W);
          elements.push({ id, kind: 'static', layer: L.name, li, parallax: L.parallax, depth: [s.lo, s.hi], key: s.lo, rank: 0,
            cells: [cellOf(sp, W, b[0], b[1], b[2], b[3])], frames: null, at: [b[0], b[1]], px: s.px.length, filled: s.from.reduce((a, v) => a + v, 0) });
        });
      });
      const statics = elements.slice();
      // the static element under a px (for placing influence / fx and their parallax)
      const slabAt = new Int16Array(NPX).fill(-1);
      statics.forEach((e, k) => {
        const [x0, y0] = e.at, c = e.cells[0];
        for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
          const p = (y0 + y) * W + x0 + x;
          if (c.data[(y * c.width + x) * 4 + 3] && own[p] === e.li) slabAt[p] = k;   // visible px only
        }
      });
      const under = (frames) => {
        const count = new Map();
        for (const sp of frames) if (sp) for (const p of sp.idx) { const k = slabAt[p]; if (k >= 0) count.set(k, (count.get(k) ?? 0) + 1); }
        if (!count.size) return { top: null, most: null, behind: () => null };
        const ks = [...count.keys()];
        const top = ks.reduce((a, b) => (statics[b].depth[1] > statics[a].depth[1] ? b : a));
        const most = ks.reduce((a, b) => (count.get(b) > count.get(a) ? b : a));
        /** the nearest static element under the px that starts behind depth g (an fx scrolls with what it sits on) */
        const behind = (g) => { const b = ks.filter((k) => statics[k].depth[0] <= g); return b.length ? statics[b.reduce((a, c) => (statics[c].depth[0] > statics[a].depth[0] ? c : a))] : null; };
        return { top: statics[top], most: statics[most], behind };
      };
      const expand = (list, steps) => Array.from({ length: N }, (_, f) => list[steps ? Math.floor((f * steps) / N) : f] ?? null);
      // ---- movers and their influence
      for (const m of movers) {
        const steps = m.spec.steps ?? null;
        const mv = cellsOf(expand(m.frames.map((x) => x?.mov ?? null), steps), W);
        if (!mv) { warnings.push(`mover ${m.spec.id}: nothing differs from the static render (is it hidden by hide=${m.spec.id}?)`); continue; }
        let ownerId = null, best = -1;
        for (const [v, n] of m.owner) if (n > best) { best = n; ownerId = v; }
        const painted = ownerId !== null && ownerId !== 255 && ownerOf(ownerId) >= 0;
        const parallax = m.spec.parallax ?? (painted ? layers[ownerOf(ownerId)].parallax : [1, 1]);
        elements.push({ id: m.spec.id, kind: 'mover', parallax, depth: [m.lo, m.hi], key: m.lo, rank: 1, ...mv, layer: painted ? layers[ownerOf(ownerId)].name : null });
        if (m.spec.influence === false) continue;
        const infFrames = expand(m.frames.map((x) => (x && x.inf.idx.length ? x.inf : null)), steps);
        const inf = cellsOf(infFrames, W);
        if (!inf) continue;
        const u = under(infFrames);
        elements.push({ id: `${m.spec.id}_light`, kind: 'influence', follows: m.spec.id, parallax: u.most ? u.most.parallax : parallax,
          depth: [u.top ? u.top.depth[1] : m.hi, u.top ? u.top.depth[1] : m.hi], key: (u.top ? u.top.depth[1] : m.hi) + 0.5, rank: 3, ...inf });
      }
      // ---- fx
      for (const x of fxs) {
        const fr = expand(x.frames, null).map((sp) => (sp && sp.idx.length ? sp : null));
        const c = cellsOf(fr, W);
        if (!c) { warnings.push(`fx ${x.spec.id}: nothing differs from the static render (is it hidden by hide=${x.spec.id}?)`); continue; }
        const u = under(fr);
        const g = x.spec.z !== undefined ? Math.round(255 * (1 - x.spec.z) * 100) / 100 : (u.top ? u.top.depth[1] + 0.25 : 255);
        const on = u.behind(g) ?? u.most;
        elements.push({ id: x.spec.id, kind: 'fx', parallax: on ? on.parallax : [1, 1], depth: [g, g], key: g, rank: 2, blend: x.spec.mode === 'add' ? 'add' : 'over', ...c });
      }
      elements.sort((a, b) => a.key - b.key || a.rank - b.rank || (a.depth[1] - b.depth[1]) || (a.id < b.id ? -1 : 1));
      if (notes.ambiguousPx) warnings.push(`${notes.ambiguousPx} static px sit at the depth of a mover and were put behind it (give the mover its own z)`);
      return { elements, warnings, notes };
    },
  };
}

/**
 * Recompose frame f of a decomposition: every element over (or added) in order, 8-bit sRGB, like Unity's sprite blend
 * with binary alpha. Elements carry cells and frames (static: one cell at `at`).
 * @returns {Uint8Array} RGBA W × H
 */
export function recompose(elements, f, W, H, out = new Uint8Array(W * H * 4)) {
  out.fill(0);
  for (const e of elements) {
    let cell, x0, y0;
    if (e.kind === 'static') { cell = e.cells[0]; [x0, y0] = e.at; }
    else { const fr = e.frames[f]; if (!fr || fr.cell < 0) continue; cell = e.cells[fr.cell]; [x0, y0] = fr.at; }
    const add = e.blend === 'add', cw = cell.width, ch = cell.height, d = cell.data;
    for (let y = 0; y < ch; y++) {
      const Y = y0 + y; if (Y < 0 || Y >= H) continue;
      for (let x = 0; x < cw; x++) {
        const s = (y * cw + x) * 4; if (!d[s + 3]) continue;
        const X = x0 + x; if (X < 0 || X >= W) continue;
        const o = (Y * W + X) * 4;
        if (add) { out[o] = Math.min(255, out[o] + d[s]); out[o + 1] = Math.min(255, out[o + 1] + d[s + 1]); out[o + 2] = Math.min(255, out[o + 2] + d[s + 2]); }
        else { out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; }
        out[o + 3] = 255;
      }
    }
  }
  return out;
}

/** compare two RGBA frames (alpha ignored): share of px that differ, differ by more than 8, mean |Δ|, max |Δ| */
export function compareFrames(a, b) {
  const n = a.length / 4;
  let d1 = 0, d8 = 0, sum = 0, max = 0;
  for (let i = 0; i < a.length; i += 4) {
    const d = dmax(a, i, b, i);
    if (d) { d1++; if (d > 8) d8++; if (d > max) max = d; sum += (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3; }
  }
  return { pctDiffer: (100 * d1) / n, pctOver8: (100 * d8) / n, mean: sum / n, max };
}
