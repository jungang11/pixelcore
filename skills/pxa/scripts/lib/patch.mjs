// Pixel patches (body.patches, tier hd bipeds): small hand-placed pixel drawings that ride on the rig. A patch is TEXT,
// not an image: rows of characters, each character a step of one of the style's ramps, so it stays inside the palette
// gate, follows a colour change of the style, and any agent can read and edit it. It is stamped on the built figure
// grid after the detail pass, at a joint, so the motion stays the rig's. Views without a drawing keep the drawn figure.
//
// '.' = nothing here (the replaced parts are cleared), '#' = outline, any other character = body.patches[].keys.
// Rows face right; a rig facing left mirrors them. A tilted head shears the rows by whole px. `sway` names rows (hair
// ends, a scarf's tail) that follow one frame late by 1 px (pose.trail).

const A = new Float64Array(2);
const ANCHOR = { head: (J) => [J.headU, J.headV], neck: (J) => [J.neckU, J.neckV], chest: (J) => [J.chestU, J.chestV], hip: (J) => [J.hipU, J.hipV] };
export const ANCHORS = Object.keys(ANCHOR);
/** figure parts a patch may replace or draw over */
export const PATCH_PARTS = ['head', 'face', 'hair', 'hat', 'body', 'armNear', 'armFar', 'armMid', 'handNear', 'handFar', 'handMid', 'legNear', 'legFar', 'shoeNear', 'shoeFar'];

/**
 * Problems of the asset's patches: [[json path below body.patches, message]…].
 * @param {any[]} patches @param {{ ramps: Record<string, any> }} style @param {(name: string) => number | null} steps ramp length
 */
export function checkPatches(patches, style, steps) {
  const out = [];
  patches.forEach((p, pi) => {
    for (const [ch, v] of Object.entries(p.keys)) {
      const at = `[${pi}].keys.${ch}`;
      if ([...ch].length !== 1 || ch === '.' || ch === '#') { out.push([at, 'a key is one character other than "." and "#"']); continue; }
      const m = /^([a-z0-9_]+):(\d+)$/.exec(v), n = m && style.ramps[m[1]] ? steps(m[1]) : null;
      if (n === null) out.push([at, `"${v}": expected "<ramp>:<step>" with a ramp of the style`]);
      else if (+m[2] >= n) out.push([at, `"${v}": the ramp has steps 0..${n - 1}`]);
    }
    for (const [view, d] of Object.entries(p.views)) {
      const w = d.rows[0].length;
      d.rows.forEach((r, i) => {
        if (r.length !== w) out.push([`[${pi}].views.${view}.rows[${i}]`, `${r.length} characters, the first row has ${w}`]);
        for (const ch of r) if (ch !== '.' && ch !== '#' && !p.keys[ch]) { out.push([`[${pi}].views.${view}.rows[${i}]`, `character "${ch}" is not in keys`]); break; }
      });
      for (const [k, r] of Object.entries(d.blink ?? {})) {
        if (!(+k < d.rows.length)) out.push([`[${pi}].views.${view}.blink.${k}`, 'no such row']);
        else if (r.length !== w) out.push([`[${pi}].views.${view}.blink.${k}`, `${r.length} characters, the rows have ${w}`]);
        for (const ch of r) if (ch !== '.' && ch !== '#' && !p.keys[ch]) { out.push([`[${pi}].views.${view}.blink.${k}`, `character "${ch}" is not in keys`]); break; }
      }
    }
  });
  return out;
}

/**
 * Stamp the patches on the built grid and emit it again.
 * @param {any} R built biped (after the detail pass) @param {{ ramps: Record<string, number[]> }} ctx @param {any[]} patches
 */
