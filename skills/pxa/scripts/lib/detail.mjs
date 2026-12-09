// Detail pass of tier hd (D-29, 14 §15). Runs on a built biped's figure grid (part id + tone key per cell) after
// R.build() and before R.draw(): it re-tones cells and re-emits the display list, so the upstream engine is not changed
// and the other tiers render byte for byte as before. Every colour it adds is a step of a style ramp (palette gate).
// Sizes scale with H / 48 (the hi tier's base height).
//
// Features: open eyes under a lid line (iris, pupil, white, glint), brows, nose and mouth hints, ear (profile); hair
// strand clusters and a clean-up of 1–2 px hair patches; a V collar; a form turn on the side / back torso (light edge,
// body tone, shadow beside the arm, the underside over the belt); belt buckle and belt edge; sleeve cuffs; knee creases
// and trouser hems; shoe soles and toe caps; hands (thumb and crease, knuckles, finger gap, darker palm) and a fist
// closed over a weapon's hilt; a metal top (14 §15.2–§15.3): a breastplate re-banded per row (front: a centre ridge, rims
// under the neck and over the belt), a belt over it, faulds (lames, rivets), a 2 px specular on the chest, sleeves shaded
// as cylinders across the arm with a pauldron (a dome cut off by a dark line) and a cuff; a belly shaded as a ball; a
// skirt / robe hem trim; an apron (body.ramps.apron); gauntlets (body.ramps.hands) and greaves (body.ramps.greaves);
// hats: a helmet as a sphere with a ridge, a grooved rim, guards and a steady 2 px specular (hair poking over it takes
// its colour), a pointy hat's band, the brim's shadow on the forehead; corner anti-aliasing on the silhouette; a
// clean-up of lone px the pass made.

const A = new Float64Array(2);

/**
 * Gauntlets (body.ramps.hands, 14 §15.3): the hand parts take that ramp in place of the skin (their own colour slots, so
 * the steps and the hand detail stay): the hand's top step (its highlights) the lit plate, not the specular; its base
 * and the step under it the mid tone; the darkest the shadow. A ramp of another length is left alone (spec.mjs warns).
 * Called once on a new rig, before its first build: the engine's own clean-up compares colours, so every frame (the
 * loop's first one too) must see the same ones.
 * @param {any} R built biped (createBiped) @param {{ ramps: Record<string, number[]>, body: any }} ctx
 */
export function detailColors(R, ctx) {
  const fig = R.fig, P = R.part, key0 = fig.info.key0, nSt = fig.info.steps, br = ctx.body.ramps;
  const handsR = br.hands ? ctx.ramps[br.hands] : null;
  if (handsR) for (const nm of ['handNear', 'handFar', 'handMid']) {
    const p = P[nm], n = nSt[p];
    if (p > 0 && n === handsR.length) for (let k = 0; k < n; k++) fig.colors[key0[p] + k] = handsR[k === 0 ? 0 : k === n - 1 ? n - 2 : Math.max(1, k - 1)];
  }
}

/**
 * @param {any} R built biped (createBiped) @param {{ ramps: Record<string, number[]>, body: any, style: any, outline: number }} ctx
 */
