// Motion (S3 pass 2, 15 §3 Q11–Q13, 17): the metrics on synthetic frames, the bars on stub rows (misses too), the
// example roster meeting them, and the spec checks of the new motion fields (durs, smear, air).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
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

test('example roster: the hi-family characters (hi, hd) meet Q11–Q13, the hero attack has a smear frame', async () => {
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

// ---- pass 3 (17 §4.5): upright walk, end-on counter-tilt, steady torso shading, pose folds -------------------------
test('spec pass 3: motion.stride is for walk only; upright / tilt / steadyShade / poseFolds are checked', () => {
  assert.match(err((a) => { anim(a, 'run').motion.stride = 0.2; }), /motion\.stride.*is only for kind "walk"/);
  assert.equal(err((a) => { anim(a, 'walk').motion.stride = 0.2; }), null);
  assert.match(err((a) => { a.body.options = { ...a.body.options, tilt: 3 }; }), /tilt/);
  for (const k of ['upright', 'steadyShade', 'poseFolds']) assert.match(err((a) => { a.body.options = { ...a.body.options, [k]: 1 }; }), new RegExp(k));
});

const ENGINE = path.join(REPO, 'skills/pixelcore/assets/engine');
const engine = () => import(pathToFileURL(path.join(ENGINE, 'pixelcore.js')).href);
const RAMP = (E) => ({
  skin: E.rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6), top: E.rampFrom([0x2a0c14, 0x6a1c2c, 0xb03a48, 0xe0707a, 0xf8b8b0], 6),
  legs: E.rampFrom([0x0c1020, 0x1c2848, 0x34487a, 0x5a74a8, 0x9ab0d4], 6),
});

test('upright: the walk hips sink in whole px (3 at most), a foot is always on the ground', async () => {
  const E = await engine();
  const walk = (o) => {
    E.setFrame(128, 128, 1);
    const rig = E.createBiped({ outline: 0x0b0a0e, ...RAMP(E), H: 48, walkBob: 2, ...o }), p = rig.pose, J = rig.J, hips = [], low = [];
    for (let k = 0; k < 12; k++) { p.legs = 'walk'; p.stride = k / 12; p.halfStride = 0.19 * 48; rig.build(); hips.push(J.hipV); low.push(Math.min(J.footV[0], J.footV[1])); }
    return { hips, low };
  };
  const up = walk({ upright: true }), bent = walk({});
  // whole px down from the standing height at a contact: 2–3 px (the head-top bob is the 2 px of Q11)
  assert.ok(Math.max(...up.hips) - Math.min(...up.hips) <= 3.5, `hip range ${Math.min(...up.hips)}–${Math.max(...up.hips)}`);
  assert.ok(Math.max(...up.low) - Math.min(...up.low) < 0.5, `a foot on the ground in every frame: ${up.low.map((v) => v.toFixed(1))}`);
  // without upright the hips stay put (the whole body bobs instead): the option is what moves them
  assert.ok(Math.max(...bent.hips) - Math.min(...bent.hips) < 0.01);
});

test('formThrough (figure.js): an arm over the torso moves far fewer of its tones (3+ cells off the arm)', async () => {
  const E = await engine();
  const tones = (through, arm) => {
    E.setFrame(96, 96, 1);
    const fig = E.createFigure({ size: [64, 64], outline: 0x0b0a0e, parts: {
      body: { ramp: E.rampFrom([0x2a0c14, 0x6a1c2c, 0xb03a48, 0xe0707a, 0xf8b8b0], 6), formThrough: through },
      arm: { ramp: E.rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6) },
    } });
    fig.begin(); fig.ellipse(0, 20, 9, 14, fig.part.body, 0);
    if (arm) fig.capsule(-6, 30, -2, 12, 2, 2, fig.part.arm);
    fig.finish();
    return { part: Uint8Array.from(fig.G.part), tone: Uint8Array.from(fig.G.tone) };
  };
  const count = (through) => {
    const a = tones(through, false), b = tones(through, true), W = 64, P = 1;
    let n = 0, d = 0;
    for (let i = 0; i < a.part.length; i++) {
      if (b.part[i] !== P || a.part[i] !== P) continue;
      let near = false;
      for (let dy = -3; dy <= 3 && !near; dy++) for (let dx = -3; dx <= 3; dx++) if (b.part[i + dy * W + dx] === 2) { near = true; break; }
      if (near) continue;
      n++; if (a.tone[i] !== b.tone[i]) d++;
    }
    return d / n;
  };
  // the rest that moves lies where the march leaves the torso past the arm (its edge there is not known)
  const on = count(true), off = count(false);
  assert.ok(off > 0.05 && on < off * 0.7, `changed tones: ${on.toFixed(3)} with, ${off.toFixed(3)} without`);
});

// ---- pass 4 (17 §4.6): run reach, profile walk shoulders, knee light -------------------------------------------------
test('runReach (states.js): the foot just off the ground trails behind and low, the swing foot reaches ahead before the contact', async () => {
  const E = await engine();
  const feet = (o) => {
    E.setFrame(128, 128, 1);
    const R = E.createBiped({ outline: 0x0b0a0e, ...RAMP(E), H: 48 }), S = E.createStates(R, o), out = [];
    for (let k = 0; k < 40; k++) { S.pose('run', k / 40, 1); out.push([R.pose.feet[0], R.pose.feet[1]]); }
    return out;
  };
  const off = feet({}), on = feet({ runReach: 1 });
  // runReach 0 is the upstream cycle
  assert.deepEqual(feet({ runReach: 0 }), off);
  // the near foot leaves the ground at k = 0.4 (stance 0.4): just after, with reach it is farther back and lower
  const i = 18;   // k = 0.45
  assert.ok(on[i][0] < off[i][0] - 1 && on[i][1] < off[i][1], `toe-off: ${on[i]} vs ${off[i]}`);
  // late in the swing (k = 0.95) the reaching foot is ahead of the upstream one and lower
  const j = 38;
  assert.ok(on[j][0] > off[j][0] && on[j][1] < off[j][1], `reach: ${on[j]} vs ${off[j]}`);
});

test('upright profile walk: the shoulders sit nearer the spine than without (no hump from a swung arm)', async () => {
  const E = await engine();
  const sh = (o) => {
    E.setFrame(128, 128, 1);
    const R = E.createBiped({ outline: 0x0b0a0e, ...RAMP(E), H: 48, ...o }), p = R.pose;
    p.legs = 'walk'; p.stride = 0.3; R.build();
    return Math.abs(R.J.shU[0] - R.J.shU[1]);
  };
  assert.ok(sh({ upright: true }) < sh({}) * 0.7, `${sh({ upright: true })} vs ${sh({})}`);
});

test('merchant: the leather trousers keep 4 tones inside with straight legs (Q6, the knee light of poseFolds)', async () => {
  const { quality } = await renderAsset(loadWorkspace(exampleWorkspace()), 'merchant');
  assert.equal(quality.q.Q6.ok, true, quality.q.Q6.value);
});
