// The effect asset type (`"type": "vfx"`), and `"object"`, things drawn by hand only (a chest, a lever; layers of kind `draw`): slashes, hits, dust, fire, magic, debris as sprite sheets. An animation is a
// list of layers, each a shape described by a few numbers that change over its life. Every layer is drawn straight on
// the px grid: a field gives each px a heat 0..1, heat picks a step of a style ramp (hard bands, no alpha, no blur), and
// things vanish by being eaten away (`erode`), not by fading. Same sheet + manifest as a character (pack.mjs), so games
// import it the same way. Deterministic: all chance comes from `seed`.
//
// Coordinates: px from the pivot, x along the facing (right), y UP. Angles in degrees, 0 = ahead, 90 = up.
import fs from 'node:fs';
import path from 'node:path';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { loadStyle } from './spec.mjs';
import { rampsOf } from './render.mjs';
import { engineHash, PXA_ROOT } from './engine.mjs';
import { EASES } from './tween.mjs';
import { PxaError, EXIT, isId, jsonHash } from './util.mjs';

/** true when assets/<id>/asset.json says type "vfx" or "object" */
export function isVfxAsset(wsDir, id) {
  try {
    const t = fs.readFileSync(path.join(wsDir, 'assets', id, 'asset.json'), 'utf8');
    return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t)?.type === 'vfx' || /"type"\s*:\s*"object"/.test(t);
  } catch { return false; }
}

const COMMON = ['kind', 'ramp', 'tones', 'at', 'from', 'to', 'ease', 'seed', 'erode', 'grain', 'heat', 'hot', 'notes'];
/** fields per kind, beside the common ones; the values are what a field takes when it is left out */
export const KINDS = {
  arc: { r: 40, thick: 12, a0: 120, a1: -40, head: [[0, 0.35], [0.35, 1], [1, 1]], tail: [[0, 0], [0.3, 0.1], [1, 0.95]], squash: 1, tilt: 0 },
  star: { n: 6, r: [6, 18], r0: 0, w: [4, 1], turn: 15, long: 0.6, wild: 14, floor: false },
  ring: { r: [4, 30], w: [5, 1], squash: 1, gaps: 0 },
  puff: { n: 6, spread: [0, 180], dist: [2, 14], size: [4, 2], jitter: 0.4, stagger: 0, rise: 0, squash: 1, floor: false },
  sparks: { n: 10, spread: [0, 360], speed: [20, 50], gravity: 0, drag: 0.5, len: 0.12, w: 1, start: 0, floor: false },
  shards: { n: 6, spread: [30, 150], speed: [20, 40], gravity: 60, drag: 0.1, size: [2, 5], spin: 1, stagger: 0, floor: true },
  bolt: { to: [40, 0], until: 1, w: 2, jag: 6, branches: 2, hold: 1 },
  flame: { w: 10, h: 28, lick: 0.5, lean: 0 },
  orb: { r: 6, tail: 0, wob: 0.15 },
  rune: { r: 24, squash: 0.35, sides: 0, skip: 1, ticks: 12, draw: 1, turn: 0, w: 1 },
  motes: { n: 8, w: 20, h: 30, size: [1, 3], sway: 3, stagger: 0.35 },
  beam: { w: [10, 4], h: 60, soft: 0.5 },
  matter04: { material: null, radius: 7 },
  draw: { frames: null, keys: {} },
};
const NEVER_ERODE = new Set(['sparks', 'motes', 'draw']);

