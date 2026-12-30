// M3 part 2, CPU only: the prop spec, the depth-key alpha and the prop gates on synthetic captures; static scenes
// (no loop); the scene preview's frame sampling and contact sheet. M3 part 4: props in a scene's light (spec, page
// config, contact shadow, scale gate, the shadow sprite in the manifest).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpDir, writeJSON, REPO } from './helpers.mjs';
import { loadProp, depthKey, propGates, propPageFiles, isPropAsset, contactShadow, applyShadow, drawnHeight } from '../scripts/lib/prop.mjs';
import { packSheet, makeManifest } from '../scripts/lib/pack.mjs';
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
  bad({ ...PROP, normal: true }, undefined, undefined, /normal.*object.*draw/);
  bad({ ...PROP, style: 'absent' }, undefined, undefined, /absent.*dock/);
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
    assert.deepEqual(m.key, [-0.8, -0.6], `${id}: the harbour style light`);
  }
  // the three quay props are built in the harbour's light, sized against its figure, with a shadow sprite
  for (const [id, hgt] of [['barrel', 0.95], ['crate', 0.8], ['bollard', 0.8]]) {
    const m = loadProp(ws, id);
    assert.equal(m.scene.id, 'harbour', id);
    // the harbour's halo is runtime: its props bake without the bloom, and a halo change rebuilds them (D-31)
    assert.equal(m.scene.halo, 'runtime', id);
    assert.ok(m.scene.sourceHash.endsWith('+halo-runtime'), id);
    assert.equal(m.outline, null, `${id}: no outline in a scene's light`);
    assert.equal(m.figure, 64);
    assert.equal(m.expectH, (64 * hgt) / 1.75);
    assert.equal(m.shadow.mode, 'sprite');
    assert.equal(m.rows.at(-1).prefix, `${id}__shadow`);
  }
  for (const id of ['lamp', 'sign', 'plant']) assert.equal(loadProp(ws, id).scene, null, `${id}: standalone`);
  assert.deepEqual(loadScene(ws, 'harbour').spec.scale.figure, 64);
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
  assert.deepEqual(cfg, { module: 'prop.js', size: [16, 20], seed: 1, key: [-0.6, -0.8], light: m.light, outline: { color: 0x110d14 },
    anims: [{ name: 'idle', frames: 1, fps: 8 }, { name: 'glow', frames: 4, fps: 8 }] });
  assert.equal(JSON.parse(propPageFiles(loadProp(propWs({ ...PROP, outline: 'none' }), 'keg'))['/__pxa/prop.json']).outline, null);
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

const QUAY = { schema: 1, id: 'quay', type: 'scene', size: [64, 40], scale: { figure: 35 } };
function sceneLitWs(prop, scene = QUAY) {
  const ws = propWs(prop);
  const a = path.join(ws.dir, 'assets', scene.id);
  fs.mkdirSync(a, { recursive: true });
  writeJSON(path.join(a, 'asset.json'), scene);
  fs.writeFileSync(path.join(a, 'main.js'), '// scene page\n');
  ws.defaults.maxTextureSize = 4096;
  return ws;
}
const LIT = { ...PROP, animations: undefined, light: { from: 'quay', at: [30, 34] }, height: 0.5, shadow: { mode: 'sprite' } };

