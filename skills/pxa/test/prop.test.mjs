// M3 part 2, CPU only: the prop spec, the depth-key alpha and the prop gates on synthetic captures; static scenes
// (no loop); the scene preview's frame sampling and contact sheet.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpDir, writeJSON, REPO } from './helpers.mjs';
import { loadProp, depthKey, propGates, propPageFiles, isPropAsset } from '../scripts/lib/prop.mjs';
import { loadScene } from '../scripts/lib/scene.mjs';
import { sampleFrames, sceneContactSheet } from '../scripts/lib/scene-preview.mjs';
import { EXIT } from '../scripts/lib/util.mjs';

const PROP = { schema: 1, id: 'keg', type: 'prop', style: 'dock', size: [16, 20], animations: [{ name: 'idle' }, { name: 'glow', frames: 4, fps: 8 }] };

const STYLE = { schema: 1, id: 'dock', tier: 'hi', proportion: 'stylized', outline: '#110d14', light: [-0.6, -0.8], ramps: { wood: { base: '#664430', steps: 5 } } };
function propWs(asset, files = { 'prop.js': 'export const ramps = [];\nexport function paint() {}\n' }, style = STYLE) {
  const d = tmpDir('prop-spec'), a = path.join(d, 'assets', asset.id ?? 'keg');
  fs.mkdirSync(a, { recursive: true });
  fs.mkdirSync(path.join(d, 'styles'));
  if (style) writeJSON(path.join(d, 'styles/dock.json'), style);
  writeJSON(path.join(a, 'asset.json'), asset);
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(a, f)), { recursive: true }); fs.writeFileSync(path.join(a, f), t); }
  return { dir: d, defaults: { ppu: 32, padding: 1, style: 'dock' } };
}

test('prop spec: defaults, style light, rows, source hash; every problem reported', () => {
  const ws = propWs(PROP);
  const m = loadProp(ws, 'keg');
  assert.equal(isPropAsset(ws.dir, 'keg'), true);
  assert.equal(isPropAsset(ws.dir, 'nope'), false);
  assert.deepEqual(m.pivot, [8, 18], 'default pivot: centre, 2 px above the bottom');
  assert.deepEqual(m.key, [-0.6, -0.8], 'the key light comes from the style');
  assert.deepEqual(m.anims.map((a) => [a.name, a.frames, a.fps, a.loop]), [['idle', 1, 8, true], ['glow', 4, 8, true]]);
  assert.deepEqual(m.rows.map((r) => r.prefix), ['keg__idle', 'keg__glow']);
  assert.deepEqual(m.light, { intensity: 0.75, ambient: 0.34, warm: 0.3 });
  const h = m.sourceHash;
  writeJSON(path.join(ws.dir, 'assets/keg/asset.json'), { ...PROP, notes: 'n', animations: PROP.animations.map((a) => ({ ...a, notes: 'x' })) });
  assert.equal(loadProp(ws, 'keg').sourceHash, h, 'notes are not part of the source hash');
  writeJSON(path.join(ws.dir, 'styles/dock.json'), { ...STYLE, light: [0.6, -0.8] });
  assert.notEqual(loadProp(ws, 'keg').sourceHash, h, 'the style light is part of the source hash');
  // no animations: one still frame named idle
  assert.deepEqual(loadProp(propWs({ ...PROP, animations: undefined }), 'keg').anims.map((a) => a.name), ['idle']);
  const bad = (spec, files, style, re) => assert.throws(() => loadProp(propWs(spec, files, style), spec.id ?? 'keg'),
    (e) => e.code === EXIT.USAGE && re.test([e.message, ...(e.details ?? [])].join('\n')), String(re));
  bad({ ...PROP, type: 'scene' }, undefined, undefined, /schema/);
  bad({ ...PROP, size: [4, 20] }, undefined, undefined, /schema/);
  bad({ ...PROP, animations: [{ name: 'idle' }, { name: 'idle' }] }, undefined, undefined, /twice/);
  bad({ ...PROP, pivot: [0, 10] }, undefined, undefined, /pivot\[0\]/);
  bad({ ...PROP, pivot: [8, 20] }, undefined, undefined, /pivot\[1\]/);
  bad(PROP, { 'other.js': '' }, undefined, /prop\.js not found/);
  bad(PROP, undefined, null, /styles\/dock\.json/);
  bad(PROP, undefined, { ...STYLE, light: 'left' }, /style/);
  // every file of the folder counts (the page serves it): a helper in a sub-folder is checked and hashed
  bad(PROP, { 'prop.js': 'import "./lib/h.js";\n', 'lib/h.js': 'export const r = Math.random();\n' }, undefined, /lib\/h\.js: line 1: .*not allowed in a prop module/);
  bad(PROP, { 'prop.js': 'export function paint() { Math.random(); }\n' }, undefined, /not allowed in a prop module/);
  const ws2 = propWs(PROP);
  writeJSON(path.join(ws2.dir, 'assets/keg/asset.json'), { ...PROP, id: 'cask' });
  assert.throws(() => loadProp(ws2, 'keg'), (e) => /must equal the folder name/.test(e.details.join('\n')));
});

