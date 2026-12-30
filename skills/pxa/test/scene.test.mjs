// Scene asset type (M3, 05 §13), CPU only: spec checks, the decomposition on synthetic captures (recomposition must be
// exact), cells / runs, the manifest contract and integrity, overwrite protection and the gates.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tmpDir, writeJSON } from './helpers.mjs';
import { loadScene, planSceneWrite, sceneGates, isSceneAsset, followLights } from '../scripts/lib/scene.mjs';
import { createDecomposer, recompose, compareFrames, addedLinear, addLinear, srgb8, cellsOf, scrollWindow, scrollMargin, cropForScroll, scrollCover, scrollSteps, roundEven, pageEnds } from '../scripts/lib/scene-decompose.mjs';
import { recomposeView } from '../scripts/lib/scene-preview.mjs';
import { makeSceneManifest, verifySceneIntegrity, sceneManifestProblems, packCells, runsOf } from '../scripts/lib/scene-pack.mjs';
import { serveScene, INDEX_HTML, indexHtml } from '../scripts/lib/scene-capture.mjs';
import { spriteId, EXIT, canonicalJSON } from '../scripts/lib/util.mjs';

const W = 24, H = 12, N = 4;
const A = [10, 20, 30], B = [200, 100, 50], M = [255, 255, 0], SH = [5, 10, 15], FX = [250, 250, 250], C = [90, 90, 90];
const img = () => ({ final: new Uint8Array(W * H * 4), depth: new Uint8Array(W * H * 4), id: new Uint8Array(W * H * 4) });
const put = (o, x, y, rgb, g, id) => {
  const i = (y * W + x) * 4;
  if (rgb) { o.final.set(rgb, i); o.final[i + 3] = 255; }
  if (g !== undefined) o.depth.fill(g, i, i + 3), (o.depth[i + 3] = 255);
  if (id !== undefined) o.id.fill(id, i, i + 3), (o.id[i + 3] = 255);
};
/** back (id 1, g 10) everywhere; mid (id 2) at x 8..11 with g 40 on the top half and g 60 below; front (id 3, g 100) x >= 18 */
function scene({ mover = -1, fx = false } = {}) {
  const o = img();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= 18) put(o, x, y, B, 100, 3);
    else if (x >= 8 && x < 12) put(o, x, y, C, y < 6 ? 40 : 60, 2);
    else put(o, x, y, A, 10, 1);
  }
  if (mover >= 0) {
    const mx = 1 + 4 * mover;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (mx + dx < 18) put(o, mx + dx, 3 + dy, M, 50, 255);
    if (mx + 2 < 8 || mx >= 12) for (const dx of [0, 1]) if (mx + dx < 18 && (mx + dx < 8 || mx + dx >= 12)) put(o, mx + dx, 6, SH);   // its shadow on back
  }
  if (fx) put(o, 20, 1, FX);
  return o;
}
const fxOn = (f) => f % 2 === 0;
const full = (f) => scene({ mover: f, fx: fxOn(f) });
const LAYERS = [{ name: 'back', id: 1, parallax: [0.5, 0.5] }, { name: 'mid', id: 2, parallax: [0.75, 0.75] }, { name: 'front', id: 3, parallax: [1, 1] }];

function decompose() {
  const D = createDecomposer({ W, H, N, layers: LAYERS });
  D.setBase(scene());
  // masked renders: each layer alone (lit by the whole scene)
  for (const L of LAYERS) {
    const o = img();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      if (L.name === 'back') put(o, x, y, A, 10, 1);
      else if (L.name === 'mid' && x >= 8 && x < 12) put(o, x, y, C, y < 6 ? 40 : 60, 2);
      else if (L.name === 'front' && x >= 18) put(o, x, y, B, 100, 3);
    }
    D.addMask(L.name, o);
  }
  const h = D.addMover({ id: 'cart', influence: { min: 1 } });
  for (let f = 0; f < N; f++) { const c = scene({ mover: f }); D.addMoverFrame(h, f, { final: c.final, depth: c.depth, id: f === 0 ? c.id : null }); }
  const x = D.addFx({ id: 'spark', z: 0.5 });
  for (let f = 0; f < N; f++) D.addFxFrame(x, f, scene({ fx: fxOn(f) }).final);
  return D.finish();
}