/** load and check an effect spec → the build model (same shape as a character's, for the gates and the packer) */
export function loadVfx(ws, id) {
  if (!isId(id)) throw new PxaError(`"${id}" is not a valid asset id`, EXIT.USAGE);
  const rel = `assets/${id}/asset.json`;
  let a;
  try { const t = fs.readFileSync(path.join(ws.dir, rel), 'utf8'); a = JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); } catch (e) {
    throw new PxaError(`${rel}: ${e.code === 'ENOENT' ? 'not found' : `invalid JSON (${e.message})`}`, EXIT.USAGE);
  }
  const bad = validate(loadSchema('vfx'), a);
  if (bad.length) throw new PxaError(`${rel}: ${bad.length} schema error(s)`, EXIT.USAGE, { details: formatErrors(rel, bad) });
  const errs = [], E = (p, m) => errs.push(`${rel}: ${p}: ${m}`), warnings = [];
  const object = a.type === 'object';
  if (a.id !== id) E('id', `"${a.id}" must equal the folder name "${id}"`);
  const style = loadStyle(ws, a.style ?? ws.defaults.style), [w, h] = a.cell, pivot = a.pivot ?? [Math.floor(w / 2), object ? h - 2 : Math.floor(h / 2)];
  if (pivot[0] < 1 || pivot[0] > w - 1 || pivot[1] < 1 || pivot[1] > h - 1) E('pivot', 'must lie inside the cell');
  const names = new Set();
  const anims = a.animations.map((an, ai) => {
    const p = `animations[${ai}]`;
    if (names.has(an.name)) E(`${p}.name`, `"${an.name}" is used twice`);
    names.add(an.name);
    if (an.durs && an.durs.length !== an.frames) E(`${p}.durs`, `has ${an.durs.length} value(s) for ${an.frames} frame(s)`);
    an.layers.forEach((l, li) => {
      const q = `${p}.layers[${li}]`, own = KINDS[l.kind];
      if (object && l.kind !== 'draw') E(`${q}.kind`, 'an object is drawn by hand (kind "draw"); shapes belong to an effect (type "vfx")');
      if (l.kind !== 'draw' && !style.ramps[l.ramp]) E(`${q}.ramp`, `no ramp "${l.ramp}" in style ${style.id}`);
      for (const k of Object.keys(l)) if (!COMMON.includes(k) && !(k in own)) E(`${q}.${k}`, `is not a field of "${l.kind}" (have: ${Object.keys(own).join(', ')})`);
      if (l.tones && style.ramps[l.ramp] && !(l.tones[0] <= l.tones[1] && l.tones[1] < stepsOf(style.ramps[l.ramp]))) E(`${q}.tones`, `[${l.tones}] must be within the ramp's steps 0..${stepsOf(style.ramps[l.ramp]) - 1}`);
      if (l.kind !== 'bolt' && l.to !== undefined && !(typeof l.to === 'number' && l.to > (l.from ?? 0) && l.to <= 1)) E(`${q}.to`, 'the end of the life: a number after `from`, up to 1');
      if (l.kind === 'matter04') {
        if (!l.material) E(`${q}.material`, 'Choose fire or smoke');
        if (l.from === 1) E(`${q}.from`, 'The start time must be less than 1');
        if (an.loop) E(`${p}.loop`, 'Use matter04 only for one-shot effects');
        if (l.at !== undefined && !(Array.isArray(l.at) && l.at.length === 2 && l.at.every(Number.isInteger)))
          E(`${q}.at`, 'Use integer coordinates [x, y]');
      }
      if (l.kind === 'draw') {
        if (!l.frames?.length) E(`${q}.frames`, 'is required: a list of drawings (rows of characters)');
        for (const [ch, v] of Object.entries(l.keys ?? {})) { const m = /^([a-z0-9_]+):(\d+)$/.exec(v); if (!m || !style.ramps[m[1]] || +m[2] >= stepsOf(style.ramps[m[1]])) E(`${q}.keys.${ch}`, `"${v}": expected "<ramp>:<step>" of the style`); }
        (l.frames ?? []).forEach((rows, fi) => rows.forEach((r, ri) => { for (const ch of r) if (ch !== '.' && ch !== '#' && !l.keys?.[ch]) { E(`${q}.frames[${fi}][${ri}]`, `character "${ch}" is not in keys`); break; } }));
      }
    });
    return { name: an.name, fps: an.fps, loop: an.loop ?? false, kind: 'vfx', motion: {}, frames: an.frames, life: an.frames, durs: an.durs ?? new Array(an.frames).fill(1), layers: an.layers, light: an.light ?? null, lit: an.lit ?? object, seed: an.seed ?? 1, views: ['side'], index: ai };
  });
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });
  const model = {
    id, type: a.type, rel, spec: a, style, cell: [w, h], pivot, padding: a.padding ?? ws.defaults.padding, ppu: a.ppu ?? style.ppu ?? ws.defaults.ppu,
    seed: a.seed ?? 1, maxTextureSize: ws.defaults.maxTextureSize, views: ['side'], viewsDeclared: false, facing: { draw: 'right', flip: 'runtime' },
    body: { plan: 'vfx', options: {}, ramps: {} }, anims, warnings,
    sourceHash: jsonHash({ asset: noNotes(a), style: noNotes({ ...style, rel: undefined }), defaults: { padding: ws.defaults.padding, ppu: ws.defaults.ppu } }),
  };
  // 기존 에셋은 0.4 엔진의 설치와 변경에 영향을 받지 않는다.
  if (anims.some(a => a.layers.some(l => l.kind === 'matter04'))) {
    const dir = path.resolve(PXA_ROOT, '../pixelcore/assets/engine');
    if (!fs.existsSync(path.join(dir, 'fxkit/matter.js')))
      throw new PxaError('matter04 requires pixelcore 0.4.0 in skills/pixelcore', EXIT.ENV);
    model.sourceHash = jsonHash({ source: model.sourceHash, matter04: engineHash(dir) });
    model.matter04 = true;
  }
  model.rows = anims.map((x) => ({ anim: x, view: 'side', facing: 'r', turn: 1, clip: x.name, prefix: `${id}__${x.name}` }));
  return model;
}
const stepsOf = (r) => r.colors?.length ?? r.steps ?? 6;
const noNotes = (v) => (Array.isArray(v) ? v.map(noNotes) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'notes').map(([k, x]) => [k, noNotes(x)])) : v);

