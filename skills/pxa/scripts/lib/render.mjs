// CPU renderer (Node, no browser): figure-kit rigs drawn into createUiBuffer cells (V-07: pixel-identical to the GPU
// albedo). Isolation rules (05 §3, §4.2): setFrame(cellW, cellH, style.unit) before every row, a FRESH rig for every
// row (animation × view × facing), the rig drawn at (pivot.x, pivot.y − 1) because the pivot is an edge coordinate.
import { register } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parseHex } from './util.mjs';
import { outlineIndex, recolourOutline } from './color.mjs';
import { applyDetail, detailColors } from './detail.mjs';
import { hiFamily } from './spec.mjs';

/** style ramps → engine ramps (0xRRGGBB arrays; generated `base` ramps as they are), memoised per engine module */
const rampCache = new WeakMap();
export function rampsOf(E, style) {
  let byStyle = rampCache.get(E);
  if (!byStyle) rampCache.set(E, (byStyle = new Map()));
  const key = JSON.stringify(style.ramps);
  if (!byStyle.has(key)) {
    byStyle.set(key, Object.fromEntries(Object.entries(style.ramps).map(([k, r]) => [k, r.colors ? [...r.colors] : E.rampFrom(r.keys.map(parseHex), r.steps)])));
  }
  return byStyle.get(key);
}

/** every colour a style can put on a CPU figure: all ramp steps + the outline (gate `palette`) */
export function stylePalette(E, style) {
  const set = new Set([parseHex(style.outline)]);
  for (const r of Object.values(rampsOf(E, style))) for (const c of r) set.add(c & 0xffffff);
  return set;
}

/** hit flash: every colour but the outline mixed toward white by `amt` (S0: a game may do this in a shader instead) */
export const flashColor = (c, amt, outline) => {
  if (c === outline) return c;
  const m = (v) => Math.round(v + (255 - v) * amt);
  return (m((c >> 16) & 255) << 16) | (m((c >> 8) & 255) << 8) | m(c & 255);
};

/**
 * A short blade along the near forearm, past the hand (characters.md §0.1 pattern); drawn while st.on. It sits at the
 * hand's lateral place (J.sz, or pose.handZ[0]), so from the front and the back it is in the hand, not over the face.
 * A legacy style (sd / normal without tier, E-39) without handsZ keeps the drawing of before D-22: blade at z 0.
 */
function blade(len, st) {
  return (fig, J, layer) => {
    if (!st.on) return;
    // seen end-on the smear goes behind the body (it never covers the face); in profile it is drawn with the blade
    const endOn = Math.abs(fig.turn ?? 1) <= 0.34;
    if (layer === 'back') {
      // the head (the last frame's place; it moves a px at most) keeps clear of an end-on smear
      st.head = Number.isFinite(J.headV) && Number.isFinite(J.headR) ? [0, J.headV, J.headR] : null;
      if (endOn && st.smear > 0 && st.prev && st.tip0) smear(fig, st, st.tip0, true);
      return;
    }
    if (layer !== 'front') return;
    if (st.staff) { staff(fig, J, len, st); return; }
    if (st.legacy && st.handZ[0] !== st.handZ[0]) {
      const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], k = len / (Math.hypot(du, dv) || 1);
      fig.capsule(J.handU[0] - du * 0.15, J.handV[0] - dv * 0.15, J.handU[0] + du * k, J.handV[0] + dv * k, 1.3, 0.9, fig.part.blade);
      fig.capsule(J.handU[0] - du * 0.05, J.handV[0] - dv * 0.05, J.handU[0] - du * 0.05, J.handV[0] - dv * 0.05, 1.2, 1.2, fig.part.hilt);
      return;
    }
    // from the front the blade also points the way the hand moved out from the shoulder (handZ): a raised sword stands
    // beside the head, a strike lies across the body; in the side view z has no effect
    const hz0 = st.handZ[0], hz = hz0 === hz0 ? hz0 : J.sz, dz = (hz - J.sz) * 0.6;
    const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], dl = Math.hypot(du, dv) || 1, k = len / dl;
    // the grip is where the arm really ends: a hand target out of the arm's reach leaves the hand short of it
    const g = st.la ? Math.min(1, (st.la * 0.96) / dl) : 1, gu = J.elU[0] + du * g, gv = J.elV[0] + dv * g;
    st.grip[0] = gu; st.grip[1] = gv; st.grip[2] = hz;
    st.tip[0] = gu + du * k; st.tip[1] = gv + dv * k; st.tip[2] = hz + dz * k;
    st.sh[0] = J.shU[0]; st.sh[1] = J.shV[0]; st.sh[2] = J.sz;
    if (st.smear > 0 && st.prev && !endOn) smear(fig, st, st.tip, false);
    fig.z(hz);
    fig.capsuleZ(gu - du * 0.15, gv - dv * 0.15, hz - dz * 0.15, st.tip[0], st.tip[1], st.tip[2], 1.3, 0.9, fig.part.blade);
    fig.capsuleZ(gu - du * 0.05, gv - dv * 0.05, hz - dz * 0.05, gu - du * 0.05, gv - dv * 0.05, hz - dz * 0.05, 1.2, 1.2, fig.part.hilt);
    fig.z(0);
  };
}

