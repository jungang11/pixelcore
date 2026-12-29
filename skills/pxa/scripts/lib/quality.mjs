// Quality report (15 §2 Q1–Q10, §3 Q11–Q13 motion): measured numbers per asset in the build report. Every miss is a WARNING for now
// (15 §6: promoted to gates once the bar is confirmed). Q9 (silhouette IoU) needs the whole roster: build() adds it.
import { standingRig, rampsOf } from './render.mjs';
import { toOklch } from './color.mjs';
import { measureMotion } from './motion.mjs';
import { hiFamily } from './spec.mjs';

/**
 * Thresholds per tier (proportion where it matters); legacy styles are measured against lo / their proportion.
 * Sizes in px (eye, hand; the walk bob in motion.mjs) are given at the tier's reference height `ref`. A tier with
 * `scale` (hd, D-29) scales them with the figure's H: round(px × H / ref), at least 1. hi, lo and legacy styles keep
 * the px as written at every height (their reports stay as they were).
 */
const HI = { ref: 48, legs: { chibi: 0.3, stylized: 0.36, normal: 0.4 }, head: { chibi: 0.42, stylized: 0.3, normal: 0.25 }, eye: [2, 2, true], hand: [2, 2], lone: 0.01, steps: [4, 6], colours: 32, black: 0.1, iou: 0.85 };
const BAR = {
  hi: HI,
  // hd: the hi bar at its size; 3–4 tones per material (bigger clusters); intended 1 px accents (eye glints, rivets, a
  // buckle centre, the nose tip) the detail pass reports are allowed on top of the lone-px share
  hd: { ...HI, scale: true, steps: [3, 4], accents: 0.005 },
  lo: { ref: 28, legs: { chibi: 0.3, stylized: 0.3, normal: 0.3 }, head: { chibi: 0.42, stylized: 0.42, normal: 0.42 }, eye: [1, 2, false], hand: [1, 2], lone: 0.015, steps: [3, 4], colours: 20, black: 0, iou: 0.9 },
};
export const barOf = (style) => BAR[style.tier ?? 'lo'];
/** a px size of the bar at the figure's height H (see BAR): scaled for a tier with `scale` (hd), as written otherwise */
export const barPx = (style, px, H) => (style.tier && H && barOf(style).scale ? Math.max(1, Math.round((px * H) / barOf(style).ref)) : px);
const propOf = (style) => (style.proportion === 'sd' ? 'chibi' : style.proportion ?? 'stylized');
const r3 = (x) => Math.round(x * 1000) / 1000;
/** pure black: every channel ≤ 0x20 (an ink outline such as #0b0a0e) */
const isBlack = (c) => ((c >> 16) & 255) <= 32 && ((c >> 8) & 255) <= 32 && (c & 255) <= 32;

/** does the set of (x, y) cells hold a w × h block? */
function hasBlock(cells, W, w, h) {
  for (const i of cells) {
    const x = i % W, y = (i / W) | 0;
    let ok = true;
    for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w && ok; dx++) if (!cells.has((y + dy) * W + x + dx)) ok = false;
    if (ok) return true;
  }
  return false;
}

/** hands of a built biped: inside cells (not outline) per hand part, a w × h block, mean ramp step above the darkest */
function handsOf(R, want) {
  const fig = R.fig, G = fig.G, P = R.part, out = [];
  // the far hand of a profile is one or two steps down on purpose (depth); the near hand and both hands seen end-on
  // must read as skin
  for (const nm of R.fig.front > 0.5 ? ['handNear', 'handMid', 'handFar'] : ['handNear']) {
    const id = P[nm];
    if (id === undefined) continue;
    const cells = new Set();
    let steps = 0;
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === id && G.tone[i] !== 1) { cells.add(i); steps += G.tone[i] - fig.info.key0[id]; }
    if (!cells.size) continue;
    out.push({ part: nm, px: cells.size, block: hasBlock(cells, G.w, want[0], want[1]), step: r3(steps / cells.size) });
  }
  return out;
}