test('the example props, the static backdrop and the workshop load (spec, style, module checks)', () => {
  const ws = { dir: path.join(REPO, 'examples/scenes'), defaults: { ppu: 32, padding: 1, style: 'starter', maxTextureSize: 4096 } };
  for (const id of ['barrel', 'crate', 'bollard', 'lamp', 'sign', 'plant']) {
    const m = loadProp(ws, id);
    assert.equal(m.style, 'harbour', id);
    assert.deepEqual(m.key, [-0.8, -0.6], `${id}: the harbour light`);
  }
  assert.deepEqual(loadProp(ws, 'lamp').anims.map((a) => [a.name, a.frames]), [['flicker', 8]]);
  const bd = loadScene(ws, 'backdrop');
  assert.equal(bd.still, true);
  assert.deepEqual(bd.scroll, { x: 320 }, 'the backdrop pans');
  assert.deepEqual(bd.view, [640, 360]);
  const w = loadScene(ws, 'workshop');
  assert.equal(w.N, 180);
  assert.equal(w.scroll, null);
  assert.deepEqual(w.movers.map((x) => x.id), ['gear1', 'gear2', 'gear3', 'gear4', 'gear5', 'gear6', 'pendulum']);
  assert.deepEqual(w.fx.map((x) => x.id), ['beams', 'motes', 'flames']);
});

test('prop page files: the page script and its config (module, size, key, light, animations)', () => {
  const m = loadProp(propWs(PROP), 'keg');
  const f = propPageFiles(m);
  assert.deepEqual(Object.keys(f), ['/__pxa/prop-page.js', '/__pxa/prop.json']);
  assert.match(f['/__pxa/prop-page.js'], /from '\/engine\/pixelcore\.js'/);
  const cfg = JSON.parse(f['/__pxa/prop.json']);
  assert.deepEqual(cfg, { module: 'prop.js', size: [16, 20], seed: 1, key: [-0.6, -0.8], light: m.light,
    anims: [{ name: 'idle', frames: 1, fps: 8 }, { name: 'glow', frames: 4, fps: 8 }] });
});

test('depth key: depth byte 0 (sky) is transparent, everything else opaque with its colour', () => {
  const final = new Uint8Array([9, 9, 9, 255, 10, 20, 30, 255, 40, 50, 60, 255]);
  const depth = new Uint8Array([0, 0, 0, 255, 1, 1, 1, 255, 200, 200, 200, 255]);
  assert.deepEqual([...depthKey(final, depth)], [0, 0, 0, 0, 10, 20, 30, 255, 40, 50, 60, 255]);
});

test('prop gates: each fails on its own measurement', () => {
  const m = loadProp(propWs(PROP), 'keg');
  const [w, h] = m.size;
  const frame = (px = [[5, 5, 0x804020]]) => {
    const d = new Uint8Array(w * h * 4);
    for (const [x, y, c] of px) d.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * w + x) * 4);
    return { width: w, height: h, data: d };
  };
  const cap = (o = {}) => ({
    rows: o.rows ?? [{ frames: [frame()] }, { frames: [frame(), frame([[6, 5, 0x804020]]), frame(), frame()] }],
    meas: { deterministic: { pctDiffer: o.det ?? 0 }, seams: [{ anim: 'glow', pctDiffer: o.seam ?? 0 }] },
    palette: o.palette === undefined ? [0x804020] : o.palette,
  });
  const fails = (c) => propGates(m, c, '{}').filter((g) => !g.ok && g.level !== 'warn').map((g) => g.id);
  assert.deepEqual(fails(cap()), []);
  assert.deepEqual(fails(cap({ det: 0.5 })), ['deterministic']);
  assert.deepEqual(fails(cap({ seam: 1 })), ['seam']);
  assert.deepEqual(fails(cap({ rows: [{ frames: [frame([])] }, { frames: [frame(), frame([[6, 5, 0x804020]]), frame(), frame()] }] })), ['not-empty']);
  assert.deepEqual(fails(cap({ rows: [{ frames: [frame([[0, 5, 0x804020]])] }, { frames: [frame(), frame([[6, 5, 0x804020]]), frame(), frame()] }] })), ['fits-cell']);
  assert.deepEqual(fails(cap({ palette: [0x112233] })), ['palette']);
  assert.deepEqual(propGates(m, cap(), '{"file": "C:\\\\x"}').filter((g) => !g.ok).map((g) => g.id), ['manifest-clean']);   // a leaked drive path  check-public: allow
  // a loop whose frames never change: a warning, not a failure
  const same = propGates(m, cap({ rows: [{ frames: [frame()] }, { frames: [frame(), frame(), frame(), frame()] }] }), '{}').find((g) => g.id === 'frames-differ');
  assert.equal(same.ok, false);
  assert.equal(same.level, 'warn');
  // no ramps registered (null, or the page's empty palette): the palette is not checked (warning)
  for (const palette of [null, []]) {
    const np = propGates(m, cap({ palette }), '{}').find((g) => g.id === 'palette');
    assert.equal(np.ok, true, JSON.stringify(palette));
    assert.equal(np.level, 'warn', JSON.stringify(palette));
  }
});