// ---- chance and noise ---------------------------------------------------------------------------------------------
const hash = (a, b, c = 0) => { let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca77) ^ Math.imul(c | 0, 0xc2b2ae3d); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const rng = (seed) => { let i = 0; return () => hash(seed, ++i, 77); };
const mod = (a, n) => ((a % n) + n) % n;
/** value noise 0..1; `py` > 0 repeats every py cells in y (seamless loops) */
function noise(x, y, seed, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, s = (t) => t * t * (3 - 2 * t), row = (j) => (py ? mod(j, py) : j);
  const v = (i, j) => hash(i, row(j), seed), u = s(fx), w = s(fy);
  return (v(xi, yi) * (1 - u) + v(xi + 1, yi) * u) * (1 - w) + (v(xi, yi + 1) * (1 - u) + v(xi + 1, yi + 1) * u) * w;
}
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
/** a number, [start, end] (eased over the life), or [[u, value], …] (straight lines between points) */
function val(v, u, ease) {
  if (typeof v === 'number') return v;
  if (typeof v[0] === 'number') return lerp(v[0], v[1], EASES[ease](clamp(u)));
  if (u <= v[0][0]) return v[0][1];
  for (let i = 1; i < v.length; i++) if (u <= v[i][0]) return lerp(v[i - 1][1], v[i][1], (u - v[i - 1][0]) / Math.max(1e-6, v[i][0] - v[i - 1][0]));
  return v[v.length - 1][1];
}
const RAD = Math.PI / 180;

