// Tier hd (D-29, 14 §15): the hand and boot silhouettes of body.js (P22, opt-in), the hd presets and style, the
// resolution-aware quality bar (px sizes as a share of the tier's reference height), the palette gate counting the hit
// flash apart, and the example hero64: every gate and Q1–Q13 pass with the clip names of the hero.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadWorkspace, loadAsset, loadStyle, presetFor, TIER_STYLE, hiFamily } from '../scripts/lib/spec.mjs';
import { barOf, barPx, legShare } from '../scripts/lib/quality.mjs';
import { measureMotion } from '../scripts/lib/motion.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { standingRig, rampsOf } from '../scripts/lib/render.mjs';
import fs from 'node:fs';
import { REPO, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

let E;
const RAMP = (k) => E.rampFrom(k, 4);
/** a built biped (64 px, 4-step ramps) standing in `view`; helpers over its figure grid */
function biped(o, view = 'side') {
  E.setFrame(200, 200, 1);
  const R = E.createBiped({
    H: 64, outline: 0x101010, skin: RAMP([0x301810, 0xa06040, 0xf0c0a0]), top: RAMP([0x200810, 0xa03040, 0xf0a0a0]),
    legs: RAMP([0x101830, 0x3050a0, 0xa0c0f0]), shoes: RAMP([0x180c08, 0x603820, 0xb07850]), sleeve: 'short', limbs: 1.2, ...o,
  });
  const p = R.pose;
  p.yaw = view === 'front' ? E.VIEWS.front : NaN; p.turn = 1; p.legs = 'stand';
  R.build();
  const G = R.fig.G, P = R.part;
  const rows = (name) => {
    const id = P[name], m = new Map();
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === id) { const y = (i / G.w) | 0, x = i % G.w; const r = m.get(y) ?? [x, x]; m.set(y, [Math.min(r[0], x), Math.max(r[1], x)]); }
    return [...m].sort((a, b) => a[0] - b[0]).map(([y, [a, b]]) => ({ y, w: b - a + 1 }));
  };
  return { R, rows };
}

test('P22 body.js: handShape mitt (a palm wider than the wrist) and shoeShape boot (a flat sole); defaults unchanged', async () => {
  E = await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  // the hand part from the side (bare forearm + hand, top to bottom): the mitt's forearm tapers to a narrower wrist
  // (the narrowest row of the middle), its palm reaches further down the arm, and it is still wider than the wrist
  const shape = (o) => {
    const r = biped(o).rows('handNear'), mid = r.slice(Math.floor(r.length * 0.3), Math.ceil(r.length * 0.65));
    const k = r.indexOf(mid.reduce((m, x) => (x.w < m.w ? x : m)));
    return { wrist: r[k].w, palm: Math.max(...r.slice(k).map((x) => x.w)), len: r.length };
  };
  const ball = shape({}), mitt = shape({ handShape: 'mitt' });
  const msg = JSON.stringify({ ball, mitt });
  assert.ok(mitt.wrist < ball.wrist, `mitt: a narrower wrist ${msg}`);
  assert.ok(mitt.palm - mitt.wrist >= 2, `mitt: the palm 2+ px wider than the wrist ${msg}`);
  assert.ok(mitt.len > ball.len, `mitt: the palm reaches further along the arm ${msg}`);
  // the shoe's bottom inside row from the side: the boot's sole is flat (a long bottom run), the capsule is round
  const sole = (o, view) => { const r = biped(o, view).rows('shoeNear'); return { bottom: r.at(-1).w, widest: Math.max(...r.map((x) => x.w)), h: r.length }; };
  const bootS = sole({ shoeShape: 'boot' }, 'side'), roundS = sole({}, 'side');
  assert.ok(bootS.bottom >= 0.75 * bootS.widest && bootS.bottom >= roundS.bottom, `boot: a flat sole from the side ${JSON.stringify({ bootS, roundS })}`);
  assert.ok(bootS.h > roundS.h, 'boot: a taller shoe (heel and toe box)');
  const bootF = sole({ shoeShape: 'boot' }, 'front'), roundF = sole({}, 'front');
  assert.ok(bootF.bottom > roundF.bottom, `boot from the front: a wider flat sole ${JSON.stringify({ bootF, roundF })}`);
  // the default values name the upstream drawing
  const same = (a, b) => assert.deepEqual(biped(a).rows('handNear'), biped(b).rows('handNear'));
  same({ handShape: 'ball' }, {});
  assert.deepEqual(biped({ shoeShape: 'round' }).rows('shoeNear'), biped({}).rows('shoeNear'));
});

test('tier hd: presets (hi body at 64 px, 3 x 4 eyes, mitt, boot, walkBob 3), 4-step ramps, selective outline', () => {
  const hd = presetFor('biped', { tier: 'hd', proportion: 'stylized' }), hi = presetFor('biped', { tier: 'hi', proportion: 'stylized' });
  assert.deepEqual([hd.H, hd.eyeW, hd.eyeH, hd.handShape, hd.shoeShape, hd.walkBob], [64, 3, 4, 'mitt', 'boot', 3]);
  assert.equal(hi.handShape, undefined, 'hi keeps the upstream hand');
  assert.equal(hd.head, hi.head, 'same proportions as hi');
  assert.deepEqual(TIER_STYLE.hd, { steps: 4, outlineMode: 'selective' });
  assert.ok(hiFamily('hd') && hiFamily('hi') && !hiFamily('lo') && !hiFamily(null));
  const m = loadAsset(loadWorkspace(path.join(REPO, 'examples/sd-hero')), 'hero64');
  assert.equal(m.style.tier, 'hd');
  assert.equal(m.style.ramps.skin.colors.length, 4);
  assert.equal(m.style.ramps.gold.colors.length, 3, 'an explicit steps value still wins');
  assert.equal(m.body.options.H, 64);
});

test('quality bar: tier hd scales its px sizes with H from the reference height; hi, lo and legacy keep them as written', () => {
  const hi = { tier: 'hi' }, lo = { tier: 'lo' }, hd = { tier: 'hd' }, legacy = { tier: null };
  // hi / lo / legacy: as written at every height (their reports must not change)
  for (const H of [20, 28, 36, 44, 48, 54, 60, 72, 96]) {
    assert.deepEqual(barOf(hi).eye.slice(0, 2).map((x) => barPx(hi, x, H)), [2, 2], `hi eye at ${H}`);
    assert.deepEqual([1, 3].map((x) => barPx(hi, x, H)), [1, 3], `hi bob at ${H}`);
    assert.deepEqual([1, 2, 3].map((x) => barPx(lo, x, H)), [1, 2, 3], `lo at ${H}`);
    assert.deepEqual([1, 2].map((x) => barPx(legacy, x, H)), [1, 2], `legacy at ${H}`);
  }
  // hd: as written at its reference height 48; at 64 px 3 px eyes and hand blocks, a 1–4 px bob
  assert.deepEqual([1, 2, 3].map((x) => barPx(hd, x, 48)), [1, 2, 3]);
  assert.deepEqual([2, 2].map((x) => barPx(hd, x, 64)), [3, 3]);
  assert.deepEqual([1, 3].map((x) => barPx(hd, x, 64)), [1, 4]);
  assert.deepEqual(barOf(hd).steps, [3, 4]);
  // measureMotion takes the scaled bob bound: a 4 px bob passes Q11 at 64 px, not with the bar as written
  const W = 20, H = 40, frame = (dy) => { const d = new Uint8Array(W * H * 4); for (let y = 10 + dy; y < 38; y++) for (let x = 4; x < 16; x++) d[(y * W + x) * 4 + 3] = 255; return { data: d }; };
  const fr = [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3].map((dy) => frame(dy));
  const model = { cell: [W, H], style: hd, rows: [{ view: 'side', anim: { kind: 'walk', durs: fr.map(() => 1), fps: 12 } }] };
  const q = {}, q2 = {};
  measureMotion(model, [{ frames: fr }], (id, value, ok, want) => { q[id] = { value, ok, want }; }, (x) => barPx(hd, x, 64));
  measureMotion(model, [{ frames: fr }], (id, value, ok, want) => { q2[id] = { value, ok, want }; });
  assert.match(q.Q11.value, /bob 4 px/);
  assert.match(q.Q11.want, /bob 1–4 px/, 'scaled to 64 px');
  assert.match(q2.Q11.want, /bob 1–3 px/, 'as written without a scale');
  assert.ok('Q13' in q, 'Q13 is measured for hd');
});

