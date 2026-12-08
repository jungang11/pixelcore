// Tier hd (D-29, 14 §15): the hand and boot silhouettes of body.js (P22, opt-in), the hd presets and style, the
// resolution-aware quality bar (px sizes as a share of the tier's reference height), the palette gate counting the hit
// flash apart, and the example hero64: every gate and Q1–Q13 pass with the clip names of the hero.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadWorkspace, loadAsset, presetFor, TIER_STYLE, hiFamily } from '../scripts/lib/spec.mjs';
import { barOf, barPx } from '../scripts/lib/quality.mjs';
import { measureMotion } from '../scripts/lib/motion.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { standingRig } from '../scripts/lib/render.mjs';
import { REPO, exampleWorkspace } from './helpers.mjs';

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