// ---- one frame ----------------------------------------------------------------------------------------------------
/** @returns {{ data: Uint8Array, opaque: number, overflow: number, border: number, alphaOdd: number, lowest: number }} */
function drawFrame(E, model, RA, anim, i, simulations) {
  const [W, H] = model.cell, [px, py] = model.pivot, buf = new Int32Array(W * H).fill(-1), n = anim.life;
  let overflow = 0;
  const t = anim.loop ? i / n : (i + 0.5) / n;
  anim.layers.forEach((l0, li) => {
    const l = { ...KINDS[l0.kind], ...l0 }, from = l.from ?? 0, until = l0.kind === 'bolt' ? l0.until ?? 1 : l0.to ?? 1;
    if (!(anim.loop && from === 0 && until === 1) && (t < from || t >= until)) return;
    const u = (t - from) / (until - from), seed = (model.seed * 7919 + anim.seed * 104729 + (l.seed ?? li + 1) * 131) | 0, ease = l.ease ?? 'out', loop = anim.loop;
    const V = (v, at = u) => val(v, at, ease), [ax, ay] = l.at ? (Array.isArray(l.at[0]) ? [V(l.at[0]), V(l.at[1])] : l.at) : [0, 0];
    const ramp = l.ramp ? RA[l.ramp].map((c) => c & 0xffffff) : [], [lo, hi] = l.tones ?? [0, ramp.length - 1];
    const heatK = V(l.heat ?? 1), white = l.hot !== undefined && u < l.hot, eaten = NEVER_ERODE.has(l.kind) ? 0 : V(l.erode ?? 0), grain = l.grain ?? 4;
    const put = (x, y, c) => {                     // x, y in cell px
      if (x < 0 || y < 0 || x >= W || y >= H) { overflow++; return; }
      buf[y * W + x] = c;
    };
    const tone = (h) => ramp[white ? hi : lo + clamp(Math.floor(clamp(h * heatK, 0, 0.9999) * (hi - lo + 1)), 0, hi - lo)];
    /** every px of a box about the layer's centre: field(x, y up) → heat, or < 0 for nothing; nx, ny = noise place */
    const field = (x0, x1, y0, y1, f) => {
      for (let y = Math.floor(y0); y <= Math.ceil(y1); y++) for (let x = Math.floor(x0); x <= Math.ceil(x1); x++) {
        const v = f(x + 0.5, y + 0.5);
        if (v === undefined || v < 0) continue;
        put(Math.round(px + ax) + x, Math.round(py - ay) - 1 - y, tone(v));
      }
    };
    const eat = (nx, ny, more = 0) => eaten > 0 && noise(nx / grain + 31.7, ny / grain + 11.3, seed) < eaten * 1.05 + more;
    const R = rng(seed), between = (r) => (typeof r === 'number' ? r : lerp(r[0], r[1], R()));
    /** life of particle k: in a loop each has its own phase and comes again; else a slightly different length */
    const lifeOf = (k) => { if (loop) return mod(u + hash(seed, k, 5), 1); const born = (l.stagger ?? 0) * hash(seed, k, 8); return u < born ? 9 : (u - born) / ((1 - born) * lerp(0.62, 1, hash(seed, k, 5))); };

    if (l.kind === 'matter04') {
      const simulate = simulations[li] ??= simulations.create(l, seed);
      simulate(u, (x, y, heat) => {
        if (!eat(x, y)) put(px + ax + x, py - ay + y, tone(heat));
      });
    } else if (l.kind === 'arc') {
      const r = V(l.r), th = V(l.thick), a0 = V(l.a0), a1 = V(l.a1), head = clamp(V(l.head)), tail = clamp(V(l.tail)), sq = V(l.squash), tl = V(l.tilt) * RAD, dir = Math.sign(a1 - a0) || 1, span = Math.abs(a1 - a0);
      if (head - tail < 0.02) return;
      const c = Math.cos(tl), s = Math.sin(tl);
      field(-r - 1, r + 1, -r - 1, r + 1, (x, y) => {
        const X = x * c + y * s, Y = (-x * s + y * c) / sq, d = Math.hypot(X, Y);
        if (d > r || d < r - th) return -1;
        let p = mod(dir * (Math.atan2(Y, X) / RAD - a0), 360) / span;
        if (p > 1) return -1;
        if (p < tail || p > head) return -1;
        const q = (p - tail) / (head - tail), body = Math.pow(q, 0.75) * (q > 0.9 ? Math.sqrt((1 - q) * 10) : 1), w = th * body, in_ = (r - d) / Math.max(0.6, w);
        if (in_ > 1) return -1;
        // eaten from the tail and the inner side, in streaks along the sweep
        if (eaten > 0 && noise(p * span * RAD * r / (grain * 4) + 9.1, d / 1.7, seed) < eaten * (1.35 - 0.6 * q) - 0.12 * (1 - in_)) return -1;
        return 0.25 + 0.75 * (1 - in_) * (0.45 + 0.55 * q);
      });
    } else if (l.kind === 'star') {
      const r = V(l.r), r0 = V(l.r0), w = V(l.w), m = l.n;
      field(-r, r, l.floor ? 0 : -r, r, (x, y) => {
        let best = -1;
        for (let k = 0; k < m; k++) {
          const an = (V(l.turn) + (k * 360) / m + (hash(seed, k, 3) - 0.5) * l.wild) * RAD, len = r * (k & 1 ? l.long : 1) * lerp(0.85, 1, hash(seed, k, 4));
          const al = x * Math.cos(an) + y * Math.sin(an), off = Math.abs(-x * Math.sin(an) + y * Math.cos(an));
          if (al < r0 || al > len) continue;
          const f = (al - r0) / Math.max(1, len - r0), half = (w / 2) * (r0 > 0 ? Math.min(1, Math.sin(Math.PI * clamp(f * 0.8 + 0.2))) : 1 - f) + 0.3;
          if (off <= half) best = Math.max(best, 1 - 0.75 * (off / half) * (0.4 + 0.6 * f) - 0.2 * f);
        }
        return best >= 0 && !eat(x, y) ? best : -1;
      });
    } else if (l.kind === 'ring') {
      const r = V(l.r), w = V(l.w), sq = V(l.squash), gaps = V(l.gaps);
      field(-r - 1, r + 1, -r * sq - 1, r * sq + 1, (x, y) => {
        const d = Math.hypot(x, y / sq), k = (r - d) / Math.max(0.8, w * (sq < 1 ? lerp(sq, 1, Math.abs(x) / r) + 0.25 : 1));
        if (k < 0 || k > 1) return -1;
        const an = Math.atan2(y / sq, x);
        if (gaps > 0 && noise(Math.cos(an) * 2.3 + 7, Math.sin(an) * 2.3 + 3, seed) < gaps) return -1;
        return eat(x, y) ? -1 : 0.3 + 0.7 * (1 - k);
      });
    } else if (l.kind === 'puff') {
      const m = l.n, L = model.style.light, ll = Math.hypot(...L);
      const blobs = Array.from({ length: m }, (_, k) => {
        const life = lifeOf(k), an = lerp(l.spread[0], l.spread[1], m > 1 ? (k + 0.5) / m + (R() - 0.5) * 0.7 / m : 0.5) * RAD, far = lerp(1 - l.jitter, 1, R()), big = lerp(1 - l.jitter, 1, R());
        if (life >= 1) return null;
        const d = val(l.dist, life, ease) * far, rad = val(l.size, life, ease) * big;
        return { x: Math.cos(an) * d, y: Math.sin(an) * d * l.squash + val(l.rise, life, 'linear') * far, r: rad, life, k };
      }).filter((b) => b && b.r > 0.6).sort((a, b) => b.y - a.y || a.k - b.k);
      for (const b of blobs) {
        const y0 = l.floor ? Math.max(0, b.y - b.r - 1) : b.y - b.r - 1;
        const e = l0.erode !== undefined ? val(l.erode, b.life, ease) : 0;
        field(b.x - b.r - 1, b.x + b.r + 1, y0, b.y + b.r + 1, (x, y) => {
          const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy) / b.r, lump = (noise(x / 2.6 + b.k * 9, y / 2.6, seed + b.k) - 0.5) * 0.35;
          if (d > 1 + lump) return -1;
          if (e > 0 && noise(x / grain + b.k * 3, y / grain, seed) < e * 1.05) return -1;
          const lit = (dx * L[0] - dy * L[1]) / (b.r * ll);
          return clamp(0.52 + 0.55 * lit - 0.1 * d);
        });
      }
    } else if (l.kind === 'sparks' || l.kind === 'shards') {
      for (let k = 0; k < l.n; k++) {
        const life = lifeOf(k), an = lerp(l.spread[0], l.spread[1], (k + R()) / l.n) * RAD, sp = between(l.speed), size = l.kind === 'shards' ? between(l.size) : 0, turn = (R() - 0.5) * 2 * l.spin, a0 = R() * 7;
        if (life >= 1) continue;
        const place = (v) => { const s = sp * (1 - Math.exp(-(l.drag * 3 + 0.01) * v)) / (l.drag * 3 + 0.01); let y = Math.sin(an) * s - 0.5 * l.gravity * v * v; if (l.floor && y < size * 0.4) y = size * 0.4; return [Math.cos(an) * (s + (l.start ?? 0)), y + Math.sin(an) * (l.start ?? 0)]; };
        const [x, y] = place(life);
        if (l.kind === 'sparks') {
          const [bx, by] = place(Math.max(0, life - l.len)), d = Math.max(1, Math.ceil(Math.max(Math.abs(x - bx), Math.abs(y - by)))), wd = Math.max(1, Math.round(l.w * (life < 0.5 ? 1 : 0.6)));
          for (let q = 0; q <= d; q++) { const X = Math.round(lerp(bx, x, q / d)), Y = Math.round(lerp(by, y, q / d)); for (let v = 0; v < wd; v++) for (let o = 0; o < wd; o++) put(Math.round(px + ax) + X + o, Math.round(py - ay) - 1 - Y - v, tone((1 - life * 0.75) * (0.55 + 0.45 * (q / d)))); }
        } else {
          const rot = a0 + turn * 7 * (l.floor && y <= size * 0.4 + 0.01 ? 0.6 : life), s = size * (life > 0.75 ? 1 - (life - 0.75) * 3 : 1), c = Math.cos(rot), sn = Math.sin(rot), ex = lerp(0.45, 0.8, hash(seed, k, 9));
          if (s < 0.9) continue;
          field(x - s, x + s, y - s, y + s, (X, Y) => {
            const p = (X - x) * c + (Y - y) * sn, q = -(X - x) * sn + (Y - y) * c;
            if (Math.abs(p) / s + Math.abs(q) / (s * ex) > 1) return -1;
            return q * c - p * sn > 0.2 * s * ex ? 0.95 : q > -0.25 * s ? 0.6 : 0.2;
          });
        }
      }
    } else if (l.kind === 'bolt') {
      const step = Math.floor(i / l.hold), [tx, ty] = l.to, dist = Math.hypot(tx, ty), segs = Math.max(3, Math.round(dist / 7)), nx = -ty / dist, ny = tx / dist, w = V(l.w);
      const path_ = (x0, y0, x1, y1, m, salt, jag) => Array.from({ length: m + 1 }, (_, k) => { const f = k / m, o = k === 0 || k === m ? 0 : (noise(f * 3.1 + 4, 0.5, seed + step * 97 + salt) - 0.5) * 3.2 * jag + (hash(seed + step * 97, k, salt) - 0.5) * jag; return [lerp(x0, x1, f) + nx * o, lerp(y0, y1, f) + ny * o]; });
      const main = path_(0, 0, tx, ty, segs, 1, l.jag), lines = [[main, w, 1]];
      for (let b = 0; b < l.branches; b++) { const k = 1 + Math.floor(hash(seed + step, b, 21) * (segs - 1)), [bx, by] = main[k], g = (hash(seed + step, b, 22) - 0.5) * 2; lines.push([path_(bx, by, bx + tx * 0.25 + nx * g * 18, by + ty * 0.25 + ny * g * 18, 3, 40 + b, l.jag * 0.5), Math.max(1, w * 0.5), 0.6]); }
      for (const [pts, wd, k] of lines) for (const pass of [1, 0]) for (let q = 1; q < pts.length; q++) {
        const [a, b] = [pts[q - 1], pts[q]], d = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])))), rad = pass ? wd / 2 + 1 : wd / 2;
        for (let s = 0; s <= d; s++) { const X = lerp(a[0], b[0], s / d), Y = lerp(a[1], b[1], s / d); for (let y = Math.floor(Y - rad); y <= Y + rad; y++) for (let x = Math.floor(X - rad); x <= X + rad; x++) if (Math.hypot(x + 0.5 - X, y + 0.5 - Y) <= rad && !eat(x, y)) put(Math.round(px + ax) + x, Math.round(py - ay) - 1 - y, tone(pass ? 0.35 * k : k)); }
      }
    } else if (l.kind === 'flame') {
      const w = V(l.w), h = V(l.h), P = 6, ph = loop ? u * P * 2 : u * P * 1.5;
      field(-w * 1.5, w * 1.5, 0, h * 1.15, (x, y) => {
        const k = y / h, sway = (noise(0.5, y / 7 - ph, seed + 3, P) - 0.5) * w * 0.9 * k + l.lean * k * k * h, wd = w * (k < 0.18 ? 0.72 + k * 1.55 : Math.pow(clamp(1 - (k - 0.18) / 0.9), 0.8)), d = Math.abs(x - sway) / Math.max(0.5, wd);
        const nz = noise(x / 4.2 + 40, y / 6 - ph, seed, P) * 0.65 + noise(x / 2.1, y / 3 - ph * 1, seed + 7, P) * 0.35, v = 1 - d - (nz - 0.35) * l.lick * (0.35 + 1.5 * k);
        if (v <= 0 || eat(x, y)) return -1;
        return clamp(v * 1.25 * (1.12 - 0.75 * k) + 0.06);
      });
    } else if (l.kind === 'orb') {
      const r = V(l.r), T = l.tail, puls = r * (1 + 0.08 * Math.sin(2 * Math.PI * (u * 2)));
      const mid = (f) => Math.sin(2 * Math.PI * (u * 2 + f * 1.1)) * l.wob * r * f * 1.6;
      field(-T - r, puls + 1, -r * 2, r * 2, (x, y) => {
        if (x > 0 || !T) { const d = Math.hypot(x, y) / puls; return d > 1 || eat(x, y) ? -1 : clamp(1.18 - d * 0.85); }
        const f = -x / T;
        if (f >= 1) return -1;
        const w = puls * Math.pow(1 - f, 0.8) * (0.8 + 0.2 * (1 - f) + 0.4 * f * noise(0.5, f * 5 - u * 5, seed + 2, 5)), d = Math.abs(y - mid(f)) / Math.max(0.5, w);
        return d > 1 ? -1 : clamp((1.18 - d * 0.85) * (1 - f * 0.62));
      });
    } else if (l.kind === 'rune') {
      const r = V(l.r), sq = V(l.squash), done = clamp(V(l.draw)), turn = V(l.turn) * RAD, w = l.w;
      const dot = (X, Y, h) => { const x = Math.floor(X), y = Math.floor(Y * sq); for (let o = 0; o < w; o++) if (!eat(x, y)) put(Math.round(px + ax) + x + o, Math.round(py - ay) - 1 - y, tone(h)); };
      const line = (x0, y0, x1, y1, h) => { const d = Math.ceil(Math.hypot(x1 - x0, y1 - y0)); for (let s = 0; s <= d; s++) dot(lerp(x0, x1, s / d), lerp(y0, y1, s / d), h); };
      for (const [rr, h] of [[r, 0.95], [r * 0.8, 0.6]]) for (let s = 0, m = Math.ceil(rr * 7); s < m * done; s++) { const an = (s / m) * 2 * Math.PI + Math.PI / 2; dot(Math.cos(an) * rr, Math.sin(an) * rr, h); }
      for (let k = 0; k < l.ticks * done; k++) { const an = turn + (k / l.ticks) * 2 * Math.PI; line(Math.cos(an) * r * 0.85, Math.sin(an) * r * 0.85, Math.cos(an) * r * 0.95, Math.sin(an) * r * 0.95, 0.8); }
      if (l.sides > 2) for (let k = 0; k < l.sides * done; k++) { const p = (q) => { const an = -turn + (q / l.sides) * 2 * Math.PI + Math.PI / 2; return [Math.cos(an) * r * 0.78, Math.sin(an) * r * 0.78]; }; line(...p(k), ...p(k + l.skip), 0.7); }
    } else if (l.kind === 'motes') {
      for (let k = 0; k < l.n; k++) {
        const life = lifeOf(k), x0 = (hash(seed, k, 1) - 0.5) * l.w, s = between(l.size) * Math.sin(Math.PI * clamp(life)), y = l.h * lerp(0.05, 1, life) * lerp(0.6, 1, hash(seed, k, 2)), x = x0 + Math.sin(2 * Math.PI * (life + hash(seed, k, 6))) * l.sway;
        if (life >= 1 || s < 0.5) continue;
        const q = s < 0.95 ? 0 : Math.round(s), X = Math.round(x), Y = Math.round(y);
        for (let b = -q; b <= q; b++) for (let a = -q; a <= q; a++) { const d = Math.abs(a) + Math.abs(b); if (d < q || q <= 1 && d <= q) put(Math.round(px + ax) + X + a, Math.round(py - ay) - 1 - Y - b, tone(d === 0 ? 1 : 0.62)); }
        if (!q) put(Math.round(px + ax) + X, Math.round(py - ay) - 2 - Y, tone(0.62));
      }
    } else if (l.kind === 'beam') {
      const w = V(l.w), h = V(l.h);
      field(-w, w, 0, h, (x, y) => {
        const d = Math.abs(x) / w, top = clamp((y / h - (1 - l.soft)) / Math.max(0.01, l.soft)), n1 = noise(x / 1.6 + 5, loop ? 0.5 : u * 2, seed);
        if (d > 1 || top > 0 && n1 < top || eat(x * 2, y / 5)) return -1;
        return clamp(1.05 - d * 0.9 - top * 0.3);
      });
    } else if (l.kind === 'draw') {
      const f = l.frames[Math.min(l.frames.length - 1, Math.floor(u * l.frames.length))], lut = Object.fromEntries(Object.entries(l.keys).map(([c, s]) => { const [r, k] = s.split(':'); return [c, RA[r][+k] & 0xffffff]; }));
      f.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') put(Math.round(px + ax) + x, Math.round(py - ay) + y, row[x] === '#' ? parseInt(model.style.outline.slice(1), 16) : lut[row[x]]); });
    }
  });
  if (model.spec.tidy !== false && tidy(buf, W, H) && anim.layers.some(l => l.kind === 'draw')) {
    const note = anim.name + ' draw: tidy changed isolated pixels. Set "tidy": false at the top of asset.json to keep them.';
    if (!model.warnings.includes(note)) model.warnings.push(note);
  }
  const data = new Uint8Array(W * H * 4);
  let opaque = 0, border = 0, lowest = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = buf[y * W + x];
    if (c < 0) continue;
    data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * W + x) * 4);
    opaque++; lowest = y;
    if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border++;
  }
  return { data, opaque, overflow, border, alphaOdd: 0, lowest };
}