test('hero64 (tier hd): every gate and Q1–Q13 pass, the hurt flash is counted apart, the clips are the hero\'s', async () => {
  const S = loadWorkspace(exampleWorkspace());
  const r = await renderAsset(S, 'hero64');
  for (const g of r.gates) assert.ok(g.ok, `${g.id}: ${g.first ?? ''}`);
  const pal = r.gates.find((g) => g.id === 'palette');
  assert.ok(pal.flash > 0, 'the hurt flash colours are counted apart');
  assert.ok(pal.colors <= pal.budget && pal.colors <= 40, `art colours ${pal.colors}`);
  for (const k of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q10', 'Q11', 'Q12', 'Q13']) {
    assert.ok(r.quality.q[k], k);
    assert.ok(r.quality.q[k].ok, `${k}: ${r.quality.q[k].value} (want ${r.quality.q[k].want})`);
  }
  assert.equal(r.quality.tier, 'hd');
  assert.ok(r.rows.some((row) => row.frames.some((f) => f.accents > 0)), 'the detail pass reports its 1 px accents');
  // the buckle rides the belt through the walk bob: the cloth beside it is darker (the belt band) than 3 px above it
  const [cw] = r.model.cell, gold = new Set(r.model.style.ramps.gold.colors.map((c) => (typeof c === 'number' ? c : parseInt(c.slice(1), 16))));
  const lum = (d, x, y) => { const k = (y * cw + x) * 4; return d[k] * 0.3 + d[k + 1] * 0.59 + d[k + 2] * 0.11; };
  const ri = r.model.rows.findIndex((x) => x.view === 'front' && x.anim.name === 'walk');
  for (const [fi, f] of r.rows[ri].frames.entries()) {
    let bx = -1, by = -1;
    for (let k = 0; k < f.data.length && by < 0; k += 4) if (f.data[k + 3] && gold.has((f.data[k] << 16) | (f.data[k + 1] << 8) | f.data[k + 2])) { bx = (k / 4) % cw; by = Math.floor(k / 4 / cw); }
    assert.ok(by >= 0, `walk front ${fi}: a buckle`);
    // (bx, by): the buckle's top-left corner; its middle row by + 2 is the band's darkest row
    assert.ok(lum(f.data, bx - 2, by + 2) < lum(f.data, bx - 2, by - 3), `walk front ${fi}: the buckle sits on the belt band`);
  }
  // the detail pass follows the posed torso: a 3 px crouch moves the buckle with the neck
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const R = standingRig(E, r.model, 'front'), G = R.fig.G;
  const buckleY = () => { for (let i = 0; i < G.w * G.h; i++) if (G.part[i] && gold.has(R.fig.colors[G.tone[i]])) return (i / G.w) | 0; return -1; };
  const neckY = () => { const A = [0, 0]; R.at(R.J.neckU, R.J.neckV, A); return Math.round(A[1] + G.oy); };
  const b0 = buckleY(), n0 = neckY();
  R.pose.crouch = 3; R.build(); R.detail();
  assert.ok(b0 >= 0 && neckY() - n0 === 3, `neck ${n0} → ${neckY()}`);
  assert.equal(buckleY() - b0, 3, 'the buckle moves with the torso');
  const hero = loadAsset(S, 'hero');
  assert.deepEqual(r.model.rows.map((x) => x.clip), hero.rows.map((x) => x.clip), 'same clips, so hero can move to hd keeping its sprite names');
  assert.deepEqual(r.model.rows.map((x) => x.anim.frames), hero.rows.map((x) => x.anim.frames), 'same frame counts');
});

test('hd polish (2026-12-08): open eyes under a lid line, brows clear of the lid, a banded side torso, shaded hands, big hair shapes', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const model = loadAsset(loadWorkspace(exampleWorkspace()), 'hero64');
  const outline = parseInt(model.style.outline.slice(1), 16);
  const hairCols = new Set();
  const rig = (view) => { const R = standingRig(E, model, view), G = R.fig.G; return { R, G, col: (x, y) => (G.part[y * G.w + x] ? R.fig.colors[G.tone[y * G.w + x]] : -1) }; };
  // front: the lid line on the engine eye box's top row, the open eye under it (a white, a glint, a pupil), no dark
  // brow or lash on the row over the lid
  {
    const { R, G, col } = rig('front');
    const hid = R.part.hair;
    for (let k = 0; k < R.fig.info.steps[hid]; k++) hairCols.add(R.fig.colors[R.fig.info.key0[hid] + k]);
    let eyes = 0;
    for (const [e, side] of [[R.eye, -R.fig.facing], [R.eyeFar, R.fig.facing]]) {
      if (!e.on) continue;
      eyes++;
      const ex = (side > 0 ? e.x - (e.w - 1) : e.x) + G.ox, lid = e.y + G.oy;
      const lidRow = Array.from({ length: e.w }, (_, x) => col(ex + x, lid)), box = [];
      for (let y = 1; y <= e.h; y++) for (let x = 0; x < e.w; x++) box.push(col(ex + x, lid + y));
      assert.ok(lidRow.every((c) => c === outline), 'the lid line');
      const light = box.filter((c) => ((c >> 16) & 255) > 0xd8 && ((c >> 8) & 255) > 0xd8 && (c & 255) > 0xc8).length;
      assert.ok(light >= 3, `an eye white and a glint (${light} light px)`);
      assert.ok(box.filter((c) => c === outline).length >= 2, 'a pupil');
      const lidUp = Array.from({ length: e.w }, (_, x) => col(ex + x, lid - 1));
      assert.ok(lidUp.every((c) => c !== outline && !hairCols.has(c)), 'nothing dark (lash, brow) presses on the lid');
      const brow = Array.from({ length: e.w }, (_, x) => col(ex + x, lid - 2)).filter((c) => hairCols.has(c)).length;
      assert.ok(brow >= 2, `a brow two rows over the lid (${brow} px)`);
    }
    assert.equal(eyes, 2);
  }
  // side: the torso's two light steps hug the lit edge (a narrow band, not the broad lit plane the engine draws)
  {
    const { R, G } = rig('side');
    const id = R.part.body, k0 = R.fig.info.key0[id], n = R.fig.info.steps[id], litX = (model.style.light ?? [-0.55, -0.83])[0] < 0 ? -1 : 1;
    let lit = 0, near = 0;
    for (let y = 0; y < G.h; y++) {
      const row = [];
      for (let x = 0; x < G.w; x++) if (G.part[y * G.w + x] === id && G.tone[y * G.w + x] !== 1) row.push(x);
      if (row.length < 5) continue;
      const edge = litX < 0 ? row[0] : row[row.length - 1];
      for (const x of row) if (G.tone[y * G.w + x] - k0 >= n - 2) { lit++; if (Math.abs(x - edge) <= 3) near++; }
    }
    assert.ok(lit > 10 && near / lit >= 0.8, `the side torso's light within 3 px of its lit edge: ${near} of ${lit}`);
  }
  // hands (the near hand, front and side): the top step is the thumb and knuckles, not the whole hand, and the darkest
  // step (the crease, the gap, the palm away from the light, the finger tips) is there
  for (const view of ['front', 'side']) {
    const { R, G } = rig(view);
    const id = R.part.handNear, k0 = R.fig.info.key0[id], n = R.fig.info.steps[id], cnt = new Array(n).fill(0);
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === id && G.tone[i] !== 1) { const k = G.tone[i] - k0; if (k >= 0 && k < n) cnt[k]++; }
    const tot = cnt.reduce((a, b) => a + b, 0);
    assert.ok(tot > 40 && cnt[n - 1] / tot < 0.5, `${view}: the hand's top step ${cnt[n - 1]} of ${tot}`);
    assert.ok(cnt[0] / tot >= 0.08, `${view}: the hand's darkest step ${cnt[0]} of ${tot}`);
  }
  // hair: no patch of one tone of 1–2 px inside the hair (a corner anti-alias px on the rim, between two outline cells,
  // is meant)
  for (const view of ['front', 'side', 'back']) {
    const { R, G } = rig(view), id = R.part.hair, W = G.w, seen = new Uint8Array(W * G.h);
    const inside = (i) => G.part[i] === id && G.tone[i] !== 1 && G.part[i - 1] && G.part[i + 1] && G.part[i - W] && G.part[i + W];
    const aa = (i) => [-1, 1, -W, W].filter((d) => G.part[i + d] && G.tone[i + d] === 1).length >= 2;
    for (let i0 = 0; i0 < W * G.h; i0++) {
      if (seen[i0] || !inside(i0)) continue;
      const comp = [i0]; seen[i0] = 1;
      for (let c = 0; c < comp.length; c++) for (const d of [-1, 1, -W, W]) { const j = comp[c] + d; if (!seen[j] && inside(j) && G.tone[j] === G.tone[i0]) { seen[j] = 1; comp.push(j); } }
      assert.ok(comp.length > 2 || (comp.length === 1 && aa(i0)), `${view}: a ${comp.length} px hair patch at ${i0 % W},${(i0 / W) | 0}`);
    }
  }
});

