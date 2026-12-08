// Motion metrics (15 §3 Q11–Q13, 17 §4): measured on the rendered frames with the definitions of the reference study
// (17 §2), so a number in the build report compares 1:1 with the commercial references. Pure functions on RGBA cells.

const TOL = 24;                                     // colour distance for "same colour" (the study's default)
const r2 = (x) => Math.round(x * 100) / 100;

/** silhouette box and mask of one RGBA cell */
function shape(data, w, h) {
  const m = new Uint8Array(w * h);
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3]) {
    m[y * w + x] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { m, x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, n: x1 >= 0 };
}
const dist = (a, i, b, j) => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]) + Math.abs(a[i + 3] - b[j + 3]);

/**
 * Metrics of one row (its frames in play order): cycle s, bob px (range of the head top), foot spread / height (the
 * lowest 12 % of the height), foot lift px (left vs right lowest px in the lower 30 %), head change (share of the head
 * band, top 30 %, that differs from the next frame after the best ±2 px shift), widest frame / height.
 * @param {{ data: Uint8Array }[]} frames @param {number} w @param {number} h @param {number[]} durs ticks @param {number} fps
 */
export function rowMotion(frames, w, h, durs, fps) {
  const P = frames.map((f) => ({ g: f.data, ...shape(f.data, w, h) })).filter((p) => p.n);
  if (!P.length) return null;
  const H = Math.max(...P.map((p) => p.h));
  const tops = P.map((p) => p.y0);
  const feet = P.map((p) => {
    const fy = Math.round(p.y1 - H * 0.12), ly = Math.round(p.y1 - H * 0.3), mid = Math.round((p.x0 + p.x1) / 2);
    let fx0 = w, fx1 = -1, lb = -1, rb = -1;
    for (let y = Math.max(0, ly); y <= p.y1; y++) for (let x = 0; x < w; x++) if (p.m[y * w + x]) {
      if (y >= fy) { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
      if (y > ly) { if (x < mid) lb = Math.max(lb, y); else rb = Math.max(rb, y); }
    }
    return { spread: fx1 - fx0 + 1, lift: Math.abs(lb - rb) };
  });
  const head = [];
  for (let i = 0; i < P.length && P.length > 1; i++) {
    const a = P[i], b = P[(i + 1) % P.length], hy1 = Math.round(a.y0 + H * 0.3);
    let best = Infinity, area = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      let c = 0; area = 0;
      for (let y = a.y0; y <= hy1; y++) for (let x = 0; x < w; x++) {
        const k = y * w + x; if (!a.m[k]) continue;
        area++;
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= w || Y >= h) { c++; continue; }
        const j = Y * w + X;
        if (!b.m[j] || dist(a.g, k * 4, b.g, j * 4) > TOL) c++;
      }
      best = Math.min(best, c);
    }
    head.push(best / Math.max(1, area));
  }
  return {
    cycle: r2(durs.reduce((s, d) => s + d, 0) / fps), height: H, bob: Math.max(...tops) - Math.min(...tops),
    stride: r2(Math.max(...feet.map((f) => f.spread)) / H), lift: Math.max(...feet.map((f) => f.lift)),
    head: r2(head.length ? head.reduce((s, x) => s + x, 0) / head.length : 0), widest: r2(Math.max(...P.map((p) => p.w)) / H),
  };
}

/** the bars (15 §3, measured on the references in 17 §4) */
export const MOTION_BAR = { cycle: [0.9, 1.2], bob: [1, 3], stride: 0.45, smear: 0.9, head: [0.08, 0.31] };

/**
 * Q11 walk (side view: cycle, bob, stride), Q12 attack smear (the widest frame of a side attack with smear keys),
 * Q13 head motion (hi and hd tiers, side walk). Only the rows that exist are measured. `px` scales a px bound of the bar to
 * the figure (quality.mjs barPx, tier hd: the bob range at 64 px is 1–4 px); default as written.
 * @param {any} model @param {{ frames: { data: Uint8Array }[] }[]} rows @param {(id: string, value: any, ok: boolean, want: string, extra?: object) => void} put
 * @param {(px: number) => number} [px]
 */
export function measureMotion(model, rows, put, px = (x) => x) {
  const [w, h] = model.cell, B = { ...MOTION_BAR, bob: MOTION_BAR.bob.map(px) };
  const find = (pred) => model.rows.findIndex((r) => (r.view ?? 'side') === 'side' && pred(r.anim));
  const of = (ri) => rowMotion(rows[ri].frames, w, h, model.rows[ri].anim.durs, model.rows[ri].anim.fps);
  const wi = find((a) => a.kind === 'walk' && a.loop !== false);
  const walk = wi >= 0 ? of(wi) : null;
  if (walk) {
    const ok = walk.cycle >= B.cycle[0] && walk.cycle <= B.cycle[1] && walk.bob >= B.bob[0] && walk.bob <= B.bob[1] && walk.stride >= B.stride;
    put('Q11', `cycle ${walk.cycle} s, bob ${walk.bob} px, stride ${walk.stride} H, lift ${walk.lift} px`, ok,
      `walk cycle ${B.cycle[0]}–${B.cycle[1]} s, head-top bob ${B.bob[0]}–${B.bob[1]} px, stride >= ${B.stride} H`, { walk });
    if (model.style.tier === 'hi' || model.style.tier === 'hd') {
      put('Q13', walk.head, walk.head >= B.head[0] && walk.head <= B.head[1], `${B.head[0]}–${B.head[1]} of the head band changes per walk frame`);
    }
  }
  const ai = find((a) => a.kind === 'keys' && (a.motion?.keys ?? []).some((k) => (k.smear ?? 0) > 0));
  if (ai >= 0) {
    const atk = of(ai), body = walk?.height ?? atk.height;          // against the body height, not the arc's
    atk.widest = r2(atk.widest * atk.height / body);
    put('Q12', `widest ${atk.widest} H`, atk.widest >= B.smear, `the smear frame spans >= ${B.smear} x the height`, { attack: atk });
  }
}