/**
 * Q1 of a built standing biped: crotch height (hip joint − leg radius) over the drawn height from the soles to the top
 * of the head's silhouette, hair included (a hat and a weapon are not the body). Both in px above the ground row.
 */
export function legShare(R) {
  const G = R.fig.G, P = R.part, skip = new Set([P.hat, P.blade, P.hilt].filter((x) => x !== undefined));
  let top = G.h;
  for (let i = 0; i < G.w * G.h; i++) if (G.part[i] && !skip.has(G.part[i])) { top = Math.floor(i / G.w); break; }
  const height = G.oy - top + 1, crotch = R.J.hipV - (R.J.legR ?? 0);
  return { crotch: r3(crotch), height, share: r3(crotch / height) };
}

/** eyes of a built biped: size and whether a white / glint mark sits on or beside the eye */
function eyesOf(R) {
  const FM = R.faceMarks, res = [];
  for (const e of [R.eye, R.eyeFar]) {
    if (!e.on) continue;
    let light = false;
    for (let k = 0; k < FM.n; k++) if (FM.w[k] === 1 && FM.h[k] === 1 && FM.y[k] >= e.y && FM.y[k] < e.y + e.h && Math.abs(FM.x[k] - e.x) <= (e.w ?? 1)) light = true;
    res.push({ w: e.w ?? 1, h: e.h, light });
  }
  return res;
}

/**
 * Measure one rendered asset. Returns { tier, proportion, q: { Q1…Q10 }, masks } (masks: per view, frame 0 of the
 * standing row, for Q9 in build()).
 * @param {any} E @param {any} model @param {any[]} rows renderRows output @param {any[]} gates
 */