test('hd style.detail: the detail colours are named in the style; without them a warning, a wrong name an error', () => {
  const W = exampleWorkspace();
  assert.deepEqual(loadStyle(loadWorkspace(W), 'seaside_hd').warnings, [], 'the example names them');
  const f = path.join(W, 'styles/seaside_hd.json'), s = readJSON(f);
  writeJSON(f, { ...s, detail: undefined });
  const w = loadStyle(loadWorkspace(W), 'seaside_hd').warnings.join('\n');
  assert.match(w, /without detail\.white: the detail pass takes ramp "hair_white"/);
  assert.match(w, /without detail\.accent: the detail pass takes ramp "gold"/);
  // the other fallbacks: no hair_white → the skin ramp; no gold → steel; neither → nothing
  const { hair_white: _w, gold: _g, ...noWG } = s.ramps, { steel: _s, ...noWGS } = noWG;
  writeJSON(f, { ...s, detail: undefined, ramps: noWG });
  const w2 = loadStyle(loadWorkspace(W), 'seaside_hd').warnings.join('\n');
  assert.match(w2, /without detail\.white: the detail pass takes the skin ramp/);
  assert.match(w2, /without detail\.accent: the detail pass takes ramp "steel"/);
  writeJSON(f, { ...s, detail: undefined, ramps: noWGS });
  assert.match(loadStyle(loadWorkspace(W), 'seaside_hd').warnings.join('\n'), /without detail\.accent: the detail pass takes nothing \(not drawn\)/);
  // a name inherited by every object is not a ramp
  writeJSON(f, { ...s, detail: { accent: 'constructor' } });
  assert.throws(() => loadStyle(loadWorkspace(W), 'seaside_hd'), (e) => (e.details ?? []).some((d) => /detail\.accent: no ramp "constructor"/.test(d)));
  writeJSON(f, { ...s, detail: { white: 'nope' } });
  assert.throws(() => loadStyle(loadWorkspace(W), 'seaside_hd'), (e) => (e.details ?? []).some((d) => /detail\.white: no ramp "nope"/.test(d)));
  fs.rmSync(W, { recursive: true, force: true });
});