test('이동을 맞춘 뒤 테두리만 변하면 경고한다. 안쪽 변화, 단순 이동, 작은 그림과 해제는 제외한다', () => {
  const run = (change, warnEdgeOnly, size = 8) => {
    const d = createDecomposer({ W, H, N, layers: LAYERS });
    d.setBase(scene());
    const h = d.addMover({ id: 'tile', warnEdgeOnly });
    for (let f = 0; f < N; f++) {
      const frame = scene();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const edge = !x || !y || x === size - 1 || y === size - 1;
        const color = change(f, edge);
        if (color !== null) put(frame, x + f * 4, y + f, color ? C : M, 200, 255);
      }
      d.addMoverFrame(h, f, frame);
    }
    return d.finish();
  };
  const blink = (f, edge) => f % 2 && edge;
  const on = run(blink), off = run(blink, false);
  assert.match(on.warnings.join(' '), /tile.*border.*warnEdgeOnly/);
  assert.deepEqual(on.elements, off.elements);
  assert.deepEqual(off.warnings, []);
  assert.match(run((f, edge) => blink(f, edge) ? null : false).warnings.join(' '), /border/);
  assert.deepEqual(run(() => false).warnings, []);
  assert.deepEqual(run((f, edge) => f === 3 || blink(f, edge)).warnings, []);
  assert.deepEqual(run(blink, true, 4).warnings, []);
});

test('decomposition: static layers split around a mover, mover, influence, fx; recomposition is exact', () => {
  const { elements, warnings, notes } = decompose();
  assert.deepEqual(warnings, []);
  assert.equal(notes.ambiguousPx, 0);
  assert.deepEqual(elements.map((e) => `${e.id}:${e.kind}`), ['back:static', 'cart_light:influence', 'mid_back:static', 'cart:mover', 'mid_front:static', 'front:static', 'spark:fx']);
  const byId = Object.fromEntries(elements.map((e) => [e.id, e]));
  assert.deepEqual(byId.back.depth, [10, 10]);
  assert.equal(byId.back.filled > 0, true, 'back px hidden by mid / front come from the masked render');
  assert.deepEqual(byId.cart.parallax, [1, 1], 'a Batch item (layer id 255) scrolls with the world');
  assert.deepEqual(byId.spark.parallax, [1, 1], 'an fx scrolls with the static layer it sits on (front)');
  assert.deepEqual(byId.cart_light.parallax, [0.5, 0.5]);
  assert.equal(byId.cart_light.follows, 'cart');
  for (let f = 0; f < N; f++) {
    const rc = recompose(elements, f, W, H), want = full(f).final;
    const c = compareFrames(rc, want);
    assert.equal(c.pctDiffer, 0, `frame ${f} recomposes exactly`);
  }
});

test('fx that follows a light (D-30): added light in linear, the light parallax, recomposed within one byte', () => {
  // a soft warm haze added in linear light over the back (A) and the mid (C) layers: x 2..13, rows 2..9
  const haze = (o) => { for (let y = 2; y < 10; y++) for (let x = 2; x < 14; x++) { const i = (y * W + x) * 4; for (let c = 0; c < 3; c++) o.final[i + c] = addLinear(o.final[i + c], [60, 40, 20][c]); } return o; };
  const D = createDecomposer({ W, H, N, layers: LAYERS });
  D.setBase(scene());
  const x = D.addFx({ id: 'haze', mode: 'add-linear' });
  for (let f = 0; f < N; f++) D.addFxFrame(x, f, haze(scene()).final);
  const dec = D.finish();
  const e = dec.elements.find((q) => q.id === 'haze');
  assert.equal(e.blend, 'add-linear');
  assert.deepEqual(e.parallax, [0.75, 0.75], 'without follows: the nearest layer behind it (mid)');
  for (let f = 0; f < N; f++) {
    const c = compareFrames(recompose(dec.elements, f, W, H), haze(scene()).final);
    assert.ok(c.max <= 1, `frame ${f}: within one byte (max ${c.max})`);
  }
  // the same added light over another background: what a Linear project's additive blend shows there
  assert.equal(addLinear(0, addedLinear(addLinear(0, 60), 0)), addLinear(0, 60));
  assert.equal(addedLinear(10, 200), 0, 'darker: nothing added');
  assert.equal(srgb8(0.5), 188);
  // follows: the fx takes the light's band; a missing light is an error; an over fx that follows warns
  const model = { fx: [{ id: 'haze', follows: 'lamp', mode: 'add-linear' }] };
  followLights(model, { ...dec, lights: [{ id: 'lamp', parallax: [1, 1] }] });
  assert.deepEqual(e.parallax, [1, 1]);
  assert.equal(e.light, 'lamp');
  assert.throws(() => followLights(model, { ...dec, lights: [{ id: 'door', parallax: [1, 1] }] }), (err) => err.code === EXIT.USAGE && /no light with that id/.test(err.message));
  const over = { elements: [{ id: 'haze', kind: 'fx', blend: 'over', parallax: [0.5, 0.5] }], lights: [{ id: 'lamp', parallax: [1, 1] }], warnings: [] };
  followLights(model, over);
  assert.match(over.warnings[0], /carries the px behind it/);
});

