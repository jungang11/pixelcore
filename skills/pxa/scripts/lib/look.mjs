// Two aids for whoever draws a character (a person or an AI agent), both read-only:
//   look: chosen frames of one or more characters side by side, feet on one line, big enough to judge the px
//   rig:  the standing figure as text (one letter per part) with a ruler from a joint, to place body.patches by
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, loadAsset } from './spec.mjs';
import { loadEngine } from './engine.mjs';
import { renderRows, standingRig } from './render.mjs';
import { ANCHORS } from './patch.mjs';
import { isVfxAsset, loadVfx, renderVfx, trimSpent } from './vfx.mjs';
import { isSpriteAsset, loadSprite, renderSprite } from './sprite.mjs';
import { writeAtomic } from './io.mjs';
import { PxaError, EXIT } from './util.mjs';

const BG = [92, 100, 116, 255];
const usage = (m, hint) => { throw new PxaError(m, EXIT.USAGE, hint ? { hint } : {}); };

/**
 * "idle.side.0", "attack.side.*" (every frame), "attack.side.0-5", "walk" (view: side, else the first; every frame).
 * @returns {{ row: number, i: number, name: string }[]}
 */
export function pickFrames(model, text) {
  const out = [];
  for (const one of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const [anim, view, frame = '*'] = one.split('.');
    const rows = model.rows.map((r, row) => ({ r, row })).filter(({ r }) => r.anim.name === anim);
    if (!rows.length) usage(`--frames ${one}: ${model.id} has no animation "${anim}"`, `it has ${[...new Set(model.rows.map((r) => r.anim.name))].join(', ')}`);
    const hit = view ? rows.find(({ r }) => r.view === view) : rows.find(({ r }) => r.view === 'side') ?? rows[0];
    if (!hit) usage(`--frames ${one}: "${anim}" has no view "${view}"`, `it has ${rows.map(({ r }) => r.view).join(', ')}`);
    const n = hit.r.anim.frames, m = /^(\d+)(?:-(\d+))?$/.exec(frame);
    if (frame !== '*' && (!m || +m[1] >= n || +(m[2] ?? m[1]) >= n)) usage(`--frames ${one}: frames are 0..${n - 1}`);
    const a = m ? +m[1] : 0, b = m ? +(m[2] ?? m[1]) : n - 1;
    for (let i = a; i <= b; i++) out.push({ row: hit.row, i, name: `${anim}.${hit.r.view}.${i}` });
  }
  return out;
}

/** the default picks: standing in every view, a stride, a run, the first attack's blow, a hit */
function defaultFrames(model) {
  const has = (a, v) => model.rows.find((r) => r.anim.name === a && r.view === v), out = [];
  for (const v of ['side', 'front', 'back']) if (has('idle', v)) out.push(`idle.${v}.0`);
  for (const [a, k] of [['walk', 0], ['walk', 0.25], ['run', 0.2], ['attack', 0.2], ['attack', 0.45], ['hurt', 0.2]]) {
    const r = has(a, 'side');
    if (r) out.push(`${a}.side.${Math.floor(r.anim.frames * k)}`);
  }
  return out.length ? out.join(',') : model.rows.map((r) => `${r.anim.name}.${r.view}.0`).join(',');
}