test('hd roster (14 §15.2): knight plates without the dark smear, a helmet over the hair, a mage hat band, skirt hems, a round belly', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const S = loadWorkspace(exampleWorkspace());
  const rig = (id, view) => {
    const model = loadAsset(S, id), R = standingRig(E, model, view), G = R.fig.G, info = R.fig.info;
    const step = (i) => { const p = G.part[i]; if (!p || G.tone[i] === 1) return -1; const k = G.tone[i] - info.key0[p]; return k >= 0 && k < info.steps[p] ? k : -1; };
    const inside = (i) => G.part[i] && G.tone[i] !== 1 && [-1, 1, -G.w, G.w].every((d) => G.part[i + d]);
    const rowsOf = (pid) => { const m = new Map(); for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === pid && inside(i)) { const y = (i / G.w) | 0; if (!m.has(y)) m.set(y, []); m.get(y).push(i % G.w); } return [...m.entries()].sort((a, b) => a[0] - b[0]); };
    return { model, R, G, step, inside, rowsOf };
  };
  // knight, side: in the chest rows no dark run wider than 2 px on the lit 60 % of the row (the engine's metal band
  // on a 4-step ramp was a wide dark smear); front: the lit half of the plate is lighter than the far half
  {
    const { R, G, step, rowsOf } = rig('knight', 'side'), rows = rowsOf(R.part.body);
    const chest = rows.slice(2, Math.floor(rows.length * 0.55));
    for (const [y, xs] of chest) {
      xs.sort((a, b) => a - b);
      const lit = xs.slice(0, Math.ceil(xs.length * 0.6));     // light from the left
      let run = 0, worst = 0;
      for (const x of lit) { run = step(y * G.w + x) === 0 ? run + 1 : 0; worst = Math.max(worst, run); }
      assert.ok(worst <= 2, `knight side row ${y}: a ${worst} px dark run on the lit side`);
    }
    const f = rig('knight', 'front'), fr = f.rowsOf(f.R.part.body).slice(2, 12);
    let litSum = 0, farSum = 0, nl = 0, nf = 0;
    for (const [y, xs] of fr) { const mid = (Math.min(...xs) + Math.max(...xs)) / 2; for (const x of xs) { const k = f.step(y * f.G.w + x); if (k < 0) continue; if (x < mid) { litSum += k; nl++; } else { farSum += k; nf++; } } }
    assert.ok(litSum / nl - farSum / nf >= 0.8, `knight front plate: lit half ${(litSum / nl).toFixed(2)} vs far half ${(farSum / nf).toFixed(2)}`);
    // the helmet: hair over it (above the helmet's top cell in a column) takes the helmet's colours, and stays hair
    // for Q1 (the height counts it: hat skipped, hair kept)
    for (const view of ['front', 'side', 'back']) {
      const k = rig('knight', view), G = k.G, hat = k.R.part.hat, hair = k.R.part.hair, cols = k.R.fig.colors;
      const hatC = new Set(rampsOf(E, k.model.style)[k.model.body.ramps.hat].map((c) => c & 0xffffff));
      for (let x = 0; x < G.w; x++) {
        let yh = -1;
        for (let y = 0; y < G.h; y++) if (G.part[y * G.w + x] === hat) { yh = y; break; }
        for (let y = yh - 1; yh > 0 && G.part[y * G.w + x] === hair; y--) assert.ok(hatC.has(cols[G.tone[y * G.w + x]] & 0xffffff), `knight ${view}: hair over the helmet at ${x},${y}`);
      }
      if (view !== 'back') {
        const L = legShare(k.R);
        assert.ok(L.height >= k.model.body.options.H, `knight ${view}: Q1 height ${L.height} (the hair over the helmet counts)`);
      }
    }
    // the belt over the plate (front): a dark band across the waist with the buckle (accent) on it
    {
      const k = rig('knight', 'front'), G = k.G, gold = new Set(k.model.style.ramps[k.model.style.detail.accent].colors);
      // (a run of 3+ rows whose plate px are all the darkest step: the faulds' lames are single rows)
      let buckle = 0, run = 0, band = 0;
      for (const [y, xs] of k.rowsOf(k.R.part.body)) {
        const ks = xs.map((x) => k.step(y * G.w + x)).filter((s) => s >= 0);
        run = ks.length >= 6 && ks.every((s) => s === 0) ? run + 1 : 0; band = Math.max(band, run);
      }
      for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === k.R.part.body && gold.has(k.R.fig.colors[G.tone[i]] & 0xffffff)) buckle++;
      assert.ok(band >= 3 && buckle >= 8, `knight front belt: a ${band}-row dark band, ${buckle} px of buckle`);
    }
  }
  // mage: a band in the accent ramp round the hat (front, side)
  for (const view of ['front', 'side']) {
    const { model, R, G } = rig('mage', view), gold = new Set(model.style.ramps[model.style.detail.accent].colors);
    let n = 0;
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === R.part.hat && gold.has(R.fig.colors[G.tone[i]])) n++;
    assert.ok(n >= 6, `mage ${view}: ${n} px of hat band`);
  }
  // skirts (villager, mage; front and side): the bottom of the cloth is the dark step with a lighter fold line over it
  for (const id of ['villager', 'mage']) for (const view of ['front', 'side']) {
    const { R, G, step, inside } = rig(id, view), body = R.part.body;
    let cols = 0, ok = 0;
    for (let x = 0; x < G.w; x++) {
      let yb = -1;
      for (let y = G.h - 2; y > 0; y--) if (G.part[y * G.w + x] === body && inside(y * G.w + x)) { yb = y; break; }
      if (yb < 0 || step(yb * G.w + x) < 0) continue;
      cols++;
      // (1 or 2 dark rows by height, then a lighter fold line)
      let d = 0; while (d < 3 && step((yb - d) * G.w + x) === 0) d++;
      if (d >= 1 && d <= 2 && step((yb - d) * G.w + x) > 0) ok++;
    }
    assert.ok(cols > 8 && ok / cols >= 0.6, `${id} ${view}: hem in ${ok} of ${cols} columns`);
  }
  // merchant, front: the belly is lit up toward the light and dark underneath (a ball, not the flat cloth)
  {
    const { R, G, step, rowsOf } = rig('merchant', 'front'), rows = rowsOf(R.part.body), low = rows.slice(Math.floor(rows.length * 0.45));
    const top = low.slice(0, Math.ceil(low.length / 3)), bot = low.slice(-Math.ceil(low.length / 4));
    const mean = (rs, left) => { let s = 0, n = 0; for (const [y, xs] of rs) { const mid = (Math.min(...xs) + Math.max(...xs)) / 2; for (const x of xs) if ((x < mid) === left) { const k = step(y * G.w + x); if (k >= 0) { s += k; n++; } } } return s / n; };
    assert.ok(mean(top, true) - mean(bot, false) >= 1.2, `merchant belly: upper lit ${mean(top, true).toFixed(2)} vs lower far ${mean(bot, false).toFixed(2)}`);
    // a belly under a belt (no example has both): the belt's rows stay the belt, not the ball's light
    const m = loadAsset(S, 'merchant'), bodyOf = (belt) => {
      m.body.options.belt = belt;
      const Rb = standingRig(E, m, 'front'), Gb = Rb.fig.G, id = Rb.part.body, k0 = Rb.fig.info.key0[id], rows = new Map();
      for (let i = 0; i < Gb.w * Gb.h; i++) if (Gb.part[i] === id && Gb.tone[i] !== 1) { const y = (i / Gb.w) | 0, k = Gb.tone[i] - k0; if (k >= 0 && k < 4) rows.set(y, [...(rows.get(y) ?? []), k]); }
      return rows;
    };
    const plain = bodyOf(false), belted = bodyOf(true);
    let dark = 0;
    for (const [y, ks] of belted) { const a = ks.reduce((p, q) => p + q, 0) / ks.length, b0 = plain.get(y); if (b0 && a <= b0.reduce((p, q) => p + q, 0) / b0.length - 0.8) dark++; }
    assert.ok(dark >= 2, `merchant + belt: ${dark} rows of the belt band darker than the belly`);
  }
});

test('hd armour and apron (14 §15.3): an armour ramp with clear steps, plate breaks, gauntlets, greaves, a rimmed helmet with a steady specular, the villager apron', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const W = exampleWorkspace(), S = loadWorkspace(W);
  const knight = loadAsset(S, 'knight'), RA = rampsOf(E, knight.style), ar = RA[knight.body.ramps.top].map((c) => c & 0xffffff);
  // the ramp: 4 steps, each clearly lighter than the one under it; cool (blue over red) in the shadow, warm at the top
  const ch = (c) => [(c >> 16) & 255, (c >> 8) & 255, c & 255], luma = (c) => { const [r, g, b] = ch(c); return (0.3 * r + 0.59 * g + 0.11 * b) / 255; };
  assert.equal(ar.length, 4);
  for (let k = 1; k < 4; k++) assert.ok(luma(ar[k]) - luma(ar[k - 1]) >= 0.12, `armour step ${k}: ${luma(ar[k - 1]).toFixed(2)} → ${luma(ar[k]).toFixed(2)}`);
  assert.ok(ch(ar[0])[2] > ch(ar[0])[0] && ch(ar[3])[0] > ch(ar[3])[2], 'cool shadow, warm specular');
  const AR = new Set(ar);
  const rig = (id, view) => { const model = loadAsset(S, id), R = standingRig(E, model, view), G = R.fig.G; return { model, R, G, col: (i) => R.fig.colors[G.tone[i]] & 0xffffff }; };
  for (const view of ['front', 'side', 'back']) {
    const { R, G, col } = rig('knight', view), P = R.part, cells = (p) => { const out = []; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === p && G.tone[i] !== 1) out.push(i); return out; };
    // gauntlets: the near hand in the armour ramp
    assert.ok(cells(P.handNear).every((i) => AR.has(col(i))), `knight ${view}: the hand is a gauntlet`);
    // greaves: armour px on the lower near leg
    assert.ok(cells(P.legNear).filter((i) => AR.has(col(i))).length >= 10, `knight ${view}: greaves`);
    // the pauldron: a row of the near arm's upper half that is the darkest step across (the break under the pauldron)
    const arm = cells(P.armNear), ys = arm.map((i) => (i / G.w) | 0), y0 = Math.min(...ys), y1 = Math.max(...ys), rows = new Map();
    for (const i of arm) { const y = (i / G.w) | 0; if (y > y0 + (y1 - y0) * 0.6) continue; const r = rows.get(y) ?? [0, 0]; r[0]++; if (col(i) === ar[0]) r[1]++; rows.set(y, r); }
    assert.ok([...rows.values()].some(([nAll, nDark]) => nAll >= 3 && nDark >= nAll * 0.6), `knight ${view}: a dark break under the pauldron`);
    // the helmet: dark rows across it (the groove and the rim's underside), 1–4 px of the specular step
    const hat = cells(P.hat), hr = new Map();
    for (const i of hat) { const y = (i / G.w) | 0, r = hr.get(y) ?? [0, 0]; r[0]++; if (col(i) === ar[0]) r[1]++; hr.set(y, r); }
    assert.ok([...hr.values()].filter(([nAll, nDark]) => nAll >= 6 && nDark >= nAll * 0.7).length >= 2, `knight ${view}: the helmet's groove and rim`);
    const sp = hat.filter((i) => col(i) === ar[3]).length;
    assert.ok(sp >= 1 && sp <= 4, `knight ${view}: ${sp} px of helmet specular`);
  }
  // the helmet's specular rides with the head: in every idle and walk frame (front and side) it sits at the same place
  // relative to the top-left of the head band (± 1 px), so it does not shimmer
  const r = await renderAsset(S, 'knight'), [cw] = r.model.cell, spec = ar[3];
  for (const [ri, row] of r.model.rows.entries()) {
    if (!['idle', 'walk'].includes(row.anim.name) || row.view === 'back') continue;
    const offs = r.rows[ri].frames.map((f) => {
      const d = f.data, px = (x, y) => { const k = (y * cw + x) * 4; return d[k + 3] ? (d[k] << 16) | (d[k + 1] << 8) | d[k + 2] : -1; };
      let top = -1; for (let y = 0; top < 0 && y < d.length / 4 / cw; y++) for (let x = 0; x < cw; x++) if (px(x, y) >= 0) { top = y; break; }
      let left = cw; const sps = [];
      for (let y = top; y < top + 12; y++) for (let x = 0; x < cw; x++) { const c = px(x, y); if (c < 0) continue; if (x < left) left = x; if (c === spec) sps.push([x, y]); }
      assert.ok(sps.length >= 1 && sps.length <= 4, `${row.anim.name} ${row.view}: ${sps.length} specular px on the helmet`);
      return [sps[0][0] - left, sps[0][1] - top];
    });
    for (const k of [0, 1]) { const v = offs.map((o) => o[k]); assert.ok(Math.max(...v) - Math.min(...v) <= 1, `${row.anim.name} ${row.view}: the helmet specular moves ${Math.max(...v) - Math.min(...v)} px`); }
  }
  // the villager's apron: linen px on the body from every view, the band at the waist, the bow from the back
  for (const view of ['front', 'side', 'back']) {
    const { model, R, G, col } = rig('villager', view), LN = new Set(rampsOf(E, model.style)[model.body.ramps.apron].map((c) => c & 0xffffff));
    let n = 0; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === R.part.body && LN.has(col(i))) n++;
    assert.ok(n >= (view === 'back' ? 20 : 60), `villager ${view}: ${n} px of apron`);
  }
  // the roles are the hd detail pass's: at another tier a warning
  const f = path.join(W, 'assets/hero/asset.json'), a = readJSON(f);
  writeJSON(f, { ...a, body: { ...a.body, ramps: { ...a.body.ramps, apron: 'leather', hands: 'leather', greaves: 'leather' } } });
  const hw = loadAsset(loadWorkspace(W), 'hero').warnings;
  for (const r of ['apron', 'hands', 'greaves']) assert.ok(hw.some((w) => new RegExp(`body\\.ramps\\.${r}: drawn by the tier hd detail pass only`).test(w)), r);
  // at tier hd: gauntlets need a ramp of the skin's length, an apron a cloth top
  const fk = path.join(W, 'assets/knight/asset.json'), k = readJSON(fk);
  writeJSON(fk, { ...k, body: { ...k.body, ramps: { ...k.body.ramps, hands: 'gold', apron: 'linen' } } });
  const kw = loadAsset(loadWorkspace(W), 'knight').warnings.join('\n');
  assert.match(kw, /body\.ramps\.hands: ramp "gold" has 3 steps, the skin ramp 4: no gauntlets are drawn/);
  assert.match(kw, /body\.ramps\.apron with a metal top: no apron is drawn/);
  fs.rmSync(W, { recursive: true, force: true });
});