test('cells: deduplicated, fixed rectangle or trimmed with per-frame positions, hidden frames', () => {
  const sp = (pts) => ({ idx: Uint32Array.from(pts.map(([x, y]) => y * 100 + x)), rgba: new Uint8Array(pts.length * 4).fill(255) });
  const fixed = cellsOf([sp([[1, 1], [2, 1]]), sp([[1, 1], [2, 1]]), null, sp([[2, 2]])], 100);
  assert.equal(fixed.trimmed, false);
  assert.equal(fixed.cells.length, 2);
  assert.deepEqual(fixed.frames.map((f) => f.cell), [0, 0, -1, 1]);
  assert.deepEqual(fixed.size, [2, 2]);
  const far = cellsOf([sp([[0, 0]]), sp([[50, 40]]), sp([[99, 80]])], 100);
  assert.equal(far.trimmed, true);
  assert.equal(far.cells.length, 1, 'the same 1 px shape everywhere is one cell');
  assert.deepEqual(far.frames.map((f) => f.at), [[0, 0], [50, 40], [99, 80]]);
  assert.equal(cellsOf([null, null], 100), null);
  assert.deepEqual(runsOf([{ cell: 0, at: [1, 1] }, { cell: 0, at: [1, 1] }, { cell: -1, at: [0, 0] }, { cell: 0, at: [2, 1] }]),
    [{ cell: 0, dur: 2, at: [1, 1] }, { cell: -1, dur: 1, at: [0, 0] }, { cell: 0, dur: 1, at: [2, 1] }]);
  const p = packCells([{ width: 3, height: 2, data: new Uint8Array(24).fill(9) }, { width: 3, height: 2, data: new Uint8Array(24).fill(7) }, { width: 3, height: 2, data: new Uint8Array(24).fill(5) }], 1, 9);
  assert.deepEqual(p.rects, [[1, 1, 3, 2], [5, 1, 3, 2], [1, 4, 3, 2]], 'rows wrap at the texture limit');
  assert.deepEqual([p.width, p.height], [9, 7]);
});

const fakePNG = (im) => Buffer.from(`png:${im.width}x${im.height}:${Buffer.from(im.data).toString('base64')}`);
const MODEL = { id: 'yard', size: [W, H], ppu: 16, padding: 1, maxTextureSize: 4096, loop: { seconds: 2, fps: 2 }, N, sourceHash: 'sha256:' + '0'.repeat(64), movers: [], fx: [], gates: { maxRecomposeError: 2, maxMemoryMB: 64 } };
const pack = (elements) => makeSceneManifest(MODEL, elements, { encodePNG: fakePNG, palette: [0x0a141e], engine: { version: '0.2.0+pxa.5', hash: 'sha256:' + '1'.repeat(64) }, gpu: 'vulkan' });