export function applyDetail(R, ctx) {
  const fig = R.fig, G = fig.G, P = R.part, W = G.w, Hh = G.h, part = G.part, tone = G.tone, colors = fig.colors;
  const key0 = fig.info.key0, nSt = fig.info.steps, H = R.H, s = H / 48;
  const o = ctx.body.options, RA = ctx.ramps, br = ctx.body.ramps;
  const bb = G.bb;
  R.accents = 0;
  if (bb[2] < bb[0]) return;
  const front = fig.front, turn = fig.turn, facing = fig.facing, endOn = Math.abs(turn) <= 0.34;
  const orig = Uint8Array.from(tone);
  // 1 soft (may be cleaned), 2 intentional (kept), 3 an intended 1 px accent (kept; counted for Q5 when it stays alone)
  const mark = new Uint8Array(W * Hh);
  const key = (c) => { c &= 0xffffff; let k = colors.indexOf(c, 2); if (k < 0) { k = colors.length; colors.push(c); } return k; };
  const ramp = (role) => (br[role] ? RA[br[role]] : null);
  const id = (nm) => P[nm] ?? -1;
  const stepOf = (i) => { const p = part[i]; if (!p || tone[i] === 1) return -1; const k = tone[i] - key0[p]; return k >= 0 && k < nSt[p] ? k : -1; };
  const setStep = (i, p, k, m = 1) => { if (i < 0) return; k = Math.max(0, Math.min(nSt[p] - 1, k)); tone[i] = key0[p] + k; mark[i] = Math.max(mark[i], m); };
  // a step up or down from the cell's own tone (cells already re-coloured, or off their ramp, are left alone)
  const shift = (i, p, d, m = 1) => { const k = i < 0 ? -1 : stepOf(i); if (k >= 0) setStep(i, p, k + d, m); };
  const setCol = (i, c, m = 2) => { if (i < 0) return; tone[i] = key(c); mark[i] = m; };
  const inside = (i) => part[i] && tone[i] !== 1 && part[i - 1] && part[i + 1] && part[i - W] && part[i + W];
  const idx = (x, y) => (x < 1 || y < 1 || x >= W - 1 || y >= Hh - 1 ? -1 : y * W + x);
  const toGrid = (u, v) => { R.at(u, v, A); return [Math.round(A[0] + G.ox), Math.round(A[1] + G.oy)]; };
  const has = (i, ids) => i >= 0 && ids.includes(part[i]) && tone[i] !== 1;
  const J = R.J, outline = ctx.outline;
  const skin = ramp('skin'), hair = ramp('hair') ?? ramp('hat'), skinIds = [id('head'), id('face')].filter((x) => x > 0);
  const sk = (k) => skin[Math.max(0, Math.min(skin.length - 1, k))];
  const faceId = id('face') > 0 ? id('face') : id('head'), headId = id('head');
  const light = (ctx.style.light ?? [-0.55, -0.83]), litX = light[0] < 0 ? -1 : 1;
  // detail colours (style.detail, 14 §15.2): white = the eye whites and glints (its lightest step); accent =
  // a buckle, a hat band (gold-like). A style without them falls back to ramps by name (loadStyle warns)
  const DT = ctx.style.detail ?? {};
  const whiteR = RA[DT.white] ?? RA.hair_white ?? skin, white = whiteR[whiteR.length - 1];
  const accent = RA[DT.accent] ?? RA.gold ?? RA.steel;

  // ---------------------------------------------------------------- hair: strand clusters + sheen band
  const hairId = id('hair');
  if (hairId > 0) {
    const [hx, hy] = toGrid(J.headU, J.headV), hr = J.headR;
    // clumps: angular sectors round a crown above and behind the head centre; a 1 px dark line between clumps (in px,
    // so it stays one unbroken line), a 2 px light streak down the middle of each clump on the lit side
    // (a few big clumps: 5 at 64 px; the gaps only on the lit hair, where they read; the shadow side stays one mass)
    const n = Math.max(4, Math.round(2 + 2.2 * s)), mid = Math.min(nSt[hairId] - 1, 2), sec = (2 * Math.PI) / n;
    const [cxw, cyw] = toGrid(J.headU - J.headR * 0.25, J.headV + J.headR * 0.35);
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (part[i] !== hairId || !inside(i)) continue;
      const k = stepOf(i);
      if (k < 0) continue;
      const dx = x + 0.5 - cxw, dy = y + 0.5 - cyw, rp = Math.hypot(dx, dy), r = Math.hypot(x + 0.5 - hx, y + 0.5 - hy) / hr;
      const a = Math.atan2(dy, dx * (endOn ? 1 : facing)) + rp / hr * 0.7;          // combed: the clumps curve outward
      let f = (a / sec) % 1; if (f < 0) f += 1;
      const dEdge = Math.min(f, 1 - f) * sec * rp, dMid = Math.abs(f - 0.5) * sec * rp;
      // 4-step ramps (hd): only the gaps, on lit hair (a light streak there jumps to the near-white top step)
      const lit = (x + 0.5 - hx) * light[0] + (y + 0.5 - hy) * light[1] > -0.1 * hr;
      if (lit && dEdge < 0.55 && rp > hr * 0.45 && k > 0) setStep(i, hairId, k - 1, 1);
      else if (nSt[hairId] >= 5 && lit && dMid < 1.0 && r > 0.45 && r < 0.9) setStep(i, hairId, Math.max(k, mid) + 1, 1);
    }
  }
  // cluster clean-up: a patch of one tone of 1–2 px inside the hair takes its neighbours' most common tone, so the
  // hair reads as a few big shapes (the engine's tufts on the silhouette are outline cells and stay). Run after the
  // clumps and again after the lone-px clean-up (which can split a patch); the corner AA's 1 px steps on the rim are
  // wanted and stay. Each merge removes a component, so the loop ends.
  const aaCell = new Uint8Array(W * Hh);
  function hairClean() {
    while (hairCleanOnce());
  }
  function hairCleanOnce() {
    if (hairId <= 0) return false;
    let changed = false;
    const seen = new Uint8Array(W * Hh);
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i0 = y * W + x;
      if (seen[i0] || part[i0] !== hairId || !inside(i0)) continue;
      const t0 = tone[i0], comp = [i0];
      seen[i0] = 1;
      for (let c = 0; c < comp.length; c++) for (const d of [-1, 1, -W, W]) {
        const j = comp[c] + d;
        if (!seen[j] && part[j] === hairId && tone[j] === t0 && inside(j)) { seen[j] = 1; comp.push(j); }
      }
      if (comp.length > 2 || comp.some((i) => aaCell[i])) continue;
      const cnt = new Map();
      for (const i of comp) for (const d of [-1, 1, -W, W]) { const j = i + d; if (part[j] === hairId && inside(j) && tone[j] !== t0) cnt.set(tone[j], (cnt.get(tone[j]) ?? 0) + 1); }
      let best = -1, bn = 0;
      for (const [t, c] of cnt) if (c > bn || (c === bn && t < best)) { bn = c; best = t; }
      if (best >= 0) { changed = true; for (const i of comp) { tone[i] = best; mark[i] = Math.max(mark[i], 1); } }
    }
    return changed;
  }
  hairClean();

  // ---------------------------------------------------------------- face: eyes, brows, nose, mouth, ear
  const FM = R.faceMarks;
  const eyes = [];
  let beardAt = null;                                  // the face marks a beard (body.ramps.beard) is placed by
  for (const [e, side] of [[R.eye, -facing], [R.eyeFar, facing]]) if (e.on) eyes.push({ e, side, left: side > 0 ? e.x - (e.w - 1) : e.x });
  if (eyes.length && skin && FM) {
    FM.n = 0;
    const profile = eyes.length === 1 && !endOn;
    const iris = hair ? hair[Math.min(2, hair.length - 1)] : outline, irisD = hair ? hair[Math.min(1, hair.length - 1)] : outline;
    const skinK = (k) => key0[faceId] + Math.max(0, Math.min(nSt[faceId] - 1, k));
    const baseFace = (() => { let best = -1, n = 0; const cnt = new Map(); for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === faceId && tone[i] !== 1) cnt.set(tone[i], (cnt.get(tone[i]) ?? 0) + 1); } for (const [t, c] of cnt) if (c > n) { n = c; best = t; } return best >= 0 ? best - key0[faceId] : 3; })();
    const onSkin = (x, y) => has(idx(x, y), skinIds);
    for (const { e, side, left } of eyes) {
      // the eye drawn one row under the engine's box: the lid on the box's top row, the open eye (h rows) under it
      const ex = left + G.ox, ey = e.y + G.oy + 1, w = e.w, h = e.h;
      // the white sits on the side away from the nose (front: outward; profile: behind); the outer corner is that side
      const wcol = profile ? (facing > 0 ? 0 : w - 1) : (side > 0 ? w - 1 : 0), outerX = wcol === 0 ? ex - 1 : ex + w;
      // the upper lid is a line over the drawn eye, so all h rows show (an open eye): the white, the iris, the glint
      const lid = ey - 1;
      // brow: the hair's dark step two rows over the lid (a skin row between: it does not press on the eye; under the
      // fringe it is not drawn), one px wider than the eye toward the outer corner (blinks too)
      const bc = hair ? hair[Math.min(1, hair.length - 1)] : outline, by = lid - 2;
      for (let x = -1; x <= w; x++) {
        const xx = ex + x;
        if ((x === -1 && outerX !== ex - 1) || (x === w && outerX !== ex + w)) continue;
        if (onSkin(xx, by)) setCol(idx(xx, by), bc);
      }
      if (R.pose.blink) {
        // closed: the lid line across the lower half of the eye, its outer end one px up (the lash corner)
        for (let x = 0; x < w; x++) if (onSkin(ex + x, ey + h - 2)) setCol(idx(ex + x, ey + h - 2), outline);
        if (onSkin(outerX, ey + h - 3)) setCol(idx(outerX, ey + h - 3), outline);
        continue;
      }
      for (let x = 0; x < w; x++) if (onSkin(ex + x, lid)) setCol(idx(ex + x, lid), outline);
      if (onSkin(outerX, ey)) setCol(idx(outerX, ey), outline);                 // the lash corner, one px lower
      // iris columns (all but the white): a dark top under the lid, a pupil, a lighter bottom; the glint on the iris
      // column next to the nose, one row under the lid
      const irisCols = [], hasWhite = w >= 3;
      for (let x = 0; x < w; x++) if (!hasWhite || x !== wcol) irisCols.push(x);
      const cIn = wcol === 0 ? irisCols[irisCols.length - 1] : irisCols[0];
      const glint = w >= 2 && h >= 3;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = idx(ex + x, ey + y);
        if (!onSkin(ex + x, ey + y)) continue;
        if (hasWhite && x === wcol) { setCol(i, y === h - 1 ? sk(baseFace - 1) : white); continue; }
        if (y === 0) setCol(i, irisD);
        else if (y === h - 1) setCol(i, iris);
        else if (glint && x === cIn && y === 1) setCol(i, white, 3);
        else setCol(i, outline);                                                // the pupil
      }
      if (glint && onSkin(ex + cIn, ey + 1) && FM.n < 8) { FM.x[FM.n] = ex + cIn - G.ox; FM.y[FM.n] = ey + 1 - G.oy; FM.w[FM.n] = 1; FM.h[FM.n] = 1; FM.c[FM.n] = white; FM.n++; }
    }
    const eyeBot = Math.max(...eyes.map(({ e }) => e.y + e.h)) + G.oy + 1;
    if (!profile) {
      // front: nose (a shadow column on the side away from the light, a dark tip), mouth (a line with a lit lower lip)
      const cx = Math.round(eyes.reduce((a, { e, left }) => a + left + e.w / 2, 0) / eyes.length + G.ox - 0.5);
      // the face below the eyes: nose at 0.35 of the way to the chin, mouth at 0.7 (stylized faces are short)
      let chin = eyeBot; while (onSkin(cx, chin + 1) && chin < eyeBot + 40) chin++;
      const span = chin - eyeBot;
      const ny1 = eyeBot + Math.max(1, Math.round(span * 0.35)), ny0 = Math.max(eyeBot, ny1 - Math.round(1.2 * s));
      // softJaw: a short face (under 4 rows from the eyes to the chin) has no nose (its dark tip would sit on the
      // chin); a longer one a nose tip in the shade step, not the dark accent
      if (!o.softJaw) {
        for (let y = ny0; y < ny1; y++) if (onSkin(cx - litX, y)) setStep(idx(cx - litX, y), faceId, baseFace - 1, 2);
        if (onSkin(cx, ny1)) setStep(idx(cx, ny1), faceId, baseFace - 2, 3);
        if (onSkin(cx - litX, ny1)) setStep(idx(cx - litX, ny1), faceId, baseFace - 1, 2);
      } else if (span >= 4 && onSkin(cx, ny1)) setStep(idx(cx, ny1), faceId, baseFace - 1, 2);
      const my = Math.min(chin - 2, eyeBot + Math.max(ny1 - eyeBot + 2, Math.round(span * 0.66))), mw = Math.max(2, Math.round(1.8 * s));
      // softJaw: the jaw over the chin row keeps no step under the shade step inside the face (the engine's dark corners
      // and the jaw shadow read as stubble on a small face); the silhouette px and the chin row stay as the outline
      if (o.softJaw) for (let y = eyeBot; y < chin; y++) for (let x = bb[0]; x <= bb[2]; x++) {
        const i = idx(x, y);
        if (i >= 0 && has(i, skinIds) && mark[i] < 2 && inside(i) && stepOf(i) >= 0 && stepOf(i) < baseFace - 1) setStep(i, part[i], baseFace - 1, 2);
      }
      for (let x = 0; x < mw; x++) { const xx = cx - (mw >> 1) + x; if (onSkin(xx, my)) setCol(idx(xx, my), sk(baseFace - (x === 0 || x === mw - 1 ? 1 : 2))); }
      if (s >= 1.9) for (let x = 1; x < mw - 1; x++) { const xx = cx - (mw >> 1) + x; if (onSkin(xx, my + 1)) setStep(idx(xx, my + 1), faceId, baseFace + 1, 2); }
      if (endOn && front > 0) beardAt = { front: true, cx, eyeBot, chin, my, m0: cx - (mw >> 1), m1: cx - (mw >> 1) + mw - 1 };
    } else {
      // profile: a nostril under the nose bump, a mouth at the front, an ear at the middle of the head
      // the first column in front of the eye (the eye spans [x, x + w − 1] facing right, [x − w + 1, x] facing left)
      const e = eyes[0].e, fx = (facing > 0 ? e.x + e.w : e.x - e.w) + G.ox;
      let tip = fx; for (let k = 0; k < 8; k++) { const xx = fx + facing * k; if (onSkin(xx, eyeBot + 1)) tip = xx; }
      if (onSkin(tip - facing, eyeBot + 1)) setStep(idx(tip - facing, eyeBot + 1), faceId, baseFace - 2, 3);
      let chin = eyeBot; while (onSkin(fx, chin + 1) && chin < eyeBot + 40) chin++;
      const my = Math.max(eyeBot + 2, Math.min(chin - 1, eyeBot + Math.round((chin - eyeBot) * 0.7)));
      let mx = fx; for (let k = 0; k < 8; k++) { const xx = fx + facing * k; if (onSkin(xx, my) && onSkin(xx + facing, my)) mx = xx; }
      const mn = Math.max(2, Math.round(1.6 * s));
      for (let k = 0; k < mn; k++) if (onSkin(mx - facing * k, my)) setCol(idx(mx - facing * k, my), sk(baseFace - 3));
      const [ax, ay] = toGrid(J.headU - J.headR * 0.18, J.headV - J.headR * 0.12);
      const er = Math.max(1, Math.round(1.4 * s));
      beardAt = { front: false, eyeBot, chin, my, mx, mn, ax, ay, er, tip };
      for (let y = -er - 1; y <= er + 1; y++) for (let x = -er; x <= er; x++) {
        const d = Math.hypot(x / er, y / (er + 1));
        const xx = ax + x, yy = ay + y, i = idx(xx, yy);
        if (!onSkin(xx, yy) || part[i] !== headId && part[i] !== faceId) continue;
        if (d > 0.75 && d <= 1.15) setStep(i, part[i], baseFace - 2, 2);
        else if (d <= 0.75 && x * facing >= 0) setStep(i, part[i], baseFace - 1, 2);
      }
    }
  }

  // ---------------------------------------------------------------- torso: V collar, belt, folds, metal
  const bodyId = id('body'), metal = o.topFinish === 'metal';
  const armIdsAll = ['armNear', 'armFar', 'armMid', 'handNear', 'handFar', 'handMid'].map(id).filter((x) => x > 0);
  const armFront = ['armNear', 'armMid', 'handNear', 'handMid'].map(id).filter((x) => x > 0);   // drawn over the torso
  const H0 = H, hipV0 = (H0 - 2 * J.headR) * (o.legLen ?? 0.47) + 0.5, hemV = Math.max(0.5, (o.hem ?? 0.36) * H0);
  const waistV = Math.max(hipV0 + 0.04 * H0, hemV + 0.02 * H0);
  // a standing torso point → the posed one (body.js up(): the drop by the hips and bob, the bow), found from the posed
  // neck (J.neck = up(0.01 H, shoulders + breath)), so the belt rows follow the walk bob, the crouch and the breath
  const brth = o.smooth === true ? R.pose.breath * 0.5 : Math.round(R.pose.breath * 0.5 + 0.25);
  const neckRest = [0.01 * H0, H0 - 2 * J.headR - 0.01 * H0 + brth], cb = Math.cos(J.bow ?? 0), sb = Math.sin(J.bow ?? 0);
  const torsoF = (u, v) => { const du = u - neckRest[0], dv = v - neckRest[1]; R.at(J.neckU + du * cb + dv * sb, J.neckV - du * sb + dv * cb, A); return [A[0] + G.ox, A[1] + G.oy]; };
  const torso = (u, v) => torsoF(u, v).map(Math.round);
  // the signed px distance of a grid cell below the waist line (across the torso's up axis, so a bowed run torso has a
  // slanted belt): < 0 above it
  const [bx0, by0] = torsoF(0, waistV), [bx1, by1] = torsoF(0, waistV + 5), bl = Math.hypot(bx0 - bx1, by0 - by1) || 1;
  const belowWaist = (x, y) => ((x - bx0) * (bx0 - bx1) + (y - by0) * (by0 - by1)) / bl;
  let formed = false;                                // the torso form pass re-toned the cloth rows (side and back)
  if (bodyId > 0) {
    const [nx, ny] = toGrid(J.neckU, J.neckV);
    // form turn (side and back; cloth): the torso is a barrel lit from the light side, so each row gets bands across
    // its width instead of the engine's broad lit plane: a narrow light edge (up to 3 px a third of the way down the
    // chest, 1 px toward the waist), the body tone, a 2 px shadow band on the far side where that side is the
    // silhouette, 2 px beside an arm; the shoulder top catches the light, the row over the belt is the dark underside.
    // Steps (4-step ramps; fewer steps clamp): the tone one under the top is the light (the top step stays for the
    // sleeves' highlights), one under that the body tone, the darkest the shadow. Thin vertical dark lines the engine drew (seams, folds:
    // darker than both side neighbours) stay one step under the band. The belt's own rows (beltKeep) are the belt pass's.
    const beltKeep = Math.round(2 + s) >> 1;
    formed = !metal && !(endOn && front > 0);
    if (formed) {
      const n = nSt[bodyId], beltY = o.belt ? torso(0, waistV)[1] : null;
      const kL = Math.max(0, n - 2), kM = Math.max(0, n - 3), kS = Math.max(0, n - 4);
      let yTop = Infinity, yBot = -Infinity;
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) if (part[y * W + x] === bodyId) { if (y < yTop) yTop = y; if (y > yBot) yBot = y; }
      const chestBot = beltY !== null ? beltY - beltKeep - 1 : yBot;
      const onBelt = (x, y) => beltY !== null && Math.abs(belowWaist(x, y)) <= beltKeep + 0.5;
      for (let y = yTop; y <= yBot; y++) {
        let xa = Infinity, xb = -Infinity;
        for (let x = bb[0]; x <= bb[2]; x++) if (part[y * W + x] === bodyId) { if (x < xa) xa = x; if (x > xb) xb = x; }
        if (xb - xa < 4) continue;
        const chest = beltY === null || belowWaist((xa + xb) / 2, y) < 0, z0 = chest ? yTop : chestBot + 2 * beltKeep + 2, z1 = chest ? chestBot : yBot;
        const v = z1 > z0 ? (y - z0) / (z1 - z0) : 0;
        // the lit and far edges of the row's cloth (inside cells); the far one counts only on the silhouette
        let ia = Infinity, ib = -Infinity;
        for (let x = xa; x <= xb; x++) if (part[y * W + x] === bodyId && inside(y * W + x)) { if (x < ia) ia = x; if (x > ib) ib = x; }
        if (ib - ia < 3) continue;
        const litE = litX < 0 ? ia : ib, farE = litX < 0 ? ib : ia, farOpen = !armIdsAll.includes(part[y * W + farE - litX]) && !armIdsAll.includes(part[y * W + farE - 2 * litX]);
        // the light band follows the barrel: widest a third of the way down the chest, a sliver at the waist
        // (none where an arm covers the lit edge: the band would land mid-torso beside the arm)
        const litOpen = !armFront.includes(part[y * W + litE + litX]) && !armFront.includes(part[y * W + litE + 2 * litX]);
        const lw = !litOpen ? 0 : chest ? Math.max(1, Math.round(3.4 * Math.sqrt(Math.max(0, 1 - ((v - 0.3) / 0.75) ** 2)))) : v < 0.4 ? 2 : 1;
        const sw = chest ? 2 : 1;                                                 // the shadow band toward the arm / far side
        const nearArm = (x) => { for (let k = 1; k <= sw; k++) if (armIdsAll.includes(part[y * W + x - k * litX])) return true; return false; };
        for (let x = xa; x <= xb; x++) {
          const i = y * W + x;
          if (part[i] !== bodyId || !inside(i) || onBelt(x, y)) continue;
          const dL = Math.abs(x - litE), dF = Math.abs(x - farE), bw = beltY === null ? -99 : belowWaist(x, y);
          // (an arm on the lit side casts a 1 px shadow on the cloth beside it as well)
          let k = dL < lw ? kL : (farOpen && dF < sw) || nearArm(x) || armIdsAll.includes(part[i + litX]) ? kS : kM;
          if (chest && y - yTop <= 1 && dL < (ib - ia) / 2) k = dL < 2 ? n - 1 : kL;   // the shoulder top, its lit corner
          if (bw < -(beltKeep + 0.5) && bw >= -(beltKeep + 1.5) && dF < (ib - ia) / 2) k = kS;   // the underside over the belt (far half)
          const o0 = orig[i], lighter = (j) => part[j] === bodyId && orig[j] !== 1 && orig[j] > o0;
          if (lighter(i - 1) && lighter(i + 1)) k -= 1;
          setStep(i, bodyId, k, 1);
        }
      }
    }
    // the hunched back's hump (body.options.hunch; seen from behind its own part over the head's lower half): shaded
    // as the coat it is, not as a lit ball. The body tone of the formed torso rows, and their shadow step on its lower
    // side and on the side away from the light, so it rounds down into the coat without a highlight of its own
    const humpId = id('hump');
    if (humpId > 0 && !(endOn && front > 0)) {
      const n = nSt[humpId], kM = Math.max(0, n - 3), kS = Math.max(0, n - 4), cells = [];
      // hair hanging out under it (the walk's bob, the hair's lag) is behind the back: the hump covers it
      if (hairId > 0) for (let x = bb[0]; x <= bb[2]; x++) {
        let under = false;
        for (let y = bb[1]; y <= bb[3]; y++) {
          const i = y * W + x;
          if (part[i] === humpId) under = true;
          else if (under && part[i] === hairId && part[i + W]) { part[i] = humpId; tone[i] = key0[humpId] + kM; }
          else if (under) break;
        }
      }
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === humpId && tone[i] !== 1) cells.push(i); }
      // as the formed coat rows: the body tone, 2 px of shadow on the far side (no light edge: an arm covers the lit
      // one), and the underside where it overhangs the back below
      const isH = (j) => part[j] === humpId && tone[j] !== 1;
      for (const i of cells) {
        let far = false;
        for (let k = 1; k <= 2; k++) if (!isH(i - k * litX)) far = true;
        setStep(i, humpId, far || !isH(i + W) ? kS : kM, 2);
      }
    }
    // V collar (front): skin in a V under the neck, a dark rim along it, a lit fold on the light side
    if (!metal && front > 0.5 && skin) {
      const depth = Math.round(3.2 * s);
      for (let y = 0; y <= depth; y++) {
        const half = Math.round((depth - y) * 0.55 + 0.4);
        for (let x = -half - 1; x <= half + 1; x++) {
          const i = idx(nx + x, ny + y);
          if (i < 0 || part[i] !== bodyId || tone[i] === 1) continue;
          if (Math.abs(x) <= half - 1 || (y === depth && x === 0)) setCol(i, sk(2 - (y < 2 ? 1 : 0)), 2);
          else if (Math.abs(x) === half) setStep(i, bodyId, 1, 2);
          else if (x * litX > 0) shift(i, bodyId, 1);
        }
      }
    }
    // the buckle (accent ramp), from the front only: in profile the hanging arm covers the front of the waist
    const buckle = (wy, keep) => {
      const gold = accent;
      if (!gold || !endOn || front <= 0) return;
      const bh = 2 * keep + 2, bw = bh + 1;
      const cx = torso(0, waistV)[0];
      const by0 = wy - (bh >> 1);
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        const xx = cx - (bw >> 1) + x, i = idx(xx, by0 + y);
        if (i < 0 || part[i] !== bodyId || tone[i] === 1) continue;
        const edge = y === 0 || y === bh - 1 || x === 0 || x === bw - 1;
        if (!edge) setCol(i, gold[0]);                                                     // the open frame
        else setCol(i, gold[Math.min(gold.length - 1, (x === 0 || y === 0) && litX < 0 ? gold.length - 1 : 1)]);
      }
    };
    // belt band rows (body.js pattern: |v − waistV| < 0.06 H): edge light on top, buckle at the front
    if (o.belt && !metal) {
      const [, wy] = torso(0, waistV), half = Math.round(0.06 * H0) - 1;
      const y0 = wy - half, y1 = wy + half;
      let fxMin = Infinity, fxMax = -Infinity;
      for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, wy); if (i >= 0 && part[i] === bodyId && tone[i] !== 1) { if (x < fxMin) fxMin = x; if (x > fxMax) fxMax = x; } }
      // a belt is a few px whatever the height: rows of the 0.12 H band beyond them get the cloth back (+2 steps; the
      // form pass already re-toned them in the side and back views)
      const keep = Math.round(2 + s) >> 1;
      // (the cloth tone of that column just above or below the band: with 4-step ramps the band's −2 is clamped, so
      // adding 2 back would come out lighter than the cloth)
      const cloth = (x, y) => {
        const j = y < wy ? idx(x, y0 - 1) : idx(x, y1 + 1);
        return j >= 0 && part[j] === bodyId && tone[j] !== 1 ? tone[j] - key0[bodyId] : orig[idx(x, y)] - key0[bodyId] + 2;
      };
      if (!formed) for (let y = y0; y <= y1; y++) if (Math.abs(y - wy) > keep) for (let x = fxMin; x <= fxMax; x++) {
        const i = idx(x, y); if (i >= 0 && part[i] === bodyId && inside(i)) setStep(i, bodyId, cloth(x, y), 2);
      }
      // the belt's lit top edge (front: over the cloth's own shading; side and back: the form pass's underside instead)
      if (!formed) for (let x = fxMin; x <= fxMax; x++) { const i = idx(x, wy - keep); if (i >= 0 && part[i] === bodyId && inside(i)) shift(i, bodyId, 1); }
      if (fxMin < Infinity) buckle(wy, keep);
    }
    // compression folds above the waist: short dark dashes with a lit px above (front: two, staggered)
    if (!metal) {
      const [, wy] = torso(0, waistV + 0.08 * H0);
      for (const [dx, dy] of endOn ? [[-0.09, 0], [0.07, 2], [-0.02, 5]] : [[0.04 * facing, 0], [-0.04 * facing, 3]]) {
        const cx = nx + Math.round(dx * H0), cy = wy - Math.round(dy * s);
        for (let k = -1; k <= 1; k++) {
          const i = idx(cx + k, cy + (k === 1 ? 1 : 0));
          // (side and back: the lit px is one step over the form band, at most its light step, so the band stays)
          if (i >= 0 && part[i] === bodyId && inside(i)) { shift(i, bodyId, -1); const j = i - W; if (part[j] === bodyId && inside(j)) setStep(j, bodyId, formed ? Math.min(stepOf(j) + 1, nSt[bodyId] - 2) : orig[j] - key0[bodyId] + 1, 1); }
        }
      }
    }
    // metal (a breastplate over faulds): the engine's metal bands (a wide dark reflection band) collapse on a 4-step
    // ramp into a smear, so each row is re-banded across its width. Steps of a 4-step armour ramp: 0 the shadow, 1 the
    // plate's mid tone, 2 the lit plate, 3 the specular (kept to a few px). From the front a breastplate with a centre
    // ridge: the lit facet 2, the far facet the shadow with a 1 px mid strip beside the ridge, the ridge lit (its top
    // third the specular), a rim on both edges (the plate turning away, the far one the bounce), a lit rim under the
    // neck and over the belt. From the side and the back: a rim, the lit band, the mid, the shadow, the far bounce. The
    // shoulder top catches the light; 2 px beside an arm in front are its shadow. A belt (o.belt) is a dark band over
    // the plate with a lit top edge on the light side and the buckle. Lames (a dark line with a lit line under it) only
    // below the waist / belt (the faulds), rivets at their ends; a 2 px specular on the upper chest toward the light
    if (metal) {
      const n = nSt[bodyId], kHi = Math.max(0, n - 2), kSp = n - 1;
      const onBelt = (x, y) => o.belt && Math.abs(belowWaist(x, y)) <= beltKeep + 0.5;
      // the plate's centre line (front): through the posed neck and waist, so a bowed torso's ridge follows it
      const [rx0, ry0] = torsoF(0, neckRest[1]), [rx1, ry1] = torsoF(0, waistV);
      const ridgeAt = (y) => Math.round(Math.abs(ry1 - ry0) < 1 ? rx0 : rx0 + (y - ry0) * (rx1 - rx0) / (ry1 - ry0));
      const [, wy] = torso(0, waistV), [, hy] = torso(0, hemV);
      let yTop = Infinity, yBot = -Infinity;
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) if (part[y * W + x] === bodyId) { if (y < yTop) yTop = y; if (y > yBot) yBot = y; }
      const beltTop = o.belt ? wy - beltKeep : wy, chestH = Math.max(1, beltTop - yTop);
      for (let y = yTop; y <= yBot; y++) {
        let ia = Infinity, ib = -Infinity;
        for (let x = bb[0]; x <= bb[2]; x++) if (part[y * W + x] === bodyId && inside(y * W + x)) { if (x < ia) ia = x; if (x > ib) ib = x; }
        if (ib - ia < 3) continue;
        const litE = litX < 0 ? ia : ib, farE = litX < 0 ? ib : ia, wd = ib - ia;
        const ridge = endOn && front > 0 ? ridgeAt(y) : null, chest = y < beltTop;
        for (let x = ia; x <= ib; x++) {
          const i = y * W + x;
          if (part[i] !== bodyId || !inside(i)) continue;
          if (onBelt(x, y)) {
            const bw = belowWaist(x, y), top = bw < -(beltKeep - 0.5);
            setStep(i, bodyId, top && (x - (ia + ib) / 2) * litX > 0 ? 1 : 0, 2);
            continue;
          }
          const t = Math.abs(x - litE) / wd;
          let k = t < 0.08 ? 1 : t < 0.42 ? kHi : t < 0.62 ? 1 : 0;
          if (ridge !== null) {
            const d = (x - ridge) * litX, hw = Math.max(1, Math.abs(farE - ridge));   // d > 0 toward the light
            k = d === 0 ? (chest && y - yTop < chestH * 0.35 ? kSp : kHi) : d > 0 ? (x === litE ? 1 : kHi) : -d <= Math.max(1, Math.round(hw * 0.12)) ? 1 : 0;
          }
          if (x === farE && wd >= 6) k = 1;                                            // the far rim (bounce)
          if (chest && (y - yTop <= 1 || y === beltTop - 1) && (x - (ia + ib) / 2) * litX >= 0) k = kHi;   // rims: neck, over the belt
          if (armFront.includes(part[i + litX]) || armFront.includes(part[i + 2 * litX])) k = 0;   // beside the near arm
          setStep(i, bodyId, k, 2);
        }
      }
      const gap = Math.max(3, Math.round(0.055 * H0));
      if (o.belt) buckle(wy, beltKeep);
      for (let y = o.belt ? wy + beltKeep + gap : wy; y < hy - 1; y += gap) {
        let xa = Infinity, xb = -Infinity;
        for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, y); if (i >= 0 && part[i] === bodyId && inside(i) && !onBelt(x, y)) { setStep(i, bodyId, 0, 2); const j = i + W; if (part[j] === bodyId && inside(j) && !onBelt(x, y + 1)) setStep(j, bodyId, Math.min(kHi, Math.max(stepOf(j), 1) + 1), 2); if (x < xa) xa = x; if (x > xb) xb = x; } }
        if (xb - xa > 6) for (const rx of [xa + 2, xb - 2]) { const i = idx(rx, y - 1); if (i >= 0 && part[i] === bodyId && inside(i)) setStep(i, bodyId, kSp, 3); }
      }
      // the specular: 2 px of the lit plate nearest a point on the upper chest moved toward the light (from the joints, so
      // it rides with the body and does not jump between frames); not from the back
      if (front > -0.25) {
        const [cx, cy] = toGrid(J.chestU, J.chestV + 0.05 * H0), px = cx + light[0] * 0.11 * H0, py = cy + light[1] * 0.04 * H0;
        let best = -1, bestD = Infinity;
        for (let y = yTop + 2; y < beltTop - 1; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === bodyId && inside(i) && stepOf(i) === kHi) { const d = Math.hypot(x - px, y - py); if (d < bestD) { bestD = d; best = i; } } }
        if (best >= 0) { setStep(best, bodyId, kSp, 2); const j = best - litX; if (part[j] === bodyId && inside(j) && stepOf(j) === kHi) setStep(j, bodyId, kSp, 2); }
      }
    }
    // a belly (o.belly; not from the back): shaded as a ball lit from the light side (body.js draws it as an ellipse
    // at the waist): a small highlight up toward the light, the lit side, the body tone, the underside dark
    if (o.belly && !metal && front > -0.2) {
      const n = nSt[bodyId], [, cyR] = torso(0, waistV + 0.02 * H0), ry = 0.14 * H0 * (0.8 + 0.4 * o.belly);
      let ia = Infinity, ib = -Infinity;
      for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, cyR); if (i >= 0 && part[i] === bodyId) { if (x < ia) ia = x; if (x > ib) ib = x; } }
      if (ib - ia >= 4) {
        // (a flared or swung hem widens the row: the ball is at most 1.5 × as wide as it is tall)
        const cx = (ia + ib + 1) / 2, rx = Math.min((ib - ia + 1) / 2, 1.5 * ry), cy = cyR + 0.5;
        const ll = Math.hypot(light[0], light[1], 0.9), lx = light[0] / ll, ly = light[1] / ll, lz = 0.9 / ll;
        for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = ia; x <= ib; x++) {
          const i = idx(x, y);
          if (i < 0 || part[i] !== bodyId || !inside(i) || stepOf(i) < 0) continue;
          const ex = (x + 0.5 - cx) / rx, ey = (y + 0.5 - cy) / ry, r2 = ex * ex + ey * ey;
          if (r2 > 1 || ey < -0.55) continue;                                       // the chest above stays
          if (mark[i] >= 2 || (o.belt && Math.abs(belowWaist(x, y)) <= beltKeep + 0.5)) continue;   // a belt, the collar stay
          const lum = ex * lx + ey * ly + Math.sqrt(1 - r2) * lz;
          let k = lum > 0.93 ? n - 1 : lum > 0.72 ? n - 2 : lum > 0.28 ? 1 : 0;
          // (near the top cut the ball's light meets the unchanged chest: at most one step over the cloth there)
          if (ey < -0.3) k = Math.min(k, Math.max(stepOf(i) + 1, 1));
          setStep(i, bodyId, k, 1);
        }
      }
    }
    // a skirt or robe hem (o.skirt): the bottom row of the cloth in each column is a dark band with a lit fold line
    // over it (a trim), so the hem reads as an edge and not as the cloth running out
    if (o.skirt && !metal) {
      const n = nSt[bodyId], dark = s >= 1.25 ? 2 : 1;
      for (let x = bb[0]; x <= bb[2]; x++) {
        let yb = -1;
        for (let y = bb[3]; y >= bb[1]; y--) { const i = y * W + x; if (part[i] === bodyId && inside(i)) { yb = y; break; } }
        if (yb < 0 || belowWaist(x, yb) <= beltKeep) continue;
        // (only where the cloth ends: a hand or arm hanging over the hem hides the cloth's real bottom)
        let yu = yb + 1; while (yu <= bb[3] && part[yu * W + x] === bodyId) yu++;
        if (armIdsAll.includes(part[yu * W + x])) continue;
        for (let k = 0; k < dark; k++) { const i = (yb - k) * W + x; if (part[i] === bodyId && inside(i)) setStep(i, bodyId, 0, 2); }
        const j = (yb - dark) * W + x;
        if (part[j] === bodyId && inside(j)) setStep(j, bodyId, Math.min(n - 2, Math.max(stepOf(j), 0) + 1), 2);
      }
    }
    // an apron (body.ramps.apron, 14 §15.3): a cloth panel in that ramp over the skirt's front, from the waist to a
    // little over the skirt's hem (the skirt's trim shows under it), its lit edge light, its far edge dark, a hem (a lit
    // fold over a dark edge); tied at the waist with a band round the body, the bow and its tails at the back. From the
    // side the panel covers the front of the skirt and the tails hang at the back edge
    const apR = br.apron ? RA[br.apron] : null;
    if (apR && !metal) {
      const g = apR.length, gHi = Math.max(0, g - 2), [wcx, wy] = torso(0, waistV), back = front < -0.25;
      const put = (i, k) => { if (i >= 0 && part[i] === bodyId && inside(i)) setCol(i, apR[Math.max(0, Math.min(g - 1, k))], 2); };
      const rowOf = (y) => { let a = Infinity, b = -Infinity; for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === bodyId && inside(i)) { if (x < a) a = x; if (x > b) b = x; } } return [a, b]; };
      // the skirt's bottom row per column (the hem pass's yb)
      const bottom = (x) => { for (let y = bb[3]; y >= bb[1]; y--) { const i = y * W + x; if (part[i] === bodyId && inside(i)) return y; } return -1; };
      const dark = s >= 1.25 ? 2 : 1;
      if (!back) {
        const [wa, wb] = rowOf(wy + 1), ww = wb - wa;
        if (ww >= 4) {
          const hw = Math.max(2, Math.round(ww * 0.3));
          // the panel: 0.6 of the waist wide, centred from the front; from the side 0.16 H wide (a fixed width, so it does not
          // breathe with the swinging skirt) along the skirt's front edge (it flares forward under it)
          const pw = Math.round(0.16 * H0), cols = endOn ? [wcx - hw, wcx + hw] : facing > 0 ? [wb - pw, wb] : [wa, wa + pw];
          let bot = Infinity;
          for (let x = cols[0]; x <= cols[1]; x++) { const yb = bottom(x); if (yb > wy) bot = Math.min(bot, yb - dark - 2); }
          // the front edge per row from the rows where it shows; rows where an arm or hand lies over it take the edge
          // interpolated between the nearest shown rows (so a swinging hand does not move or split the panel)
          const fe = new Map();
          if (!endOn) for (let y = wy + 1; y <= bot; y++) {
            const [ra, rb] = rowOf(y), e = facing > 0 ? rb : ra;
            if (e === Infinity || e === -Infinity) continue;
            const arm = (x) => armIdsAll.includes(part[y * W + x]);
            if (!arm(e + facing) && !arm(e + 2 * facing)) fe.set(y, e);
          }
          const feAt = (y) => {
            if (fe.has(y)) return fe.get(y);
            let ya = y - 1, yb = y + 1;
            while (ya > wy && !fe.has(ya)) ya--;
            while (yb <= bot && !fe.has(yb)) yb++;
            const A0 = fe.get(ya), B0 = fe.get(yb);
            if (A0 === undefined) return B0;
            if (B0 === undefined) return A0;
            return Math.round(A0 + (B0 - A0) * (y - ya) / (yb - ya));
          };
          const colsAt = (y) => {
            if (endOn) return cols;
            const e = feAt(y);
            return e === undefined ? [1, 0] : facing > 0 ? [e - pw, e] : [e, e + pw];
          };
          if (bot < Infinity && bot - wy >= 4) for (let y = wy + 1; y <= bot; y++) {
            const [ra, rb] = rowOf(y), [c0, c1] = colsAt(y), xa = Math.max(c0, ra), xb = Math.min(c1, rb);
            if (xb - xa < 2) continue;
            const litE = litX < 0 ? xa : xb, farE = litX < 0 ? xb : xa;
            for (let x = xa; x <= xb; x++) {
              const i = y * W + x, t = Math.abs(x - litE) / Math.max(1, xb - xa);
              let k = x === farE ? 0 : t < 0.3 ? gHi : 1;
              if (y === bot) k = 0;
              else if (y === bot - 1) k = x === farE ? 0 : gHi;
              put(i, k);
            }
          }
        }
      }
      // the band: 2 rows at the waist round the body (its top row lit on the light side)
      for (const y of [wy, wy + 1]) {
        const [ra, rb] = rowOf(y);
        for (let x = ra; x <= rb; x++) put(y * W + x, y === wy ? ((x - (ra + rb) / 2) * litX > 0 ? gHi : 1) : 0);
      }
      // the bow from the back (two loops either side of a knot) and its tails; from the side the tails at the back edge
      const tl = Math.max(4, Math.round(4 * s));
      if (back) {
        for (const sd of [-1, 1]) for (let k = 1; k <= 3; k++) for (const y of [wy - 1, wy]) put(y * W + wcx + sd * k, k === 3 || y === wy ? 1 : gHi);
        put(wy * W + wcx, 0); put((wy - 1) * W + wcx, 0);
        for (const sd of [-1, 1]) for (let y = wy + 2; y < wy + 2 + tl; y++) put(y * W + wcx + sd * (1 + ((y - wy) >> 2)), y === wy + 1 + tl ? 0 : 1);
      } else if (!endOn) {
        const [ra, rb] = rowOf(wy + 2), bx = facing > 0 ? ra + 1 : rb - 1;
        for (let y = wy + 2; y < wy + 2 + tl; y++) put(y * W + bx, y === wy + 1 + tl ? 0 : 1);
      }
    }
  }
  // the front panel (body.ramps.over: a bib apron, a tabard, a robe seen through an open coat): the engine shades it as
  // one flat plane (a diagonal light march: a board); re-toned as hanging cloth instead: per row a lit edge, the body
  // tone and a dark far edge, its top edge lit, a hem at the bottom (a lit fold over a dark edge)
  const overId = id('over');
  if (overId > 0 && nSt[overId] >= 3) {
    const g = nSt[overId], gHi = g - 2, dark = s >= 1.25 ? 2 : 1, rows = new Map();
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (part[i] !== overId || tone[i] === 1) continue;
      const r = rows.get(y); if (!r) rows.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; }
    }
    // the panel's bottom per column (a hand over it hides the real hem: no hem in that column)
    const bot = new Map();
    for (const [y, [a, b]] of rows) for (let x = a; x <= b; x++) if (part[y * W + x] === overId && y > (bot.get(x) ?? -1)) bot.set(x, y);
    const yTop = Math.min(...rows.keys());
    for (const [y, [a, b]] of rows) {
      const litE = litX < 0 ? a : b, farE = litX < 0 ? b : a, w = b - a;
      for (let x = a; x <= b; x++) {
        const i = y * W + x;
        if (part[i] !== overId || tone[i] === 1) continue;
        const t = Math.abs(x - litE) / Math.max(1, w), yb = bot.get(x), hidden = armIdsAll.includes(part[(yb + 1) * W + x]);
        let k = w >= 3 && x === farE ? 0 : t < 0.3 ? gHi : 1;
        if (y === yTop && t < 0.6) k = gHi;
        if (!hidden && y > yb - dark) k = 0;
        else if (!hidden && y === yb - dark) k = x === farE ? 0 : gHi;
        setStep(i, overId, k, 2);
      }
    }
  }

  // ---------------------------------------------------------------- hats: helmet rim and glint, hat band, brim shadow
  const hatId = id('hat');
  if (hatId > 0 && o.hatShape) {
    const n = nSt[hatId];
    if (o.hatShape === 'helmet') {
      // a metal helmet: the dome shaded as a sphere round the head joint (lit toward the light, a few px of the
      // specular step where it faces the light; from the joint, so it rides with the head and does not jump between
      // frames), a ridge down the middle from the front and the back; a rim round its lower edge (a dark groove, the
      // lit band, a dark underside over the face); the nose and cheek guards under it as small lit bars
      const [hx, hy] = toGrid(J.headU, J.headV), hr = J.headR * 1.12, [, rimY] = toGrid(J.headU, J.headV - 0.04 * J.headR);
      const ll = Math.hypot(light[0], light[1], 0.9), lx = light[0] / ll, ly = light[1] / ll, lz = 0.9 / ll;
      const kHi = Math.max(0, n - 2), kSp = n - 1, ridgeX = endOn ? hx : null;
      // the specular: 2 px across where the dome faces the light
      const spX = Math.round(hx + lx * hr * 0.8), spY = Math.round(hy + ly * hr * 0.8) + 0.5;
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
        const i = y * W + x;
        if (part[i] !== hatId || tone[i] === 1) continue;
        if (y > rimY) {                                                       // the guards under the rim (edge cells too)
          // (toL: a guard cell toward the light, away: one away from it; the edge facing the light is lit)
          const toL = part[i + litX] === hatId && tone[i + litX] !== 1, away = part[i - litX] === hatId && tone[i - litX] !== 1;
          setStep(i, hatId, !toL ? kHi : !away ? 0 : 1, 2);
          if (part[i + W] !== hatId) setStep(i, hatId, 0, 2);
          continue;
        }
        if (!inside(i)) continue;
        if (y >= rimY - 1) { setStep(i, hatId, y === rimY ? 0 : (x - hx) * litX >= 0 ? kHi : 1, 2); continue; }   // the rim
        if (y === rimY - 2) { setStep(i, hatId, 0, 2); continue; }                                       // its groove
        const ex = (x + 0.5 - hx) / hr, ey = (y + 0.5 - hy) / hr, r2 = Math.min(1, ex * ex + ey * ey);
        const lum = ex * lx + ey * ly + Math.sqrt(1 - r2) * lz;
        let k = Math.abs(x + 0.5 - spX) <= 1 && Math.abs(y + 0.5 - spY) <= 0.5 ? kSp : lum > 0.74 ? kHi : lum > 0.3 ? 1 : 0;
        if (ridgeX !== null && x === ridgeX) k = Math.max(k, kHi);                          // the ridge
        else if (ridgeX !== null && x === ridgeX - litX) k = Math.min(k, 1);                 // its shadow side
        setStep(i, hatId, k, 2);
      }
      // hair poking out over the helmet: in each column, the run of hair right above the helmet's top cell takes the
      // helmet's colour there (an outline cell its darkest step). The cells stay hair, so Q1 still measures the height
      // to the top of the hair (legShare skips the hat)
      if (hairId > 0) for (let x = bb[0]; x <= bb[2]; x++) {
        let yh = -1;
        for (let y = bb[1]; y <= bb[3]; y++) if (part[y * W + x] === hatId) { yh = y; break; }
        if (yh < 0 || part[(yh - 1) * W + x] !== hairId) continue;
        let c = colors[key0[hatId]];
        for (let y = yh; y <= bb[3] && part[y * W + x] === hatId; y++) if (tone[y * W + x] !== 1) { c = colors[tone[y * W + x]]; break; }
        for (let y = yh - 1; y >= bb[1] && part[y * W + x] === hairId; y--) { const i = y * W + x; setCol(i, tone[i] === 1 ? colors[key0[hatId]] : c, 2); }
      }
    } else if (o.hatShape === 'pointy' && accent) {
      // a band round the cone just over the brim (the brim: the first row much wider than the one above it), in the
      // accent ramp: the lit end light, the rest mid, the far end dark
      let prev = 0, brim = -1;
      for (let y = bb[1]; y <= bb[3] && brim < 0; y++) {
        let c = 0; for (let x = bb[0]; x <= bb[2]; x++) if (part[y * W + x] === hatId && tone[y * W + x] !== 1) c++;
        if (prev >= 3 && c >= prev + 4) brim = y;
        if (c) prev = c;
      }
      const rows = Math.max(1, Math.round(1.2 * s)) ;
      for (let y = brim - rows; brim > 0 && y < brim; y++) {
        let ia = Infinity, ib = -Infinity;
        for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === hatId && inside(i)) { if (x < ia) ia = x; if (x > ib) ib = x; } }
        for (let x = ia; x <= ib; x++) {
          const i = y * W + x; if (part[i] !== hatId || !inside(i)) continue;
          const t = (litX < 0 ? x - ia : ib - x) / Math.max(1, ib - ia);
          setCol(i, accent[Math.max(0, Math.min(accent.length - 1, t < 0.3 ? accent.length - 1 : t < 0.8 ? accent.length - 2 : 0))], 2);
        }
      }
    }
    // the hat's shadow on the forehead: a skin row right under the hat, one step down
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (skinIds.includes(part[i]) && inside(i) && part[i - W] === hatId && mark[i] < 2) shift(i, part[i], -1, 2);
    }
  }

  // ---------------------------------------------------------------- arms: sleeve cuffs; hands: fingers and thumb
  const armIds = ['armNear', 'armFar', 'armMid'].map(id).filter((x) => x > 0), handIds = ['handNear', 'handFar', 'handMid'].map(id).filter((x) => x > 0);
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (!armIds.includes(part[i]) || !inside(i)) continue;
    // a cuff: arm cells two px from a hand (forearm skin) cell roll toward the light (+1)
    let near1 = false, near2 = false;
    for (const d of [-1, 1, -W, W]) { if (handIds.includes(part[i + d])) near1 = true; if (handIds.includes(part[i + 2 * d])) near2 = true; }
    if (!near1 && near2 && !metal) shift(i, part[i], 1);
  }
  // metal sleeves: the engine's metal bands stripe a thin arm; a cylinder across the arm's own axis instead (the axis
  // of its cells, so a raised arm is banded across too): the lit side, the mid, the far side; a profile's far arm a step
  // down. A pauldron over the shoulder end (the axis end nearer the neck, a third of the arm): its own cluster, shaded
  // as a dome (lit toward the light, 2 px of the specular), cut from the sleeve by a dark line; a cuff at the hand end:
  // a dark line by the hand (gauntlet or skin) and a lit flare over it
  if (metal && bodyId > 0) for (const aid of armIds) {
    if (colors[key0[aid]] !== colors[key0[bodyId]]) continue;
    const cells = [];
    let mx = 0, my = 0;
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === aid && inside(i)) { cells.push(i); mx += x; my += y; } }
    if (cells.length < 6) continue;
    mx /= cells.length; my /= cells.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const i of cells) { const dx = (i % W) - mx, dy = ((i / W) | 0) - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    let px = -Math.sin(ang), py = Math.cos(ang), ax = Math.cos(ang), ay = Math.sin(ang);
    if (px * light[0] + py * light[1] < 0) { px = -px; py = -py; }
    // the axis runs from the shoulder: its end nearer the neck
    const [nkx, nky] = toGrid(J.neckU, J.neckV);
    let lo = Infinity, hi = -Infinity, a0 = Infinity, a1 = -Infinity;
    const lat = [], axl = [];
    for (const i of cells) {
      const dx = (i % W) - mx, dy = ((i / W) | 0) - my, l = dx * px + dy * py, a = dx * ax + dy * ay;
      lat.push(l); axl.push(a); if (l < lo) lo = l; if (l > hi) hi = l; if (a < a0) a0 = a; if (a > a1) a1 = a;
    }
    if (hi - lo < 2) continue;
    const e0 = Math.hypot(mx + a0 * ax - nkx, my + a0 * ay - nky), e1 = Math.hypot(mx + a1 * ax - nkx, my + a1 * ay - nky);
    const fromSh = (a) => (e0 <= e1 ? a - a0 : a1 - a), len = a1 - a0, padL = Math.max(4, Math.round(len * 0.32));
    const n = nSt[aid], kHi = Math.max(0, n - 2), down = !endOn && aid === id('armFar') ? 1 : 0;
    const pad = new Set(), padLum = [];
    cells.forEach((i, k) => {
      const t = (hi - lat[k]) / (hi - lo), d = fromSh(axl[k]);
      if (d < padL && len >= 10) {
        pad.add(i);
        // the dome: lit across the arm toward the light and toward the shoulder's top
        const u = d / padL, lum = (1 - t) * 0.75 + (1 - u) * 0.35;
        padLum.push([lum, i]);
        setStep(i, aid, (lum > 0.55 ? kHi : lum > 0.3 ? 1 : 0) - down, 2);
      } else setStep(i, aid, (t < 0.4 ? kHi : t < 0.7 ? 1 : 0) - down, 1);
    });
    // the pauldron's lower edge: its cells over a sleeve cell (along the arm) are the dark break line
    if (pad.size) for (const i of pad) {
      const x = i % W, y = (i / W) | 0, j = idx(Math.round(x + ax * (e0 <= e1 ? 1 : -1)), Math.round(y + ay * (e0 <= e1 ? 1 : -1)));
      if (j >= 0 && part[j] === aid && tone[j] !== 1 && !pad.has(j)) setStep(i, aid, 0, 2);
    }
    // the pauldron's specular: the px facing the light most and its brightest neighbour (a profile's far arm none)
    if (!down && padLum.length) {
      padLum.sort((p, q) => q[0] - p[0] || p[1] - q[1]);
      const [l0, i0] = padLum[0], nb = padLum.find(([, j]) => j !== i0 && Math.abs((j % W) - (i0 % W)) <= 1 && Math.abs(((j / W) | 0) - ((i0 / W) | 0)) <= 1);
      if (l0 > 0.85 && stepOf(i0) === kHi) { setStep(i0, aid, n - 1, 2); if (nb && stepOf(nb[1]) === kHi) setStep(nb[1], aid, n - 1, 2); }
    }
    // the cuff: arm cells next to the hand dark, the next ones a lit flare
    for (const i of cells) {
      if (pad.has(i)) continue;
      let d1 = false, d2 = false;
      for (const d of [-1, 1, -W, W]) { if (handIds.includes(part[i + d])) d1 = true; if (handIds.includes(part[i + 2 * d])) d2 = true; }
      if (d1) setStep(i, aid, 0, 2); else if (d2) setStep(i, aid, Math.min(kHi, stepOf(i) + 1), 2);
    }
  }
  // the hand part is the forearm skin (short sleeve) and the hand: each cell's distance from the sleeve, walked inside
  // the part, runs down the limb; the hand is the last 2 rHand of it. A wrist line across it, finger gaps in the palm.
  const rH = 0.05 * H0 * (o.handSize ?? o.limbs ?? 1), nxBody = toGrid(J.neckU, J.neckV)[0];
  for (const hid of handIds) {
    const dist = new Map(), q = [];
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (part[i] === hid && tone[i] !== 1 && [-1, 1, -W, W].some((d) => armIds.includes(part[i + d]))) { dist.set(i, 0); q.push(i); }
    }
    for (let k = 0; k < q.length; k++) for (const d of [-1, 1, -W, W]) {
      const j = q[k] + d;
      if (part[j] === hid && tone[j] !== 1 && !dist.has(j)) { dist.set(j, dist.get(q[k]) + 1); q.push(j); }
    }
    if (dist.size < 12) continue;
    const dmax = Math.max(...dist.values()), wristD = dmax - Math.round(2 * rH * 0.95);
    if (wristD >= 2) for (const [i, dd] of dist) if (dd === wristD && inside(i)) shift(i, hid, -1, 2);
    // finger gaps: lines along the hand (wrist centre → tip centre) through the lower palm
    let wx = 0, wy = 0, wn = 0, tx = 0, ty = 0, tn = 0;
    for (const [i, dd] of dist) {
      const x = i % W, y = (i / W) | 0;
      if (dd === Math.max(0, wristD)) { wx += x; wy += y; wn++; }
      if (dd >= dmax - 1) { tx += x; ty += y; tn++; }
    }
    if (!wn || !tn || wristD < 1) continue;
    wx /= wn; wy /= wn; tx /= tn; ty /= tn;
    // hand coordinates: a = 0 at the wrist … 1 at the finger tips (the walked distance), lat across the hand with lat > 0
    // on the thumb side: forward in profile (up when the hand itself points forward), toward the body's middle from
    // the front and the back
    const len = Math.hypot(tx - wx, ty - wy) || 1;
    let nx = -(ty - wy) / len, ny = (tx - wx) / len;
    const hand = [...dist].filter(([, dd]) => dd > wristD), span = Math.max(1, dmax - wristD);
    if (hand.length < 10) continue;
    const hcx = hand.reduce((acc, [i]) => acc + (i % W), 0) / hand.length;
    let td = endOn ? [Math.sign(nxBody - hcx) || 1, 0] : [facing, 0];
    if (!endOn && Math.abs(td[0] * nx + td[1] * ny) < 0.35) td = [0, -1];
    if (td[0] * nx + td[1] * ny < 0) { nx = -nx; ny = -ny; }
    const latOf = (i) => (i % W - tx) * nx + (((i / W) | 0) - ty) * ny;
    let latMin = Infinity, latMax = -Infinity;
    for (const [i] of hand) { const l = latOf(i); if (l < latMin) latMin = l; if (l > latMax) latMax = l; }
    if (latMax - latMin < 3.5) continue;
    const litSide = nx * light[0] + ny * light[1] >= 0 ? 1 : -1;          // +1: the thumb side faces the light
    const latMid = (latMin + latMax) / 2, knuckleD = wristD + Math.max(2, Math.round(span * 0.5));
    const fingersHi = latMax - 2.6, gapLat = (latMin + fingersHi) / 2;
    // the hand sits one step under the (handTone-lit) forearm, so the thumb and the knuckle row can keep the light
    for (const [i, dd] of hand) {
      if (!inside(i)) continue;
      const a = (dd - wristD) / span, lat = latOf(i);
      // the thumb: the outer 2 px on its side, from just past the wrist to the knuckles, cut off by a dark crease
      // (on the side away from the light it is the hand tone, still a step over the crease and the palm beside it)
      if (lat > latMax - 1.6 && a > 0.1 && a < 0.7) { if (litSide < 0) shift(i, hid, -1, 2); continue; }
      if (lat > fingersHi && lat <= latMax - 1.6 && a > 0.1 && a < 0.65) { shift(i, hid, -2, 2); continue; }
      if (dd >= dmax) { shift(i, hid, -2, 2); continue; }                    // the finger tips' underside
      if (dd === knuckleD && lat < fingersHi) continue;                       // the knuckle row keeps the light
      if (dd > knuckleD && Math.abs(lat - gapLat) < 0.5) { shift(i, hid, -2, 2); continue; }   // between the fingers
      shift(i, hid, (lat - latMid) * litSide < -0.5 ? -2 : -1, 2);           // the palm side away from the light: darker
    }
  }
  // the grip: the fingers close over the hilt (and the blade's root running through the fist): a weapon cell with at
  // least half of its 8 neighbours in one hand (its outline included) becomes a finger in the hand's shade step; two
  // rounds, so a 2 px wide hilt is covered; the weapon shows where it leaves the fist
  const gripIds = ['hilt', 'blade'].map(id).filter((x) => x > 0);
  if (gripIds.length) {
    const N8 = [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1];
    for (let round = 0; round < 2; round++) {
      const wrap = [];
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
        const i = y * W + x;
        if (!gripIds.includes(part[i])) continue;
        for (const h of handIds) { let c = 0; for (const d of N8) if (part[i + d] === h) c++; if (c >= 4) { wrap.push([i, h]); break; } }
      }
      for (const [i, h] of wrap) { part[i] = h; tone[i] = key0[h] + Math.min(1, nSt[h] - 1); mark[i] = 2; }
    }
  }

  // ---------------------------------------------------------------- legs: knee creases, crease line, hem; shoes: sole, toe cap
  const legIds = ['legNear', 'legFar', 'legMid'].map(id).filter((x) => x > 0), shoeIds = ['shoeNear', 'shoeFar', 'shoeMid'].map(id).filter((x) => x > 0);
  for (const lid of legIds) {
    let y0 = Infinity, y1 = -Infinity;
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === lid && tone[i] !== 1) { if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (y1 - y0 < 8) continue;
    const ky = Math.round(y0 + (y1 - y0) * 0.55);
    for (let y = y0; y <= y1; y++) {
      let xa = Infinity, xb = -Infinity;
      for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === lid && inside(i)) { if (x < xa) xa = x; if (x > xb) xb = x; } }
      if (xb - xa < 2) continue;
      // knee: a short 2 px crease on the back of the knee (profile) or across it (front)
      if (y === ky) {
        const xs = endOn ? [Math.round((xa + xb) / 2) - 1, Math.round((xa + xb) / 2)] : facing > 0 ? [xa, xa + 1] : [xb, xb - 1];
        for (const x of xs) { const i = idx(x, y); if (i >= 0 && part[i] === lid && inside(i)) shift(i, lid, -1); }
      }
      // crease line: one step lighter down the lit third of the leg, hip to knee
      if (y < ky - 2 && y > y0 + 2 && xb - xa >= 4) { const x = litX < 0 ? xa + 1 : xb - 1; const i = idx(x + (litX < 0 ? 1 : -1), y); if (i >= 0 && part[i] === lid && inside(i)) setStep(i, lid, orig[i] - key0[lid] + 1, 1); }
    }
  }
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (!legIds.includes(part[i]) || !inside(i)) continue;
    // a hem: the row above the shoe rolls toward the light
    if (shoeIds.includes(part[i + 2 * W]) && !shoeIds.includes(part[i + W])) shift(i, part[i], 1);
  }
  for (const sid of shoeIds) {
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (part[i] !== sid || !inside(i)) continue;
      // sole: the inside row over the bottom outline is the darkest step; at 96 px a lighter welt row above it
      if (tone[i + W] === 1 && part[i + W] !== 0 && !part[i + 2 * W]) setStep(i, sid, 0, 2);
      else if (s >= 1.9 && tone[i + 2 * W] === 1 && !part[i + 3 * W] && part[i + W] === sid) setStep(i, sid, nSt[sid] - 2, 1);
    }
    // toe cap: the front-top inside px of the shoe catch the light
    let best = -1, bx = facing > 0 ? -Infinity : Infinity, by = Infinity;
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === sid && inside(i) && stepOf(i) > 0) { const better = endOn ? y < by : (facing > 0 ? x > bx : x < bx) || (x === bx && y < by); if (better) { best = i; bx = x; by = y; } } }
    if (best >= 0 && !endOn) { const t = best - facing * 2 - W; for (const j of [t, t + facing]) if (part[j] === sid && inside(j)) setStep(j, sid, nSt[sid] - 1, 2); }
    if (endOn && front > 0) {
      // laces from the front: two light px across the top of the shoe
      let ys = Infinity, xa = Infinity, xb = -Infinity;
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === sid && inside(i)) { if (y < ys) ys = y; } }
      for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, ys + 1); if (i >= 0 && part[i] === sid && inside(i)) { if (x < xa) xa = x; if (x > xb) xb = x; } }
      if (xb - xa >= 3) { const cx = (xa + xb) >> 1; for (const x of [cx, cx + 1]) { const i = idx(x, ys + 1); if (i >= 0 && part[i] === sid && inside(i)) setStep(i, sid, nSt[sid] - 1, 2); } }
    }
  }

  // greaves (body.ramps.greaves, 14 §15.3): the lower leg in that ramp, walked from the shoe up the leg (so a bent or
  // raised leg keeps its greave): the part nearer the shoe than 45 % of the leg, a cylinder lit from the light side, a
  // dark knee line at its top with a lit rim under it
  const grR = br.greaves ? RA[br.greaves] : null;
  if (grR) for (const lid of legIds) {
    const dist = new Map(), q = [];
    for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
      const i = y * W + x;
      if (part[i] === lid && tone[i] !== 1 && [-1, 1, -W, W].some((d) => shoeIds.includes(part[i + d]))) { dist.set(i, 0); q.push(i); }
    }
    for (let k = 0; k < q.length; k++) for (const d of [-1, 1, -W, W]) {
      const j = q[k] + d;
      if (part[j] === lid && tone[j] !== 1 && !dist.has(j)) { dist.set(j, dist.get(q[k]) + 1); q.push(j); }
    }
    if (!dist.size) continue;
    const dmax = Math.max(...dist.values());
    // (a leg foreshortened to a few px from the shoe is all greave, without the knee line: it does not pop between
    // trousers and steel against the frames either side)
    const short = dmax < 6, g = grR.length, gHi = Math.max(0, g - 2), cut = short ? dmax + 2 : Math.round(dmax * 0.45);
    // each row's greave extent (lit edge, width) for the cylinder
    const rows = new Map();
    for (const [i, dd] of dist) if (dd <= cut && inside(i)) { const y = (i / W) | 0, x = i % W, r = rows.get(y) ?? [x, x]; rows.set(y, [Math.min(r[0], x), Math.max(r[1], x)]); }
    for (const [i, dd] of dist) {
      if (dd > cut || !inside(i)) continue;
      const y = (i / W) | 0, x = i % W, [ia, ib] = rows.get(y), litE = litX < 0 ? ia : ib, t = Math.abs(x - litE) / Math.max(1, ib - ia);
      const k = dd === cut ? 0 : dd === cut - 1 ? (t > 0.6 ? 1 : gHi) : t < 0.35 ? gHi : t < 0.7 ? 1 : 0;
      setCol(i, grR[k], 2);
    }
  }

  // ---------------------------------------------------------------- beard (body.ramps.beard)
  // the lower face in that ramp and a tongue hanging o.beardLen × H under the chin (default 0.05). Front: sideburns down
  // the sides of the face that widen over the cheeks toward the mouth, a moustache row over the mouth (the mouth stays a
  // dark line in it), the chin covered; profile: the jaw in front of the ear, widening to the front at the mouth. The
  // tongue may pass the neck: cells it adds to the figure take the outline on the silhouette (the beard's darkest step on
  // the lit side, as the selective outline). Lit toward the light, the far edge and the tip the darkest step. Not drawn
  // from the back. All its cells are kept (mark 2); added cells belong to the face part.
  const bdR = br.beard ? RA[br.beard] : null;
  if (bdR && beardAt && skin) {
    const B = beardAt, g = bdR.length, kHi = Math.max(1, g - 2), len = Math.max(2, Math.round((o.beardLen ?? 0.05) * H0));
    const isB = new Uint8Array(W * Hh), list = [];
    const onSk = (x, y) => has(idx(x, y), skinIds);
    const putB = (x, y, any) => {
      const i = idx(x, y);
      if (i < 0 || isB[i] || x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) return;
      if (any ? armIdsAll.includes(part[i]) || id('hat') > 0 && part[i] === id('hat') : !onSk(x, y)) return;
      isB[i] = 1; list.push(i);
    };
    // the contiguous skin run of row y through column x
    const run = (x, y) => { if (!onSk(x, y)) return null; let a = x, b = x; while (onSk(a - 1, y)) a--; while (onSk(b + 1, y)) b++; return [a, b]; };
    const mouth = (x, y) => y === B.my && (B.front ? x >= B.m0 && x <= B.m1 : (x - B.mx) * facing <= 0 && (B.mx - x) * facing < B.mn);
    // from the moustache row down the beard keeps the face's width there (it covers the narrowing jaw: a mass, not a
    // strap), then hangs under the chin as a tongue that narrows to a rounded tip
    if (B.front) {
      const top = B.eyeBot + 1;
      let mA = null, mB = null;
      for (let y = top; y <= B.chin; y++) {
        const r = run(B.cx, y); if (!r) continue;
        const [a, b] = r, half = (b - a) / 2;
        if (y < B.my - 1) {
          const t = (y - top) / Math.max(1, B.my - 1 - top), w = Math.max(1, Math.round(1 + t * half * 0.55));
          for (let k = 0; k < w; k++) { putB(a + k, y, false); putB(b - k, y, false); }
          continue;
        }
        if (mA === null) { mA = a; mB = b; }
        for (let x = Math.min(a, mA); x <= Math.max(b, mB); x++) if (!mouth(x, y)) putB(x, y, x < a || x > b);
      }
      if (mA !== null) {
        const c = (mA + mB) / 2, half0 = Math.max(1.5, (mB - mA) / 2);
        for (let d = 1; d <= len; d++) {
          const q = d / (len + 1), hw = Math.max(0.5, half0 * (1 - q ** 2.2));
          for (let x = Math.ceil(c - hw); x <= Math.floor(c + hw); x++) putB(x, B.chin + d, true);
        }
      }
    } else {
      // profile: in front of the ear (its front edge ax + facing (er + 1)), widening to the face's front at the mouth
      const e0 = B.ax + facing * (B.er + 1), top = B.ay - B.er;
      let dM = null;
      for (let y = top; y <= B.chin; y++) {
        const r = run(e0, y); if (!r) continue;
        const fr = facing > 0 ? r[1] : r[0], depth = (fr - e0) * facing;
        if (y < B.my - 1) {
          const t = (y - top) / Math.max(1, B.my - 1 - top), w = Math.max(1, Math.round(1 + t * t * depth * 0.6));
          for (let k = 0; k < w; k++) putB(e0 + facing * k, y, false);
          if (y === B.my - 2) for (let k = 0; k < Math.max(2, B.mn); k++) putB(fr - facing * k, y, false);   // the moustache
          continue;
        }
        if (dM === null) dM = depth;
        for (let k = 0; k <= Math.max(depth, dM); k++) { const x = e0 + facing * k; if (!mouth(x, y)) putB(x, y, k > depth); }
      }
      // the tongue: under the jaw from its front back toward the neck, narrowing, its tip a little forward
      if (dM !== null) {
        const fe = e0 + facing * dM, w0 = Math.max(3, Math.round(dM * 0.85));
        for (let d = 1; d <= len; d++) {
          const q = d / (len + 1), w = Math.max(1, Math.round(w0 * (1 - q ** 1.8))), f = fe + facing * Math.round(q * 1.2);
          for (let k = 0; k < w; k++) putB(f - facing * k, B.chin + d, true);
        }
      }
    }
    if (list.length) {
      // per row: the beard's span, so a cell's place across it sets its shade
      const rows = new Map();
      for (const i of list) { const y = (i / W) | 0, x = i % W, r = rows.get(y); if (!r) rows.set(y, [x, x]); else { if (x < r[0]) r[0] = x; if (x > r[1]) r[1] = x; } }
      const yMax = Math.max(...rows.keys());
      const fid = faceId;
      for (const i of list) {
        const y = (i / W) | 0, x = i % W, [ra, rb] = rows.get(y), litE = litX < 0 ? ra : rb, farE = litX < 0 ? rb : ra;
        const t = Math.abs(x - litE) / Math.max(1, rb - ra);
        const open = (j) => !part[j] && !isB[j];
        const sil = open(i - 1) || open(i + 1) || open(i - W) || open(i + W);
        const below = !isB[i + W];
        if (!part[i]) part[i] = fid;                                       // a cell the tongue adds to the figure
        let k = t < 0.34 ? kHi : 1;
        if ((x === farE && rb - ra >= 2) || (below && y >= yMax - 1)) k = 0;
        if (sil && ((x - (ra + rb) / 2) * litX <= 0 || below)) { tone[i] = 1; mark[i] = 2; continue; }   // outline: shadow side and tip
        if (sil) k = 0;
        setCol(i, bdR[k], 2);
      }
    }
  }

  // ---------------------------------------------------------------- silhouette corner AA (curved parts)
  const aaIds = [...skinIds, hairId, ...handIds, ...shoeIds, id('hat')].filter((x) => x > 0);
  aaCell.fill(0);
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (!aaIds.includes(part[i]) || tone[i] === 1 || mark[i] >= 2) continue;
    const ol = (j) => tone[j] === 1 && part[j] !== 0;
    // an inside cell in the elbow of a 1 px staircase: two orthogonal outline neighbours that meet at a corner
    const u = ol(i - W), d = ol(i + W), l = ol(i - 1), r = ol(i + 1);
    const corner = (u && l && !d && !r && !part[i - W - 1]) || (u && r && !d && !l && !part[i - W + 1]) || (d && l && !u && !r && !part[i + W - 1]) || (d && r && !u && !l && !part[i + W + 1]);
    if (corner) { shift(i, part[i], -1); aaCell[i] = 1; }
  }

  // ---------------------------------------------------------------- clean-up: soft marks that became lone px go back
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (mark[i] !== 1) continue;
    const c = colors[tone[i]];
    let same = false;
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (part[i + d] && colors[tone[i + d]] === c) { same = true; break; }
    if (!same) tone[i] = orig[i];
  }
  hairClean();
  // the intended 1 px accents left (eye glints, rivets, the nose tip): accent cells with no equal 8-neighbour (Q5 allows
  // them up to a cap; other kept marks that end up alone count as noise)
  let accents = 0;
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (mark[i] !== 3) continue;
    const c = colors[tone[i]];
    let same = false;
    for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (part[i + d] && colors[tone[i + d]] === c) { same = true; break; }
    if (!same) accents++;
  }
  R.accents = accents;
  const order = new Uint8Array(colors.length - 1);
  for (let k = 1; k < colors.length; k++) order[k - 1] = k;
  G.emit(1, order);
}