test('hd armour and apron in motion (14 §15.3): gauntlets keep their steps, guards lit on the light side, greaves and apron in every walk and run frame', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const S = loadWorkspace(exampleWorkspace());
  const knight = loadAsset(S, 'knight'), RA = rampsOf(E, knight.style), ar = RA[knight.body.ramps.top].map((c) => c & 0xffffff);
  const AR = new Set(ar), TR = new Set(RA[knight.body.ramps.legs].map((c) => c & 0xffffff));
  for (const view of ['front', 'side']) {
    const R = standingRig(E, knight, view), G = R.fig.G, col = (i) => R.fig.colors[G.tone[i]] & 0xffffff;
    // gauntlets: at least 3 armour tones on the near hand, the darkest under half of it, no specular; a pauldron's
    // specular at most 2 px
    const hand = []; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === R.part.handNear && G.tone[i] !== 1) hand.push(col(i));
    assert.ok(new Set(hand).size >= 3 && hand.filter((c) => c === ar[0]).length < hand.length * 0.5 && !hand.includes(ar[3]), `knight ${view}: gauntlet tones`);
    let sp = 0; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === R.part.armNear && col(i) === ar[3]) sp++;
    assert.ok(sp <= 2, `knight ${view}: ${sp} px of pauldron specular`);
    // the helmet's guards under the rim: each run of guard px is lit at its end toward the light (style light from the left)
    if (view === 'front') {
      const hat = R.part.hat, step = (i) => ar.indexOf(col(i));
      let runs = 0;
      for (let y = 0; y < G.h; y++) {
        const xs = []; for (let x = 0; x < G.w; x++) { const i = y * G.w + x; if (G.part[i] === hat && G.tone[i] !== 1) xs.push(x); }
        if (!xs.length || xs.length > 8) continue;                  // the dome's rows are wide; the guards' short
        for (let k = 0; k < xs.length;) { let e = k; while (e + 1 < xs.length && xs[e + 1] === xs[e] + 1) e++; if (e > k) { runs++; assert.ok(step(y * G.w + xs[k]) >= step(y * G.w + xs[e]), `guard row ${y}: lit end on the light side`); } k = e + 1; }
      }
      assert.ok(runs >= 2, `knight front: ${runs} guard runs checked`);
    }
  }
  // in every walk and run frame (front, side, back): the shins are armour, not trousers (the lowest part of the
  // figure: 15 % of its height), and the villager's apron does not drop out (at least 55 % of the row's most: a swung arm hides part of it)
  const r = await renderAsset(S, 'knight'), [cw, chh] = r.model.cell;
  for (const [ri, row] of r.model.rows.entries()) {
    if (!['walk', 'run'].includes(row.anim.name)) continue;
    for (const [fi, f] of r.rows[ri].frames.entries()) {
      const d = f.data, ys = [];
      for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3]) { ys.push(y); break; }
      const top = ys[0], bot = ys[ys.length - 1], y0 = Math.round(bot - (bot - top) * 0.15);
      let a = 0, t = 0;
      for (let y = y0; y <= bot; y++) for (let x = 0; x < cw; x++) { const k = (y * cw + x) * 4; if (!d[k + 3]) continue; const c = (d[k] << 16) | (d[k + 1] << 8) | d[k + 2]; if (AR.has(c)) a++; else if (TR.has(c)) t++; }
      assert.ok(t <= 0.1 * (a + t), `knight ${row.anim.name} ${row.view} ${fi}: shins ${t} trousers px vs ${a} armour`);
    }
  }
  const v = await renderAsset(S, 'villager'), LN = new Set(rampsOf(E, v.model.style)[v.model.body.ramps.apron].map((c) => c & 0xffffff));
  for (const [ri, row] of v.model.rows.entries()) {
    if (!['walk', 'run', 'idle'].includes(row.anim.name)) continue;
    const n = v.rows[ri].frames.map((f) => { let c = 0; for (let k = 0; k < f.data.length; k += 4) if (f.data[k + 3] && LN.has((f.data[k] << 16) | (f.data[k + 1] << 8) | f.data[k + 2])) c++; return c; });
    assert.ok(Math.min(...n) >= 0.55 * Math.max(...n), `villager ${row.anim.name} ${row.view}: apron px per frame ${n.join(' ')}`);
  }
});