test('scene manifest: contract, sprite ids, draw order, integrity', () => {
  const { elements } = decompose();
  const p = pack(elements), m = p.manifest;
  assert.equal(m.format, 'pxa-scene');
  assert.equal(m.asset.type, 'scene');
  assert.deepEqual(m.loop, { seconds: 2, fps: 2, frames: N });
  assert.deepEqual(m.layers.map((L) => L.order), m.layers.map((_, i) => i));
  assert.deepEqual(p.files.map((f) => f.file), m.layers.map((L) => `yard__${L.id}.png`));
  const cart = m.layers.find((L) => L.id === 'cart');
  assert.equal(cart.cells[0], 'yard__cart__0');
  assert.equal(cart.frames.reduce((s, fr) => s + fr.dur, 0), N);
  for (const t of m.textures) for (const s of t.sprites) assert.equal(s.id, spriteId('yard', s.name));
  assert.deepEqual(sceneManifestProblems(m), []);
  assert.equal(verifySceneIntegrity(m), true);
  assert.equal(verifySceneIntegrity(JSON.parse(p.text)), true, 'the canonical text round-trips');
  assert.equal(verifySceneIntegrity({ ...m, ppu: 32 }), false);
  assert.equal(p.text, canonicalJSON(m));
  assert.doesNotMatch(p.text, /[A-Za-z]:[\\/]|\/(home|Users)\//, 'no absolute paths');
  // broken manifests are reported
  const bad = structuredClone(m);
  bad.layers[3].frames[0].dur += 1;
  bad.layers.push({ ...bad.layers[0] });
  bad.textures[0].sprites[0].id = '0'.repeat(32);
  const P = sceneManifestProblems(bad);
  assert.ok(P.some((x) => /add up to/.test(x)) && P.some((x) => /twice/.test(x)) && P.some((x) => /md5/.test(x)), P.join('\n'));
});

test('scene gates: each fails on its own measurement', () => {
  const { elements } = decompose();
  const packed = pack(elements);
  const ok = { pctDiffer: 0, pctOver8: 0, mean: 0, max: 0 };
  const cap = (over = {}) => ({ info: { palette: null }, meas: { deterministic: ok, staticStable: ok, seam: ok, recompose: { pctDifferMean: 0.5, pctDifferMax: 0.8, pctOver8Mean: 0, maxAbs: 3, worstFrame: 1 }, ...over } });
  const ids = (g) => g.filter((x) => !x.ok).map((x) => x.id);
  assert.deepEqual(ids(sceneGates(MODEL, cap(), packed)), []);
  assert.deepEqual(ids(sceneGates(MODEL, cap({ seam: { ...ok, pctDiffer: 0.1 } }), packed)), ['seam']);
  assert.deepEqual(ids(sceneGates(MODEL, cap({ staticStable: { ...ok, pctDiffer: 0.7 } }), packed)), ['static-stable']);
  assert.deepEqual(ids(sceneGates(MODEL, cap({ deterministic: { ...ok, pctDiffer: 1 } }), packed)), ['deterministic']);
  assert.deepEqual(ids(sceneGates(MODEL, cap({ recompose: { pctDifferMean: 2.5, pctDifferMax: 3, pctOver8Mean: 1, maxAbs: 99, worstFrame: 2 } }), packed)), ['recompose']);
  assert.deepEqual(ids(sceneGates({ ...MODEL, gates: { ...MODEL.gates, maxMemoryMB: 0.0001 } }, cap(), packed)), ['memory']);
  assert.deepEqual(ids(sceneGates({ ...MODEL, maxTextureSize: 4 }, cap(), packed)), ['texture-size']);
  assert.deepEqual(ids(sceneGates(MODEL, { ...cap(), info: { palette: [0x0a141e] } }, packed)), ['palette'], 'colours outside the page palette');
  const r = sceneGates(MODEL, cap(), packed).find((g) => g.id === 'recompose');
  assert.equal(r.pctDiffer, 0.5);
  assert.equal(r.limit, 2);
});

test('scene outputs: new, unchanged, hand-edited PNG, foreign files, edited manifest', () => {
  const dir = tmpDir('scene-write');
  const { elements } = decompose();
  const p = pack(elements), man = path.join(dir, 'yard.pxa.json');
  assert.equal(planSceneWrite(dir, man, p.files, p.manifest, {}).note, 'new');
  for (const f of p.files) fs.writeFileSync(path.join(dir, f.file), f.bytes);
  fs.writeFileSync(man, p.text);
  assert.equal(planSceneWrite(dir, man, p.files, p.manifest, {}).action, 'unchanged');
  // a PNG edited by hand
  const f0 = path.join(dir, p.files[0].file);
  fs.writeFileSync(f0, 'edited');
  assert.throws(() => planSceneWrite(dir, man, p.files, p.manifest, {}), (e) => e.code === EXIT.CONFLICT && /edited by hand/.test(e.message));
  assert.equal(planSceneWrite(dir, man, p.files, p.manifest, { force: true }).note, 'forced');
  fs.writeFileSync(f0, p.files[0].bytes);
  // a manifest edited by hand
  fs.writeFileSync(man, p.text.replace('"ppu": 16', '"ppu": 17'));
  assert.throws(() => planSceneWrite(dir, man, p.files, p.manifest, {}), (e) => e.code === EXIT.CONFLICT && /integrity/.test(e.message));
  // no manifest, but PNGs of that name: not ours
  fs.rmSync(man);
  assert.throws(() => planSceneWrite(dir, man, p.files, p.manifest, {}), (e) => e.code === EXIT.CONFLICT && /not written by pxa/.test(e.message));
  assert.equal(planSceneWrite(dir, man, p.files, p.manifest, { adopt: true }).note, 'adopted');
  // a sheet manifest of the same name is not a scene
  fs.writeFileSync(man, JSON.stringify({ format: 'pxa-sheet' }));
  assert.throws(() => planSceneWrite(dir, man, p.files, p.manifest, {}), (e) => e.code === EXIT.CONFLICT);
  // an element that disappeared: reported as stale, left in place
  fs.writeFileSync(man, p.text);
  const fewer = pack(elements.filter((e) => e.id !== 'spark'));
  const plan = planSceneWrite(dir, man, fewer.files, fewer.manifest, {});
  assert.deepEqual(plan.stale, ['yard__spark.png']);
});

function sceneWs(asset, files = { 'main.js': '// scene page\n' }) {
  const d = tmpDir('scene-spec'), a = path.join(d, 'assets', asset.id ?? 'yard');
  fs.mkdirSync(a, { recursive: true });
  writeJSON(path.join(a, 'asset.json'), asset);
  for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(a, f), t);
  return { dir: d, defaults: { ppu: 32, padding: 1, maxTextureSize: 4096 } };
}
const SPEC = { schema: 1, id: 'yard', type: 'scene', size: [64, 32], loop: { seconds: 2, fps: 10 }, movers: [{ id: 'cart', steps: 4 }], fx: [{ id: 'spark' }] };

