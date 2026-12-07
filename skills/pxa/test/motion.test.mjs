// Motion (S3 pass 2, 15 §3 Q11–Q13, 17): the metrics on synthetic frames, the bars on stub rows (misses too), the
// example roster meeting them, and the spec checks of the new motion fields (durs, smear, air).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { rowMotion, measureMotion, MOTION_BAR } from '../scripts/lib/motion.mjs';
import { loadWorkspace, loadAsset } from '../scripts/lib/spec.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { REPO, tmpDir, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

const W = 40, H = 40;
/** a cell with a filled box (x0..x1, y0..y1) of colour c, plus extra boxes */
function cell(boxes) {
  const data = new Uint8Array(W * H * 4);
  for (const [x0, y0, x1, y1, c = 0x808080] of boxes) for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y * W + x) * 4; data[i] = c >> 16; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255;
  }
  return { data };
}

test('rowMotion: bob is the head-top range, stride the foot band / height, a pure shift is no head change', () => {
  // a 30 px figure (head 8..15, body to 37) that rises 2 px on alternate frames; feet 6 then 14 px apart
  const f = (up, feet) => cell([[16, 8 - up, 23, 15 - up], [14, 16 - up, 25, 33], [20 - feet / 2, 34, 19 + feet / 2, 37]]);
  const m = rowMotion([f(0, 6), f(2, 14), f(0, 6), f(2, 14)], W, H, [1, 1, 1, 1], 4);
  assert.equal(m.cycle, 1);
  assert.equal(m.bob, 2);
  assert.equal(m.height, 32);
  assert.equal(m.stride, Math.round((14 / 32) * 100) / 100);
  assert.equal(m.head, 0, 'the head only moved: after the best ±2 px shift nothing differs');
  // a head that changes colour inside does count
  const g = (c) => cell([[16, 8, 23, 15, c], [14, 16, 25, 33], [17, 34, 22, 37]]);
  assert.ok(rowMotion([g(0x808080), g(0xf0f0f0)], W, H, [1, 1], 2).head > 0.5);
  assert.equal(rowMotion([{ data: new Uint8Array(W * H * 4) }], W, H, [1], 1), null, 'an empty row measures nothing');
});

/** a stub model + rendered rows for measureMotion */
function stub({ tier = 'hi', walkFrames, walkFps, atkFrames }) {
  const rows = [], mrows = [];
  if (walkFrames) {
    mrows.push({ view: 'side', anim: { kind: 'walk', loop: true, durs: walkFrames.map(() => 1), fps: walkFps } });
    rows.push({ frames: walkFrames });
  }
  if (atkFrames) {
    mrows.push({ view: 'side', anim: { kind: 'keys', loop: false, durs: atkFrames.map(() => 1), fps: 12, motion: { keys: atkFrames.map((_, i) => (i === 1 ? { smear: 1 } : {})) } } });
    rows.push({ frames: atkFrames });
  }
  const q = {};
  measureMotion({ cell: [W, H], style: { tier }, rows: mrows }, rows, (id, value, ok, want) => { q[id] = { value, ok, want }; });
  return q;
}

test('measureMotion: Q11 walk, Q12 smear and Q13 head bars pass and miss', () => {
  const body = (up, feet, c = 0x808080) => cell([[16, 8 - up, 23, 15 - up, c], [14, 16 - up, 25, 33], [20 - feet / 2, 34, 19 + feet / 2, 37]]);
  const good = Array.from({ length: 12 }, (_, i) => body(i % 2 ? 2 : 0, i % 2 ? 16 : 6, i % 3 ? 0x808080 : 0x8a7a80));
  let q = stub({ walkFrames: good, walkFps: 12 });
  assert.equal(q.Q11.ok, true, q.Q11.value);
  assert.ok('Q13' in q);
  // too fast a cycle (0.5 s), no bob, short stride: Q11 misses
  q = stub({ walkFrames: Array.from({ length: 6 }, () => body(0, 6)), walkFps: 12 });
  assert.equal(q.Q11.ok, false);
  assert.match(q.Q11.value, /cycle 0\.5 s, bob 0 px/);
  assert.equal(q.Q13.ok, false, 'a frozen head misses Q13');
  // lo tier: no Q13; no walk: no Q11
  assert.ok(!('Q13' in stub({ tier: 'lo', walkFrames: good, walkFps: 12 })));
  // smear: a frame as wide as the figure is tall passes, a narrow attack misses
  const wide = [body(0, 6), cell([[16, 8, 23, 15], [14, 16, 25, 33], [17, 34, 22, 37], [4, 4, 36, 7, 0xd0d0e0]]), body(0, 6)];
  assert.equal(stub({ walkFrames: good, walkFps: 12, atkFrames: wide }).Q12.ok, true);
  assert.equal(stub({ walkFrames: good, walkFps: 12, atkFrames: [body(0, 6), body(0, 6)] }).Q12.ok, false);
  assert.ok(MOTION_BAR.smear >= 0.9);
});