test('hd village NPCs: a beard (role beard, beardLen), the front panel as hanging cloth (role over), the elder\'s cane, the child\'s height', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const S = loadWorkspace(exampleWorkspace());
  const set = (model, role) => new Set(rampsOf(E, model.style)[model.body.ramps[role]].map((c) => c & 0xffffff));
  const scan = (R) => { const G = R.fig.G, col = (i) => R.fig.colors[G.tone[i]] & 0xffffff; return { G, col, P: R.part }; };
  // the beard: the blacksmith is bald, so every hair_brown px is beard; from the front a mass over the lower face that
  // hangs below the chin (below the face's lowest skin row), from the side on the jaw, none from the back
  const smith = loadAsset(S, 'blacksmith'), BD = set(smith, 'beard'), SK = set(smith, 'skin');
  const beard = {};
  for (const view of ['front', 'side', 'back']) {
    const { G, col, P } = scan(standingRig(E, smith, view)), ys = [];
    let faceBot = -1;
    for (let i = 0; i < G.w * G.h; i++) {
      const y = (i / G.w) | 0;
      if (G.tone[i] !== 1 && BD.has(col(i))) ys.push(y);
      if ((G.part[i] === P.face || G.part[i] === P.head) && G.tone[i] !== 1 && SK.has(col(i))) faceBot = Math.max(faceBot, y);
    }
    beard[view] = { n: ys.length, below: ys.filter((y) => y > faceBot).length };
  }
  const msg = JSON.stringify(beard);
  assert.ok(beard.front.n >= 30 && beard.front.below >= 6, `blacksmith front: a beard over the lower face and under the chin ${msg}`);
  assert.ok(beard.side.n >= 12, `blacksmith side: a beard on the jaw ${msg}`);
  assert.equal(beard.back.n, 0, `blacksmith back: no beard ${msg}`);
  // opt-in: without the role the same asset has no beard px, and a longer beardLen hangs lower
  const bare = { ...smith, body: { ...smith.body, ramps: { ...smith.body.ramps, beard: undefined } } };
  { const { G, col } = scan(standingRig(E, bare, 'front')); let n = 0; for (let i = 0; i < G.w * G.h; i++) if (BD.has(col(i))) n++; assert.equal(n, 0, 'no beard role: no beard'); }
  const low = (m) => { const { G, col } = scan(standingRig(E, m, 'front')); let y1 = -1; for (let i = 0; i < G.w * G.h; i++) if (BD.has(col(i))) y1 = Math.max(y1, (i / G.w) | 0); return y1; };
  const longer = { ...smith, body: { ...smith.body, options: { ...smith.body.options, beardLen: 0.2 } } };
  assert.ok(low(longer) >= low(smith) + 4, 'beardLen: a longer beard hangs lower');
  // the front panel (over): from the front each row lit on the light side and darker at the far edge, a dark hem row at
  // the bottom with a lit fold over it (columns no hand hides)
  for (const id of ['blacksmith', 'elder']) {
    const model = loadAsset(S, id), OV = rampsOf(E, model.style)[model.body.ramps.over].map((c) => c & 0xffffff);
    const { G, col, P } = scan(standingRig(E, model, 'front')), rows = new Map();
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === P.over && G.tone[i] !== 1) { const y = (i / G.w) | 0, x = i % G.w, r = rows.get(y) ?? [x, x]; rows.set(y, [Math.min(r[0], x), Math.max(r[1], x)]); }
    const ys = [...rows.keys()].sort((a, b) => a - b), step = (x, y) => OV.indexOf(col(y * G.w + x));
    let lit = 0, n = 0;
    for (const y of ys.slice(1, -3)) { const [a, b] = rows.get(y); if (b - a < 3) continue; n++; if (step(a, y) > step(b, y)) lit++; }   // light from the left
    assert.ok(n >= 6 && lit >= n * 0.8, `${id}: over rows lit on the light side ${lit}/${n}`);
    const yb = ys.at(-1), [a, b] = rows.get(yb);
    const arm = new Set(['armNear', 'armFar', 'armMid', 'handNear', 'handFar', 'handMid'].map((k) => P[k]).filter((p) => p > 0));
    let hem = 0, w = 0; for (let x = a; x <= b; x++) { if (G.part[yb * G.w + x] !== P.over || G.tone[yb * G.w + x] === 1 || arm.has(G.part[(yb + 1) * G.w + x])) continue; w++; if (step(x, yb) === 0) hem++; }
    assert.ok(hem >= w * 0.8, `${id}: the over panel ends in a dark hem ${hem}/${w}`);
  }
  // the elder's cane (the weapon part, wood): in every idle and walk frame from the front and the side; the child is
  // a head shorter than the adults (44–48 px drawn)
  const el = await renderAsset(S, 'elder'), WD = new Set(rampsOf(E, el.model.style)[el.model.body.weapon.ramp].map((c) => c & 0xffffff));
  for (const [ri, row] of el.model.rows.entries()) {
    if (row.view === 'back') continue;
    const n = el.rows[ri].frames.map((f) => { let c = 0; for (let k = 0; k < f.data.length; k += 4) if (f.data[k + 3] && WD.has((f.data[k] << 16) | (f.data[k + 1] << 8) | f.data[k + 2])) c++; return c; });
    assert.ok(Math.min(...n) >= 4, `elder ${row.anim.name} ${row.view}: cane px per frame ${n.join(' ')}`);
  }
  const ch = await renderAsset(S, 'child'), [cw, chh] = ch.model.cell;
  const ri = ch.model.rows.findIndex((r) => r.anim.name === 'idle' && r.view === 'front'), d = ch.rows[ri].frames[0].data;
  let top = -1, bot = -1; for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) if (d[(y * cw + x) * 4 + 3]) { if (top < 0) top = y; bot = y; }
  assert.ok(bot - top + 1 >= 44 && bot - top + 1 <= 48, `child: ${bot - top + 1} px tall`);
  // spec: the beard is a tier hd role; beardLen without it draws nothing
  const W2 = exampleWorkspace('sd-hero', (dir) => {
    const f = path.join(dir, 'assets/hero/asset.json'), a = readJSON(f);
    a.body.ramps.beard = 'hair_brown'; writeJSON(f, a);
    const g = path.join(dir, 'assets/hero64/asset.json'), b = readJSON(g);
    b.body.options.beardLen = 0.1; writeJSON(g, b);
  });
  const S2 = loadWorkspace(W2);
  assert.ok(loadAsset(S2, 'hero').warnings.some((w) => /body\.ramps\.beard: drawn by the tier hd detail pass only/.test(w)), 'beard at tier hi warns');
  assert.ok(loadAsset(S2, 'hero64').warnings.some((w) => /body\.options\.beardLen: no beard ramp/.test(w)), 'beardLen without a beard ramp warns');
});

