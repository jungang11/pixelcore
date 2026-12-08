// Scene lights (M5, D-28; 05 §13.6): opt-in per scene (asset.json `lights`). From the captures it adds
//   lights[]  every light the page passes to renderer.addLight, per frame of the loop: a stable id (the light's name),
//             its place in scene px, the static element (parallax band) it belongs to, colour (linear and sRGB),
//             intensity, radius, kind, and per-frame runs when it changes over the loop (flicker, on / off, motion)
//   glow[]    per static element the px the engine's 'emissive' view marks (lamp glass, lit windows) in their final
//             colours: one element `<band>__glow` for emitters that belong to no light, `<band>__glow__<light>` for the
//             emitters next to a light (so a runtime can switch or flicker one lamp's glow)
// CPU only, like scene-decompose.mjs: the inputs are captures and the light lists the page passed to addLight.
import { cropForScroll, recompose } from './scene-decompose.mjs';

/** light kinds of renderer.addLight (number or name) → name */
const KINDS = ['plain', 'point', 'spark', 'glow'];
export const kindName = (k) => (typeof k === 'number' ? KINDS[k] ?? 'plain' : KINDS.includes(k) ? k : 'plain');

const r2 = (v) => Math.round(v * 100) / 100;
const r4 = (v) => Math.round(v * 10000) / 10000;
const srgb8 = (v) => Math.round(255 * (v <= 0.0031308 ? 12.92 * Math.max(0, v) : 1.055 * Math.min(1, v) ** (1 / 2.4) - 0.055));
/** linear rgb (0..1, values above 1 clamp) → "#rrggbb" */
export const linearToHex = (c) => `#${c.map((v) => srgb8(v).toString(16).padStart(2, '0')).join('')}`;

const ID = /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/;
/** the engine's number rule (renderer.js num): a finite number, else the default */
const num = (v, d) => (typeof v === 'number' && v === v ? v : d);
/** the engine's default light radius: 64 px × the unit of the frame (core/scale.js unitOf: shorter side / 360) */
export const defaultRadius = (W, H) => (64 * Math.min(W, H)) / 360;

/**
 * Px marked emissive in a capture of the engine's 'emissive' debug view (lut.glsl.js view 4: an emissive px shows its
 * albedo × min(4·emissive, 1); every other px one flat dark grey). The flat grey is the most frequent colour.
 * @param {{ width: number, height: number, data: Uint8Array }} img
 * @returns {{ mask: Uint8Array, off: number, count: number }}
 */
export function emissiveMask(img) {
  const n = img.width * img.height, d = img.data, freq = new Map();
  for (let p = 0, i = 0; p < n; p++, i += 4) { const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; freq.set(c, (freq.get(c) ?? 0) + 1); }
  let off = 0, best = -1;
  for (const [c, k] of freq) if (k > best) { best = k; off = c; }
  const mask = new Uint8Array(n);
  let count = 0;
  for (let p = 0, i = 0; p < n; p++, i += 4) if (((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]) !== off) { mask[p] = 1; count++; }
  return { mask, off, count };
}

/**
 * One light per id over the loop. `frames[f]` = the lights the page added on frame f (as addLight got them). Ids are
 * the light names; a light without a valid name gets `light<k>` (k = its place among the unnamed ones), a repeated name
 * `<name>_2` … (with a warning: names are references in Unity).
 */
export function trackLights(frames, N) {
  const warnings = [], order = [], seen = new Map(), warned = new Set();
  const warn = (key, text) => { if (!warned.has(key)) { warned.add(key); warnings.push(text); } };
  const per = frames.map((list, f) => {
    const out = new Map();
    let unnamed = 0;
    for (const l of list ?? []) {
      let id = typeof l.name === 'string' && ID.test(l.name) && l.name.length <= 48 ? l.name : null;
      if (!id) {
        id = `light${unnamed++}`;
        warn(`n|${id}`, `lights: a light ${l.name ? `named "${l.name}" (not an id)` : 'without a name'} is exported as "${id}"; give it a name (addLight({ name })): the id is its reference in Unity`);
      }
      let k = 2, base = id;
      while (out.has(id)) { const sfx = `_${k++}`; id = `${base.slice(0, 48 - sfx.length).replace(/_+$/, '')}${sfx}`; }
      if (id !== base) warn(`d|${id}`, `lights: the name "${base}" is used by more than one light; the next one is "${id}"`);
      out.set(id, l);
      if (!seen.has(id)) { seen.set(id, order.length); order.push(id); }
    }
    return out;
  });
  const tracks = order.map((id) => {
    const at = per.map((m) => m.get(id) ?? null);
    const first = at.find(Boolean);
    const color = Array.from(first.color ?? [1, 1, 1], Number).slice(0, 3);
    const state = (l) => (l ? `1|${r2(l.x)}|${r2(l.y)}|${r4(num(l.intensity, 1))}` : '0');
    const varies = at.some((l) => state(l) !== state(first));
    const other = at.some((l) => l && (r2(num(l.radius, 0)) !== r2(num(first.radius, 0)) || kindName(l.kind) !== kindName(first.kind)
      || Array.from(l.color ?? [1, 1, 1], Number).some((v, i) => r4(v) !== r4(color[i] ?? 1))));
    if (other) warnings.push(`lights: ${id} changes colour, radius or kind over the loop; only its first values are exported`);
    let runs = null;
    if (varies) {
      runs = [];
      for (const l of at.slice(0, N)) {
        const fr = l ? { on: true, intensity: r4(num(l.intensity, 1)), at: [r2(l.x), r2(l.y)] } : { on: false };
        const last = runs[runs.length - 1];
        const { dur, ...prev } = last ?? {};
        if (last && JSON.stringify(prev) === JSON.stringify(fr)) last.dur++;
        else runs.push({ dur: 1, ...fr });
      }
    }
    return { id, light: first, color, runs };
  });
  return { tracks, warnings };
}

