// Character quality (D-22, D-24, 15): hue-shifted ramps, the coloured outline pass, the 8-neighbour lone-px gate,
// tier × proportion presets, option warnings, the opt-in body.js options (each checked by what it should change),
// the quality report, re-pinning the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { hueRamp, rampProblem, toOklch, midStep, outlineIndex, recolourOutline } from '../scripts/lib/color.mjs';
import { lonePx } from '../scripts/lib/gates.mjs';
import { iou } from '../scripts/lib/quality.mjs';
import { loadWorkspace, loadAsset, presetFor, optionWarnings } from '../scripts/lib/spec.mjs';
import { renderAsset, build, roster } from '../scripts/lib/build.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { swapIn, LOCAL_PATCHES, upstream } from '../scripts/lib/engine.mjs';
import { EXIT } from '../scripts/lib/util.mjs';
import { REPO, tmpDir, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

/** signed hue distance a → b in degrees (−180..180) */
const dh = (a, b) => ((b - a + 540) % 360) - 180;

test('hueRamp: n steps, base on the mid step, lighter each step, hue turns from dark to light, deterministic', () => {
  for (const [base, n] of [[0xe2a27c, 6], [0xc4443e, 6], [0x3c5c9c, 5], [0x4a9050, 5], [0xb4642e, 4], [0x8c94a0, 6], [0x7a5440, 3], [0x46587e, 5]]) {
    const r = hueRamp(base, n);
    assert.equal(r.length, n);
    assert.equal(r[midStep(n)], base, 'the base colour is the mid step the figure kit shades from');
    assert.deepEqual(hueRamp(base, n), r);
    const L = r.map((c) => toOklch(c)[0]);
    for (let i = 1; i < n; i++) assert.ok(L[i] > L[i - 1], `lightness rises: ${L.map((x) => x.toFixed(2))}`);
    for (const c of r) assert.ok(Number.isInteger(c) && c >= 0 && c <= 0xffffff);
    const [, Cb, hb] = toOklch(base);
    const [, , h0] = toOklch(r[0]), [, , hN] = toOklch(r[n - 1]);
    if (Cb >= 0.02) assert.ok(Math.abs(dh(h0, 285)) < Math.abs(dh(hb, 285)) + 0.5, `darkest step turns toward blue-violet (${hb.toFixed(0)} → ${h0.toFixed(0)})`);
    // the ramp always shifts hue dark → light (blues too: there the lights turn the other way, not toward violet)
    assert.ok(Math.abs(dh(h0, hN)) >= 8, `hue shift dark → light ${dh(h0, hN).toFixed(1)} deg for ${base.toString(16)}`);
  }
  // 5+ steps: the darkest step is dark enough for an outline
  assert.ok(toOklch(hueRamp(0xe2a27c, 6)[0])[0] <= 0.32);
});

test('hueRamp: extreme bases give distinct steps of rising lightness; only pure black / white has no room, and rampProblem names it', () => {
  for (const base of [0xfefefe, 0x010203, 0x101010, 0xf0f0f0, 0x7f7f7f, 0xff0000, 0x00ff00, 0x0000ff, 0xffff00, 0x0000a0]) {
    for (const n of [2, 3, 4, 5, 6, 8, 12]) {
      const r = hueRamp(base, n);
      assert.equal(r[midStep(n)], base);
      // a clean ladder, or (a base at the very end of the scale) one that ran into pure black / white, which the style warns about
      const p = rampProblem(r);
      assert.ok(p === null || r[0] === 0 || r[n - 1] === 0xffffff, `${base.toString(16)} × ${n}: ${p}: ${r.map((c) => c.toString(16))}`);
      for (let i = 1; i < n; i++) assert.ok(toOklch(r[i])[0] >= toOklch(r[i - 1])[0], 'never darker step by step');
    }
  }
  assert.match(rampProblem(hueRamp(0x000000, 6)), /repeats a colour/, 'nothing is darker than black');
  assert.match(rampProblem(hueRamp(0xffffff, 6)), /repeats a colour/, 'nothing is lighter than white');
  assert.match(rampProblem([0x202020, 0x101010]), /not lighter/);
  assert.equal(rampProblem([0x101010, 0x202020]), null);
});

test('hueRamp fuzz (seeded): 6000 random bases × 7 step counts, every ramp is a clean ladder', () => {
  let s = 12345;
  const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 2 ** 32;   // LCG: same bases every run
  const bad = [];
  for (let k = 0; k < 6000; k++) {
    const base = Math.floor(rnd() * 0x1000000);
    for (const n of [2, 3, 4, 5, 6, 8, 12]) {
      const r = hueRamp(base, n), p = rampProblem(r);
      if (p || r[midStep(n)] !== base) bad.push(`${base.toString(16).padStart(6, "0")} × ${n}: ${p ?? "base moved"}`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} bad ramp(s)`);
});

/** a w × h RGBA cell from rows of colour keys ('.' = empty) */
function cell(rows, colours) {
  const h = rows.length, w = rows[0].length, data = new Uint8Array(w * h * 4);
  rows.forEach((r, y) => [...r].forEach((k, x) => {
    if (k === '.') return;
    const c = colours[k], i = (y * w + x) * 4;
    data[i] = (c >> 16) & 255; data[i + 1] = (c >> 8) & 255; data[i + 2] = c & 255; data[i + 3] = 255;
  }));
  return { w, h, data, at: (x, y) => { const i = (y * w + x) * 4; return data[i + 3] ? (data[i] << 16) | (data[i + 1] << 8) | data[i + 2] : -1; } };
}

test('outline pass: silhouette ink takes the material darkest step; selective lights the lit side; eyes stay', () => {
  const ink = 0x101010, ramp = [0x300010, 0x702030, 0xb04050, 0xe08070, 0xffc0a0], other = [0x001030, 0x103060, 0x3060a0];
  const ix = outlineIndex({ top: ramp, legs: other }, ink);
  const K = { o: ink, m: ramp[2], l: ramp[3], b: other[2] };
  // colour: every silhouette ink px → ramp[0] (the material next to it); the inner ink px (an eye) stays
  let c = cell(['......', '.oooo.', '.omlo.', '.omom.', '.ombo.', '.oooo.', '......'], K);
  recolourOutline(c.data, c.w, c.h, 'colour', [-0.55, -0.83], ix);
  assert.equal(c.at(3, 3), ink, 'inner ink (an eye) is kept');
  assert.equal(c.at(1, 2), ramp[0]);
  assert.equal(c.at(4, 2), ramp[0], 'the material opposite the empty side (lit top colour) → its ramp');
  assert.equal(c.at(4, 4), other[0], 'next to the legs colour: the legs ramp');
  assert.equal(c.at(3, 5), other[0], 'under the legs material: the legs ramp');
  for (let y = 0; y < c.h; y++) for (let x = 0; x < c.w; x++) assert.notEqual(c.at(x, y) === ink && (x === 1 || y === 1 || x === 4 || y === 5), true, `silhouette ink left at ${x},${y}`);
  // selective: the top-left (lit) edge one step lighter, the bottom-right edge the darkest step
  c = cell(['......', '.oooo.', '.omlo.', '.omom.', '.ommo.', '.oooo.', '......'], K);
  recolourOutline(c.data, c.w, c.h, 'selective', [-0.55, -0.83], ix);
  assert.equal(c.at(1, 1), ramp[1], 'lit corner');
  assert.equal(c.at(4, 5), ramp[0], 'shadow corner');
  // a colour that no ramp holds next to the ink: the ink stays (only palette colours are ever written)
  c = cell(['...', '.o.', '.x.', '...'], { o: ink, x: 0x123456 });
  recolourOutline(c.data, c.w, c.h, 'colour', [-0.55, -0.83], ix);
  assert.equal(c.at(1, 1), ink);
});

test('outline pass: a ramp of up to 4 colours keeps its darkest step on the lit side (its step 1 is the fill)', () => {
  const ink = 0x101010, small = [0x200810, 0x804050, 0xc08090, 0xf0c0c8];
  const c = cell(['....', '.oo.', '.mo.', '.oo.', '....'], { o: ink, m: small[1] });
  recolourOutline(c.data, c.w, c.h, 'selective', [-0.55, -0.83], outlineIndex({ s: small }, ink));
  assert.equal(c.at(1, 1), small[0], 'lit corner of a small ramp: not its mid step');
});

test('outline index: a colour two ramps share maps by sorted ramp name, not by the order the style lists them', () => {
  const a = [0x111111, 0x222222, 0x333333], b = [0x111111, 0x444444, 0x555555];
  const x = outlineIndex({ zeta: a, alpha: b }, 0), y = outlineIndex({ alpha: b, zeta: a }, 0);
  assert.equal(x.rampOf.get(0x111111), b);
  assert.equal(y.rampOf.get(0x111111), b);
});

test('lone-px counts 8-neighbours: a diagonal 1 px line is not noise, an isolated pixel is', () => {
  const K = { a: 0xff0000, b: 0x00ff00 };
  const img = (rows) => { const c = cell(rows, K); return { width: c.w, height: c.h, data: c.data }; };
  assert.equal(lonePx(img(['a...', '.a..', '..a.', '...a'])), 0);
  assert.equal(lonePx(img(['aaa', 'aba', 'aaa'])), 1 / 9);
  assert.equal(lonePx(img(['....', '.a..', '....'])), 1);
});

test('tier × proportion presets (D-24): tier alone defaults to stylized, a style with neither is the old sd (E-39), legacy values warn, belly is never a preset', () => {
  const hi = presetFor('biped', { tier: 'hi', proportion: 'stylized' });
  assert.equal(hi.H, 48); assert.equal(hi.eyeW, 2); assert.ok(hi.legLen > 0.5);
  assert.equal(presetFor('biped', { tier: 'lo', proportion: 'chibi' }).H, 28);
  for (const t of ['hi', 'lo']) for (const p of ['chibi', 'stylized', 'normal']) assert.equal(presetFor('biped', { tier: t, proportion: p }).belly, undefined, `${t}/${p}`);
  assert.deepEqual(presetFor('biped', { legacy: 'sd' }), { H: 28, head: 0.5, build: 1.3, hem: 0.3, sleeve: 'short', hairLen: 0, folds: 1, face: true });
  const W = exampleWorkspace('sd-hero', (d) => {
    for (const [id, st] of [['p_none', {}], ['p_hi', { tier: 'hi' }], ['p_chibi', { proportion: 'chibi' }], ['p_dave', { proportion: 'dave' }], ['p_star', { proportion: 'stardew' }], ['p_sd', { proportion: 'sd' }], ['p_bad', { tier: 'hi', proportion: 'sd' }]]) {
      writeJSON(path.join(d, `styles/${id}.json`), { schema: 1, id, outline: '#101010', ramps: { skin: { base: '#e0a080' }, top: { base: '#4060a0' } }, ...st });
    }
  });
  const ws = loadWorkspace(W);
  const asset = (style) => {
    const f = path.join(W, 'assets/hero/asset.json'), a = readJSON(f);
    writeJSON(f, { ...a, style, body: { plan: 'biped', options: {}, ramps: { skin: 'skin', top: 'top' } }, animations: [a.animations[0]] });
    return loadAsset(ws, 'hero');
  };
  // a style written before D-24 with neither field kept rendering as the old default sd: nothing changes silently
  let m = asset('p_none');
  assert.equal(m.style.legacy, 'sd'); assert.equal(m.style.tier, null); assert.equal(m.style.outlineMode, 'ink');
  assert.deepEqual(m.body.options, presetFor('biped', { legacy: 'sd' }));
  assert.ok(m.warnings.some((w) => /no tier and no proportion: read as the old default "sd"/.test(w)), m.warnings.join('; '));
  m = asset('p_hi');
  assert.equal(m.style.tier, 'hi'); assert.equal(m.style.proportion, 'stylized'); assert.equal(m.style.outlineMode, 'selective');
  assert.equal(m.body.options.H, 48);
  assert.ok(!m.warnings.some((w) => /deprecated/.test(w)));
  m = asset('p_chibi');
  assert.deepEqual([m.style.tier, m.style.proportion], ['hi', 'chibi'], 'a new proportion value without tier is the hi tier');
  m = asset('p_dave');
  assert.equal(m.style.tier, 'hi'); assert.equal(m.body.options.belly, undefined, 'dave is a quality level, not a belly');
  assert.ok(m.warnings.some((w) => /"dave" is deprecated: read as tier "hi" \+ proportion "stylized"/.test(w)));
  m = asset('p_star');
  assert.equal(m.style.tier, 'lo'); assert.equal(m.style.outlineMode, 'colour'); assert.equal(m.style.ramps.skin.colors.length, 4);
  m = asset('p_sd');
  assert.equal(m.style.legacy, 'sd'); assert.equal(m.style.outlineMode, 'ink'); assert.equal(m.body.options.head, 0.5);
  assert.ok(m.warnings.some((w) => /"sd" without tier is deprecated/.test(w)));
  assert.throws(() => asset('p_bad'), (e) => e.code === EXIT.USAGE && e.details.some((x) => /legacy value/.test(x)));
});

test('option warnings: combinations that draw nothing are named (explicit options only where presets set them)', () => {
  const warn = (o, ramps, given = o) => { const w = []; optionWarnings(o, ramps, (m) => w.push(m), given); return w.join('\n'); };
  const hair = { hair: 'h' };
  assert.match(warn({ glint: true }, hair), /glint: needs face/);
  assert.match(warn({ glint: true, face: { white: false } }, hair), /face\.white is false/);
  assert.match(warn({ fringe: 0.3, tufts: true, capScale: 1.1, ponytail: 0.2 }, {}), /fringe: no hair ramp[\s\S]*tufts[\s\S]*capScale[\s\S]*ponytail/);
  assert.match(warn({ hairSides: true }, hair), /hairSides: only changes long hair/);
  assert.match(warn({ tufts: true }, hair), /tufts: only drawn with fringe/);
  assert.match(warn({ hatShape: 'helmet' }, hair), /hatShape: no hat ramp/);
  assert.match(warn({ belly: 1, belt: true }, hair), /belly with belt/);
  assert.match(warn({ H: 20, eyeW: 3 }, hair), /eyeW 3 at H 20/);
  assert.match(warn({ skirt: 0.5, hem: 0.4 }, hair), /skirt with a high hem/);
  // a preset's fringe / hairSides on a bald character is not the asset's mistake
  assert.equal(warn({ fringe: 0.34, hairSides: true, H: 48, eyeW: 2 }, {}, {}), '');
});

// ---- the opt-in body.js options, each by what it should change ------------------------------------------------------
let E;
const RAMP = (k) => E.rampFrom(k, 6);
/** a built biped with `o`, in view (front / side), optional pose edit; returns helpers over its figure grid */
function biped(o, view = 'front', edit) {
  E.setFrame(160, 160, 1);
  const R = E.createBiped({
    H: 48, outline: 0x101010, skin: RAMP([0x301810, 0xa06040, 0xf0c0a0]), top: RAMP([0x200810, 0xa03040, 0xf0a0a0]),
    legs: RAMP([0x101830, 0x3050a0, 0xa0c0f0]), hair: RAMP([0x100800, 0x704020, 0xe0a060]), face: { flat: true }, ...o,
  });
  const p = R.pose;
  p.yaw = view === 'front' ? E.VIEWS.front : view === 'back' ? E.VIEWS.back : NaN; p.turn = 1; p.legs = 'stand';
  if (edit) edit(p, R);
  R.build();
  const G = R.fig.G, P = R.part;
  const cells = (name) => { const id = P[name], out = []; for (let i = 0; i < G.w * G.h; i++) if (G.part[i] === id) out.push(i); return out; };
  const box = () => {
    let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
    for (let i = 0; i < G.w * G.h; i++) if (G.part[i]) { const x = i % G.w, y = (i / G.w) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { w: x1 - x0 + 1, h: y1 - y0 + 1, x0, y0 };
  };
  const cx = (name) => { const c = cells(name); return c.reduce((s, i) => s + (i % G.w), 0) / c.length; };
  const mean = (name) => { const c = cells(name).filter((i) => G.tone[i] !== 1); return c.reduce((s, i) => s + G.tone[i] - R.fig.info.key0[P[name]], 0) / c.length; };
  return { R, n: (name) => cells(name).length, box, cx, mean, G };
}

test('body.js options: each changes the figure the way it says (property checks, front / side)', async () => {
  E = await import(pathToFileURL(path.join(REPO, 'skills/pxa/engine-0.3/assets/engine/pixelcore.js')).href);
  const hat = RAMP([0x202020, 0x808080, 0xe0e0e0]);
  assert.ok(biped({ legLen: 0.56 }).R.J.hipV > biped({}).R.J.hipV + 3, 'legLen: higher hips');
  assert.ok(biped({ arms: 0.85 }).box().w < biped({}).box().w, 'arms: the arms hang on the torso from the front (narrower)');
  assert.equal(biped({ arms: 0.85 }).R.J.sz, biped({}).R.dims.sw * 0.85, 'J.sz is the arms\' lateral place when arms is on');
  assert.ok(biped({ belly: 1 }, 'side').n('body') > biped({}, 'side').n('body') + 20, 'belly: more torso from the side');
  assert.ok(biped({ fringe: 0.34 }).n('hair') > biped({}).n('hair'), 'fringe: more hair from the front');
  assert.ok(biped({ fringe: 0.34, tufts: true }, 'side').n('hair') > biped({ fringe: 0.34 }, 'side').n('hair'), 'tufts');
  assert.ok(biped({ limbs: 1.5 }).n('legNear') > biped({}).n('legNear'), 'limbs: thicker legs');
  assert.ok(biped({ handSize: 1.6 }, 'side').n('handNear') > biped({}, 'side').n('handNear'), 'handSize');
  let f = biped({ eyeW: 2, eyeH: 3 });
  assert.equal(f.R.eye.w, 2); assert.equal(f.R.eye.h, 3);
  f = biped({ H: 20, eyeW: 4, eyeH: 2 });
  assert.ok(f.R.eye.w < 4, `eyeW 4 on a 20 px head is clipped to the skin (got ${f.R.eye.w})`);
  f = biped({ eyeW: 2, eyeH: 3, glint: true });
  const FM = f.R.faceMarks;
  assert.ok([...Array(FM.n).keys()].some((k) => FM.w[k] === 1 && FM.h[k] === 1 && FM.y[k] === f.R.eye.y), 'glint: a 1 px light in the top row of the eye');
  assert.ok(biped({ ponytail: 0.3 }, 'side').n('hair') > biped({}, 'side').n('hair') + 15, 'ponytail: a tail behind the head');
  const sk = biped({ hem: 0.1, skirt: 0.6 }), plain = biped({ hem: 0.1 });
  assert.ok(sk.n('body') > plain.n('body'), 'skirt: a flared hem');
  const shapes = Object.fromEntries(['cap', 'helmet', 'pointy'].map((s) => [s, biped({ hat, hatShape: s })]));
  for (const [s, b] of Object.entries(shapes)) assert.ok(b.n('hat') > 20, `hat ${s} drawn`);
  assert.ok(shapes.pointy.box().h > shapes.cap.box().h + 6, 'pointy hat is tall');
  assert.equal(biped({ hatShape: 'helmet' }).R.part.hat, undefined, 'no hat part without the hat ramp');
  assert.ok(biped({ handTone: 1 }).mean('handNear') > biped({}).mean('handNear') + 0.5, 'handTone: lighter hands');
  const metal = biped({ topFinish: 'metal' }, 'side'), matte = biped({}, 'side');
  const tones = (b) => new Set([...Array(b.G.w * b.G.h).keys()].filter((i) => b.G.part[i] === b.R.part.body).map((i) => b.G.tone[i])).size;
  assert.notDeepEqual([metal.mean('body'), tones(metal)], [matte.mean('body'), tones(matte)], 'topFinish metal: other bands');
  // persp: walking seen from the front, the foot off the ground rises higher
  const walk = (o) => { let hi = 0; for (let k = 0; k < 8; k++) { const b = biped(o, 'front', (p) => { p.legs = 'walk'; p.stride = k / 8; }); hi = Math.max(hi, Math.max(b.R.J.footV[0], b.R.J.footV[1])); } return hi; };
  assert.ok(walk({ persp: 0.5 }) > walk({}) + 1, 'persp: a stride along the view axis lifts the far foot');
  // pose.handZ moves the near hand sideways from the front; pose.trail moves long hair's end
  const a = biped({}, 'front'), z = biped({}, 'front', (p) => { p.handZ[0] = -12; });
  assert.ok(Math.abs(z.cx('handNear') - a.cx('handNear')) > 6, 'handZ');
  const t0 = biped({ hairLen: 0.25 }, 'side'), t1 = biped({ hairLen: 0.25 }, 'side', (p) => { p.trail[0] = -4; p.trail[1] = 3; });
  assert.notEqual(t0.cx('hair'), t1.cx('hair'), 'trail moves the hair end');
});

test('options reach the pinned engine through pxa: turning each off changes the hero (files restored)', async () => {
  const W = exampleWorkspace();
  const f = path.join(W, 'assets/hero/asset.json'), orig = fs.readFileSync(f);
  const sheetHash = async () => crypto.createHash('sha256').update((await renderAsset(loadWorkspace(W), 'hero')).sheet.data).digest('hex');
  const base = await sheetHash();
  const a = JSON.parse(orig);
  try {
    for (const off of [{ arms: 0 }, { legLen: 0.47 }, { fringe: 0 }, { limbs: 1 }, { eyeW: 1, eyeH: 2, glint: false }, { handTone: 0 }, { persp: 0 }]) {
      writeJSON(f, { ...a, body: { ...a.body, options: { ...a.body.options, ...off } } });
      assert.notEqual(await sheetHash(), base, JSON.stringify(off));
    }
  } finally { fs.writeFileSync(f, orig); }
  assert.equal(await sheetHash(), base, 'restored');
});

test('build report: Q1–Q10 per asset (Q9 across the roster), misses as warnings', async () => {
  const W = exampleWorkspace();
  const r = await build(W, [], { all: true, write: false });
  const hero = r.results.find((x) => x.id === 'hero');
  for (const k of ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9', 'Q10']) assert.ok(hero.quality.q[k], k);
  for (const [k, v] of Object.entries(hero.quality.q)) assert.ok(v.ok, `hero ${k}: ${v.value} (want ${v.want})`);
  assert.equal(hero.quality.tier, 'hi');
  const legacy = r.results.find((x) => x.id === 'legacy');
  assert.equal(legacy.quality.q.Q9, undefined, 'legacy styles are not in the roster comparison');
  assert.ok(legacy.warnings.some((w) => /^quality Q1:/.test(w)), 'a miss is a warning, not a failure');
  assert.equal(legacy.ok, true);
  const report = readJSON(path.join(W, 'build/hero.report.json'));
  assert.deepEqual(Object.keys(report.quality.q).sort(), Object.keys(hero.quality.q).sort());
  // the hd roster (14 §15.2) and the village NPCs: every humanoid of tier hd meets Q1–Q13, and Q9 compares it with an hd peer
  const hd = ['adventurer', 'hero64', 'knight', 'mage', 'merchant', 'villager', 'elder', 'child', 'blacksmith', 'innkeeper'];
  for (const id of hd) {
    const x = r.results.find((y) => y.id === id);
    assert.equal(x.quality.tier, 'hd', id);
    for (const [k, v] of Object.entries(x.quality.q)) assert.ok(v.ok, `${id} ${k}: ${v.value} (want ${v.want})`);
    const peer = /\((\w+)\)$/.exec(x.quality.q.Q9.value)?.[1];
    assert.ok(hd.includes(peer) && peer !== id, `${id} Q9 against an hd peer: ${x.quality.q.Q9.value}`);
  }
});

test('quality bar catches what it should (negative): short legs miss Q1, 1 px eyes Q3, dark hands Q4', async () => {
  const W = exampleWorkspace();
  const f = path.join(W, 'assets/hero/asset.json'), a = readJSON(f);
  const q = async (off) => {
    writeJSON(f, { ...a, body: { ...a.body, options: { ...a.body.options, ...off } } });
    return (await build(W, ['hero'], { write: false, report: false })).results[0].quality.q;
  };
  const base = await q({});
  for (const k of ['Q1', 'Q3', 'Q4']) assert.ok(base[k].ok, `the hero passes ${k}: ${base[k].value}`);
  const shortLegs = await q({ legLen: 0.47 });
  assert.equal(shortLegs.Q1.ok, false, `legLen 0.47 (the old default) misses Q1: ${shortLegs.Q1.value}`);
  assert.ok(shortLegs.Q1.value < base.Q1.value && shortLegs.Q1.crotch < base.Q1.crotch);
  const smallEyes = await q({ eyeW: 1, eyeH: 2 });
  assert.equal(smallEyes.Q3.ok, false, `1 px wide eyes miss hi Q3: ${smallEyes.Q3.value}`);
  const noLight = await q({ glint: false });
  assert.ok(base.Q3.value.includes('+light') && (noLight.Q3.ok === false || noLight.Q3.value.includes('+light')), 'Q3 asks for a light in the eye');
  const darkHands = await q({ handTone: 0, handSize: 1 });
  assert.equal(darkHands.Q4.ok, false, `hands without handTone read as a dark lump: ${darkHands.Q4.value}`);
});

test('Q9 roster: same view only, closest neighbour, ties by id, order-free; a partial build keeps the last measured value', () => {
  const mk = (rows) => ({ w: 4, h: 4, px: [2, 4], data: Uint8Array.from(rows.join('').split('').map(Number)) });
  const A = mk(['0110', '0110', '0110', '0110']), B = mk(['0110', '0110', '1111', '0110']), C = mk(['1111', '1111', '1111', '1111']);
  const res = (id) => ({ id, quality: { q: {} }, warnings: [] });
  const run = (order, masks, whole = true, dir = null) => {
    const results = order.map(res), m = new Map(order.map((id) => [id, masks[id]]));
    roster(results, m, whole, dir);
    return Object.fromEntries(results.map((r) => [r.id, r.quality.q.Q9]));
  };
  const masks = {
    b: { tier: 'hi', masks: { front: A, side: A } },
    a: { tier: 'hi', masks: { front: A, side: A } },      // a and b alike: a tie for c
    c: { tier: 'hi', masks: { front: B, side: B } },
    wolf: { tier: 'hi', masks: { side: C } },            // side only: compared with the others' side rows
    low: { tier: 'lo', masks: { front: A } },             // another tier: never compared
  };
  const one = run(['b', 'a', 'c', 'wolf', 'low'], masks), two = run(['low', 'wolf', 'c', 'a', 'b'], masks);
  assert.deepEqual(one, two, 'build order does not matter');
  assert.equal(one.c.value, `${Math.round(iou(B, A) * 1000) / 1000} (a)`, 'a tie goes to the smaller id');
  assert.equal(one.a.value, '1 (b)');
  assert.equal(one.a.ok, false, 'identical silhouettes miss');
  assert.equal(one.wolf.value, `${Math.round(iou(C, B) * 1000) / 1000} (c)`, 'the side-only asset is measured on side rows');
  assert.equal(one.low, undefined, 'alone in its tier: no neighbour to compare');
  // a partial build: "not measured", or the previous report's value marked as such
  const d = tmpDir('q9'); fs.mkdirSync(path.join(d, 'build'));
  assert.equal(run(['a'], masks, false, d).a.value, 'not measured');
  writeJSON(path.join(d, 'build/a.report.json'), { quality: { q: { Q9: one.a } } });
  const kept = run(['a'], masks, false, d).a;
  assert.equal(kept.value, one.a.value);
  assert.equal(kept.measured, false);
});

test('init --update-engine re-pins .pxa/engine atomically and records its hash and patch level', () => {
  const W = exampleWorkspace();
  const pf = path.join(W, 'pxa.project.json'), p = readJSON(pf), good = p.engine.hash;
  assert.equal(p.engine.version, `${upstream().base}+pxa.${LOCAL_PATCHES.length}`);
  const readme = fs.readFileSync(path.join(W, '.pxa/engine/README.md'), 'utf8');
  for (const lp of LOCAL_PATCHES) assert.ok(readme.includes(lp.id), `pinned README lists ${lp.id}`);
  const fresh = path.join(tmpDir('init'), 'ws');
  initWorkspace(fresh);
  assert.match(fs.readFileSync(path.join(fresh, '.gitignore'), 'utf8'), /^\.pxa\/\*\.pxa-\*$/m, 'the template ignores a swap left behind');
  fs.writeFileSync(path.join(W, '.pxa/engine/anim/body.js'), '// edited\n');
  writeJSON(pf, { ...p, engine: { ...p.engine, hash: 'sha256:' + '0'.repeat(64) } });
  let r = initWorkspace(W);
  assert.ok(r.done.some((x) => /kept \.pxa\/engine/.test(x)), 'plain init keeps the pinned engine');
  r = initWorkspace(W, { updateEngine: true });
  assert.ok(r.done.some((x) => /re-pinned pixelcore .* engine\.hash updated/.test(x)), r.done.join('; '));
  assert.equal(readJSON(pf).engine.hash, good);
  assert.notEqual(fs.readFileSync(path.join(W, '.pxa/engine/anim/body.js'), 'utf8'), '// edited\n');
  assert.deepEqual(fs.readdirSync(path.join(W, '.pxa')).filter((n) => n.includes('.pxa-')), [], 'no leftovers');
});

test('swapIn: the old folder survives a failed swap; a good swap leaves no leftovers', () => {
  const d = tmpDir('swap'), dst = path.join(d, 'engine'), tmp = path.join(d, 'engine.pxa-new');
  fs.mkdirSync(dst); fs.writeFileSync(path.join(dst, 'v'), 'old');
  fs.mkdirSync(tmp); fs.writeFileSync(path.join(tmp, 'v'), 'new');
  let calls = 0;
  const failing = (a, b) => { if (++calls === 2) { const e = new Error('busy'); e.code = 'EBUSY'; throw e; } fs.renameSync(a, b); };
  assert.throws(() => swapIn(tmp, dst, { rename: failing }), (e) => e.code === EXIT.ENV && /previous engine is back in/.test(e.message));
  assert.equal(fs.readFileSync(path.join(dst, 'v'), 'utf8'), 'old', 'rolled back');
  assert.ok(!fs.existsSync(dst + '.pxa-old'));
  swapIn(tmp, dst);
  assert.equal(fs.readFileSync(path.join(dst, 'v'), 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(d), ['engine']);
});

test('swapIn: a folder held for a moment (EPERM, a virus scanner on Windows) is retried, not reported', () => {
  const d = tmpDir('swap4'), dst = path.join(d, 'engine'), tmp = path.join(d, 'engine.pxa-new');
  fs.mkdirSync(tmp); fs.writeFileSync(path.join(tmp, 'v'), 'new');
  let calls = 0;
  swapIn(tmp, dst, { renameOnce: (a, b) => { if (++calls <= 3) { const e = new Error('held'); e.code = 'EPERM'; throw e; } fs.renameSync(a, b); } });
  assert.equal(calls, 4);
  assert.equal(fs.readFileSync(path.join(dst, 'v'), 'utf8'), 'new');
});

test('swapIn: the first rename failing is a PxaError and changes nothing; a swap cut short is undone on the next run', () => {
  const d = tmpDir('swap2'), dst = path.join(d, 'engine'), tmp = path.join(d, 'engine.pxa-new');
  fs.mkdirSync(dst); fs.writeFileSync(path.join(dst, 'v'), 'old');
  fs.mkdirSync(tmp); fs.writeFileSync(path.join(tmp, 'v'), 'new');
  const busy = () => { const e = new Error('busy'); e.code = 'EPERM'; throw e; };
  assert.throws(() => swapIn(tmp, dst, { rename: busy }), (e) => e.code === EXIT.ENV && /could not be moved aside.*current engine is unchanged/.test(e.message));
  assert.equal(fs.readFileSync(path.join(dst, 'v'), 'utf8'), 'old');
  // the second rename and the roll-back both fail: the old engine waits in .pxa-old, the message says so
  let calls = 0;
  const flaky = (a, b) => { if (++calls >= 2) busy(); fs.renameSync(a, b); };
  assert.throws(() => swapIn(tmp, dst, { rename: flaky }), (e) => /previous engine is in \S*engine\.pxa-old \(the next run/.test(e.message));
  assert.ok(!fs.existsSync(dst) && fs.existsSync(dst + '.pxa-old'));
  // the next run first puts it back, then swaps
  swapIn(tmp, dst);
  assert.equal(fs.readFileSync(path.join(dst, 'v'), 'utf8'), 'new');
  assert.deepEqual(fs.readdirSync(d), ['engine']);
  // no engine before: the message does not claim one is kept
  const d2 = tmpDir('swap3'), t2 = path.join(d2, 'engine.pxa-new');
  fs.mkdirSync(t2);
  assert.throws(() => swapIn(t2, path.join(d2, 'engine'), { rename: busy }), (e) => /no engine was pinned before/.test(e.message));
});