test('a prop in a scene\'s light: spec, rows, page config (env, palette, lamps moved to the cell, the scene frame)', () => {
  const ws = sceneLitWs(LIT);
  const m = loadProp(ws, 'keg');
  assert.equal(m.scene.id, 'quay');
  assert.deepEqual(m.pivot, [8, 15], 'with a shadow the default pivot leaves room under the base: 20 − 2 − ceil(0.15 × 16 × 1.15)');
  assert.deepEqual(m.scene.origin, [30 - 8, 34 - 15], 'the cell sits with its pivot on light.at');
  assert.equal(m.outline, null, 'no outline by default in a scene\'s light');
  assert.equal(m.ppu, 32, 'the scene\'s ppu');
  assert.equal(m.expectH, 10);
  assert.deepEqual(m.shadow, { mode: 'sprite', alpha: 0.6, spread: 1.15, offset: [0, 0] });
  assert.deepEqual(m.rows.map((r) => [r.prefix, !!r.sprite]), [['keg__idle', false], ['keg__shadow', true]]);
  // the scene is part of the prop's source hash
  const h = m.sourceHash;
  writeJSON(path.join(ws.dir, 'assets/quay/asset.json'), { ...QUAY, size: [64, 48] });
  assert.notEqual(loadProp(ws, 'keg').sourceHash, h);
  writeJSON(path.join(ws.dir, 'assets/quay/asset.json'), QUAY);
  // page config: the scene's env and palette; its lights in cell px (minus the origin), only those that reach the cell
  const sl = { env: { palette: 'quay', sun: { dir: [1, 0] } }, palette: [0x101010, 0x806040], lights: [
    { name: 'lamp', x: 40, y: 10, radius: 30, kind: 'point', intensity: 2, color: [1, 0.5, 0.2] },
    { name: 'far', x: 300, y: 10, radius: 30, kind: 'point', intensity: 2, color: [1, 1, 1] }] };
  const cfg = JSON.parse(propPageFiles(m, sl)['/__pxa/prop.json']);
  assert.deepEqual(cfg.scene.frame, { size: [64, 40], origin: [22, 19] });
  assert.deepEqual(cfg.scene.lights.map((l) => [l.name, l.x, l.y]), [['lamp', 18, -9]]);
  assert.deepEqual(cfg.scene.colors, sl.palette);
  assert.equal(cfg.scene.palette, 'scene');
  // without light.at: the scene's env, no lamps, the cell in the middle of the frame
  const m2 = loadProp(sceneLitWs({ ...LIT, light: { from: 'quay' } }), 'keg');
  assert.deepEqual(m2.scene.origin, [24, 10]);
  assert.deepEqual(JSON.parse(propPageFiles(m2, sl)['/__pxa/prop.json']).scene.lights, []);
  // an explicit outline still draws in a scene's light
  assert.deepEqual(loadProp(sceneLitWs({ ...LIT, outline: 'style' }), 'keg').outline, { color: 0x110d14 });
  const bad = (spec, re, scene) => assert.throws(() => loadProp(sceneLitWs(spec, scene), 'keg'),
    (e) => e.code === EXIT.USAGE && re.test([e.message, ...(e.details ?? [])].join('\n')), String(re));
  bad({ ...LIT, light: { from: 'nope' } }, /light\.from: scene "nope"/);
  bad({ ...LIT, light: { from: 'quay', ambient: 0.5 } }, /light\.ambient: sets the standalone key light/);
  bad({ ...LIT, ppu: 16 }, /ppu: 16 differs from the scene's 32/);
  bad({ ...LIT, light: { from: 'quay', at: [2, 34] } }, /light\.at: \[2,34\] puts the cell .* outside/);
  bad({ ...LIT, size: [80, 20], light: { from: 'quay' } }, /size: the cell 80×20 is larger than the scene's 64×40 view/);
  bad({ ...LIT, shadow: { mode: 'sprite', alpha: 1 } }, /schema/);
  bad({ ...LIT, light: { at: [30, 34] } }, /light\.at: needs light\.from/);
  bad({ ...PROP, height: 1 }, /height: needs light\.from/);
  bad(LIT, /scene "quay" has no scale\.figure/, { ...QUAY, scale: undefined });
  bad({ ...LIT, shadow: { mode: 'drop' } }, /schema/);
});

test('contact shadow, drawn height, the scale and shadow gates, the shadow sprite in the manifest', () => {
  const W = 16, H = 20;
  const frame = (x0, x1, y0, y1) => { const d = new Uint8Array(W * H * 4); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) d.set([128, 64, 32, 255], (y * W + x) * 4); return d; };
  const f = frame(5, 10, 6, 15);
  assert.equal(drawnHeight(f, W, H), 10);
  const sh = contactShadow(f, W, H, { alpha: 0.6, spread: 1, offset: [0, 0] }, 0x0a0b0c);
  assert.equal(sh.clipped, false);
  assert.equal(sh.base, 15);
  const at = (x, y) => [...sh.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 4)];
  assert.deepEqual(at(8, 15), [10, 11, 12, 153], 'the core: alpha 0.6');
  assert.deepEqual(at(8, 16), [10, 11, 12, 153]);
  assert.equal(at(6, 16)[3], 77, 'the rim: alpha 0.3');
  assert.equal(at(1, 15)[3], 0, 'nothing outside the ellipse');
  assert.equal(contactShadow(frame(1, 14, 6, 15), W, H, { alpha: 0.6, spread: 1.15, offset: [0, 0] }, 0).clipped, true, 'the cell border cuts a wide shadow');
  assert.equal(contactShadow(new Uint8Array(W * H * 4), W, H, { alpha: 0.6, spread: 1, offset: [0, 0] }, 0), null);
  // baked: under every frame, never over the prop
  const m = loadProp(sceneLitWs({ ...LIT, size: [W, H], pivot: [8, 16], light: { from: 'quay', at: [30, 30] }, shadow: { mode: 'baked', spread: 1 } }), 'keg');
  const capB = { rows: [{ frames: [{ width: W, height: H, data: frame(5, 10, 6, 15) }] }], palette: [0x806040, 0x101010] };
  const rb = applyShadow(m, capB);
  assert.equal(rb.color, 0x101010, 'the darkest palette colour');
  const fb = capB.rows[0].frames[0].data;
  assert.deepEqual([...fb.subarray((16 * W + 8) * 4, (16 * W + 8) * 4 + 4)], [16, 16, 16, 153]);
  assert.deepEqual([...fb.subarray((15 * W + 8) * 4, (15 * W + 8) * 4 + 4)], [128, 64, 32, 255], 'the prop stays on top');
  // the gates: scale (drawn 10 px; figure 35 × 0.5 m / 1.75 = 10 px expected) and shadow
  const capG = (drawnH, shadow) => ({ rows: [{ frames: [{ width: W, height: H, data: frame(5, 10, 6, 15) }] }], meas: { deterministic: { pctDiffer: 0 }, seams: [] }, palette: [0x804020, 0x101010], drawnH, shadow });
  const fails = (c) => propGates(m, c, '{}').filter((g) => !g.ok && g.level !== 'warn').map((g) => g.id);
  assert.deepEqual(fails(capG(10, rb)), []);
  assert.deepEqual(fails(capG(11, rb)), [], 'within 12 %');
  assert.deepEqual(fails(capG(13, rb)), ['scale']);
  assert.match(propGates(m, capG(13, rb), '{}').find((g) => g.id === 'scale').first, /drawn 13 px tall, expected 10 px/);
  assert.deepEqual(fails(capG(10, { ...rb, clipped: true })), ['shadow']);
  assert.deepEqual(fails(capG(10, null)), ['shadow']);
  // sprite mode: one more row, a sprite named <id>__shadow without a clip, soft alpha, the light and shadow fields
  const ms = loadProp(sceneLitWs({ ...LIT, size: [W, H], pivot: [8, 16], light: { from: 'quay', at: [30, 30] }, shadow: { mode: 'sprite', spread: 1 } }), 'keg');
  const capS = { rows: [{ frames: [{ width: W, height: H, data: frame(5, 10, 6, 15) }] }], palette: [0x806040, 0x101010] };
  applyShadow(ms, capS);
  assert.equal(capS.rows.length, 2);
  const sheet = packSheet(ms, capS.rows);
  const { manifest } = makeManifest(ms, sheet, { pngSha: 'a'.repeat(64), palette: [0x101010], engine: { version: 'x', hash: 'h' }, alpha: 'soft',
    extra: { light: { from: 'quay', at: [30, 30] }, shadow: { mode: 'sprite', sprite: 'keg__shadow', blend: 'over', below: true } } });
  assert.deepEqual(manifest.sprites.map((x) => x.name), ['keg__idle__0', 'keg__shadow']);
  assert.deepEqual(manifest.sprites[1].pivot, [8, 16], 'the shadow sprite shares the cell and pivot');
  assert.deepEqual(manifest.animations.map((a) => a.name), ['idle'], 'no clip for the shadow');
  assert.equal(manifest.texture.alpha, 'soft');
  assert.equal(manifest.shadow.sprite, 'keg__shadow');
  assert.deepEqual(manifest.light, { from: 'quay', at: [30, 30] });
});