/**
 * A walking staff (body.weapon.hold "staff"): a pole `len` long through the near hand's grip, its foot on the ground.
 * The foot is st.foot (rest px, set by the stand / walk plan: planted ahead of the body, moving with the far foot) or,
 * without a plan, straight under the grip. Seen end-on it stands upright at the hand's lateral place; a knob in the
 * hilt ramp caps it. The hand closes over it in the hd detail pass (the grip).
 */
function staff(fig, J, len, st) {
  const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], dl = Math.hypot(du, dv) || 1;
  // the grip is the middle of the palm: the wrist where the arm ends (as for a blade), then into the hand along the forearm
  const g = st.la ? Math.min(1, (st.la * 0.96) / dl) : 1, pr = st.rHand * 0.7 / dl;
  const gu = J.elU[0] + du * (g + pr), gv = J.elV[0] + dv * (g + pr);
  const hz0 = st.handZ[0], hz = hz0 === hz0 ? hz0 : J.sz, r = Math.max(0.9, 0.018 * J.H);
  const fu = st.foot[0] === st.foot[0] ? st.foot[0] : gu, fv = st.foot[1] === st.foot[1] ? st.foot[1] : r + 0.3;
  const su = gu - fu, sv = gv - fv, sl = Math.hypot(su, sv) || 1, tu = fu + (su / sl) * len, tv = fv + (sv / sl) * len;
  st.grip[0] = gu; st.grip[1] = gv; st.grip[2] = hz;
  st.tip[0] = tu; st.tip[1] = tv; st.tip[2] = hz;
  fig.z(hz);
  fig.capsuleZ(fu, fv, hz, tu, tv, hz, r, r, fig.part.blade);
  fig.capsuleZ(tu, tv, hz, tu, tv, hz, r * 1.5, r * 1.5, fig.part.hilt);
  fig.z(0);
}

/**
 * The plan of a held staff in stand and walk (body.weapon.hold "staff"): built once with the hands hanging to read the
 * feet and the hips, the staff's foot is put on the ground ahead of the body (standing: 0.28 H; walking: 0.2 H ahead
 * of the far foot, so it is planted and lifted with that foot, opposite the near leg like a cane) and the near hand
 * takes hold of it at about the waist.
 */
function staffPlan(R, walk) {
  const st = R.weapon, J = R.J, H = R.H, p = R.pose, rest = R.dims.shoe + 0.3, r = Math.max(0.9, 0.018 * H);
  R.build();
  const lift = walk ? Math.max(0, J.footV[1] - rest) : 0;
  st.foot[0] = walk ? J.footU[1] + 0.2 * H : 0.28 * H;
  st.foot[1] = r + 0.3 + lift * 0.6;
  p.hands[0] = st.foot[0] - 0.03 * H; p.hands[1] = J.hipV + 0.1 * H;
}

/**
 * The garment polygons below the hips (body.options.stoop, skirtSwing). body.js draws the top garment (part body: from
 * the shoulders over the waist to the hem) and a front panel (part over) as polygons; they are taken as drawn and
 * only their corners below the hip line change (the shapes above the hips, the ellipses and every other part stay):
 * - stoop: body.js bends both about the hips with pose.bow, so a long robe's hem would swing back and tilt (its front
 *   corner under the ground). Each corner below the hips is turned back about them (the bend undone there; the hips'
 *   drop kept), so the cloth falls plumb from the bent waist.
 * - skirtSwing (k): a skirt's hem opens with the stride. In a view with a side (not end-on) the top garment's front
 *   corner below the hips moves forward by k × how far the leading foot reaches past the standing stance, its back
 *   corner back by k × the trailing foot's reach, so the hem follows the legs instead of hanging as one stiff bell.
 */
