// CPU renderer (Node, no browser): figure-kit rigs drawn into createUiBuffer cells (V-07: pixel-identical to the GPU
// albedo). Isolation rules (05 §3, §4.2): setFrame(cellW, cellH, style.unit) before every row, a FRESH rig for every
// row (animation × view × facing), the rig drawn at (pivot.x, pivot.y − 1) because the pivot is an edge coordinate.
import { applyPatches } from './patch.mjs';
import { spinCell } from './spin.mjs';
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
function blade(len, st, wd = 1) {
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
    if (st.mug) { mug(fig, J, len, st); return; }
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
    fig.capsuleZ(gu - du * 0.15, gv - dv * 0.15, hz - dz * 0.15, st.tip[0], st.tip[1], st.tip[2], 1.3 * wd, 0.9 * wd, fig.part.blade);
    fig.capsuleZ(gu - du * 0.05, gv - dv * 0.05, hz - dz * 0.05, gu - du * 0.05, gv - dv * 0.05, hz - dz * 0.05, 1.2, 1.2, fig.part.hilt);
    if (wd > 1) {                                       // a broad blade gets a cross-guard and a grip behind the hand
      const eu = du / dl, ev = dv / dl, gx = gu + eu * 2.6, gy = gv + ev * 2.6, gl = 2.1 * wd;
      fig.capsule(gx - ev * gl, gy + eu * gl, gx + ev * gl, gy - eu * gl, 0.9, 0.9, fig.part.hilt);
      fig.capsule(gu - eu * 1.5, gv - ev * 1.5, gu - eu * 4, gv - ev * 4, 0.9, 1.2, fig.part.hilt);
    }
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
 * A hair bun (body.options.bun, its radius / H): a round knot of the hair high on the back of the head, turned with the
 * head (J.headU/V; the head's tilt read from the neck), drawn after the head so it rises over the crown seen from the
 * front and sits behind it in profile.
 */
function bun(fig, J, r) {
  const hr = J.headR, a = Math.atan2(J.headU - J.neckU, J.headV - J.neckV) - Math.atan2(0.02 * J.H, hr + 0.02 * J.H);
  const lu = -hr * 0.35, lv = hr * 1.05, c = Math.cos(a), s = Math.sin(a);
  fig.z(0); fig.solid(1);
  fig.ellipse(J.headU + lu * c + lv * s, J.headV - lu * s + lv * c, r, r * 0.9, fig.part.hair, -a);
  fig.solid(0);
}

/**
 * A mug in the near hand (body.weapon.hold "mug"; len = its height / H): an upright cup (part blade, the weapon ramp)
 * with a rim (part hilt: froth, a lid, the hilt ramp) beside the palm, toward the front in profile and outward from the
 * front or the back, so the hand stays in sight. The hand hangs and swings as it would without it.
 */
function mug(fig, J, len, st) {
  const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], dl = Math.hypot(du, dv) || 1;
  const g = (st.la ? Math.min(1, (st.la * 0.96) / dl) : 1) + (st.rHand * 0.7) / dl;
  const hz0 = st.handZ[0], hz = hz0 === hz0 ? hz0 : J.sz, r = Math.max(1.2, len * 0.42);
  const cu = J.elU[0] + du * g + st.rHand * 0.5 + r * 0.6, cv = J.elV[0] + dv * g, z = hz + Math.sign(hz || 1) * st.rHand * 0.6;
  const h0 = cv - len * 0.45, h1 = cv + len * 0.45;
  st.grip[0] = cu; st.grip[1] = cv; st.grip[2] = z;
  st.tip[0] = cu; st.tip[1] = h1; st.tip[2] = z;
  fig.z(z);
  fig.capsuleZ(cu, h0 + r * 0.5, z, cu, h1 - r * 0.5, z, r, r, fig.part.blade);
  fig.capsuleZ(cu, h1, z, cu, h1, z, r * 0.95, r * 0.95, fig.part.hilt);
  fig.z(0);
  mugHandle(fig);
}

/**
 * The mug's handle: a loop 2 px out from the cup on the side away from the body (forward in profile, outward seen
 * end-on), 3 rows tall a row under the rim, its middle left open. Put in whole grid cells next to the cup's drawn
 * cells (a shape this small would not keep its hole through the rasteriser); the outline pass then draws it.
 */
function mugHandle(fig) {
  const G = fig.G, gp = G.part, gw = G.w, id = fig.part.blade, edge = new Map();
  let y0 = Infinity, y1 = -Infinity, xa = Infinity, xb = -Infinity;
  for (let y = 1; y < G.h - 1; y++) for (let x = 1; x < gw - 1; x++) {
    if (gp[y * gw + x] !== id) continue;
    if (y < y0) y0 = y; if (y > y1) y1 = y; if (x < xa) xa = x; if (x > xb) xb = x;
  }
  if (y1 - y0 < 3) return;
  const side = Math.abs(fig.turn) <= 0.34 ? ((xa + xb) / 2 >= G.ox ? 1 : -1) : fig.facing;
  for (let y = y0; y <= y1; y++) {
    let e = side > 0 ? -Infinity : Infinity;
    for (let x = xa; x <= xb; x++) if (gp[y * gw + x] === id) e = side > 0 ? Math.max(e, x) : Math.min(e, x);
    edge.set(y, e);
  }
  const ya = y0 + 1, yb = ya + 2, out = side > 0 ? Math.max(edge.get(ya), edge.get(yb)) + 2 : Math.min(edge.get(ya), edge.get(yb)) - 2;
  for (const y of [ya, yb]) for (let x = edge.get(y) + side; x * side <= out * side; x += side) G.put(x, y, id);
  G.put(out, ya + 1, id);
}

/**
 * The plan of a held staff in stand and walk (body.weapon.hold "staff"): built once with the hands hanging to read the
 * feet and the hips, the staff's foot is put on the ground ahead of the body (standing: 0.28 H; walking: 0.25 H ahead
 * of the far foot, so it is planted and lifted with that foot, opposite the near leg like a cane). The near hand takes
 * hold of it at a steady place: the wrist goes STAFF_GRIP (0.54) of its length up the staff from its foot, the staff
 * leaning a little back toward the body (STAFF_LEAN), and a palm higher, so the palm closes over it at about 0.55–0.6.
 */
const STAFF_GRIP = 0.54, STAFF_LEAN = -0.05;
function staffPlan(R, walk, len) {
  const st = R.weapon, J = R.J, H = R.H, p = R.pose, rest = R.dims.shoe + 0.3, r = Math.max(0.9, 0.018 * H);
  R.build();
  const lift = walk ? Math.max(0, J.footV[1] - rest) : 0;
  st.foot[0] = walk ? J.footU[1] + 0.25 * H : 0.28 * H;
  st.foot[1] = r + 0.3 + lift * 0.6;
  // the wrist a palm above the grip: the staff runs through the middle of the palm, rHand × 0.7 down the forearm
  const g = STAFF_GRIP * len, n = Math.hypot(STAFF_LEAN, 1);
  p.hands[0] = st.foot[0] + (STAFF_LEAN / n) * g; p.hands[1] = st.foot[1] + g / n + st.rHand * 0.7;
}

/**
 * The garment polygons below the hips (body.options.stoop, skirtSwing, hemFall). body.js draws the top garment (part body: from
 * the shoulders over the waist to the hem) and a front panel (part over) as polygons; they are taken as drawn and
 * only their corners below the hip line change (the shapes above the hips, the ellipses and every other part stay):
 * - stoop: body.js bends both about the hips with pose.bow, so a long robe's hem would swing back and tilt (its front
 *   corner under the ground). Each corner below the hips is turned back about them (the bend undone there; the hips'
 *   drop kept), so the cloth falls plumb from the bent waist.
 * - skirtSwing (k): a skirt's hem opens with the stride. In a view with a side (not end-on) the top garment's front
 *   corner below the hips moves forward by k × how far the leading foot reaches past the standing stance, its back
 *   corner back by k × the trailing foot's reach, so the hem follows the legs instead of hanging as one stiff bell.
 * - hemFall (f): in a view with a side, the top garment's corners below the hips that reach behind the hip width come
 *   back by f of that reach, so a long coat hangs down from the back (a hunched back) instead of spreading behind.
 * Polygons come in with up to 32 corners (hunch() splits their edges).
 */
function garment(R, o) {
  const fig = R.fig, J = R.J, body = R.part.body, ids = [body, R.part.over].filter((x) => x > 0), poly = fig.poly;
  const US = new Float64Array(32), VS = new Float64Array(32), k = o.skirtSwing ?? 0, s0 = 0.065 * R.H;
  const f = o.hemFall ?? 0, hw = R.dims.hw;
  fig.poly = (us, vs, n, id) => {
    const b = o.stoop ? J.bow : 0, side = Math.abs(fig.turn) > 0.34;
    if ((!b && !((k || f) && side)) || !ids.includes(id) || n > 32) return poly(us, vs, n, id);
    const c = Math.cos(b), s = Math.sin(b), hip = J.hipV;
    const lead = Math.max(0, Math.max(J.footU[0], J.footU[1]) - s0), trail = Math.max(0, -Math.min(J.footU[0], J.footU[1]) - s0);
    for (let i = 0; i < n; i++) {
      const du = us[i] * c - (vs[i] - hip) * s, dv = us[i] * s + (vs[i] - hip) * c;
      if (dv >= 0) { US[i] = us[i]; VS[i] = vs[i]; continue; }
      US[i] = b ? du : us[i]; VS[i] = b ? dv + hip : vs[i];
      if (k && side && id === body) US[i] += US[i] > 0 ? k * lead : -k * trail;
      if (f && side && US[i] < -hw) US[i] = -hw + (US[i] + hw) * (1 - f);
    }
    return poly(US, VS, n, id);
  };
}

/**
 * A hunched upper back (body.options.hunch, h 0..1). body.js bends a body only at the hips (pose.bow) and nods the head;
 * an old figure's back curves in the upper spine and the neck instead. Every shape body.js draws (capsules, ellipses,
 * polygons, limbs) and every rest point it or the detail pass maps (fig.at: the eyes, the face marks, the hair clumps)
 * goes through one deformation of the posed rest space, so the figure stays one consistent body:
 * - the spine bends forward about a pivot a third of the way from the waist to the shoulders, by an angle that grows
 *   with the height over the pivot to 0.75 h rad at the shoulders (a curve, not a kink; the lower back keeps the
 *   hips' own bend only);
 * - the shoulders rise 0.06 h H along the bent spine (hunched); the neck and the head drop 0.12 h H and jut 0.06 h H
 *   forward, level (the neck hidden): from the front the head is lower and overlaps the shoulders, in profile it hangs
 *   ahead of them;
 * - the head turns back up 0.6 of the curve about the neck, so the face looks ahead, not at the ground; the head's own
 *   parts (head, face, hair, hat) move as one piece with it;
 * - polygon edges are split (4 pieces at most, 32 corners), so the straight back of the top garment bends with the curve;
 * - a rounded mass of the top garment over the upper back (hump.draw): see there.
 * A hanging arm moves with its shoulder; a hand on a target (keys, a staff) keeps it, and hands are drawn from the
 * solved arm. Below the pivot nothing moves. The weapon parts are not deformed (a staff stays straight).
 */
function hunch(R, o, hump) {
  const fig = R.fig, J = R.J, P = R.part, H = R.H, h = o.hunch, pose = R.pose;
  const hr = R.dims.headR, shV0 = H - 2 * hr - 0.01 * H, hipV0 = R.dims.hipV, hemV = Math.max(0.5, (o.hem ?? 0.36) * H);
  const waistV = Math.max(hipV0 + 0.04 * H, hemV + 0.02 * H), sh0 = shV0 - 0.05 * H - hipV0;
  // spine heights over the hips at rest: the pivot, where the curve is full (the shoulders), the neck
  const s0 = waistV + 0.3 * (shV0 - waistV) - hipV0, L = sh0 - s0, Ln = shV0 - hipV0 - s0;
  const A = 0.75 * h, raise = 0.06 * H * h, sink = 0.12 * H * h, jut = 0.06 * H * h, back = 0.6 * A;
  // hands are drawn from a solved limb's joints (already bent); the weapon stays straight
  const skip = new Set([P.blade, P.hilt, P.smear, P.handNear, P.handFar, P.handMid].filter((x) => x > 0));
  // the head's own parts move as one piece with it (long hair hanging to the neck is not stretched by the curve)
  const rigid = new Set([P.head, P.face, P.hair, P.hat].filter((x) => x > 0));
  const armOf = new Map([[P.armNear, 0], [P.armFar, 1], [P.armMid, 1]].filter(([k]) => k > 0));
  const ramp = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x);
  const O = new Float64Array(2);
  let P0 = 0, P1 = 0, sb = 0, cb = 1, b = 0, nx = 0, ny = 0, off = 0, dirty = true, raw = 0, rg = false, eo = false, low = false;
  // the frame of this build, read once the shoulders are placed (body.js up(): the hips' drop and bend, and the ride
  // and the breath it adds above the hips, read back from the far shoulder's height along the spine)
  const frame = () => {
    dirty = false;
    b = J.bow; sb = Math.sin(b); cb = Math.cos(b);
    off = J.shU[1] * sb + (J.shV[1] - J.hipV) * cb - sh0;
    P0 = (s0 + off) * sb; P1 = J.hipV + (s0 + off) * cb;
    eo = false; move(P0 + Ln * sb, P1 + Ln * cb, false); nx = O[0]; ny = O[1];
    eo = Math.abs(fig.turn) <= 0.34;
  };
  // seen end-on (front, back) depth along u turns into width, so a point turned about the pivot by its depth would rise
  // on the back's side of the figure and sink on the chest's (one shoulder high, the other low, square corners). There
  // every point moves instead as the spine does at its height: the shoulders rise together and stay round, the head
  // (and everything above the neck) moves as one piece
  const sHead = Ln + 0.05 * H;
  /** a posed rest point → O; returns the angle it turned (for an ellipse's tilt) */
  function move(u, v, head = true) {
    if (dirty) frame();
    if (!eo || raw) return bend(u, v, head);
    const sp = (u - P0) * sb + (v - P1) * cb, sq = rg || sp > sHead ? sHead : sp, su = P0 + sq * sb, sv = P1 + sq * cb;
    bend(su, sv, head);
    O[0] += u - su; O[1] += v - sv;
    return 0;
  }
  function bend(u, v, head) {
    const x = u - P0, y = v - P1, sp = x * sb + y * cb, s = rg ? Math.max(sp, Ln + 0.05 * H) : sp;
    if (s <= 0 || raw) { O[0] = u; O[1] = v; return 0; }
    const th = A * Math.min(1, s / L), c = Math.cos(th), sn = Math.sin(th);
    // the shoulders rise along the bent spine; the neck and the head instead drop and jut forward (level, not along it)
    const wn = ramp((s - (Ln - 0.01 * H)) / (0.05 * H)), d = raise * ((low ? 0 : ramp((s - (L - 0.1 * H)) / (0.1 * H))) - wn);
    O[0] = P0 + x * c + y * sn + d * Math.sin(b + th) + jut * wn; O[1] = P1 - x * sn + y * c + d * Math.cos(b + th) - sink * wn;
    if (!head || s <= Ln) return th;
    // the head turns back up about the neck
    const w = ramp((s - Ln) / (0.04 * H)), t = -back * w, ct = Math.cos(t), st = Math.sin(t), ex = O[0] - nx, ey = O[1] - ny;
    O[0] = nx + ex * ct + ey * st; O[1] = ny - ex * st + ey * ct;
    return th + t;
  }
  const { capsule, capsuleZ, ellipse, poly, limb, limbZ, at, begin } = fig;
  const US = new Float64Array(32), VS = new Float64Array(32);
  fig.begin = (...a) => { dirty = true; return begin(...a); };
  fig.at = (u, v, out) => { move(u, v); return at(O[0], O[1], out); };
  fig.capsule = (u0, v0, u1, v1, r0, r1, id) => {
    if (raw || skip.has(id)) return capsule(u0, v0, u1, v1, r0, r1, id);
    rg = rigid.has(id); move(u0, v0); const a0 = O[0], b0 = O[1]; move(u1, v1); rg = false;
    return capsule(a0, b0, O[0], O[1], r0, r1, id);
  };
  fig.capsuleZ = (u0, v0, z0, u1, v1, z1, r0, r1, id) => {
    if (raw || skip.has(id)) return capsuleZ(u0, v0, z0, u1, v1, z1, r0, r1, id);
    rg = rigid.has(id); move(u0, v0); const a0 = O[0], b0 = O[1]; move(u1, v1); rg = false;
    return capsuleZ(a0, b0, z0, O[0], O[1], z1, r0, r1, id);
  };
  fig.ellipse = (u, v, ru, rv, id, tilt = 0) => {
    if (raw || skip.has(id)) return ellipse(u, v, ru, rv, id, tilt);
    rg = rigid.has(id); const th = move(u, v); rg = false;
    return ellipse(O[0], O[1], ru, rv, id, tilt - th);
  };
  fig.poly = (us, vs, n, id) => {
    if (raw || skip.has(id) || n > 16) return poly(us, vs, n, id);
    // each edge in q pieces (the figure takes 32 corners), so a straight back bends into the curve
    const q = Math.min(4, Math.floor(32 / n));
    let m = 0;
    rg = rigid.has(id);
    for (let i = 0; i < n; i++) {
      const j = i + 1 < n ? i + 1 : 0;
      for (let k = 0; k < q; k++) { move(us[i] + ((us[j] - us[i]) * k) / q, vs[i] + ((vs[j] - vs[i]) * k) / q); US[m] = O[0]; VS[m++] = O[1]; }
    }
    rg = false;
    return poly(US, VS, m, id);
  };
  // a limb: the root moves; a hanging hand moves with it, a hand on a target is deformed in place (inside, the limb's
  // own capsules are drawn as solved)
  const E4 = new Float64Array(4);
  const ends = (u0, v0, tu, tv, id) => {
    // end-on an arm hangs from the shoulder's own height: the raised mass over it is the dome (hump.draw)
    low = eo && armOf.has(id); move(u0, v0); low = false; E4[0] = O[0]; E4[1] = O[1];
    const i = armOf.get(id), hang = i !== undefined && pose.hands[2 * i] !== pose.hands[2 * i];
    if (hang) { E4[2] = tu + E4[0] - u0; E4[3] = tv + E4[1] - v0; } else { move(tu, tv); E4[2] = O[0]; E4[3] = O[1]; }
  };
  fig.limb = (u0, v0, tu, tv, l1, l2, bend, r0, r1, r2, id) => {
    ends(u0, v0, tu, tv, id); raw++;
    try { return limb(E4[0], E4[1], E4[2], E4[3], l1, l2, bend, r0, r1, r2, id); } finally { raw--; }
  };
  fig.limbZ = (u0, v0, z0, tu, tv, tz, l1, l2, bend, r0, r1, r2, id) => {
    ends(u0, v0, tu, tv, id); raw++;
    try { return limbZ(E4[0], E4[1], z0, E4[2], E4[3], tz, l1, l2, bend, r0, r1, r2, id); } finally { raw--; }
  };
  // the hump: an ellipse of the top garment over the upper spine's back, solid like the torso (posed like body.js up(),
  // then bent with the rest). In a side view it rounds the back of the top garment (body layer, part body); seen from
  // behind it is its own part drawn over the head's lower half (front layer, part hump: no folds), so the head sinks
  // behind the rounded back. From the front only a low dome of it shows, beside the head (below).
  const bw = o.build ?? 1, ra = Math.max(1, 0.046 * H * (o.limbs ?? 1)), sz = R.dims.sw + 0.9 * ra;
  hump.draw = (layer) => {
    const side = Math.abs(fig.turn) > 0.34, behind = !side && fig.front < -0.2, ahead = !side && fig.front > 0.2;
    if (ahead && layer === 'body') {
      // from the front the raised upper back shows behind the head as one low dome from shoulder to shoulder (part
      // hump: the top garment's ramp, one mass with it): the shoulders slope round into the neck instead of ending in
      // square tops. Drawn once the shoulders are placed, so it fills only cells still empty (behind the far arm and the
      // torso; the head and the near arm come after it)
      if (dirty) frame();
      const G = fig.G, put = G.put, gp = G.part, gw = G.w;
      const u = -0.02 * H, dv = sh0 + off, ru = 0.1 * H * bw;
      G.put = (x, y, id) => { if (!gp[y * gw + x]) put(x, y, id); };
      try {
        fig.z(0); fig.solid((sz + 0.5 * ra) / ru);
        fig.ellipse(u * cb + dv * sb, J.hipV - u * sb + dv * cb, ru, 0.09 * H, P.hump, -b);
      } finally { G.put = put; fig.solid(0); }
      return;
    }
    if (!(side && layer === 'body') && !(behind && layer === 'front')) return;
    if (dirty) frame();
    const u = (side ? -0.1 : -0.06) * H * bw, dv = sh0 + (side ? -0.05 : -0.08) * H + off;
    fig.z(0); fig.solid(1.15 * bw);
    fig.ellipse(u * cb + dv * sb, J.hipV - u * sb + dv * cb, (side ? 0.09 : 0.13) * H * bw, (side ? 0.09 : 0.12) * H, side ? P.body : P.hump, -b);
    fig.solid(0);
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
  if (st.sweep !== 'short' && !within(tu) && !within(tu - 2 * Math.PI * Math.sign(tu || 1))) tb = tb >= 0 ? tb - 2 * Math.PI : tb + 2 * Math.PI;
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
        staff: body.weapon?.hold === 'staff', mug: body.weapon?.hold === 'mug', foot: new Float64Array([NaN, NaN]), rHand: Math.max(1.1, 0.05 * (o.H ?? 30) * (o.handSize ?? o.limbs ?? 1)) },
      w = body.weapon, parts = {};
    let add;
    if (w) {
      // the smear: the weapon ramp's three lightest steps (a swept blur reads lighter than the blade)
      if (!style.legacy && !st.staff && !st.mug) { const r = RA[w.ramp]; parts.smear = { ramp: r.slice(Math.max(0, r.length - 3)), layer: 'front' }; }
      parts.blade = { ramp: RA[w.ramp], layer: 'front' };
      parts.hilt = { ramp: RA[w.hilt ?? w.ramp], layer: 'front' };
      st.len = Math.round(o.H * w.len);
      add = blade(st.len, st, w.width);
    }
    // hunch: the rounded upper back (hunch() fills in hump.draw once the rig exists); bun: a knot of hair on the head
    const hump = { draw: null };
    if (o.hunch) parts.hump = { ramp: ramp('top'), layer: 'front', join: 'body' };
    if (o.hunch || o.bun) {
      const prev = add;
      add = (fig, J, layer) => {
        if (hump.draw) hump.draw(layer);
        if (o.bun && layer === 'head' && fig.part.hair > 0) bun(fig, J, o.bun * J.H);
        if (prev) prev(fig, J, layer);
      };
    }
    const opts = { ...o, outline, light, parts, add };
    if (typeof o.brow === 'string') opts.brow = parseHex(o.brow);
    if (o.face && typeof o.face === 'object') {      // FaceOptions: "#rrggbb" → 0xRRGGBB (false stays: no white / mouth)
      opts.face = Object.fromEntries(Object.entries(o.face).map(([k, v]) => [k, typeof v === 'string' ? parseHex(v) : v]));
    }
    for (const role of ['skin', 'top', 'legs', 'shoes', 'hair', 'over', 'hat']) { const r = ramp(role); if (r) opts[role] = r; }
    const R = E.createBiped(opts);
    if (o.stoop || o.skirtSwing || o.hemFall) garment(R, o);
    if (o.hunch) hunch(R, o, hump);
    st.handZ = R.pose.handZ; st.la = R.dims.la;
    R.weapon = st;
    // tier hd (D-29): the detail pass re-tones every built grid before it is drawn; other tiers draw what they drew
    if (style.tier === 'hd') {
      const ctx = { ramps: RA, body, style, outline };
      detailColors(R, ctx);
      R.detail = () => { applyDetail(R, ctx); if (body.patches) applyPatches(R, ctx, body.patches); };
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

const resetHands = (p) => { p.hands[0] = p.hands[1] = p.hands[2] = p.hands[3] = NaN; p.feet[0] = p.feet[1] = p.feet[2] = p.feet[3] = NaN; };
/** feet [near u, far u] (share of H, + = ahead) on the ground: a stance */
const feetAt = (p, f, H) => { p.feet[0] = H2(f[0], H); p.feet[1] = f[0] === null ? NaN : 0; p.feet[2] = H2(f[1], H); p.feet[3] = f[1] === null ? NaN : 0; };
/** a stand's own attitude (motion.pose): where the hands are, the stance, the bend; the breath rides on it */
function held(p, k, H) {
  if (k.hands) for (let j = 0; j < 4; j++) p.hands[j] = H2(k.hands[j], H);
  if (k.handsZ && p.handZ) { p.handZ[0] = H2(k.handsZ[0], H); p.handZ[1] = H2(k.handsZ[1], H); }
  if (k.feet) feetAt(p, k.feet, H);
  p.bow = k.bow ?? 0; p.lean = k.lean ?? 0; p.crouch = k.crouch ?? 0; p.nod = k.nod ?? 0; p.look = k.look ?? 0;
}
const H2 = (v, H) => (v === null || v === undefined ? NaN : v * H);

/**
 * Pose rig `rig` for frame i of a row. Returns { dx, flash } for the draw.
 * The pose state is rewritten completely every frame: nothing carries over from the previous frame.
 */
function applyPose(E, model, rig, row, i, mod, S) {
  const a = row.anim, m = a.motion, n = a.frames, R = rig.R, p = R.pose, plan = model.body.plan;
  const out = { dx: 0, dy: 0, flash: 0 };
  const loopK = (i / n) % 1;
  R.show = null;
  R.gait = { v: a.kind === 'run' ? 1 : a.kind === 'walk' ? 0.4 : 0, phase: a.loop ? loopK : 0 };   // for cloth patches (patch.mjs)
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
      if (m.pose) held(p, m.pose, R.H);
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
      if (a.kind === 'run' && m.bow) p.bow += m.bow;
    } else if (a.kind === 'states') {
      const it = m.seq[i], st = typeof it === 'string' ? { state: it } : it;
      S.pose(st.state, st.k ?? 0, row.turn);
    } else if (a.kind === 'keys') {
      const k = m.keys[i], H = R.H;
      p.legs = 'stand';
      if (k.hands) { p.hands[0] = H2(k.hands[0], H); p.hands[1] = H2(k.hands[1], H); p.hands[2] = H2(k.hands[2], H); p.hands[3] = H2(k.hands[3], H); }
      if (k.handsZ && p.handZ) { p.handZ[0] = H2(k.handsZ[0], H); p.handZ[1] = H2(k.handsZ[1], H); }
      if (k.feet) feetAt(p, k.feet, H);
      if (k.feet && k.feetUp) { p.feet[1] = k.feetUp[0] * H; p.feet[3] = k.feetUp[1] * H; }
      R.show = k.show ?? null;
      p.bow = k.bow ?? 0; p.lean = k.lean ?? 0; p.crouch = k.crouch ?? 0; p.nod = k.nod ?? 0; p.look = k.look ?? 0;
      p.blink = k.blink ? 1 : 0;
      if (R.weapon) { R.weapon.on = !!(k.parts?.weapon ?? m.parts?.weapon); R.weapon.smear = k.smear ?? 0; R.weapon.sweep = k.sweep; }
      out.dx = (k.dx ?? 0) * row.turn; out.flash = k.flash ?? 0;
    }
    // a held stoop (body.options.stoop): the upper body bends forward at the hips in stand, walk and keys (on top of
    // a key's own bow); the head follows the bend (body.js: 0.6 of it)
    const stoop = mod ? 0 : model.body.options.stoop ?? 0;
    if (stoop && (a.kind === 'stand' || a.kind === 'walk' || a.kind === 'keys')) p.bow += stoop;
    if (R.weapon?.staff && R.weapon.on && (a.kind === 'stand' || a.kind === 'walk')) staffPlan(R, a.kind === 'walk', R.weapon.len);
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
 * Where the neck was: every frame of the row posed and built once, then for frame i a function (seconds ago) → [u, v]
 * rest px relative to now (u ahead, v up). Hanging cloth follows this path late (patch.mjs `stream`).
 */
function neckTrack(E, model, rig, row, mod, S) {
  const a = row.anim, n = a.frames, R = rig.R, at = [], t = [0];
  for (let i = 0; i < n; i++) {
    const { dx, dy } = applyPose(E, model, rig, row, i, mod, S);
    R.build();
    at.push([R.J.neckU + dx * row.turn, R.J.neckV - dy]);
    t.push(t[i] + a.durs[i] / a.fps);
  }
  const T = t[n];
  const place = (s) => {
    if (a.loop) s = ((s % T) + T) % T; else if (s <= 0) return at[0];
    let i = 0; while (i < n - 1 && t[i + 1] <= s) i++;
    const k = Math.min(1, (s - t[i]) / (t[i + 1] - t[i])), p = at[i], q = at[i + 1 < n ? i + 1 : a.loop ? 0 : i];
    return [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
  };
  return (i) => (ago) => { const f = i % n, p = place(t[f] - ago); return [p[0] - at[f][0], p[1] - at[f][1]]; };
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
    const track = model.body.patches?.some((p) => Object.values(p.views).some((v) => v.stream)) ? neckTrack(E, model, rig, row, mod, S) : null;
    const one = (i) => {
      if (track) rig.R.neckAt = track(i);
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
      const spin = a.kind === 'keys' ? a.motion.keys[i % a.frames]?.spin : 0;
      if (spin) spinCell(cell, model.cell[0], model.cell[1], spin, row.turn < 0 ? -1 : 1, model.pivot[1] - 1);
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