test('선택한 층의 가림 복원, 축, 발광 제외, 스크롤과 이동 셀의 노멀', () => {
  for (const normal of [true, [], ['back', 'back'], ['Bad']])
    assert.throws(() => loadScene(sceneWs({ ...SPEC, normal }), 'yard'), e => e.code === EXIT.USAGE);
  const off = loadScene(sceneWs(SPEC), 'yard'), on = loadScene(sceneWs({ ...SPEC, normal: ['back'] }), 'yard');
  assert.notEqual(off.sourceHash, on.sourceHash);
  assert.equal(off.lightHash, on.lightHash);
  const D = createDecomposer({ W, H, N, layers: LAYERS, normal: new Set(['back', 'cart']) });
  D.setBase(scene());
  const mask = img(), normal = new Uint8Array(W * H * 4).fill(128), em = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(mask, x, y, A, 10, 1);
  normal.set([204, 52], 9 * 4);
  em[10] = 1;
  D.addMask('back', { ...mask, normal, em });
  const h = D.addMover({ id: 'cart', influence: false });
  for (let f = 0; f < N; f++) D.addMoverFrame(h, f, { ...scene({ mover: 0 }), normal: new Uint8Array(normal.length).fill(f % 2 ? 72 : 184), em });
  const { elements } = cropForScroll(D.finish().elements, W, 12, 4);
  const back = elements.find(e => e.id === 'back'), cart = elements.find(e => e.id === 'cart');
  assert.equal(cart.cells.length, 2);
  assert.deepEqual(cart.frames.map(f => f.cell), [0, 1, 0, 1]);
  const p = pack(elements);
  assert.deepEqual(sceneManifestProblems(p.manifest), []);
  const maps = p.files.filter(f => f.file.endsWith('__normal.png'));
  assert.equal(maps.length, 2);
  const px = x => Array.from(maps[0].data.slice((x - back.at[0]) * 4, (x - back.at[0] + 1) * 4));
  assert.deepEqual(px(8), [128, 128, 255, 255]);
  assert.ok(px(9)[0] > 128 && px(9)[1] > 128);
  assert.deepEqual(px(10), [128, 128, 255, 0]);
  assert.deepEqual([...maps[1].data.slice(0, 4)], [128, 128, 255, 0]);
  const dir = tmpDir('scene-normal'), man = path.join(dir, 'yard.pxa.json');
  fs.writeFileSync(man, p.text);
  const plan = () => planSceneWrite(dir, man, p.files, p.manifest, {});
  for (const file of p.files.filter(f => !maps.includes(f))) fs.writeFileSync(path.join(dir, file.file), file.bytes);
  assert.equal(plan().action, 'write');
  for (const file of maps) fs.writeFileSync(path.join(dir, file.file), file.bytes);
  assert.equal(plan().action, 'unchanged');
  const plain = pack(elements.map(e => ({ ...e, cells: e.cells.map(({ normal, ...c }) => c) })));
  assert.deepEqual(planSceneWrite(dir, man, plain.files, plain.manifest, {}).stale, maps.map(m => m.file));
  fs.writeFileSync(man, plain.text);
  assert.throws(plan, e => e.code === EXIT.CONFLICT && /previous manifest/.test(e.message));
  fs.writeFileSync(man, p.text);
  fs.writeFileSync(path.join(dir, maps[0].file), 'edited');
  assert.throws(plan, e => e.code === EXIT.CONFLICT);
  p.manifest.textures[0].normal.file = p.manifest.textures[1].file;
  assert.ok(sceneManifestProblems(p.manifest).length);
  assert.equal(verifySceneIntegrity(p.manifest), false);
});