export function applyPatches(R, ctx, patches) {
  const fig = R.fig, G = fig.G, P = R.part, W = G.w, H = G.h, part = G.part, tone = G.tone, colors = fig.colors, J = R.J;
  const endOn = Math.abs(fig.turn) <= 0.34, facing = fig.facing < 0 ? -1 : 1;
  const view = !endOn ? 'side' : fig.front > 0 ? 'front' : 'back';
  const key = (c) => { c &= 0xffffff; let k = colors.indexOf(c, 2); if (k < 0) { k = colors.length; colors.push(c); } return k; };
  let hit = false;
  for (const p of patches) {
    const d = p.views[view];
    if (!d || (p.when === 'sheathed' && R.weapon?.on)) continue;
    hit = true;
    const ids = (names) => (names ?? []).map((n) => P[n]).filter((x) => x > 0);
    const gone = new Set(ids(p.replaces)), over = new Set(ids(d.over ?? p.over)), own = P[p.part ?? p.replaces?.[0] ?? 'body'];
    if (gone.size) for (let i = 0; i < part.length; i++) if (gone.has(part[i])) { part[i] = 0; tone[i] = 0; }
    const [u, v] = ANCHOR[p.anchor](J);
    R.at(u, v, A);
    const ax = Math.round(A[0] + G.ox), ay = Math.round(A[1] + G.oy);
    const tilt = p.anchor === 'head' && !endOn ? Math.tan(Math.max(-0.35, Math.min(0.35, (R.pose.bow ?? 0) * 0.6 + (R.pose.nod ?? 0)))) : 0;
    const blink = R.pose.blink > 0 && d.blink ? d.blink : null;
    const lut = Object.fromEntries(Object.entries(p.keys).map(([ch, s]) => { const [r, k] = s.split(':'); return [ch, key(ctx.ramps[r][+k])]; }));
    const tr = R.pose.trail, o = p.anchor === 'head' ? 0 : 2, one = (v) => Math.max(-1, Math.min(1, Math.round(v || 0)));
    const lx = endOn ? 0 : one(tr?.[o]), ly = one(-tr?.[o + 1]), sway = d.sway;
    // cloth (a cape): the lower a row, the farther it streams behind the motion and the more it waves; whole px
    const g = R.gait ?? { v: 0, phase: 0 }, cloth = d.stream ? (ri) => {
      const t = ri / Math.max(1, d.rows.length - 1);
      return Math.round(-(endOn ? 0 : d.stream) * g.v * t ** 1.4 + (0.6 + 1.4 * g.v) * t * Math.sin(2 * Math.PI * (g.phase * (g.v > 0 ? 2 : 1) - 0.8 * t)));
    } : () => 0;
    const line = (ri, sx, sy) => {
      const row = blink?.[ri] ?? d.rows[ri], dy = d.at[1] + ri, y = ay + dy + sy, sh = Math.round(-dy * tilt) + sx + cloth(ri);
      if (y < 1 || y >= H - 1) return;
      for (let c = 0; c < row.length; c++) {
        const ch = row[c];
        if (ch === '.') continue;
        const x = ax + facing * (d.at[0] + c + sh);
        if (x < 1 || x >= W - 1) continue;
        const i = y * W + x;
        if (part[i] && !over.has(part[i])) continue;       // an arm or a weapon in front of it stays in front
        part[i] = own;
        tone[i] = ch === '#' ? 1 : lut[ch];
        if (x < G.bb[0]) G.bb[0] = x; if (x > G.bb[2]) G.bb[2] = x; if (y < G.bb[1]) G.bb[1] = y; if (y > G.bb[3]) G.bb[3] = y;
      }
    };
    const swayed = (ri) => sway && ri >= sway[0] && ri <= sway[1];
    for (let ri = 0; ri < d.rows.length; ri++) line(ri, swayed(ri) ? lx : 0, swayed(ri) ? ly : 0);
    // rows moved away from the still ones leave a gap of one row: the nearest swaying row fills it
    if (sway && ly) { const ri = ly < 0 ? sway[1] : sway[0]; if (ly < 0 ? ri < d.rows.length - 1 : ri > 0) line(ri, lx, 0); }
  }
  if (!hit) return;
  const order = new Uint8Array(colors.length - 1);
  for (let k = 1; k < colors.length; k++) order[k - 1] = k;
  G.emit(1, order);
}