function garment(R, o) {
  const fig = R.fig, J = R.J, body = R.part.body, ids = [body, R.part.over].filter((x) => x > 0), poly = fig.poly;
  const US = new Float64Array(16), VS = new Float64Array(16), k = o.skirtSwing ?? 0, s0 = 0.065 * R.H;
  fig.poly = (us, vs, n, id) => {
    const b = o.stoop ? J.bow : 0, side = Math.abs(fig.turn) > 0.34;
    if ((!b && !(k && side)) || !ids.includes(id) || n > 16) return poly(us, vs, n, id);
    const c = Math.cos(b), s = Math.sin(b), hip = J.hipV;
    const lead = Math.max(0, Math.max(J.footU[0], J.footU[1]) - s0), trail = Math.max(0, -Math.min(J.footU[0], J.footU[1]) - s0);
    for (let i = 0; i < n; i++) {
      const du = us[i] * c - (vs[i] - hip) * s, dv = us[i] * s + (vs[i] - hip) * c;
      if (dv >= 0) { US[i] = us[i]; VS[i] = vs[i]; continue; }
      US[i] = b ? du : us[i]; VS[i] = b ? dv + hip : vs[i];
      if (k && side && id === body) US[i] += US[i] > 0 ? k * lead : -k * trail;
    }
    return poly(US, VS, n, id);
  };
}

/**
 * A smear (17 §5.6): the arc the blade tip swept since an earlier frame (st.prev), about the shoulder, as a crescent in
 * the weapon's light steps: pointed where the sweep began, broadest just behind the blade. The arc bends over the top
 (in the plane of the two ends, the way round that passes up), so a swing from behind to the front reads as a slash, not a
 * line through the body. st.smear 1 = the full crescent on the strike frame, below 1 = a thinner, broken tail.
 */
function smear(fig, st, b, endOn) {
  if (fig.part.smear === undefined) return;
  const [su, sv, sz] = st.sh, a = st.prev;
  // the arc lies in the picture plane: depth (z in profile, u end-on) is dropped, the sweep is what the eye sees
  const A = [endOn ? 0 : a[0] - su, a[1] - sv, endOn ? a[2] - sz : 0], B = [endOn ? 0 : b[0] - su, b[1] - sv, endOn ? b[2] - sz : 0];
  const ra = Math.hypot(...A) || 1, rb = Math.hypot(...B) || 1;
  const ua = A.map((x) => x / ra), ub = B.map((x) => x / rb);
  if (ua[0] * ub[0] + ua[1] * ub[1] + ua[2] * ub[2] > 0.98) return;            // hardly moved: no smear
  // the swing plane (ua, ub; with up when they are opposite), and the way round it that passes over the top
  const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  let nv = cross(ua, ub);
  if (Math.hypot(...nv) < 0.2) nv = cross(ua, [0, 1, 0]);
  const nl = Math.hypot(...nv) || 1, nn = nv.map((x) => x / nl), ey = cross(nn, ua);
  let tb = Math.atan2(dot(ub, ey), dot(ub, ua));
  const tu = Math.atan2(ey[1], ua[1]);                          // where 'up' (0, 1, 0) lies in the plane
  const within = (x) => (tb >= 0 ? x >= 0 && x <= tb : x <= 0 && x >= tb);
  if (!within(tu) && !within(tu - 2 * Math.PI * Math.sign(tu || 1))) tb = tb >= 0 ? tb - 2 * Math.PI : tb + 2 * Math.PI;
  const dirAt = (t) => { const th = tb * t, c = Math.cos(th), sn = Math.sin(th); return [ua[0] * c + ey[0] * sn, ua[1] * c + ey[1] * sn, ua[2] * c + ey[2] * sn]; };
  const arc = Math.abs(tb) * Math.max(ra, rb);
  const full = st.smear >= 1, t0 = full ? 0.15 : 1 - st.smear, n = Math.ceil(arc * 1.5);
  // end-on: the arc passes behind the head and only the part on the blade's side of it shows (no stray bits beyond)
  let sMin = 0;
  if (endOn && st.head) {
    const [hz, hv, hr] = st.head;
    for (let s = 0; s <= n; s++) {
      const d = dirAt(t0 + (1 - t0) * (s / n)), dl = Math.hypot(...d) || 1, r = Math.max(ra, rb) * 1.14;
      for (const k of [0.6, 0.8, 1]) {
        const z = sz + (d[2] / dl) * r * k, v = sv + (d[1] / dl) * r * k;
        if (Math.abs(z - hz) <= hr * 1.3 + 1.5 && v >= hv - hr) { sMin = s + 1; break; }
      }
    }
  }
  for (let s = sMin; s <= n; s++) {
    const t = t0 + (1 - t0) * (s / n);
    if (!full && s % 3 === 2) continue;                       // the tail breaks up
    const d = dirAt(t);
    const q = (t - t0) / (1 - t0), dl = Math.hypot(...d) || 1, r = (ra + (rb - ra) * t) * (full ? 1 + 0.14 * Math.sin(Math.PI * q) : 1);   // the smear bulges past the blade
    const th = r * 0.3 * Math.min(1, st.smear) * Math.pow(q, 0.9) * (full ? 1 : 0.6);
    if (th < 0.6) continue;
    const ox = su + (d[0] / dl) * r, oy = sv + (d[1] / dl) * r, oz = sz + (d[2] / dl) * r;
    const ix = su + (d[0] / dl) * (r - th), iy = sv + (d[1] / dl) * (r - th), iz = sz + (d[2] / dl) * (r - th);
    fig.capsuleZ(ix, iy, iz, ox, oy, oz, 0.7, 0.9, fig.part.smear);
  }
}