const SCENE = { schema: 1, id: 'vale', type: 'scene', size: [64, 32] };
function sceneWs(asset) {
  const d = tmpDir('scene-still'), a = path.join(d, 'assets', asset.id);
  fs.mkdirSync(a, { recursive: true });
  writeJSON(path.join(a, 'asset.json'), asset);
  fs.writeFileSync(path.join(a, 'main.js'), '// scene page\n');
  return { dir: d, defaults: { ppu: 32, padding: 1, maxTextureSize: 4096 } };
}

test('static background: no loop is one frame, and movers or fx are refused', () => {
  const m = loadScene(sceneWs(SCENE), 'vale');
  assert.equal(m.still, true);
  assert.equal(m.N, 1);
  assert.deepEqual(m.loop, { seconds: 0, fps: 1 });
  assert.equal(loadScene(sceneWs({ ...SCENE, loop: { seconds: 2, fps: 10 } }), 'vale').still, false);
  for (const extra of [{ movers: [{ id: 'cart' }] }, { fx: [{ id: 'spark' }] }]) {
    assert.throws(() => loadScene(sceneWs({ ...SCENE, ...extra }), 'vale'), (e) => e.code === EXIT.USAGE && /static background/.test(e.details.join('\n')));
  }
});

test('scene preview: sampled frames and the contact sheet layout', () => {
  assert.deepEqual(sampleFrames(1), [0]);
  assert.deepEqual(sampleFrames(6), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(sampleFrames(180), [0, 23, 45, 68, 90, 113, 135, 158]);
  const W = 16, H = 8, G = 8;
  const cell = (w, h, rgb) => { const d = new Uint8Array(w * h * 4); for (let i = 0; i < d.length; i += 4) d.set([...rgb, 255], i); return { width: w, height: h, data: d }; };
  // a static sky over the whole view and a 2×2 mover that steps right each frame and is hidden at frame 0
  const els = [
    { id: 'sky', kind: 'static', cells: [cell(W, H, [1, 2, 3])], at: [0, 0] },
    { id: 'cart', kind: 'mover', cells: [cell(2, 2, [200, 0, 0])], frames: [null, { cell: 0, at: [1, 1] }, { cell: 0, at: [3, 1] }] },
  ];
  const cs = sceneContactSheet(els, 3, W, H);
  assert.deepEqual(cs.frames, [0, 1, 2]);
  const hw = W / 2, hh = H / 2;
  assert.equal(cs.width, Math.max(2 * (W + G), 4 * (hw + G)) + G);
  assert.equal(cs.height, G + 2 * (H + G) + G + 1 * (hh + G));
  const px = (x, y) => [...cs.data.subarray((y * cs.width + x) * 4, (y * cs.width + x) * 4 + 3)];
  assert.deepEqual(px(G + 1, G + 1), [1, 2, 3], 'frame 0: the mover is hidden');
  assert.deepEqual(px(G + W + G + 1, G + 1), [200, 0, 0], 'frame 1 (second tile): the mover at x 1');
  assert.deepEqual(px(G + 3, G + H + G + 1), [200, 0, 0], 'frame 2 (next line): the mover at x 3');
  // the element strip: the mover alone at its first visible frame (½× samples even px: src (2, 2) → (1, 1)), checker elsewhere
  const top = G + 2 * (H + G) + G;
  assert.deepEqual(px(G + hw + G + 1, top + 1), [200, 0, 0]);
  assert.notDeepEqual(px(G + hw + G + 3, top + 3), [1, 2, 3], 'the rest of the mover tile is the checker, not the sky');
  assert.ok(fs.existsSync(path.join(REPO, 'skills/pxa/schema/prop.schema.json')));
});