test('scene spec: schema, ids, steps, module, banned calls; source hash ignores notes', () => {
  const ws = sceneWs(SPEC);
  const m = loadScene(ws, 'yard');
  assert.equal(m.N, 20);
  assert.equal(isSceneAsset(ws.dir, 'yard'), true);
  assert.equal(isSceneAsset(ws.dir, 'nope'), false);
  const h = m.sourceHash;
  writeJSON(path.join(ws.dir, 'assets/yard/asset.json'), { ...SPEC, notes: 'a note' });
  assert.equal(loadScene(ws, 'yard').sourceHash, h, 'notes are not part of the source hash');
  // the layout editor's data (D-32) changes no output: not in the source or light hash
  const lh = loadScene(ws, 'yard').lightHash;
  writeJSON(path.join(ws.dir, 'assets/yard/asset.json'), { ...SPEC, layout: { editable: ['post'], groups: [['post', 'light.lamps.0']] } });
  assert.equal(loadScene(ws, 'yard').sourceHash, h, 'layout is not part of the source hash');
  assert.equal(loadScene(ws, 'yard').lightHash, lh);
  assert.throws(() => loadScene(sceneWs({ ...SPEC, layout: { groups: [['post']] } }), 'yard'), (e) => e.code === EXIT.USAGE, 'a group has two ids at least');
  fs.writeFileSync(path.join(ws.dir, 'assets/yard/main.js'), '// scene page, edited\n');
  assert.notEqual(loadScene(ws, 'yard').sourceHash, h, 'the page is part of the source hash');
  const bad = (spec, files, re) => assert.throws(() => loadScene(sceneWs(spec, files), spec.id ?? 'yard'), (e) => e.code === EXIT.USAGE && re.test([e.message, ...(e.details ?? [])].join('\n')), String(re));
  bad({ ...SPEC, movers: [{ id: 'cart', steps: 3 }] }, undefined, /does not divide/);
  bad({ ...SPEC, movers: [{ id: 'cart', warnEdgeOnly: 'false' }] }, undefined, /schema/);
  assert.equal(loadScene(sceneWs({ ...SPEC, movers: [{ id: 'cart', warnEdgeOnly: false }] }), 'yard').movers[0].warnEdgeOnly, false);
  bad({ ...SPEC, fx: [{ id: 'cart' }] }, undefined, /used twice/);
  bad({ ...SPEC, movers: [{ id: 'Cart' }] }, undefined, /schema/);
  bad({ ...SPEC, loop: { seconds: 1.05, fps: 10 } }, undefined, /whole number/);
  bad(SPEC, { 'other.js': '' }, /main\.js not found/);
  bad(SPEC, { 'main.js': 'const r = Math.random();\n' }, /not allowed in a scene page/);
  bad({ ...SPEC, size: [8, 8] }, undefined, /schema/);
  // an fx that follows a light needs the scene lights; it is added light in linear unless its mode says otherwise
  bad({ ...SPEC, fx: [{ id: 'mist', follows: 'lamp' }] }, undefined, /turn on "lights"/);
  const lit = loadScene(sceneWs({ ...SPEC, lights: true, fx: [{ id: 'mist', follows: 'lamp' }, { id: 'rain' }] }), 'yard');
  assert.deepEqual(lit.fx.map((x) => x.mode), ['add-linear', undefined]);
});