/** plan options from JSON: ramp names → ramps, "#rrggbb" → 0xRRGGBB, gait.table name → E.GAITS[name] */
function planOptions(E, v, RA, key = '') {
  if (Array.isArray(v)) return v.map((x) => planOptions(E, x, RA));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, planOptions(E, x, RA, k)]));
  if (typeof v === 'string') {
    if (/ramp$/i.test(key)) return RA[v];
    if (key === 'table' && E.GAITS[v]) return E.GAITS[v];
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return parseHex(v);
  }
  return v;
}

/** yaw of a view for a facing (anim/sheet.js VIEWS); side = NaN (the profile, `turn` picks left or right) */
function yawOf(E, view, facing) {
  const V = E.VIEWS, l = facing === 'l';
  switch (view) {
    case 'front': return V.front;
    case 'back': return V.back;
    case 'threeQuarter': return l ? V.threeQuarterLeft : V.threeQuarter;
    case 'threeQuarterBack': return l ? V.threeQuarterBackLeft : V.threeQuarterBack;
    default: return NaN;
  }
}

let hooked = false, fresh = 0;
/**
 * Import a FRESH instance of a custom module (asset.js) and its relative imports (fresh-hooks.mjs). Each render pass
 * gets its own instance, so state or randomness at load time makes the two passes differ (deterministic gate).
 */
export async function loadModule(file) {
  if (!file) return null;
  if (!hooked) { register(new URL('./fresh-hooks.mjs', import.meta.url)); hooked = true; }
  return import(`${pathToFileURL(file).href}?pxa-fresh=${++fresh}`);
}

/**
 * A fresh rig for one row. Returns { R, draw(target, px, py), dropped() }.
 * @param {any} E @param {any} model @param {any} mod custom module or null
 */
