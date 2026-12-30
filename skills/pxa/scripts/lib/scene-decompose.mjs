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
//   fx         an fx item (asset.json fx): the px it changes in the final colour (default), the added light in sRGB
//              bytes (`add`) or in linear light (`add-linear`: exact additive blending in a Linear project, so the fx
//              can move against what is behind it, e.g. a lamp's haze that follows the lamp, D-30)
// Depth is the engine's depth view (grey g = 255 · (1 − z), larger = nearer); layer ids are the 'layer' view (P18).
// Memory: frames are kept as sparse px lists, never as whole loops.

/** max |Δ| over r, g, b of two RGBA px */
const dmax = (a, i, b, j) => Math.max(Math.abs(a[i] - b[j]), Math.abs(a[i + 1] - b[j + 1]), Math.abs(a[i + 2] - b[j + 2]));

// sRGB transfer (IEC 61966-2-1) for the linear added light of `add-linear` fx
const LIN = Float64Array.from({ length: 256 }, (_, v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
/** a linear value (0…1, clamped) as an sRGB byte */
export const srgb8 = (l) => { const c = l <= 0 ? 0 : l >= 1 ? 1 : l <= 0.0031308 ? 12.92 * l : 1.055 * l ** (1 / 2.4) - 0.055; return Math.round(c * 255); };
/** the sRGB byte whose linear value, added in linear light to `base`, gives `final` (0 when `final` is darker) */
export const addedLinear = (final, base) => srgb8(LIN[final] - LIN[base]);
/** `a` added to `b` in linear light (bytes in, byte out): what a Linear project's additive blend shows */
export const addLinear = (b, a) => srgb8(LIN[b] + LIN[a]);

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
  const normal = sp.normal && new Uint8Array(data.length);
  for (let k = 0; k < sp.idx.length; k++) {
    const p = sp.idx[k], x = (p % W) - x0, y = ((p / W) | 0) - y0;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    data.set(sp.rgba.subarray(k * 4, k * 4 + 4), (y * w + x) * 4);
    if (normal) normal.set(sp.normal.subarray(k * 4, k * 4 + 4), (y * w + x) * 4);
  }
  return { width: w, height: h, data, ...(normal && { normal }) };
}

// 각 그림의 중심을 맞춘다. 한 번이라도 칠해진 범위에서 안쪽과 테두리를 나눈다.
function edgeOnly(frames, W) {
  if (frames.length < 2) return false;
  const boxes = frames.map(f => bboxOf(f.mov, W));
  if (boxes.some(b => !b)) return false;
  const w = Math.max(...boxes.map(b => b[2])), h = Math.max(...boxes.map(b => b[3]));
  const stride = w + 2, first = new Uint32Array(stride * (h + 2)), same = new Uint16Array(first.length);
  frames.forEach(({ mov }, k) => {
    const [x, y, width, height] = boxes[k];
    const left = 1 + Math.floor((w - width) / 2) - x, top = 1 + Math.floor((h - height) / 2) - y;
    const colors = new Uint32Array(mov.rgba.buffer);
    for (let i = 0; i < mov.idx.length; i++) {
      const p = mov.idx[i], at = (Math.floor(p / W) + top) * stride + p % W + left;
      // sparse의 알파는 255다. 비어 있거나 첫 색과 다른 프레임은 세지 않는다.
      if (!first[at]) first[at] = colors[i];
      if (colors[i] === first[at]) same[at]++;
    }
  });
  let core = 0, changed = false;
  for (let i = 0; i < first.length; i++) {
    if (!first[i]) continue;
    const inside = first[i - 1] && first[i + 1] && first[i - stride] && first[i + stride];
    if (inside) core++;
    if (same[i] === frames.length) continue;
    if (inside) return false;
    changed = true;
  }
  return changed && core >= 16;
}

// 엔진 normal 뷰는 화면 오른쪽과 아래쪽이 양수다. Unity의 위쪽을 +Y로 하고 앞면 Z를 복원한다.
function normalsAt(idx, cap) {
  const out = new Uint8Array(idx.length * 4);
  idx.forEach((p, k) => {
    if (cap.em[p]) return;
    const x = cap.normal[p * 4] - 128, y = 128 - cap.normal[p * 4 + 1];
    const length = Math.max(127, Math.hypot(x, y));
    const z = Math.sqrt(Math.max(0, 127 ** 2 - x * x - y * y));
    const encode = v => Math.round((1 + v / length) * 127.5);
    out.set([encode(x), encode(y), encode(z), 255], k * 4);
  });
  return out;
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
    const same = (seen.get(k) ?? []).find((i) => Buffer.compare(cells[i].data, c.data) === 0 &&
      (!c.normal || Buffer.compare(cells[i].normal, c.normal) === 0));
    if (same !== undefined) { out.push({ cell: same, at }); return; }
    seen.set(k, [...(seen.get(k) ?? []), cells.length]);
    out.push({ cell: cells.length, at });
    cells.push(c);
  });
  return { cells, frames: out, trimmed, size: [w, h] };
}