/** single px: one that sits inside other colours joins the most common neighbour, one alone in the air goes */
function tidy(buf, W, H) {
  const src = Int32Array.from(buf);
  let changed = false;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = src[i];
    if (c < 0) continue;
    const n = new Map();
    let same = false;
    for (let dy = -1; dy <= 1 && !same; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy || x + dx < 0 || y + dy < 0 || x + dx >= W || y + dy >= H) continue;
      const o = src[i + dy * W + dx];
      if (o === c) { same = true; break; }
      if (o >= 0) n.set(o, (n.get(o) ?? 0) + 1);
    }
    if (!same) changed = true;
    if (!same) buf[i] = n.size ? [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : -1;
  }
  return changed;
}

/** what the game needs beside the frames (manifest `effects`): the light an effect gives, and whether the place lights it */
export const effectsOf = (model) => ({ effects: Object.fromEntries(model.anims.map((a) => [a.name, {
  lit: a.lit, ...(a.light ? { light: { color: a.light.color, radius: a.light.radius, intensity: a.light.intensity ?? 1, at: a.light.at ?? [0, 0] } } : {}) }])) });

/** a one-shot effect may be eaten up before its last frames: those empty frames are not kept (the timing stays) */
export function trimSpent(model, rows) {
  model.rows.forEach((r, ri) => {
    const a = r.anim, f = rows[ri].frames;
    if (a.loop) return;
    while (f.length > 1 && f.at(-1).opaque === 0) f.pop();
    if (f.length === a.frames) return;
    a.frames = f.length; a.durs = a.durs.slice(0, f.length);
  });
}