function makeRig(E, model, mod) {
  const { body, style } = model, RA = rampsOf(E, style), o = body.options;
  const outline = parseHex(style.outline), light = style.light;
  const ramp = (role) => (body.ramps[role] ? RA[body.ramps[role]] : undefined);
  if (mod && typeof mod.build === 'function') {
    const R = mod.build({ E, spec: model.spec, style, ramps: RA, options: o });
    return { R, draw: (t, x, y) => (mod.draw ? mod.draw(R, t, x, y) : (R.build(), R.draw(t, x, y - 1))) };
  }
  if (body.plan === 'biped') {
    const st = { on: false, legacy: !!style.legacy, smear: 0, prev: null, grip: new Float64Array(3), tip: new Float64Array(3), sh: new Float64Array(3),
        staff: body.weapon?.hold === 'staff', foot: new Float64Array([NaN, NaN]), rHand: Math.max(1.1, 0.05 * (o.H ?? 30) * (o.handSize ?? o.limbs ?? 1)) },
      w = body.weapon, parts = {};
    let add;
    if (w) {
      // the smear: the weapon ramp's three lightest steps (a swept blur reads lighter than the blade)
      if (!style.legacy && !st.staff) { const r = RA[w.ramp]; parts.smear = { ramp: r.slice(Math.max(0, r.length - 3)), layer: 'front' }; }
      parts.blade = { ramp: RA[w.ramp], layer: 'front' };
      parts.hilt = { ramp: RA[w.hilt ?? w.ramp], layer: 'front' };
      add = blade(Math.round(o.H * w.len), st);
    }
    const opts = { ...o, outline, light, parts, add };
    if (typeof o.brow === 'string') opts.brow = parseHex(o.brow);
    if (o.face && typeof o.face === 'object') {      // FaceOptions: "#rrggbb" → 0xRRGGBB (false stays: no white / mouth)
      opts.face = Object.fromEntries(Object.entries(o.face).map(([k, v]) => [k, typeof v === 'string' ? parseHex(v) : v]));
    }
    for (const role of ['skin', 'top', 'legs', 'shoes', 'hair', 'over', 'hat']) { const r = ramp(role); if (r) opts[role] = r; }
    const R = E.createBiped(opts);
    if (o.stoop || o.skirtSwing) garment(R, o);
    st.handZ = R.pose.handZ; st.la = R.dims.la;
    R.weapon = st;
    // tier hd (D-29): the detail pass re-tones every built grid before it is drawn; other tiers draw what they drew
    if (style.tier === 'hd') {
      const ctx = { ramps: RA, body, style, outline };
      detailColors(R, ctx);
      R.detail = () => applyDetail(R, ctx);
      return { R, draw: (t, x, y) => { R.build(); R.detail(); R.draw(t, x, y - 1); } };
    }
    return { R, draw: (t, x, y) => { R.build(); R.draw(t, x, y - 1); } };
  }
  if (body.plan === 'quadruped') {
    const opts = { ...o, outline, light, coat: ramp('coat') };
    if (ramp('belly')) opts.belly = ramp('belly');
    if (ramp('dark')) opts.dark = ramp('dark');
    const R = E.createQuadruped(opts);
    return { R, draw: (t, x, y) => { R.build(); R.draw(t, x, y - 1); } };
  }
  if (body.plan === 'plan') {
    const R = E.createPlan({ outline, light, ...planOptions(E, o, RA) });
    return { R, draw: (t, x, y) => { R.build(); R.draw(t, x, y - 1); } };
  }
  // tiny: a few hand-placed rects; drawTiny(b, x, y) puts the feet on y − 1 (tiny.js:30), so it takes the pivot as is
  const mid = (r) => r[Math.floor(r.length / 2)];
  const top = ramp('top'), skin = ramp('skin'), legs = ramp('legs'), hair = ramp('hair');
  const C = { skin: mid(skin), top: mid(top), topLit: top[Math.min(top.length - 1, Math.floor(top.length / 2) + 1)], legs: mid(legs),
    hair: hair ? hair[1] ?? hair[0] : outline };
  if (ramp('carry')) C.carry = mid(ramp('carry'));
  const R = { pose: { phase: 0, walk: 0, facing: 1 } };
  const lightSide = light[0] < 0 ? -1 : 1;
  return { R, tiny: true, draw: (t, x, y) => E.drawTiny(t.batch, x, y, o.H, C, { phase: R.pose.phase, walk: R.pose.walk, facing: R.pose.facing, light: lightSide }) };
}

/** px of breath → the plan's pose.breath (each body rounds breath × its own factor to whole px) */
function breathScale(model) {
  const o = model.body.options;
  if (model.body.plan === 'biped') return 2;                                     // body.js: round(b · 0.5 + 0.25)
  if (model.body.plan === 'quadruped') return 1 / Math.max(1, (o.girth ?? 0.42) * (o.L ?? 24) * 0.04);
  if (model.body.plan === 'plan') return 1 / Math.max(1, (o.body?.rv ?? 0) * (o.scale ?? 1) * 0.04);
  return 0;
}

const resetHands = (p) => { p.hands[0] = p.hands[1] = p.hands[2] = p.hands[3] = NaN; };
const H2 = (v, H) => (v === null || v === undefined ? NaN : v * H);

/**
 * Pose rig `rig` for frame i of a row. Returns { dx, flash } for the draw.
 * The pose state is rewritten completely every frame: nothing carries over from the previous frame.
 */
