// Detail pass of tier hd (D-29, 14 §15). Runs on a built biped's figure grid (part id + tone key per cell) after
// R.build() and before R.draw(): it re-tones cells and re-emits the display list, so the upstream engine is not changed
// and the other tiers render byte for byte as before. Every colour it adds is a step of a style ramp (palette gate).
// Sizes scale with H / 48 (the hi tier's base height).
//
// Features: eyes (lash, iris, pupil, white, glint), brows, nose and mouth hints, ear (profile); hair strand clusters
// with a sheen band; a V collar; belt buckle and belt edge; sleeve cuffs; knee creases and trouser hems; shoe soles and
// toe caps; finger and thumb lines; plate lames, rivets and a specular glint on a metal top; corner anti-aliasing on
// the silhouette; a clean-up of lone px the pass made.

const A = new Float64Array(2);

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
  const white = (RA.hair_white ?? skin)[(RA.hair_white ?? skin).length - 1];

  // ---------------------------------------------------------------- hair: strand clusters + sheen band
  const hairId = id('hair');
  if (hairId > 0) {
    const [hx, hy] = toGrid(J.headU, J.headV), hr = J.headR;
    // clumps: angular sectors round a crown above and behind the head centre; a 1 px dark line between clumps (in px,
    // so it stays one unbroken line), a 2 px light streak down the middle of each clump on the lit side
    const n = Math.max(5, Math.round(3 + 3 * s)), mid = Math.min(nSt[hairId] - 1, 2), sec = (2 * Math.PI) / n;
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
      if (dEdge < 0.55 && rp > hr * 0.45 && k > 0) setStep(i, hairId, k - 1, 1);
      else if (nSt[hairId] >= 5 && lit && dMid < 1.0 && r > 0.45 && r < 0.9) setStep(i, hairId, Math.max(k, mid) + 1, 1);
    }
  }

  // ---------------------------------------------------------------- face: eyes, brows, nose, mouth, ear
  const FM = R.faceMarks;
  const eyes = [];
  for (const [e, side] of [[R.eye, -facing], [R.eyeFar, facing]]) if (e.on) eyes.push({ e, side, left: side > 0 ? e.x - (e.w - 1) : e.x });
  if (eyes.length && skin && FM) {
    FM.n = 0;
    const profile = eyes.length === 1 && !endOn;
    const iris = hair ? hair[Math.min(2, hair.length - 1)] : outline, irisD = hair ? hair[Math.min(1, hair.length - 1)] : outline;
    const skinK = (k) => key0[faceId] + Math.max(0, Math.min(nSt[faceId] - 1, k));
    const baseFace = (() => { let best = -1, n = 0; const cnt = new Map(); for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === faceId && tone[i] !== 1) cnt.set(tone[i], (cnt.get(tone[i]) ?? 0) + 1); } for (const [t, c] of cnt) if (c > n) { n = c; best = t; } return best >= 0 ? best - key0[faceId] : 3; })();
    const onSkin = (x, y) => has(idx(x, y), skinIds);
    for (const { e, side, left } of eyes) {
      const ex = left + G.ox, ey = e.y + G.oy, w = e.w, h = e.h;
      // brow: a gap row, then the hair's dark step, one px wider than the eye, its outer end one px lower (blinks too)
      const bc = hair ? hair[Math.min(1, hair.length - 1)] : outline, by = ey - Math.max(2, Math.round(1.6 * s));
      const bw = w + (s >= 1.3 ? 1 : 0), bx = side > 0 ? ex : ex - (bw - w);
      for (let x = 0; x < bw; x++) {
        const outer = side > 0 ? x === bw - 1 : x === 0, yy = by + (outer && s >= 1.3 ? 1 : 0);
        if (onSkin(bx + x, yy)) setCol(idx(bx + x, yy), bc);
        if (s >= 1.9 && !outer && x > 0 && x < bw - 1 && onSkin(bx + x, yy - 1)) setCol(idx(bx + x, yy - 1), bc);   // a thicker middle at 96
      }
      if (R.pose.blink) { for (let x = 0; x < w; x++) if (onSkin(ex + x, ey + h - 1)) setCol(idx(ex + x, ey + h - 1), outline); continue; }
      // the white sits on the side away from the nose (front: outward; profile: behind)
      const wcol = profile ? (facing > 0 ? 0 : w - 1) : (side > 0 ? w - 1 : 0);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = idx(ex + x, ey + y);
        if (!onSkin(ex + x, ey + y)) continue;
        if (y === 0) setCol(i, outline);                                         // the lash line
        else if (x === wcol && w >= 3) setCol(i, y === h - 1 ? sk(baseFace - 1) : white);
        else setCol(i, y === h - 1 ? irisD : y >= Math.ceil(h / 2) && x !== wcol ? outline : iris);   // iris over a dark pupil
      }
      // the lash runs one px past the outer corner (front, from 64 px)
      if (s >= 1.3 && !profile) { const xo = side > 0 ? ex + w : ex - 1; if (onSkin(xo, ey + 1)) setCol(idx(xo, ey + 1), outline); }
      // glint: the iris corner toward the light, inside the eye (an eye the engine narrowed to 1 px has none)
      const gx = ex + (litX < 0 ? (wcol === 0 ? 1 : 0) : (wcol === w - 1 ? w - 2 : w - 1)), gy = ey + 1;
      if (w >= 2 && h >= 2 && gx >= ex && gx < ex + w && onSkin(gx, gy)) { setCol(idx(gx, gy), white, 3); if (FM.n < 8) { FM.x[FM.n] = gx - G.ox; FM.y[FM.n] = gy - G.oy; FM.w[FM.n] = 1; FM.h[FM.n] = 1; FM.c[FM.n] = white; FM.n++; } }
    }
    const eyeBot = Math.max(...eyes.map(({ e }) => e.y + e.h)) + G.oy;
    if (!profile) {
      // front: nose (a shadow column on the side away from the light, a dark tip), mouth (a line with a lit lower lip)
      const cx = Math.round(eyes.reduce((a, { e, left }) => a + left + e.w / 2, 0) / eyes.length + G.ox - 0.5);
      // the face below the eyes: nose at 0.35 of the way to the chin, mouth at 0.7 (stylized faces are short)
      let chin = eyeBot; while (onSkin(cx, chin + 1) && chin < eyeBot + 40) chin++;
      const span = chin - eyeBot;
      const ny1 = eyeBot + Math.max(1, Math.round(span * 0.35)), ny0 = Math.max(eyeBot, ny1 - Math.round(1.2 * s));
      for (let y = ny0; y < ny1; y++) if (onSkin(cx - litX, y)) setStep(idx(cx - litX, y), faceId, baseFace - 1, 2);
      if (onSkin(cx, ny1)) setStep(idx(cx, ny1), faceId, baseFace - 2, 3);
      if (onSkin(cx - litX, ny1)) setStep(idx(cx - litX, ny1), faceId, baseFace - 1, 2);
      const my = Math.min(chin - 2, eyeBot + Math.max(ny1 - eyeBot + 2, Math.round(span * 0.66))), mw = Math.max(2, Math.round(1.8 * s));
      for (let x = 0; x < mw; x++) { const xx = cx - (mw >> 1) + x; if (onSkin(xx, my)) setCol(idx(xx, my), sk(baseFace - (x === 0 || x === mw - 1 ? 1 : 2))); }
      if (s >= 1.9) for (let x = 1; x < mw - 1; x++) { const xx = cx - (mw >> 1) + x; if (onSkin(xx, my + 1)) setStep(idx(xx, my + 1), faceId, baseFace + 1, 2); }
    } else {
      // profile: a nostril under the nose bump, a mouth at the front, an ear at the middle of the head
      // the first column in front of the eye (the eye spans [x, x + w − 1] facing right, [x − w + 1, x] facing left)
      const e = eyes[0].e, fx = (facing > 0 ? e.x + e.w : e.x - e.w) + G.ox;
      let tip = fx; for (let k = 0; k < 8; k++) { const xx = fx + facing * k; if (onSkin(xx, eyeBot + 1)) tip = xx; }
      if (onSkin(tip - facing, eyeBot + 1)) setStep(idx(tip - facing, eyeBot + 1), faceId, baseFace - 2, 3);
      let chin = eyeBot; while (onSkin(fx, chin + 1) && chin < eyeBot + 40) chin++;
      const my = Math.max(eyeBot + 2, Math.min(chin - 1, eyeBot + Math.round((chin - eyeBot) * 0.7)));
      let mx = fx; for (let k = 0; k < 8; k++) { const xx = fx + facing * k; if (onSkin(xx, my) && onSkin(xx + facing, my)) mx = xx; }
      for (let k = 0; k < Math.max(2, Math.round(1.6 * s)); k++) if (onSkin(mx - facing * k, my)) setCol(idx(mx - facing * k, my), sk(baseFace - 3));
      const [ax, ay] = toGrid(J.headU - J.headR * 0.18, J.headV - J.headR * 0.12);
      const er = Math.max(1, Math.round(1.4 * s));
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
  const H0 = H, hipV0 = (H0 - 2 * J.headR) * (o.legLen ?? 0.47) + 0.5, hemV = Math.max(0.5, (o.hem ?? 0.36) * H0);
  const waistV = Math.max(hipV0 + 0.04 * H0, hemV + 0.02 * H0);
  // a standing torso point → the posed one (body.js up(): the drop by the hips and bob, the bow), found from the posed
  // neck (J.neck = up(0.01 H, shoulders + breath)), so the belt rows follow the walk bob, the crouch and the breath
  const brth = o.smooth === true ? R.pose.breath * 0.5 : Math.round(R.pose.breath * 0.5 + 0.25);
  const neckRest = [0.01 * H0, H0 - 2 * J.headR - 0.01 * H0 + brth], cb = Math.cos(J.bow ?? 0), sb = Math.sin(J.bow ?? 0);
  const torso = (u, v) => { const du = u - neckRest[0], dv = v - neckRest[1]; return toGrid(J.neckU + du * cb + dv * sb, J.neckV - du * sb + dv * cb); };
  if (bodyId > 0) {
    const [nx, ny] = toGrid(J.neckU, J.neckV);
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
    // belt band rows (body.js pattern: |v − waistV| < 0.06 H): edge light on top, buckle at the front
    if (o.belt && !metal) {
      const [, wy] = torso(0, waistV), half = Math.round(0.06 * H0) - 1;
      const y0 = wy - half, y1 = wy + half;
      let fxMin = Infinity, fxMax = -Infinity;
      for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, wy); if (i >= 0 && part[i] === bodyId && tone[i] !== 1) { if (x < fxMin) fxMin = x; if (x > fxMax) fxMax = x; } }
      // a belt is a few px whatever the height: rows of the 0.12 H band beyond them get the cloth back (+2 steps)
      const keep = Math.round(2 + s) >> 1;
      // (the cloth tone of that column just above or below the band: with 4-step ramps the band's −2 is clamped, so
      // adding 2 back would come out lighter than the cloth)
      const cloth = (x, y) => {
        const j = y < wy ? idx(x, y0 - 1) : idx(x, y1 + 1);
        return j >= 0 && part[j] === bodyId && tone[j] !== 1 ? tone[j] - key0[bodyId] : orig[idx(x, y)] - key0[bodyId] + 2;
      };
      for (let y = y0; y <= y1; y++) if (Math.abs(y - wy) > keep) for (let x = fxMin; x <= fxMax; x++) {
        const i = idx(x, y); if (i >= 0 && part[i] === bodyId && inside(i)) setStep(i, bodyId, cloth(x, y), 2);
      }
      for (let x = fxMin; x <= fxMax; x++) { const i = idx(x, wy - keep); if (i >= 0 && part[i] === bodyId && inside(i)) shift(i, bodyId, 1); }
      const gold = RA.gold ?? RA.steel;
      // the buckle from the front only: in profile the hanging arm covers the front of the waist
      if (gold && fxMin < Infinity && endOn && front > 0) {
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
      }
    }
    // compression folds above the waist: short dark dashes with a lit px above (front: two, staggered)
    if (!metal) {
      const [, wy] = torso(0, waistV + 0.08 * H0);
      for (const [dx, dy] of endOn ? [[-0.09, 0], [0.07, 2], [-0.02, 5]] : [[0.04 * facing, 0], [-0.04 * facing, 3]]) {
        const cx = nx + Math.round(dx * H0), cy = wy - Math.round(dy * s);
        for (let k = -1; k <= 1; k++) {
          const i = idx(cx + k, cy + (k === 1 ? 1 : 0));
          if (i >= 0 && part[i] === bodyId && inside(i)) { shift(i, bodyId, -1); const j = i - W; if (part[j] === bodyId && inside(j)) setStep(j, bodyId, orig[j] - key0[bodyId] + 1, 1); }
        }
      }
    }
    // metal: lames (a dark line, a lit line under it) every ~0.055 H below the chest, rivets at their ends, a glint
    if (metal) {
      const [, cy] = toGrid(J.chestU, J.chestV), [, hy] = torso(0, hemV);
      const gap = Math.max(3, Math.round(0.055 * H0));
      for (let y = cy + Math.round(gap * 1.2); y < hy - 1; y += gap) {
        let xa = Infinity, xb = -Infinity;
        for (let x = bb[0]; x <= bb[2]; x++) { const i = idx(x, y); if (i >= 0 && part[i] === bodyId && inside(i)) { setStep(i, bodyId, 1, 1); const j = i + W; if (part[j] === bodyId && inside(j)) setStep(j, bodyId, Math.max(stepOf(j), orig[j] - key0[bodyId]) + 1, 1); if (x < xa) xa = x; if (x > xb) xb = x; } }
        if (xb - xa > 6) for (const rx of [xa + 2, xb - 2]) { const i = idx(rx, y - 1); if (i >= 0 && part[i] === bodyId && inside(i)) { setStep(i, bodyId, nSt[bodyId] - 1, 3); setStep(i + W, bodyId, 0, 2); } }
      }
      // the brightest px of the chest highlight band take a near-white specular dot
      let best = -1, bestD = Infinity;
      const [cx0, cy0] = toGrid(J.chestU - 0.06 * H0 * facing, J.chestV + 0.02 * H0);
      for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) { const i = y * W + x; if (part[i] === bodyId && inside(i) && stepOf(i) === nSt[bodyId] - 1) { const d = Math.hypot(x - cx0, y - cy0); if (d < bestD) { bestD = d; best = i; } } }
      if (best >= 0) { setCol(best, white); const j = best + 1; if (part[j] === bodyId && inside(j)) setCol(j, white); }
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
  // the hand part is the forearm skin (short sleeve) and the hand: each cell's distance from the sleeve, walked inside
  // the part, runs down the limb; the hand is the last 2 rHand of it. A wrist line across it, finger gaps in the palm.
  const rH = 0.05 * H0 * (o.handSize ?? o.limbs ?? 1);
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
    if (!wn || !tn) continue;
    wx /= wn; wy /= wn; tx /= tn; ty /= tn;
    const len = Math.hypot(tx - wx, ty - wy) || 1, nx = -(ty - wy) / len, ny = (tx - wx) / len;
    let hw = 0;
    const palm = [...dist].filter(([, dd]) => dd > Math.max(0, wristD) + rH * 0.8);
    for (const [i] of palm) hw = Math.max(hw, Math.abs((i % W - tx) * nx + (((i / W) | 0) - ty) * ny));
    if (hw < 2) continue;
    const gaps = endOn ? [-0.4, 0.3] : [0];
    for (const [i, dd] of palm) {
      if (!inside(i) || dd >= dmax) continue;
      const lat = (i % W - tx) * nx + (((i / W) | 0) - ty) * ny;
      if (gaps.some((g) => Math.abs(lat - g * hw) < 0.5)) shift(i, hid, -1, 2);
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

  // ---------------------------------------------------------------- silhouette corner AA (curved parts)
  const aaIds = [...skinIds, hairId, ...handIds, ...shoeIds, id('hat')].filter((x) => x > 0);
  for (let y = bb[1]; y <= bb[3]; y++) for (let x = bb[0]; x <= bb[2]; x++) {
    const i = y * W + x;
    if (!aaIds.includes(part[i]) || tone[i] === 1 || mark[i] >= 2) continue;
    const ol = (j) => tone[j] === 1 && part[j] !== 0;
    // an inside cell in the elbow of a 1 px staircase: two orthogonal outline neighbours that meet at a corner
    const u = ol(i - W), d = ol(i + W), l = ol(i - 1), r = ol(i + 1);
    const corner = (u && l && !d && !r && !part[i - W - 1]) || (u && r && !d && !l && !part[i - W + 1]) || (d && l && !u && !r && !part[i + W - 1]) || (d && r && !u && !l && !part[i + W + 1]);
    if (corner) shift(i, part[i], -1);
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