/** 8-connected components of the px set `idx` (W wide): component index per position in idx */
function components(idx, W) {
  const where = new Map();
  idx.forEach((p, k) => where.set(p, k));
  const comp = new Int32Array(idx.length).fill(-1);
  let n = 0;
  for (let k = 0; k < idx.length; k++) {
    if (comp[k] >= 0) continue;
    const stack = [k];
    comp[k] = n;
    while (stack.length) {
      const j = stack.pop(), p = idx[j], x = p % W, y = (p / W) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= W) continue;
        const q = where.get(Y * W + X);
        if (q !== undefined && comp[q] < 0) { comp[q] = n; stack.push(q); }
      }
    }
    n++;
  }
  return { comp, n };
}

/** a static-element-like glow element from px of one element (cell at the px bounding box) */
function glowElement(id, of, light, sp, W) {
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (const p of sp.idx) { const x = p % W, y = (p / W) | 0; if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  const w = x1 - x0 + 1, h = y1 - y0 + 1, data = new Uint8Array(w * h * 4);
  for (let k = 0; k < sp.idx.length; k++) { const p = sp.idx[k]; data.set(sp.rgba.subarray(k * 4, k * 4 + 4), (((p / W) | 0) - y0) * w * 4 + ((p % W) - x0) * 4); }
  return { id, of: of.id, light, kind: 'glow', parallax: of.parallax, cells: [{ width: w, height: h, data }], at: [x0, y0], px: sp.idx.length };
}

/**
 * Lights and glow of a decomposed scene.
 * @param {{ statics: any[], frames: any[][], W: number, H: number, N: number, reach?: number, glow?: boolean }} o
 *   statics: static elements of the decomposition (with glowPx), frames: addLight lists per loop frame,
 *   reach: px from a light within which an emitter belongs to it (and its nearest emitter gives its band)
 * @returns {{ lights: any[], glow: any[], warnings: string[] }}
 */
export function sceneLights(o) {
  const { statics, W, N } = o, reach = o.reach ?? 16;
  const { tracks, warnings } = trackLights(o.frames, N);
  // emitters: per static element, 8-connected components of its emissive px
  const comps = [];
  for (const e of statics) {
    if (!e.glowPx || !e.glowPx.idx.length) continue;
    const { comp, n } = components(e.glowPx.idx, W);
    for (let c = 0; c < n; c++) comps.push({ e, members: [], owner: null });
    const base = comps.length - n;
    comp.forEach((c, k) => comps[base + c].members.push(k));
  }
  const dist2 = (c, x, y) => {
    let best = Infinity;
    for (const k of c.members) { const p = c.e.glowPx.idx[k], dx = (p % W) - x, dy = ((p / W) | 0) - y, d = dx * dx + dy * dy; if (d < best) best = d; }
    return best;
  };
  const visibleAt = (x, y) => {
    const X = Math.round(x), Y = Math.round(y);
    for (let k = statics.length - 1; k >= 0; k--) {
      const e = statics[k], c = e.cells[0], i = X - e.at[0], j = Y - e.at[1];
      if (e.li !== 0 && i >= 0 && j >= 0 && i < c.width && j < c.height && c.data[(j * c.width + i) * 4 + 3]) return e;
    }
    return null;
  };
  const lights = tracks.map((t) => {
    const l = t.light;
    // the band: the element of the nearest emitter within reach, else the visible element at the light (not the
    // farthest layer: a light in the air in front of the sky), else the play plane
    let band = null, bd = reach * reach;
    for (const c of comps) { const d = dist2(c, l.x, l.y); if (d <= bd) { bd = d; band = c.e; } }
    if (!band) band = visibleAt(l.x, l.y);
    return { t, band };
  });
  // every emitter goes to the nearest light of the same band within reach
  for (const c of comps) {
    let best = null, bd = reach * reach;
    for (const L of lights) {
      if (L.band !== c.e) continue;
      const d = dist2(c, L.t.light.x, L.t.light.y);
      if (d <= bd) { bd = d; best = L.t.id; }
    }
    c.owner = best;
  }
  // glow elements, per static element: the emitters of no light, then one per light (in light order)
  const glow = [];
  if (o.glow !== false) {
    for (const e of statics) {
      const mine = comps.filter((c) => c.e === e);
      if (!mine.length) continue;
      for (const owner of [null, ...tracks.map((t) => t.id)]) {
        const ks = mine.filter((c) => c.owner === owner).flatMap((c) => c.members).sort((a, b) => e.glowPx.idx[a] - e.glowPx.idx[b]);
        if (!ks.length) continue;
        const sp = { idx: Uint32Array.from(ks, (k) => e.glowPx.idx[k]), rgba: Uint8Array.from(ks.flatMap((k) => [...e.glowPx.rgba.subarray(k * 4, k * 4 + 4)])) };
        glow.push(glowElement(owner ? `${e.id}__glow__${owner}` : `${e.id}__glow`, e, owner, sp, W));
      }
    }
  }
  const out = lights.map(({ t, band }) => {
    const l = t.light, k = kindName(l.kind);
    const entry = {
      id: t.id, kind: k, at: [r2(l.x), r2(l.y)], layer: band ? band.id : null, parallax: (band ? band.parallax : [1, 1]).map(r4),
      color: { space: 'linear', linear: t.color.map(r4), srgb: linearToHex(t.color) },
      intensity: r4(num(l.intensity, 1)), radius: r2(num(l.radius, defaultRadius(W, o.H ?? W))),
      ...(l.soft ? { soft: true } : {}), ...(l.important ? { important: true } : {}),
      ...(num(l.aspect, 1) !== 1 ? { aspect: r4(Math.min(8, Math.max(0.125, l.aspect))) } : {}), ...(num(l.gi, 1) !== 1 ? { gi: r4(Math.min(4, Math.max(0, l.gi))) } : {}),
      glow: glow.filter((g) => g.light === t.id).map((g) => g.id),
    };
    if (t.runs) entry.frames = t.runs;
    return entry;
  });
  if (!out.length) warnings.push('lights: the page added no light (renderer.addLight); only the glow is exported');
  return { lights: out, glow, warnings };
}

/**
 * Glow elements cropped like the static element they belong to in a scrolling scene (scene-decompose cropForScroll).
 * A glow whose element was dropped, or with no px left in the camera's reach, is dropped too; `px` is counted again.
 * @param {string[]} [keep] ids of the static elements left after their crop (default: all)
 */
export function cropGlowForScroll(glow, bw, viewW, x, keep) {
  const c = cropForScroll(glow.map((g) => ({ ...g, kind: 'static' })), bw, viewW, x);
  const dropped = [...c.dropped], out = [];
  for (const g of c.elements) {
    const d = g.cells[0].data;
    let px = 0;
    for (let k = 3; k < d.length; k += 4) if (d[k]) px++;
    if (!px || (keep && !keep.includes(g.of))) { dropped.push(g.id); continue; }
    out.push({ ...g, kind: 'glow', px });
  }
  return { glow: out, dropped };
}

/**
 * The lights check image (build/<id>.lights.png): frame 0 recomposed at a third of its brightness with every glow
 * element drawn in full colour right above its static element (as the Unity prefab orders it: glow hidden by nearer
 * layers stays hidden), and each light a cross in its sRGB colour with a dotted ring (radius / 8). Only emitters may be
 * bright: a glow px on the sky or a wall would show at once.
 */
export function lightsImage(elements, glow, lights, W, H) {
  const dim = (e) => ({ ...e, cells: e.cells.map((c) => ({ ...c, data: c.data.map((v, i) => ((i & 3) === 3 ? v : Math.floor(v / 3))) })) });
  const list = [];
  for (const e of elements) {
    list.push(dim(e));
    if (e.kind === 'static') for (const g of glow) if (g.of === e.id) list.push({ ...g, kind: 'static' });
  }
  const out = recompose(list, 0, W, H);
  const put = (x, y, rgb) => { if (x >= 0 && y >= 0 && x < W && y < H) out.set([...rgb, 255], (y * W + x) * 4); };
  for (const l of lights) {
    const h = l.color.srgb, rgb = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), cx = Math.round(l.at[0]), cy = Math.round(l.at[1]);
    for (let d = -4; d <= 4; d++) { put(cx + d, cy, rgb); put(cx, cy + d, rgb); }
    const R = Math.max(6, Math.round(l.radius / 8));
    for (let a = 0; a < 64; a += 2) put(Math.round(cx + R * Math.cos((a / 64) * 2 * Math.PI)), Math.round(cy + R * Math.sin((a / 64) * 2 * Math.PI)), rgb);
  }
  return { width: W, height: H, data: out };
}