/**
 * @param {{ W: number, H: number, N: number, normal?: Set<string>, layers: { name: string, id: number, parallax: [number, number] }[] }} scene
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
      if (cap.normal) m.frames[k].mov.normal = normalsAt(mov, cap);
    },
    /** an fx item: spec { id, z?, mode?: 'over' | 'add' | 'add-linear' } */
    addFx(spec) { fxs.push({ spec, frames: [] }); return fxs.length - 1; },
    /** one frame of an fx item rendered over the static scene */
    addFxFrame(h, f, final) {
      const x = fxs[h], add = x.spec.mode === 'add', lin = x.spec.mode === 'add-linear', idx = [];
      for (let p = 0, i = 0; p < NPX; p++, i += 4) if (dmax(final, i, base.final, i) > 0) idx.push(p);
      const sp = sparse(idx, final);
      if (add) for (let k = 0; k < idx.length; k++) for (let c = 0; c < 3; c++) sp.rgba[k * 4 + c] = Math.max(0, final[idx[k] * 4 + c] - base.final[idx[k] * 4 + c]);
      if (lin) for (let k = 0; k < idx.length; k++) for (let c = 0; c < 3; c++) sp.rgba[k * 4 + c] = addedLinear(final[idx[k] * 4 + c], base.final[idx[k] * 4 + c]);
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
          if (scene.normal?.has(id)) sp.normal = normalsAt(sp.idx, mk);
          const el = { id, kind: 'static', layer: L.name, li, parallax: L.parallax, depth: [s.lo, s.hi], key: s.lo, rank: 0,
            cells: [cellOf(sp, W, b[0], b[1], b[2], b[3])], frames: null, at: [b[0], b[1]], px: s.px.length, filled: s.from.reduce((a, v) => a + v, 0) };
          // scene lights (opt-in, D-28): the element's px that the 'emissive' view marks, in their final colours
          if (base.em) {
            const gi = [];
            s.px.forEach((p, j) => { const em = s.from[j] ? mk.em : base.em; if (em && em[p]) gi.push(j); });
            el.glowPx = { idx: Uint32Array.from(gi, (j) => s.px[j]), rgba: Uint8Array.from(gi.flatMap((j) => [...sp.rgba.subarray(j * 4, j * 4 + 4)])) };
          }
          elements.push(el);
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
        if (m.spec.warnEdgeOnly !== false && edgeOnly(m.frames, W))
          warnings.push(`mover ${m.spec.id}: Only the border changes after alignment. Check that the interior moves too. If this is intentional, set "warnEdgeOnly": false on this mover.`);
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
        const blend = x.spec.mode === 'add' || x.spec.mode === 'add-linear' ? x.spec.mode : 'over';
        elements.push({ id: x.spec.id, kind: 'fx', parallax: on ? on.parallax : [1, 1], depth: [g, g], key: g, rank: 2, blend, ...c });
      }
      elements.sort((a, b) => a.key - b.key || a.rank - b.rank || (a.depth[1] - b.depth[1]) || (a.id < b.id ? -1 : 1));
      if (notes.ambiguousPx) warnings.push(`${notes.ambiguousPx} static px sit at the depth of a mover and were put behind it (give the mover its own z)`);
      return { elements, warnings, notes };
    },
  };
}

/**
 * Recompose frame f of a decomposition: every element over (or added: in sRGB bytes for `add`, in linear light for
 * `add-linear`) in order, 8-bit sRGB, like Unity's sprite blend with binary alpha (Linear project). Elements carry cells and frames (static: one cell at `at`).
 * @returns {Uint8Array} RGBA W × H
 */