function applyPose(E, model, rig, row, i, mod, S) {
  const a = row.anim, m = a.motion, n = a.frames, R = rig.R, p = R.pose, plan = model.body.plan;
  const out = { dx: 0, dy: 0, flash: 0 };
  const loopK = (i / n) % 1;
  if (rig.tiny) {
    p.facing = row.turn; p.walk = a.kind === 'walk' ? 1 : 0; p.phase = a.kind === 'walk' ? ((m.strides ?? 1) * i / n) % 1 : 0;
    return out;
  }
  if (a.kind === 'custom') { mod.pose(R, { ...a, view: row.view, facing: row.facing }, i, n); return out; }
  p.yaw = yawOf(E, row.view, row.facing);
  p.turn = row.turn;
  const bs = breathScale(model);
  if (plan === 'biped') {
    if (R.weapon) { R.weapon.on = false; R.weapon.smear = 0; if (R.weapon.foot) R.weapon.foot[0] = R.weapon.foot[1] = NaN; }
    p.blink = 0; p.breath = 0;
    if (p.handZ) { p.handZ[0] = p.handZ[1] = NaN; p.trail.fill(0); }
    if (a.kind === 'stand' || a.kind === 'walk' || a.kind === 'keys') {
      resetHands(p); p.bow = 0; p.lean = 0; p.crouch = 0; p.nod = 0; p.look = 0;
    }
    if (a.kind === 'stand') {
      p.legs = 'stand'; p.breath = bs * a.breath[i % n]; p.blink = a.blink.has(i % n) ? 1 : 0;
      if (R.weapon) R.weapon.on = !!m.parts?.weapon;
    } else if (a.kind === 'walk') {
      p.legs = 'walk'; p.stride = ((m.strides ?? 1) * i / n) % 1;
      // stride (17 §5.3): the upright walk reaches 0.5–0.6 H from heel to toe at a contact
      p.halfStride = (m.stride ?? (model.style.tier ? 0.19 : 0.18)) * R.dims.H;
      // hi: the head nods with each step (lowest just after a contact), so the face and hair shading move (17 §5.8)
      // hd: a deeper nod (4-step ramps move fewer tones for the same angle; Q13)
      if (hiFamily(model.style.tier)) p.nod = -(model.style.tier === 'hd' ? 0.03 : 0.015) * Math.cos(2 * 2 * Math.PI * (p.stride - 0.16));
      if (R.weapon) R.weapon.on = !!m.parts?.weapon;
    } else if (a.kind === 'run' || a.kind === 'climb') {
      S.pose(a.kind, loopK, row.turn);
      // run air (17 §5.5): the whole figure leaves the ground between the footfalls (createStates' run is highest at
      // phase 0.33 and 0.83), up to m.air px
      if (a.kind === 'run' && m.air) out.dy = -Math.round(m.air * Math.max(0, Math.cos(2 * 2 * Math.PI * (loopK - 0.33))));
      if (a.kind === 'run' && row.view !== 'side') p.yaw = yawOf(E, row.view, row.facing);   // the run cycle seen end-on
      // tiers (17 §4.5): the run leans but its legs extend: a shallower crouch, so the stance leg straightens at a contact
      if (a.kind === 'run' && model.style.tier) p.crouch *= 0.3;
    } else if (a.kind === 'states') {
      const it = m.seq[i], st = typeof it === 'string' ? { state: it } : it;
      S.pose(st.state, st.k ?? 0, row.turn);
    } else if (a.kind === 'keys') {
      const k = m.keys[i], H = R.H;
      p.legs = 'stand';
      if (k.hands) { p.hands[0] = H2(k.hands[0], H); p.hands[1] = H2(k.hands[1], H); p.hands[2] = H2(k.hands[2], H); p.hands[3] = H2(k.hands[3], H); }
      if (k.handsZ && p.handZ) { p.handZ[0] = H2(k.handsZ[0], H); p.handZ[1] = H2(k.handsZ[1], H); }
      p.bow = k.bow ?? 0; p.lean = k.lean ?? 0; p.crouch = k.crouch ?? 0; p.nod = k.nod ?? 0; p.look = k.look ?? 0;
      p.blink = k.blink ? 1 : 0;
      if (R.weapon) { R.weapon.on = !!(k.parts?.weapon ?? m.parts?.weapon); R.weapon.smear = k.smear ?? 0; }
      out.dx = (k.dx ?? 0) * row.turn; out.flash = k.flash ?? 0;
    }
    // a held stoop (body.options.stoop): the upper body bends forward at the hips in stand, walk and keys (on top of
    // a key's own bow); the head follows the bend (body.js: 0.6 of it)
    const stoop = mod ? 0 : model.body.options.stoop ?? 0;
    if (stoop && (a.kind === 'stand' || a.kind === 'walk' || a.kind === 'keys')) p.bow += stoop;
    if (R.weapon?.staff && R.weapon.on && (a.kind === 'stand' || a.kind === 'walk')) staffPlan(R, a.kind === 'walk');
  } else if (plan === 'quadruped') {
    p.blink = 0; p.breath = 0; p.head = 0; p.ear = 0; p.look = 0; p.tail = 0; p.pitch = 0; p.lift = 0;
    const sw = Math.sin(2 * Math.PI * i / n);
    if (a.kind === 'stand') { p.mode = 'stand'; p.breath = bs * a.breath[i % n]; p.blink = a.blink.has(i % n) ? 1 : 0; p.tail = (m.tail ?? 0.5) * sw; }
    else if (a.kind === 'walk') { p.mode = 'walk'; p.stride = ((m.strides ?? 1) * i / n) % 1; p.tail = (m.tail ?? 0.3) * sw; }
    else if (a.kind === 'keys') {
      const k = m.keys[i];
      p.mode = 'free'; p.feet.fill(0);
      p.pitch = k.pitch ?? 0; p.lift = k.lift ?? 0; p.head = k.head ?? 0; p.tail = k.tail ?? 0; p.ear = k.ear ?? 0; p.look = k.look ?? 0;
      p.blink = k.blink ? 1 : 0;
      out.dx = (k.dx ?? 0) * row.turn; out.flash = k.flash ?? 0;
    }
  } else if (plan === 'plan') {
    p.blink = 0; p.breath = 0;
    if (a.kind === 'stand') { p.mode = 'stand'; p.breath = bs * a.breath[i % n]; p.blink = a.blink.has(i % n) ? 1 : 0; }
    else if (a.kind === 'walk') { p.mode = 'walk'; p.stride = ((m.strides ?? 1) * i / n) % 1; }
    else if (a.kind === 'keys') {
      const k = m.keys[i];
      p.mode = 'stand'; p.crouch = k.crouch ?? 0; p.lean = k.lean ?? 0; p.nod = k.nod ?? 0; p.look = k.look ?? 0; p.bob = k.bob ?? 0;
      p.blink = k.blink ? 1 : 0;
      out.dx = (k.dx ?? 0) * row.turn; out.flash = k.flash ?? 0;
    }
    if (a.kind !== 'keys') { p.crouch = 0; p.lean = 0; p.nod = 0; p.look = 0; p.bob = 0; }
  }
  return out;
}