export function measureQuality(E, model, rows, gates) {
  const style = model.style, bar = barOf(style), prop = propOf(style), plan = model.body.plan, q = {};
  const put = (id, value, ok, want, extra = {}) => { q[id] = { value, want, ok, ...extra }; };
  if (plan === 'biped' && !model.module) {
    const views = model.views;
    const front = views.includes('front') ? standingRig(E, model, 'front') : null;
    const side = views.includes('side') ? standingRig(E, model, 'side') : null;
    const any = front ?? side ?? standingRig(E, model, views[0]);
    const J = any.J, top = J.headV + J.headR;
    const L = legShare(any), legs = L.share, head = r3((2 * J.headR) / top);
    put('Q1', legs, legs >= bar.legs[prop], `>= ${bar.legs[prop]} (crotch to sole / height incl. hair)`, { crotch: L.crotch, height: L.height });
    put('Q2', head, head <= bar.head[prop], `<= ${bar.head[prop]} (head height / head top)`);
    const eyes = [front, side].filter(Boolean).flatMap(eyesOf);
    const Hf = model.body.options.H, [ew, eh] = bar.eye.slice(0, 2).map((x) => barPx(style, x, Hf)), light = bar.eye[2];
    const eyeOk = eyes.length > 0 && eyes.every((e) => e.w >= ew && e.h >= eh && (!light || e.light));
    put('Q3', eyes.map((e) => `${e.w}x${e.h}${e.light ? '+light' : ''}`).join(' '), eyeOk, `>= ${ew}x${eh}${light ? ' with a white or glint' : ''} (front, side)`);
    const hb = bar.hand.map((x) => barPx(style, x, Hf));
    const hands = [front, side].filter(Boolean).flatMap((R) => handsOf(R, hb));
    const handOk = hands.length > 0 && hands.every((h) => h.block && h.step >= 1);
    put('Q4', hands.map((h) => `${h.part} ${h.px}px step ${h.step}`).join(', '), handOk, `a ${hb[0]}x${hb[1]} skin block, mean step >= 1 above the darkest (not a dark lump)`);
  }
  // Q5: the lone-px gate's ratio over the sheet
  const lone = gates.find((g) => g.id === 'lone-px')?.ratio ?? 0;
  if (bar.accents) {
    // hd: the detail pass counts the 1 px accents it means (frame.accents: glints, rivets, the buckle, the nose tip); their
    // share of the opaque px is allowed, at most bar.accents (so they cannot cover real noise)
    let acc = 0, opaque = 0;
    for (const r of rows) for (const f of r.frames) { acc += f.accents ?? 0; opaque += f.opaque; }
    const allow = Math.min(bar.accents, opaque ? acc / opaque : 0);
    put('Q5', r3(lone), lone <= bar.lone + allow, `<= ${bar.lone * 100} % + the intended 1 px accents (${r3(allow * 100)} %, at most ${bar.accents * 100} %)`, { accents: r3(allow) });
  } else put('Q5', r3(lone), lone <= bar.lone, `<= ${bar.lone * 100} %`);
  // Q6–Q8 from the frames (hit-flash frames left out): colours, steps per material, outline blacks
  const flashFree = [];
  rows.forEach((r, ri) => {
    const a = model.rows[ri].anim;
    r.frames.forEach((f, i) => { if (!(a.kind === 'keys' && (a.motion.keys[i]?.flash ?? 0) > 0)) flashFree.push(f.data); });
  });
  const [w, h] = model.cell, colours = new Set(), interior = new Map();
  let edge = 0, black = 0;
  for (const d of flashFree) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!d[i + 3]) continue;
      const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
      colours.add(c);
      const empty = (xx, yy) => xx < 0 || yy < 0 || xx >= w || yy >= h || !d[(yy * w + xx) * 4 + 3];
      if (empty(x - 1, y) || empty(x + 1, y) || empty(x, y - 1) || empty(x, y + 1)) { edge++; if (isBlack(c)) black++; }
      else interior.set(c, (interior.get(c) ?? 0) + 1);
    }
  }
  // the body's materials (a weapon is a prop: not counted), each with the tones it shows inside the silhouette
  const RA = rampsOf(E, style), used = new Set(Object.values(model.body.ramps ?? {}));
  if (plan === 'plan') JSON.stringify(model.body.options, (k, v) => { if (/ramp$/i.test(k) && typeof v === 'string') used.add(v); return v; });
  const mats = [...used].filter((n) => RA[n]).sort().map((n) => {
    const r = RA[n], counts = r.map((c) => interior.get(c & 0xffffff) ?? 0), area = counts.reduce((a, b) => a + b, 0);
    // a tone counts when it covers at least 2 % of the material's inside px (a stray px is not a step of the ramp)
    const inside = counts.filter((k) => k > 0 && k >= area * 0.02).length;
    const a = toOklch(r[0] & 0xffffff), b = toOklch(r[r.length - 1] & 0xffffff);
    let dh = Math.abs(a[2] - b[2]); if (dh > 180) dh = 360 - dh;
    return { n, steps: r.length, inside, area, shift: Math.round(dh) };
  });
  const [s0, s1] = bar.steps;
  // a material counts when it covers 3 % of the inside px over all frames (hair under a hat, bare legs under a dress are
  // too small to need a full ramp)
  const total = mats.reduce((a, m) => a + m.area, 0);
  const big = mats.filter((m) => m.area >= total * 0.03);
  const stepsOk = big.every((m) => m.inside >= s0 && m.inside <= s1 && (!hiFamily(style.tier) || m.shift >= 8));
  put('Q6', big.map((m) => `${m.n} ${m.inside}/${m.steps}${hiFamily(style.tier) ? ` ${m.shift}deg` : ''}`).join(', '), stepsOk,
    `${s0}-${s1} tones inside per material${hiFamily(style.tier) ? ', hue shift >= 8 deg dark to light' : ''}`);
  put('Q7', colours.size, colours.size <= bar.colours, `<= ${bar.colours} colours (hit flash left out)`);
  const br = edge ? r3(black / edge) : 0, modeOk = style.outlineMode !== 'ink';
  put('Q8', `${style.outlineMode}, black ${br}`, modeOk && (bar.black === 0 ? black === 0 : br <= bar.black), `selective / colour outline, pure black <= ${bar.black * 100} % of the silhouette`);
  const failedGates = gates.filter((g) => !g.ok).map((g) => g.id);
  put('Q10', failedGates.length ? failedGates.join(', ') : 'all pass', failedGates.length === 0, 'every T0 / T1 gate passes');
  if (plan === 'biped') measureMotion(model, rows, put, (x) => barPx(style, x, model.body.options.H));           // Q11–Q13 motion (15 §3)
  // the silhouettes for Q9, one per view: frame 0 of the view's standing row (kind stand), else of its first row
  const masks = {};
  for (const v of new Set(model.rows.map((r) => r.view ?? '-'))) {
    const inView = model.rows.map((r, i) => [r, i]).filter(([r]) => (r.view ?? '-') === v);
    const [, ri] = inView.find(([r]) => r.anim.kind === 'stand') ?? inView[0];
    const f0 = rows[ri].frames[0].data, mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = f0[i * 4 + 3] ? 1 : 0;
    masks[v] = { w, h, px: model.pivot, data: mask };
  }
  return { tier: style.tier ?? `legacy ${style.legacy}`, proportion: prop, q, masks };
}