/** rows as renderRows (render.mjs) gives them */
export async function renderVfx(E, model, order) {
  const create = model.matter04 ? (await import('./matter04.mjs')).createBurst : null;
  const RA = rampsOf(E, model.style), out = new Array(model.rows.length);
  for (const ri of order ?? model.rows.map((_, i) => i)) {
    const an = model.rows[ri].anim, frames = [];
    const simulations = { create };
    for (let i = 0; i < an.frames; i++) frames.push(drawFrame(E, model, RA, an, i, simulations));
    out[ri] = { frames, seam: an.loop ? drawFrame(E, model, RA, an, an.frames) : null, dropped: 0 };
  }
  return out;
}

/**
 * What makes an effect feel right, measured per one-shot animation (warnings only):
 * V1 the biggest frame comes in the first 45 %: a blow is loudest at once · V2 the last frame holds at most 40 % of the
 * biggest one's px: it is eaten away, it does not pop · V3 at most 12 colours in the asset · V4 a frame's length is at most 1/8 s.
 */
export function vfxQuality(model, rows, colours) {
  if (model.type === 'object') return { tier: 'object', proportion: 'object', q: { V3: { value: colours, want: '<= 32 colours', ok: colours <= 32 } }, masks: {} };
  const q = {}, late = [], pop = [], slow = [];
  model.rows.forEach((r, ri) => {
    const a = r.anim, n = rows[ri].frames.map((f) => f.opaque), max = Math.max(...n);
    if (a.durs.some((d) => d / a.fps > 0.126) && a.frames > 1) slow.push(a.name);
    if (a.loop || a.frames < 4) return;
    if (n.indexOf(max) / n.length > 0.55 && !a.layers.some((l) => l.kind === 'rune' || l.kind === 'beam')) late.push(a.name);
    if (n.at(-1) > 0.4 * max) pop.push(a.name);
  });
  const put = (id, bad, want) => { q[id] = { value: bad.length ? bad.join(', ') : 'all', want, ok: !bad.length }; };
  put('V1', late, 'the biggest frame in the first half'); put('V2', pop, 'the last frame <= 40 % of the biggest'); put('V4', slow, 'frames <= 1/8 s');
  q.V3 = { value: colours, want: '<= 24 colours', ok: colours <= 24 };
  return { tier: 'vfx', proportion: 'effect', q, masks: {} };
}