test('scene server: index page, scene files, pinned engine, nothing outside', async () => {
  const d = tmpDir('scene-serve'), sc = path.join(d, 'scene'), en = path.join(d, 'engine');
  fs.mkdirSync(sc); fs.mkdirSync(en);
  fs.writeFileSync(path.join(sc, 'main.js'), 'export {}');
  fs.writeFileSync(path.join(sc, '.secret'), 'x');
  fs.writeFileSync(path.join(en, 'pixelcore.js'), 'export const E = 1;');
  fs.writeFileSync(path.join(d, 'outside.txt'), 'no');
  const s = await serveScene(sc, en);
  try {
    const get = async (u) => { const r = await fetch(`http://127.0.0.1:${s.port}${u}`); return [r.status, await r.text(), r.headers.get('content-type')]; };
    assert.deepEqual(await get('/'), [200, INDEX_HTML, 'text/html']);
    assert.deepEqual((await get('/main.js')).slice(0, 2), [200, 'export {}']);
    assert.equal((await get('/main.js'))[2], 'text/javascript');
    assert.deepEqual((await get('/engine/pixelcore.js')).slice(0, 2), [200, 'export const E = 1;']);
    assert.equal((await get('/.secret'))[0], 404);
    assert.equal((await get('/%2e%2e/outside.txt'))[0], 404);
    assert.equal((await get('/engine/%2e%2e/%2e%2e/outside.txt'))[0], 404);
    assert.equal((await get('/main.js%5C..%5C..%5Coutside.txt'))[0], 404);   // a decoded backslash is a separator on Windows
    assert.equal((await get('/engine/x%5C..%5C..%5Coutside.txt'))[0], 404);
    assert.equal((await get('/C:%5Coutside.txt'))[0], 404);
    assert.equal((await get('/missing.js'))[0], 404);
  } finally { await s.close(); }
  // the spec's `module` is the page's script
  const m = await serveScene(sc, en, 'scene.js');
  try {
    const page = await (await fetch(`http://127.0.0.1:${m.port}/`)).text();
    assert.match(page, /<script type="module" src="scene\.js"><\/script>/);
    assert.equal(page, indexHtml('scene.js'));
  } finally { await m.close(); }
});

