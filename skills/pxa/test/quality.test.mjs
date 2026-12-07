// S3 character quality (D-22): hue-shifted ramps, the coloured outline pass, the 8-neighbour lone-px gate, the quality
// options reaching the pinned engine, re-pinning the engine.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { hueRamp, toOklch, midStep, outlineIndex, recolourOutline } from '../scripts/lib/color.mjs';
import { lonePx } from '../scripts/lib/gates.mjs';
import { loadWorkspace } from '../scripts/lib/spec.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

/** signed hue distance a → b in degrees (−180..180) */
const dh = (a, b) => ((b - a + 540) % 360) - 180;

test('hueRamp: n steps, base on the mid step, lighter each step, shadows cool, lights warm, deterministic', () => {
  for (const [base, n] of [[0xe2a27c, 6], [0xc4443e, 6], [0x3c5c9c, 5], [0x4a9050, 5], [0xb4642e, 4], [0x8c94a0, 6], [0x7a5440, 3]]) {
    const r = hueRamp(base, n);
    assert.equal(r.length, n);
    assert.equal(r[midStep(n)], base, 'the base colour is the mid step the figure kit shades from');
    assert.deepEqual(hueRamp(base, n), r);
    const L = r.map((c) => toOklch(c)[0]);
    for (let i = 1; i < n; i++) assert.ok(L[i] > L[i - 1], `lightness rises: ${L.map((x) => x.toFixed(2))}`);
    for (const c of r) assert.ok(Number.isInteger(c) && c >= 0 && c <= 0xffffff);
    const [, Cb, hb] = toOklch(base);
    if (Cb < 0.02) continue;   // a grey: its steps take the cool / warm hue directly
    const [, , h0] = toOklch(r[0]), [, , hN] = toOklch(r[n - 1]);
    assert.ok(Math.abs(dh(h0, 285)) < Math.abs(dh(hb, 285)) + 0.5, `darkest step turns toward blue-violet (${hb.toFixed(0)} → ${h0.toFixed(0)})`);
    assert.ok(Math.abs(dh(hN, 75)) < Math.abs(dh(hb, 75)) + 0.5, `lightest step turns toward warm (${hb.toFixed(0)} → ${hN.toFixed(0)})`);
  }
  // 5+ steps: the darkest step is dark enough for an outline
  assert.ok(toOklch(hueRamp(0xe2a27c, 6)[0])[0] <= 0.32);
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

test('lone-px counts 8-neighbours: a diagonal 1 px line is not noise, an isolated pixel is', () => {
  const K = { a: 0xff0000, b: 0x00ff00 };
  const img = (rows) => { const c = cell(rows, K); return { width: c.w, height: c.h, data: c.data }; };
  assert.equal(lonePx(img(['a...', '.a..', '..a.', '...a'])), 0);
  assert.equal(lonePx(img(['aaa', 'aba', 'aaa'])), 1 / 9);
  assert.equal(lonePx(img(['....', '.a..', '....'])), 1);
});

let W;   // one example workspace for the render checks
const sheetHash = (r) => crypto.createHash('sha256').update(r.sheet.data).digest('hex');

test('example tiers: all gates pass; the palette holds with the coloured outline; no ink left on the silhouette', async () => {
  W = exampleWorkspace();
  const ws = loadWorkspace(W);
  for (const id of ['hero', 'farmer']) {
    const r = await renderAsset(ws, id);
    for (const g of r.gates) assert.ok(g.ok, `${id} ${g.id}: ${g.first ?? ''}`);
    const { width: w, height: h, data: d } = r.sheet, ink = parseInt(r.model.style.outline.slice(1), 16);
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !d[(y * w + x) * 4 + 3] ? -1 : (d[(y * w + x) * 4] << 16) | (d[(y * w + x) * 4 + 1] << 8) | d[(y * w + x) * 4 + 2]);
    let sil = 0, inkSil = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (at(x, y) < 0 || (at(x - 1, y) >= 0 && at(x + 1, y) >= 0 && at(x, y - 1) >= 0 && at(x, y + 1) >= 0)) continue;
      sil++; if (at(x, y) === ink) inkSil++;
    }
    assert.ok(inkSil / sil < 0.02, `${id}: ${inkSil} of ${sil} silhouette px still in the ink colour`);
  }
});

test('shape change: each quality option reaches the pinned engine (turning it off changes the hero)', async () => {
  const ws = loadWorkspace(W);
  const base = sheetHash(await renderAsset(ws, 'hero'));
  const f = path.join(W, 'assets/hero/asset.json'), orig = readJSON(f);
  for (const off of [{ arms: 0 }, { belly: 0 }, { fringe: 0 }, { limbs: 1 }, { eyeW: 1, eyeH: 2, glint: false }, { face: true }]) {
    writeJSON(f, { ...orig, body: { ...orig.body, options: off } });
    assert.notEqual(sheetHash(await renderAsset(loadWorkspace(W), 'hero')), base, JSON.stringify(off));
  }
  writeJSON(f, orig);
});

test('init --update-engine re-pins .pxa/engine and records its hash', () => {
  const pf = path.join(W, 'pxa.project.json'), p = readJSON(pf), good = p.engine.hash;
  fs.writeFileSync(path.join(W, '.pxa/engine/anim/body.js'), '// edited\n');
  writeJSON(pf, { ...p, engine: { ...p.engine, hash: 'sha256:' + '0'.repeat(64) } });
  let r = initWorkspace(W);
  assert.ok(r.done.some((x) => /kept \.pxa\/engine/.test(x)), 'plain init keeps the pinned engine');
  r = initWorkspace(W, { updateEngine: true });
  assert.ok(r.done.some((x) => /re-pinned pixelcore .* engine\.hash updated/.test(x)), r.done.join('; '));
  assert.equal(readJSON(pf).engine.hash, good);
  assert.notEqual(fs.readFileSync(path.join(W, '.pxa/engine/anim/body.js'), 'utf8'), '// edited\n');
});