test('example roster: the hi characters meet Q11–Q13, the hero attack has a smear frame', async () => {
  const S = loadWorkspace(exampleWorkspace());
  for (const id of ['hero', 'villager']) {
    const { quality } = await renderAsset(S, id);
    for (const k of ['Q11', 'Q13']) assert.equal(quality.q[k].ok, true, `${id} ${k}: ${quality.q[k].value}`);
    if (id === 'hero') assert.equal(quality.q.Q12.ok, true, quality.q.Q12.value);
    else assert.ok(!('Q12' in quality.q), 'no weapon, no smear bar');
  }
});

/** a copy of the example workspace with the hero spec edited (loadAsset only) */
function ws(edit) {
  const d = path.join(tmpDir('motion'), 'ws');
  fs.cpSync(path.join(REPO, 'examples/sd-hero'), d, { recursive: true });
  const f = path.join(d, 'assets/hero/asset.json'), a = readJSON(f);
  edit(a); writeJSON(f, a);
  return loadWorkspace(d);
}
const err = (edit) => { try { loadAsset(ws(edit), 'hero'); return null; } catch (e) { return (e.details ?? [e.message]).join('\n'); } };
const anim = (a, name) => a.animations.find((x) => x.name === name);

test('spec: motion.durs per frame, smear needs a shown weapon, air is for run only', () => {
  const m = loadAsset(ws((a) => { anim(a, 'walk').motion.durs = Array.from({ length: anim(a, 'walk').frames }, (_, i) => (i % 3 ? 1 : 2)); }), 'hero');
  assert.deepEqual(m.anims.find((x) => x.name === 'walk').durs.slice(0, 3), [2, 1, 1]);
  assert.match(err((a) => { anim(a, 'walk').motion.durs = [1, 2]; }), /motion\.durs.*has 2 value\(s\) for 12 frame\(s\)/);
  assert.match(err((a) => { anim(a, 'attack').motion.durs = [1]; }), /motion\.durs.*is not for kind "keys"/);
  assert.match(err((a) => { delete anim(a, 'attack').motion.parts; }), /smear.*needs body\.weapon shown/);
  assert.match(err((a) => { anim(a, 'walk').motion.air = 3; }), /motion\.air.*is only for kind "run"/);
  assert.equal(err((a) => { anim(a, 'run').motion.air = 6; }), null);
});

test('outline pass "material": no rim; the edge takes the tone inside, one step darker away from the light', async () => {
  const { outlineIndex, recolourOutline } = await import('../scripts/lib/color.mjs');
  const ink = 0x101010, ramp = [0x300010, 0x702030, 0xb04050, 0xe08070, 0xffc0a0];
  const rows = ['.......', '.ooooo.', '.ommmo.', '.ommmo.', '.ommmo.', '.ooooo.', '.......'], w = 7, h = 7, data = new Uint8Array(w * h * 4);
  rows.forEach((r, y) => [...r].forEach((k, x) => { if (k === '.') return; const c = k === 'o' ? ink : ramp[2], i = (y * w + x) * 4; data[i] = c >> 16; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255; }));
  recolourOutline(data, w, h, 'material', [-0.55, -0.83], outlineIndex({ top: ramp }, ink));
  const at = (x, y) => { const i = (y * w + x) * 4; return (data[i] << 16) | (data[i + 1] << 8) | data[i + 2]; };
  assert.equal(at(1, 1), ramp[2], 'lit corner: the tone inside');
  assert.equal(at(3, 1), ramp[2], 'lit top edge');
  assert.equal(at(5, 5), ramp[1], 'shadow corner: one step darker');
  assert.equal(at(3, 5), ramp[1], 'shadow bottom edge');
  for (let y = 1; y < 6; y++) for (let x = 1; x < 6; x++) assert.notEqual(at(x, y), ramp[0], `no darkest-step rim at ${x},${y}`);
});