test('stoop, a walking staff (weapon hold "staff") and skirtSwing: the elder bends over a planted staff, the innkeeper\'s skirt opens with the stride', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  // the same assets without the new options, side by side in one workspace
  const S = loadWorkspace(exampleWorkspace('sd-hero', (dir) => {
    const copy = (from, to, edit) => {
      fs.mkdirSync(path.join(dir, 'assets', to));
      const a = readJSON(path.join(dir, 'assets', from, 'asset.json'));
      a.id = to; edit(a); writeJSON(path.join(dir, 'assets', to, 'asset.json'), a);
    };
    copy('elder', 'elderupright', (a) => { delete a.body.options.stoop; delete a.body.options.hunch; delete a.body.options.hemFall; });
    copy('innkeeper', 'innkeeperstiff', (a) => { delete a.body.options.skirtSwing; });
  }));
  const el = await renderAsset(S, 'elder'), up = await renderAsset(S, 'elderupright'), [w, h] = el.model.cell, ground = el.model.pivot[1] - 1;
  const frame = (r, anim, view, i = 0) => r.rows[r.model.rows.findIndex((x) => x.anim.name === anim && x.view === view)].frames[i].data;
  const px = (d, fn) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (d[k + 3]) fn(x, y, (d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); } };
  // stoop (side, facing right): the head is lower and further forward; the robe still ends on the ground in every frame
  const head = (d) => { let top = h, n = 0, sx = 0; px(d, (x, y) => { top = Math.min(top, y); }); px(d, (x, y) => { if (y < top + 10) { n++; sx += x; } }); return { top, x: sx / n }; };
  const a = head(frame(el, 'idle', 'side')), b = head(frame(up, 'idle', 'side'));
  assert.ok(a.x >= b.x + 4 && a.top >= b.top + 1,`stoop: head ${JSON.stringify(a)} vs upright ${JSON.stringify(b)}`);
  for (const [ri, row] of el.model.rows.entries()) for (const f of el.rows[ri].frames) { let low = -1; px(f.data, (x, y) => { low = Math.max(low, y); }); assert.equal(low, ground, `elder ${row.anim.name} ${row.view}: lowest row`); }
  // the staff (wood): from the ground to about the shoulders (over 0.6 of the drawn height); upright from the front;
  // walking, its foot is planted and slides back with the far foot between lifts
  const WD = new Set(rampsOf(E, el.model.style)[el.model.body.weapon.ramp].map((c) => c & 0xffffff));
  const staff = (d) => { let top = h, bot = -1, bx = -1, x0 = w, x1 = -1; px(d, (x, y, c) => { if (!WD.has(c)) return; top = Math.min(top, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); if (y > bot) { bot = y; bx = x; } }); return { top, bot, bx, x0, x1 }; };
  const tall = ground - a.top;
  for (const view of ['front', 'side']) {
    const s = staff(frame(el, 'idle', view));
    assert.ok(s.bot >= ground - 2 && ground - s.top >= 0.6 * tall, `idle ${view}: staff ${JSON.stringify(s)}, figure ${tall} px`);
    if (view === 'front') assert.ok(s.x1 - s.x0 <= 3, `idle front: the staff stands upright ${JSON.stringify(s)}`);
  }
  const walk = Array.from({ length: 12 }, (_, i) => staff(frame(el, 'walk', 'side', i)));
  const planted = walk.map((s) => s.bot >= ground - 1);
  assert.ok(planted.filter(Boolean).length >= 5 && planted.some((p) => !p), `walk: staff planted ${planted.map(Number).join('')}`);
  for (let i = 0; i < 12; i++) if (planted[i] && planted[(i + 1) % 12]) assert.ok(walk[(i + 1) % 12].bx <= walk[i].bx, `walk ${i}: a planted staff slides back ${walk.map((s) => s.bx).join(' ')}`);
  assert.ok(Math.max(...walk.map((s) => s.bx)) - Math.min(...walk.map((s) => s.bx)) >= 8, `walk: the staff moves with the stride ${walk.map((s) => s.bx).join(' ')}`);
  // skirtSwing: standing nothing changes; walking (side) the dress's widest row near the hem opens and closes with the
  // stride, more than the stiff dress does
  const ik = await renderAsset(S, 'innkeeper'), st = await renderAsset(S, 'innkeeperstiff');
  for (const view of ['front', 'side', 'back']) for (let i = 0; i < 4; i++) assert.ok(Buffer.from(frame(ik, 'idle', view, i)).equals(Buffer.from(frame(st, 'idle', view, i))), `skirtSwing standing: idle ${view} ${i} unchanged`);
  const TR = new Set(rampsOf(E, ik.model.style)[ik.model.body.ramps.top].map((c) => c & 0xffffff));
  const hemW = (d) => {
    let best = 0;
    for (let y = ground - 24; y <= ground; y++) {
      let x0 = w, x1 = -1;
      for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (d[k + 3] && TR.has((d[k] << 16) | (d[k + 1] << 8) | d[k + 2])) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); } }
      best = Math.max(best, x1 - x0 + 1);
    }
    return best;
  };
  const range = (r) => { const ws = Array.from({ length: 12 }, (_, i) => hemW(frame(r, 'walk', 'side', i))); return Math.max(...ws) - Math.min(...ws); };
  const rs = range(ik), r0 = range(st);
  assert.ok(rs >= 4 && rs > r0, `skirtSwing walk: hem width range ${rs} px vs ${r0} px without`);
  // spec: the new fields are validated
  const bad = (edit) => exampleWorkspace('sd-hero', (dir) => { const f = path.join(dir, 'assets/elder/asset.json'), x = readJSON(f); edit(x); writeJSON(f, x); });
  const names = (re) => (e) => (e.details ?? []).some((d) => re.test(d));
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.options.stoop = 1; })), 'elder'), names(/body\.options\.stoop/));
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.weapon.hold = 'spear'; })), 'elder'), names(/weapon\.hold/));
});

test('hunch, hemFall, a steady staff grip, bun and a mug (weapon hold "mug"): the elder curves in the upper back, the innkeeper reads apart', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const S = loadWorkspace(exampleWorkspace('sd-hero', (dir) => {
    const copy = (from, to, edit) => {
      fs.mkdirSync(path.join(dir, 'assets', to));
      const a = readJSON(path.join(dir, 'assets', from, 'asset.json'));
      a.id = to; edit(a); writeJSON(path.join(dir, 'assets', to, 'asset.json'), a);
    };
    copy('elder', 'elderflat', (a) => { delete a.body.options.hunch; });
    copy('elder', 'elderflare', (a) => { delete a.body.options.hemFall; });
    copy('innkeeper', 'innkeeperplain', (a) => { delete a.body.options.bun; delete a.body.weapon; for (const an of a.animations) delete an.motion.parts; });
  }));
  const el = await renderAsset(S, 'elder'), flat = await renderAsset(S, 'elderflat'), [w, h] = el.model.cell, ground = el.model.pivot[1] - 1;
  const frame = (r, anim, view, i = 0) => r.rows[r.model.rows.findIndex((x) => x.anim.name === anim && x.view === view)].frames[i].data;
  const px = (d, fn) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4; if (d[k + 3]) fn(x, y, (d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); } };
  const box = (d) => { let x0 = w, x1 = -1, y0 = h; px(d, (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); }); return { x0, x1, y0 }; };
  const set = (r, name) => new Set(rampsOf(E, r.model.style)[name].map((c) => c & 0xffffff));
  // hunch: the head sinks into the shoulders from every side (its top lower), juts forward in profile
  for (const view of ['front', 'side', 'back']) {
    const a = box(frame(el, 'idle', view)), b = box(frame(flat, 'idle', view));
    assert.ok(a.y0 >= b.y0 + 4, `hunch ${view}: head top ${a.y0} vs ${b.y0} without`);
  }
  // seen from behind the rounded back is its own part over the head's lower half; from the front its own part too, a
  // low dome behind the head and the arms (only its rim beside them shows); in profile it rounds the body
  const parts = (view) => { const R = standingRig(E, el.model, view), G = R.fig.G; let hump = 0; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === R.part.hump) hump++; return hump; };
  assert.ok(parts('back') >= 40, `hunch back: hump px ${parts('back')}`);
  assert.ok(parts('front') > 0 && parts('front') < 40, `hunch front: dome px ${parts('front')}`);
  assert.equal(parts('side'), 0, 'hunch side: the hump is drawn as the top garment');
  // hemFall: in profile the coat's back hem reaches less far behind the hips
  const fl = await renderAsset(S, 'elderflare'), back0 = box(frame(fl, 'idle', 'side')).x0, back1 = box(frame(el, 'idle', 'side')).x0;
  assert.ok(back1 >= back0 + 3, `hemFall: back hem at x ${back1} vs ${back0} without`);
  // the staff grip: the near hand's skin px on the staff sit at about 0.55 of its length from its foot (0.48–0.65),
  // the same in the idle and every walk frame (spread at most 0.12): a steady hold, never up at the knob
  const WD = set(el, el.model.body.weapon.ramp), SK = set(el, el.model.body.ramps.skin);
  const grip = (d) => {
    let top = h, bot = -1; const cols = new Map();
    px(d, (x, y, c) => { if (!WD.has(c)) return; top = Math.min(top, y); bot = Math.max(bot, y); cols.set(y, [...(cols.get(y) ?? []), x]); });
    let n = 0, sy = 0;
    px(d, (x, y, c) => { if (!SK.has(c) || y < top + 0.2 * (bot - top)) return; if ((cols.get(y) ?? []).some((sx) => Math.abs(sx - x) <= 2)) { n++; sy += y; } });
    return n ? (bot - sy / n) / (bot - top) : NaN;
  };
  const gi = grip(frame(el, 'idle', 'side')), gw = Array.from({ length: 12 }, (_, i) => grip(frame(el, 'walk', 'side', i)));
  const all = [gi, ...gw], msg = `idle ${gi.toFixed(2)}, walk ${gw.map((g) => g.toFixed(2)).join(' ')}`;
  assert.ok(all.every((g) => g >= 0.48 && g <= 0.65) && Math.max(...all) - Math.min(...all) <= 0.12, `staff grip height / staff length: ${msg}`);
  // the innkeeper: a mug (wood) in hand in every idle and walk frame; a bun rises over the head from the front
  const ik = await renderAsset(S, 'innkeeper'), pl = await renderAsset(S, 'innkeeperplain'), MW = set(ik, ik.model.body.weapon.ramp);
  for (const [ri, row] of ik.model.rows.entries()) for (const [i, f] of ik.rows[ri].frames.entries()) {
    let n = 0; px(f.data, (x, y, c) => { if (MW.has(c)) n++; });
    assert.ok(n >= 4, `innkeeper ${row.anim.name} ${row.view} ${i}: mug px ${n}`);
  }
  const t1 = box(frame(ik, 'idle', 'front')).y0, t0 = box(frame(pl, 'idle', 'front')).y0;
  assert.ok(t1 <= t0 - 2, `bun: head top ${t1} vs ${t0} without`);
  // spec: the new fields are validated
  const bad = (edit) => exampleWorkspace('sd-hero', (dir) => { const f = path.join(dir, 'assets/elder/asset.json'), x = readJSON(f); edit(x); writeJSON(f, x); });
  const names = (re) => (e) => (e.details ?? []).some((d) => re.test(d));
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.options.hunch = 2; })), 'elder'), names(/body\.options\.hunch/));
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.options.bun = 0.5; })), 'elder'), names(/body\.options\.bun/));
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.options.hemFall = -1; })), 'elder'), names(/body\.options\.hemFall/));
});