/** @param {string} wsDir @param {string[]} ids @param {{ frames?: string, scale?: number, cols?: number, out?: string }} o */
export async function look(wsDir, ids, o = {}) {
  const ws = loadWorkspace(wsDir), { E, png } = await loadEngine(ws.dir), k = o.scale ?? 3, cells = [];
  for (const id of ids) {
    const vfx = isVfxAsset(ws.dir, id), drawn = isSpriteAsset(ws.dir, id), model = vfx ? loadVfx(ws, id) : drawn ? loadSprite(ws, id) : loadAsset(ws, id), rows = await (vfx ? renderVfx : drawn ? renderSprite : renderRows)(E, model);
    if (vfx) trimSpent(model, rows);
    for (const f of pickFrames(model, o.frames ?? (vfx ? model.anims.map((a) => a.name).join(',') : defaultFrames(model)))) {
      const d = rows[f.row].frames[f.i].data, [w, h] = model.cell;
      let x0 = w, x1 = -1, y0 = h;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; }
      cells.push({ id, name: f.name, d, w, h, foot: model.pivot[1], px: model.pivot[0], x0: Math.min(x0, model.pivot[0]), x1: Math.max(x1, model.pivot[0]), y0, size: [x1 - x0 + 1, h - y0] });
    }
  }
  if (!cells.length) usage('nothing to look at');
  // every cell as wide as the widest frame about its pivot, feet on one line
  const L = Math.max(...cells.map((c) => c.px - c.x0)) + 3, R = Math.max(...cells.map((c) => c.x1 - c.px)) + 4;
  const T = Math.max(...cells.map((c) => c.foot - c.y0)) + 3, B = Math.max(...cells.map((c) => c.h - c.foot)) + 2;
  const cw = L + R, ch = T + B, cols = Math.min(cells.length, o.cols ?? Math.max(1, Math.floor(1900 / (cw * k)))), lines = Math.ceil(cells.length / cols);
  const W = cols * cw * k, H = lines * ch * k, data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) data.set(BG, i * 4);
  cells.forEach((c, n) => {
    const ox = (n % cols) * cw, oy = Math.floor(n / cols) * ch;
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const sx = c.px - L + x, sy = c.foot - T + y;
      if (sx < 0 || sy < 0 || sx >= c.w || sy >= c.h) continue;
      const s = (sy * c.w + sx) * 4, a = c.d[s + 3] / 255;
      if (!a) continue;
      for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) { const t = (((oy + y) * k + v) * W + (ox + x) * k + u) * 4; for (let q = 0; q < 3; q++) data[t + q] = Math.round(c.d[s + q] * a + BG[q] * (1 - a)); }
    }
  });
  const file = o.out ? path.resolve(ws.dir, o.out) : path.join(ws.dir, 'build', `${ids[0]}.look.png`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeAtomic(file, png.encodePNG({ width: W, height: H, data }));
  return { file, width: W, height: H, cols, cell: [cw * k, ch * k], frames: cells.map((c) => (ids.length > 1 ? `${c.id}:` : '') + c.name) };
}

const LETTER = { head: 'h', face: 'F', hair: 'H', hat: 'T', body: 'B', armNear: 'A', armFar: 'f', armMid: 'm', handNear: 'Y', handFar: 'y', handMid: 'j', legNear: 'L', legFar: 'l', shoeNear: 'V', shoeFar: 'v', blade: 'W', hilt: 'w' };

/** @param {string} wsDir @param {string} id @param {{ view?: string, anchor?: string }} o */
export async function rig(wsDir, id, o = {}) {
  const ws = loadWorkspace(wsDir), { E } = await loadEngine(ws.dir), model = loadAsset(ws, id);
  if (model.body?.plan !== 'biped') usage(`${id}: pxa rig reads bipeds only`);
  const view = o.view ?? 'side', anchor = o.anchor ?? 'neck';
  if (!ANCHORS.includes(anchor)) usage(`--anchor ${anchor}: one of ${ANCHORS.join(', ')}`);
  // the bare figure: with the patches on, the map would show the drawings instead of what they go on
  const bare = { ...model, body: { ...model.body, patches: undefined } };
  const R = standingRig(E, bare, view);
  if (!R) usage(`${id}: no figure to show`);
  const G = R.fig.G, J = R.J, A = [0, 0], at = (u, v) => { R.at(u, v, A); return [Math.round(A[0] + G.ox), Math.round(A[1] + G.oy)]; };
  const joints = { head: at(J.headU, J.headV), neck: at(J.neckU, J.neckV), chest: at(J.chestU, J.chestV), hip: at(J.hipU, J.hipV), hand: at(J.handU[0], J.handV[0]) };
  const [ax, ay] = joints[anchor], name = Object.fromEntries(Object.entries(R.part).map(([n, v]) => [v, LETTER[n] ?? '?']));
  const x0 = G.bb[0] - 2, x1 = G.bb[2] + 2, lines = [];
  const ruler = (f) => '      ' + Array.from({ length: x1 - x0 + 1 }, (_, i) => f(x0 + i - ax)).join('');
  lines.push(ruler((x) => (x % 10 === 0 ? String(Math.abs(x / 10) % 10) : ' ')), ruler((x) => String(Math.abs(x) % 10)));
  for (let y = G.bb[1]; y <= G.bb[3]; y++) {
    let s = '';
    for (let x = x0; x <= x1; x++) { const i = y * G.w + x; s += !G.part[i] ? '.' : G.tone[i] === 1 ? '#' : name[G.part[i]]; }
    lines.push(`${String(y - ay).padStart(5)} ${s}`);
  }
  const rel = Object.fromEntries(Object.entries(joints).map(([n, [x, y]]) => [n, [x - ax, y - ay]]));
  return { id, view, anchor, joints: rel, height: G.bb[3] - G.bb[1] + 1, legend: Object.fromEntries(Object.entries(LETTER).map(([a, b]) => [b, a])), lines };
}