/** IoU of two silhouettes aligned at their pivots */
export function iou(a, b) {
  let inter = 0, uni = 0;
  const x0 = Math.min(-a.px[0], -b.px[0]), x1 = Math.max(a.w - a.px[0], b.w - b.px[0]);
  const y0 = Math.min(-a.px[1], -b.px[1]), y1 = Math.max(a.h - a.px[1], b.h - b.px[1]);
  const at = (m, x, y) => { const u = x + m.px[0], v = y + m.px[1]; return u >= 0 && v >= 0 && u < m.w && v < m.h ? m.data[v * m.w + u] : 0; };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const p = at(a, x, y), q = at(b, x, y); if (p || q) uni++; if (p && q) inter++; }
  return uni ? inter / uni : 0;
}

/** warnings for the misses of one report */
const fixes = {
  S1: 'Merge colours or lower trace.json colours.', S2: 'Join stray dots to nearby clusters.',
  S3: 'Trim isolated tips.', S4: 'Separate shadows and highlights.',
  S5: 'Contrast edges against light and dark backgrounds.', S6: 'Lighten upper edges.',
  S7: 'Darken lower edges.', S8: 'Check scale across adjacent frames.',
  S9: 'Align the head or enable steadyHead.', S10: 'Inspect red pixels along brown edges.',
  S11: 'Leave skin around a 1-2 px eye.',
  Q1: 'Lengthen legs.', Q2: 'Reduce head size.', Q3: 'Check eye size and glints.',
  Q4: 'Enlarge the hand skin area.', Q5: 'Merge isolated dots.', Q6: 'Add ramp steps for large surfaces.',
  Q7: 'Merge similar colours.', Q8: 'Use coloured outlines instead of black.', Q9: 'Distinguish silhouettes with hats or gear.',
  Q10: 'Apply the first failed gate fix.', Q11: 'Adjust stride, lift and fps.',
  Q12: 'Increase strike smear.', Q13: 'Adjust head tilt during walk.',
  V1: 'Move peak impact earlier.', V2: 'Shrink the final frame.', V3: 'Reduce palette size.', V4: 'Increase fps or shorten durs.',
};
export const qualityWarnings = (rep) => Object.entries(rep.q).filter(([, v]) => !v.ok).map(([k, v]) => `quality ${k}: ${v.value} (want ${v.want}) → ${fixes[k]}`);