/**
 * 1-frame-lag secondary motion: before frame i the previous frame (i − 1; the last one before frame 0 of a loop) is
 * posed and built once to read where the head and the chest were; the trail is that place minus this frame's (rest px,
 * the root's dx included), so long hair, a ponytail, a hat tip and a skirt's hem follow one frame late.
 */
function trailer(E, model, rig, row, mod, S) {
  const a = row.anim, n = a.frames, R = rig.R, J = R.J, H = R.H, lim = 0.08 * H, prev = new Float64Array(4);
  const clamp = (v) => (v < -lim ? -lim : v > lim ? lim : v);
  const place = (i, out) => {
    const { dx, dy } = applyPose(E, model, rig, row, i, mod, S);
    R.build();
    const d = dx * row.turn;
    out[0] = J.headU + d; out[1] = J.headV - dy; out[2] = J.chestU + d; out[3] = J.chestV - dy;
  };
  const cur = new Float64Array(4);
  let on = false;
  const f = (i) => {
    const pi = i > 0 ? i - 1 : a.loop ? n - 1 : -1;
    on = pi >= 0;
    if (on) place(pi % n, prev);
  };
  f.apply = (dx, dy = 0) => {
    if (!on) return;
    const d = dx * row.turn;
    R.build(); cur[0] = J.headU + d; cur[1] = J.headV - dy; cur[2] = J.chestU + d; cur[3] = J.chestV - dy;
    const p = R.pose;
    p.trail[0] = clamp(prev[0] - cur[0]); p.trail[1] = clamp(prev[1] - cur[1]);
    p.trail[2] = clamp((prev[2] - cur[2]) * 0.6); p.trail[3] = clamp((prev[3] - cur[3]) * 0.6);
  };
  return f;
}

/**
 * Render one cell. drawFn gets EDGE pivot coordinates inside a buffer with a margin on every side, so pixels that
 * leave the cell are counted (gate fits-cell) instead of being clipped away silently.
 * `outline` (style.outlineMode colour / selective): the silhouette is recoloured before the hit-flash tint, which is
 * then applied per pixel (the figures draw opaque rects, so that equals tinting each rect).
 */
function renderCell(E, cell, pivot, drawFn, tint, outline) {
  const [w, h] = cell, M = Math.max(w, h), W = w + 2 * M, H = h + 2 * M;
  const buf = E.createUiBuffer(W, H);
  const drawTint = outline ? null : tint;
  const target = { batch: { style() {}, rect: (x, y, rw, rh, c, al) => buf.rect(x, y, rw, rh, drawTint ? drawTint(c) : c, al) }, fx: null, time: 0 };
  drawFn(target, M + pivot[0], M + pivot[1]);
  if (outline) {
    recolourOutline(buf.data, W, H, outline.mode, outline.light, outline.ix);
    if (tint) {
      const d = buf.data;
      for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = tint((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); d[i] = (c >> 16) & 255; d[i + 1] = (c >> 8) & 255; d[i + 2] = c & 255; }
    }
  }
  const data = new Uint8Array(w * h * 4);
  let overflow = 0, border = 0, lowest = -1, alphaOdd = 0, opaque = 0;
  const src = buf.data;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = (y * W + x) * 4, al = src[s + 3];
    if (!al) continue;
    const cx = x - M, cy = y - M;
    if (cx < 0 || cy < 0 || cx >= w || cy >= h) { overflow++; continue; }
    const d = (cy * w + cx) * 4;
    data[d] = src[s]; data[d + 1] = src[s + 1]; data[d + 2] = src[s + 2]; data[d + 3] = al;
    opaque++;
    if (al !== 255) alphaOdd++;
    if (cx === 0 || cy === 0 || cx === w - 1 || cy === h - 1) border++;
    if (cy > lowest) lowest = cy;
  }
  return { data, overflow, border, lowest, alphaOdd, opaque };
}