test('scrolling scenes: per-layer windows, crop, coverage over the declared travel, the camera view', () => {
  const VW = 20, H = 4, x = 10, P = [0.5, 1, 1.5], bw = VW + scrollMargin(1.5, x);
  assert.equal(scrollMargin(1, 10), 12);
  assert.equal(scrollMargin(0.05, 10), 4);
  assert.equal(bw, 38);
  assert.deepEqual(scrollWindow(1, bw, VW, x), [3, 35]);
  assert.deepEqual(scrollWindow(1.5, bw, VW, x), [0, 38]);
  // three full-width layers (one colour each), cropped: each keeps the view + p·x + the snap margin, centred
  const full = (id, p, v) => ({ id, kind: 'static', layer: id, li: 0, parallax: [p, p], depth: 0, at: [0, 0], cells: [{ width: bw, height: H, data: new Uint8Array(bw * H * 4).map((_, i) => (i % 4 === 3 ? 255 : v)) }] });
  const els = P.map((p, i) => full(`L${i}`, p, 10 * (i + 1)));
  const c = cropForScroll(els, bw, VW, x);
  assert.deepEqual(c.dropped, []);
  assert.deepEqual(c.elements.map((e) => [e.at[0], e.cells[0].width]), [[5, 28], [3, 32], [0, 38]]);
  const full3 = scrollCover(c.elements, bw, H, VW, x);
  assert.equal(full3.worst, 0, 'the cropped layers still cover the view at every tested offset');
  assert.deepEqual(full3.edges, []);
  // a middle layer that runs out (a ridge cut short) is caught even with a full sky behind it
  const cut = { ...c.elements[1], cells: [{ ...c.elements[1].cells[0], data: c.elements[1].cells[0].data.map((v, i) => (((i >> 2) % 32) >= 27 ? 0 : v)) }] };
  const sc = scrollCover([c.elements[0], cut, c.elements[2]].map((e, k) => (k === 2 ? { ...e, cells: [{ ...e.cells[0], data: new Uint8Array(e.cells[0].data.length) }] } : e)), bw, H, VW, x);
  assert.equal(sc.worst, 0, 'the sky covers the hole');
  assert.deepEqual(sc.edges.map((e) => e.id), ['L1']);
  // a silhouette that dips under the edge as the camera moves is not an end
  const dip = { ...c.elements[1], cells: [{ ...c.elements[1].cells[0], data: c.elements[1].cells[0].data.map((v, i) => ((i >> 2) >= 32 * 2 && (i >> 2) % 32 >= 26 && (i >> 2) % 32 <= 29 ? 0 : v)) }] };
  assert.deepEqual(scrollCover([c.elements[0], dip], bw, H, VW, x).edges, []);
  assert.ok(sc.edges[0].at > 0);
  // odd travel: symmetric ends; Unity rounding (half to even)
  assert.deepEqual(scrollSteps(5, 2), [-2, 0, 2]);
  assert.deepEqual([roundEven(0.5), roundEven(1.5), roundEven(2.5), roundEven(-0.5), roundEven(-1.5), roundEven(1.2)], [0, 2, 2, 0, -2, 1]);
  // the slowest layer alone (the sky): covered within the travel, a hole past it
  const sky = [c.elements[0]];
  assert.equal(scrollCover(sky, bw, H, VW, x).worst, 0);
  assert.ok(scrollCover(sky, bw, H, VW, 3 * x).worst > 0, 'a camera moving further than declared shows the edge');
  // a layer painted only over the view width leaves a hole once the camera moves
  const narrow = { ...els[1], at: [9, 0], cells: [{ width: VW, height: H, data: new Uint8Array(VW * H * 4).fill(255) }] };
  const nc = scrollCover([narrow], bw, H, VW, x);
  assert.ok(nc.worst > 0 && Math.abs(nc.at) === x / 2);
  // an element wholly outside its window is dropped
  const far = { ...els[0], id: 'far', at: [0, 0], cells: [{ width: 2, height: 1, data: new Uint8Array(8).fill(255) }] };
  assert.deepEqual(cropForScroll([far], bw, VW, x).dropped, ['far']);
  // scroll.layers "full": the uncropped layers reach both sides; the cropped ones, the narrow one and a gap-only layer
  assert.deepEqual(pageEnds(els, bw), []);
  assert.deepEqual(pageEnds(c.elements, bw).map((e) => [e.id, e.from, e.to]), [['L0', 5, 32], ['L1', 3, 34]]);
  assert.deepEqual(pageEnds([narrow], bw).map((e) => [e.from, e.to]), [[9, 28]]);
  const gap = { ...els[1], cells: [{ ...els[1].cells[0], data: els[1].cells[0].data.map((v, i) => ((i >> 2) % bw >= 10 && (i >> 2) % bw < 20 ? 0 : v)) }] };
  assert.deepEqual(pageEnds([gap], bw), [], 'a gap inside a layer is not an end');
  // the view at d = 0 is the bake's centre; at d the parallax-0.5 layer has moved half as far as the play layer
  const ramp = (p) => ({ id: `r${p}`, kind: 'static', layer: 'r', li: 0, parallax: [p, p], depth: 0, at: [0, 0], cells: [{ width: bw, height: 1, data: Uint8Array.from({ length: bw * 4 }, (_, i) => (i % 4 === 3 ? 255 : i >> 2)) }] });
  const v0 = recomposeView([ramp(1)], 0, bw, 1, VW, 0), v4 = recomposeView([ramp(1)], 0, bw, 1, VW, 4), h4 = recomposeView([ramp(0.5)], 0, bw, 1, VW, 4);
  assert.equal(v0[0], 9);
  assert.equal(v4[0], 13);
  assert.equal(h4[0], 11);
});