test('village NPC finish (2026-12-09): the elder\'s hump shaded as his coat, round front shoulders; the innkeeper\'s soft jaw (softJaw) and a mug with a handle', async () => {
  E ??= await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/assets/engine/pixelcore.js')).href);
  const S = loadWorkspace(exampleWorkspace('sd-hero', (dir) => {
    const f = path.join(dir, 'assets/innkeeper/asset.json'), a = readJSON(f);
    fs.mkdirSync(path.join(dir, 'assets/innkeeperhard'));
    a.id = 'innkeeperhard'; delete a.body.options.softJaw; writeJSON(path.join(dir, 'assets/innkeeperhard/asset.json'), a);
  }));
  const el = loadAsset(S, 'elder');
  // the hump from behind: no tone over the coat's body tone (the 4-step ramp's second step), its underside in the shadow step
  {
    const R = standingRig(E, el, 'back'), G = R.fig.G, P = R.part, k0 = R.fig.info.key0[P.hump], n = R.fig.info.steps[P.hump];
    const steps = new Map();
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === P.hump && G.tone[i] !== 1) steps.set(G.tone[i] - k0, (steps.get(G.tone[i] - k0) ?? 0) + 1);
    assert.ok(Math.max(...steps.keys()) <= n - 3, `hump steps ${JSON.stringify([...steps])}: none lighter than the coat`);
    assert.ok((steps.get(n - 4) ?? 0) >= 4 && (steps.get(n - 3) ?? 0) >= (steps.get(n - 4) ?? 0), `hump steps ${JSON.stringify([...steps])}: body tone, a darker underside`);
  }
  // the front shoulders: from each side's highest shoulder column outward the top falls 0–2 px a column for 3 columns
  // (a round corner into the arm, not a square top over a vertical drop)
  {
    const R = standingRig(E, el, 'front'), G = R.fig.G, P = R.part;
    const ids = ['body', 'over', 'armNear', 'armFar', 'armMid', 'hump'].map((k) => P[k]).filter((x) => x > 0);
    const tops = [];
    for (let x = G.bb[0]; x <= G.bb[2]; x++) { let t = Infinity; for (let y = G.bb[1]; y <= G.bb[3]; y++) if (ids.includes(G.part[y * G.w + x])) { t = y; break; } tops.push(t); }
    const third = Math.floor(tops.length / 3);
    for (const [lo, hi, out] of [[0, third, -1], [tops.length - third, tops.length, 1]]) {
      let p = -1;
      for (let i = lo; i < hi; i++) if (p < 0 || tops[i] < tops[p] || (tops[i] === tops[p] && (i - p) * out > 0)) p = i;
      const fall = [1, 2, 3].map((k) => tops[p + k * out] - tops[p + (k - 1) * out]);
      assert.ok(fall.every((d) => d >= 0 && d <= 2), `front shoulder (${out < 0 ? 'left' : 'right'}): tops ${tops.join(' ')}, fall ${fall}`);
    }
  }
  // softJaw: no darkest skin step inside the lower third of the face over more skin (the nose tip on the chin of a
  // short face)
  const darkChin = (model) => {
    const R = standingRig(E, model, 'front'), G = R.fig.G, P = R.part, skin = [P.head, P.face].filter((x) => x > 0);
    let y0 = Infinity, y1 = -1, n = 0;
    for (let i = 0; i < G.w * G.h; i++) if (skin.includes(G.part[i])) { y0 = Math.min(y0, (i / G.w) | 0); y1 = Math.max(y1, (i / G.w) | 0); }
    for (let i = G.w * Math.ceil(y1 - (y1 - y0) / 3); i < G.w * (G.h - 1); i++) {
      const p = G.part[i];
      if (!skin.includes(p) || G.tone[i] === 1 || G.tone[i] - R.fig.info.key0[p] !== 0) continue;
      if ([i - 1, i + 1, i - G.w, i + G.w].every((j) => G.part[j]) && skin.includes(G.part[i + G.w])) n++;
    }
    return n;
  };
  const ik = loadAsset(S, 'innkeeper'), hard = loadAsset(S, 'innkeeperhard');
  assert.ok(darkChin(hard) >= 1, `without softJaw the short face has its dark nose tip on the chin (${darkChin(hard)})`);
  assert.equal(darkChin(ik), 0, 'softJaw: no dark px on the chin');
  // the mug's handle: in every idle and walk frame a px that is not the mug's with mug px (its wood or, on a 1 px bar,
  // the outline colour) above, under and on both sides (the loop's hole)
  const r = await renderAsset(S, 'innkeeper'), [w, h] = r.model.cell;
  const MW = new Set([...rampsOf(E, r.model.style)[r.model.body.weapon.ramp].map((c) => c & 0xffffff), parseInt(r.model.style.outline.slice(1), 16)]);
  for (const [ri, row] of r.model.rows.entries()) for (const [i, f] of r.rows[ri].frames.entries()) {
    const d = f.data, wood = (x, y) => { const k = (y * w + x) * 4; return d[k + 3] > 0 && MW.has((d[k] << 16) | (d[k + 1] << 8) | d[k + 2]); };
    let hole = 0;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) if (!wood(x, y) && wood(x - 1, y) && wood(x + 1, y) && wood(x, y - 1) && wood(x, y + 1)) hole++;
    assert.ok(hole >= 1, `innkeeper ${row.anim.name} ${row.view} ${i}: mug handle (a loop with a hole)`);
  }
  const bad = (edit) => exampleWorkspace('sd-hero', (dir) => { const f = path.join(dir, 'assets/innkeeper/asset.json'), x = readJSON(f); edit(x); writeJSON(f, x); });
  assert.throws(() => loadAsset(loadWorkspace(bad((x) => { x.body.options.softJaw = 1; })), 'innkeeper'), (e) => (e.details ?? []).some((m) => /body\.options\.softJaw/.test(m)));
});