/**
 * Render rows (in the given order) → array aligned with model.rows: { frames: [cell…], seam: cell | null, dropped }.
 * @param {any} E @param {any} model @param {number[]} [order] row indices to render, in this order
 */
export async function renderRows(E, model, order) {
  const mod = await loadModule(model.module);
  const out = new Array(model.rows.length);
  const outline = parseHex(model.style.outline);
  const mode = model.style.outlineMode ?? 'ink';
  const post = mode === 'ink' ? null : { mode, light: model.style.light, ix: outlineIndex(rampsOf(E, model.style), outline) };
  for (const ri of order ?? model.rows.map((_, i) => i)) {
    const row = model.rows[ri], a = row.anim;
    E.setFrame(model.cell[0], model.cell[1], model.style.unit);
    const rig = makeRig(E, model, mod);
    const S = model.body.plan === 'biped' && ['run', 'climb', 'states'].includes(a.kind) ? E.createStates(rig.R, model.style.tier ? { runReach: 1 } : undefined) : null;   // tiers: the run legs extend (17 §4.6)
    let dropped = 0;
    // secondary motion (hi tier bipeds, 15 §3): hair ends and a hem trail the head / chest of the previous frame
    const lag = model.body.plan === 'biped' && !mod && hiFamily(model.style.tier) ? trailer(E, model, rig, row, mod, S) : null;
    const one = (i) => {
      // a smear key: where the blade tip was on the frame before (posed and built once, like the lag)
      const wst = rig.R?.weapon, sk = a.kind === 'keys' ? a.motion.keys[i % a.frames]?.smear ?? 0 : 0;
      if (wst) wst.prev = null;
      if (wst && sk > 0 && (i > 0 || a.loop)) {
        const back = sk >= 1 ? 1 : 2, pi = i - back >= 0 ? i - back : a.loop ? i - back + a.frames : 0;   // a tail reaches back to the sweep's start
        applyPose(E, model, rig, row, pi, mod, S);
        rig.R.build();
        wst.prev = wst.on ? Float64Array.from(wst.tip) : null;
      }
      if (lag) lag(i);
      const { dx, dy, flash } = applyPose(E, model, rig, row, i, mod, S);
      if (lag) lag.apply(dx, dy);
      if (wst?.prev) { rig.R.build(); wst.tip0 = Float64Array.from(wst.tip); }   // this frame's tip, for a smear drawn behind
      const tint = flash > 0 ? (c) => flashColor(c, flash, outline) : null;
      const cell = renderCell(E, model.cell, model.pivot, (t, px, py) => rig.draw(t, px + dx, py + dy), tint, post);
      if (rig.R?.detail) cell.accents = rig.R.accents;   // hd: the 1 px accents the detail pass meant (Q5)
      const st = rig.R.fig?.stats?.();
      if (st) dropped += st.dropped;
      return cell;
    };
    const frames = [];
    for (let i = 0; i < a.frames; i++) frames.push(one(i));
    // the loop seam: t = T drawn with the same rig after the last frame must equal frame 0 (continuous motions only)
    const seam = a.loop && ['stand', 'walk', 'run', 'climb'].includes(a.kind) ? one(a.frames) : null;
    out[ri] = { frames, seam, dropped };
  }
  return out;
}

/**
 * A fresh rig of the model standing still in `view` (facing right), built once: the quality report reads its joints,
 * eyes and figure grid (15 §2 Q1–Q4). Null for a custom module.
 * @param {any} E @param {any} model @param {string} view
 */
export function standingRig(E, model, view) {
  if (model.module) return null;
  E.setFrame(model.cell[0], model.cell[1], model.style.unit);
  const rig = makeRig(E, model, null), R = rig.R, p = R.pose;
  if (rig.tiny || !R.build) return null;
  p.yaw = yawOf(E, view, 'r'); p.turn = 1; p.blink = 0; p.breath = 0;
  if (model.body.plan === 'biped') { p.legs = 'stand'; resetHands(p); p.bow = 0; p.lean = 0; p.crouch = 0; p.nod = 0; p.look = 0; }
  else p.mode = 'stand';
  R.build();
  if (R.detail) R.detail();
  return R;
}