export function recompose(elements, f, W, H, out = new Uint8Array(W * H * 4)) {
  out.fill(0);
  for (const e of elements) {
    let cell, x0, y0;
    if (e.kind === 'static') { cell = e.cells[0]; [x0, y0] = e.at; }
    else { const fr = e.frames[f]; if (!fr || fr.cell < 0) continue; cell = e.cells[fr.cell]; [x0, y0] = fr.at; }
    const add = e.blend === 'add', lin = e.blend === 'add-linear', cw = cell.width, ch = cell.height, d = cell.data;
    for (let y = 0; y < ch; y++) {
      const Y = y0 + y; if (Y < 0 || Y >= H) continue;
      for (let x = 0; x < cw; x++) {
        const s = (y * cw + x) * 4; if (!d[s + 3]) continue;
        const X = x0 + x; if (X < 0 || X >= W) continue;
        const o = (Y * W + X) * 4;
        if (add) { out[o] = Math.min(255, out[o] + d[s]); out[o + 1] = Math.min(255, out[o + 1] + d[s + 1]); out[o + 2] = Math.min(255, out[o + 2] + d[s + 2]); }
        else if (lin) { out[o] = addLinear(out[o], d[s]); out[o + 1] = addLinear(out[o + 1], d[s + 1]); out[o + 2] = addLinear(out[o + 2], d[s + 2]); }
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

// ---- scrolling scenes (M3 part 3): a bake wider than the view, cropped per layer to what the camera can reach ----

/**
 * The columns [c0, c1) of a bake `bw` wide that a static element of parallax p can show while the camera travels ±x/2
 * around the bake's centre (a layer moves p·d on screen for a camera move d): the view plus p·x, and 2 px for the
 * 1/ppu snap of the runtime offset.
 */
/** extra columns of a layer with parallax p for a travel x: p·x and 2 px for the snap, rounded up to even (centred) */
export const scrollMargin = (p, x) => 2 * Math.ceil((Math.ceil(Math.abs(p) * x) + 2) / 2);

export function scrollWindow(p, bw, viewW, x) {
  const w = Math.min(bw, viewW + scrollMargin(p, x));
  const c0 = Math.floor((bw - w) / 2);
  return [c0, c0 + w];
}

/**
 * `scroll.layers: "full"`: the static elements whose painted columns do not reach both sides of the bake `bw` wide,
 * as { id, from, to } (first and last painted column). A gap inside a layer is fine; an end short of a side is a layer
 * cut off in the editor's scene view (and in a view wider than declared).
 */
export function pageEnds(elements, bw) {
  const out = [];
  for (const e of elements) {
    if (e.kind !== 'static') continue;
    const c = e.cells[0], ax = e.at[0];
    let from = -1, to = -1;
    for (let i = 0; i < c.width; i++) {
      let any = false;
      for (let y = 0; y < c.height && !any; y++) if (c.data[(y * c.width + i) * 4 + 3]) any = true;
      if (any) { if (from < 0) from = ax + i; to = ax + i; }
    }
    if (from !== 0 || to !== bw - 1) out.push({ id: e.id, from, to });
  }
  return out;
}

/** static elements cropped to their scroll window (others unchanged); an element wholly outside it is dropped */
export function cropForScroll(elements, bw, viewW, x) {
  const out = [], dropped = [];
  for (const e of elements) {
    if (e.kind !== 'static') { out.push(e); continue; }
    const [c0, c1] = scrollWindow(e.parallax[0], bw, viewW, x), c = e.cells[0], ax = e.at[0];
    const x0 = Math.max(c0, ax), x1 = Math.min(c1, ax + c.width);
    if (x0 >= x1) { dropped.push(e.id); continue; }
    if (x0 === ax && x1 === ax + c.width) { out.push(e); continue; }
    const w = x1 - x0;
    const crop = src => {
      const data = new Uint8Array(w * c.height * 4);
      for (let y = 0; y < c.height; y++) data.set(src.subarray((y * c.width + (x0 - ax)) * 4, (y * c.width + (x1 - ax)) * 4), y * w * 4);
      return data;
    };
    out.push({ ...e, cells: [{ width: w, height: c.height, data: crop(c.data), ...(c.normal && { normal: crop(c.normal) }) }], at: [x0, e.at[1]] });
  }
  return { elements: out, dropped };
}

/** Unity's Mathf.Round (half to even), so the gate and the preview place px where PxaSceneParallax does */
export const roundEven = (v) => { const f = Math.floor(v), r = v - f; return r > 0.5 || (r === 0.5 && f % 2 !== 0) ? f + 1 : f; };

/** the camera offsets the gate tests: −h … +h in `steps` equal parts, h = floor(x / 2) (the ends of the travel) */
export const scrollSteps = (x, steps = 8) => { const h = Math.floor(x / 2); return Array.from({ length: steps + 1 }, (_, k) => -h + Math.round((k * 2 * h) / steps)); };

/**
 * What the runtime shows of the static elements with the camera moved by d px (PxaSceneParallax: an element moves by
 * round(d·(1 − p)) px in the world, the view by d), at each tested d:
 *   worst  view px no static element covers (a sky edge or a hole),
 *   edges  elements that reach a side of the view at rest whose painted band ends before the camera's travel does
 *          (a ridge or ground band cut short, even with the sky behind it); the first d where it shows.
 * Both 0 = nothing the camera reaches within the declared travel shows an end.
 * @returns {{ worst: number, at: number, checked: number[], edges: { id: string, at: number }[] }}
 */
export function scrollCover(elements, bw, H, viewW, x, steps = 8) {
  const statics = elements.filter((e) => e.kind === 'static');
  const cx0 = (bw - viewW) / 2, checked = scrollSteps(x, steps);
  // the view columns an element covers in each row with the camera moved by d: [first, last] per side, or null
  const span = (e, d, y) => {
    const c = e.cells[0], sx = e.at[0] + roundEven(d * (1 - e.parallax[0])) - roundEven(cx0 + d), r = y - e.at[1];
    let left = false, right = false;
    if (r < 0 || r >= c.height) return { left, right };
    const i0 = 0 - sx, i1 = viewW - 1 - sx;
    if (i0 >= 0 && i0 < c.width && c.data[(r * c.width + i0) * 4 + 3]) left = true;
    if (i1 >= 0 && i1 < c.width && c.data[(r * c.width + i1) * 4 + 3]) right = true;
    return { left, right };
  };
  let worst = 0, at = 0;
  for (const d of checked) {
    const cov = new Uint8Array(viewW * H);
    for (const e of statics) {
      const c = e.cells[0], sx = e.at[0] + roundEven(d * (1 - e.parallax[0])) - roundEven(cx0 + d);
      for (let y = 0; y < c.height; y++) {
        const Y = e.at[1] + y; if (Y < 0 || Y >= H) continue;
        for (let i = 0; i < c.width; i++) {
          const X = sx + i; if (X < 0 || X >= viewW) continue;
          if (c.data[(y * c.width + i) * 4 + 3]) cov[Y * viewW + X] = 1;
        }
      }
    }
    let miss = 0;
    for (let i = 0; i < cov.length; i++) if (!cov[i]) miss++;
    if (miss > worst) { worst = miss; at = d; }
  }
  const edges = [];
  for (const e of statics) {
    // the element's opaque columns overall; it "runs out" when a view side it touches at rest passes its last column
    // (a silhouette that dips under the edge is fine: only the end of the painted band counts)
    const c = e.cells[0];
    let lo = Infinity, hi = -1, restL = false, restR = false;
    for (let r = 0; r < c.height; r++) for (let i = 0; i < c.width; i++) if (c.data[(r * c.width + i) * 4 + 3]) { if (i < lo) lo = i; if (i > hi) hi = i; }
    for (let y = Math.max(0, e.at[1]); y < Math.min(H, e.at[1] + c.height); y++) { const s0 = span(e, 0, y); restL ||= s0.left; restR ||= s0.right; }
    if (hi < 0 || (!restL && !restR)) continue;
    for (const d of checked) {
      const sx = e.at[0] + roundEven(d * (1 - e.parallax[0])) - roundEven(cx0 + d);
      const short = (restL && 0 - sx < lo) || (restR && viewW - 1 - sx > hi);
      if (short) { edges.push({ id: e.id, at: d }); break; }
    }
  }
  return { worst, at, checked, edges };
}
