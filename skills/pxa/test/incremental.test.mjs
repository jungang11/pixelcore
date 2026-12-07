// M4 incremental builds (05 §8.1) and `pxa engine status | update` (05 §7). CPU only: the GPU assets' keys are checked
// through inputKey (scene-gpu.test.mjs builds them).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build, inputKey } from '../scripts/lib/build.mjs';
import { loadWorkspace, listAssets } from '../scripts/lib/spec.mjs';
import { engineHash, loadEngine } from '../scripts/lib/engine.mjs';
import { compareOutputs } from '../scripts/lib/engine-cmd.mjs';
import { EXIT } from '../scripts/lib/util.mjs';
import { cli, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

const out = (d, id, ext) => path.join(d, 'build/out', id, `${id}.${ext}`);
const statuses = (r) => Object.fromEntries(r.results.map((x) => [x.id, x.status]));
const IDS = ['hero', 'wolf', 'farmer'];

test('incremental: unchanged assets are up to date (no render, report kept); --rebuild and --force render', async () => {
  const d = exampleWorkspace();
  assert.equal((await build(d, IDS, {})).exit, EXIT.OK);
  const report = fs.readFileSync(path.join(d, 'build/hero.report.json'));
  const r = await build(d, IDS, {});
  assert.equal(r.exit, EXIT.OK);
  assert.deepEqual(statuses(r), { hero: 'up to date', wolf: 'up to date', farmer: 'up to date' });
  assert.ok(r.results.every((x) => x.ok && x.outputs.length === 2 && x.size?.length === 2));
  assert.ok(report.equals(fs.readFileSync(path.join(d, 'build/hero.report.json'))), 'the report of the real build stays');
  assert.deepEqual(statuses(await build(d, ['hero'], { rebuild: true })), { hero: 'unchanged' });
  assert.deepEqual(statuses(await build(d, ['hero'], { force: true })), { hero: 'forced' });
  // check and --no-write always render
  assert.notEqual((await build(d, ['hero'], { write: false })).results[0].status, 'up to date');
  // CLI: one line per skipped asset and a count
  const c = cli(['build', ...IDS, '-C', d]);
  assert.equal(c.code, 0);
  assert.match(c.out, /ok {3}hero {2}up to date/);
  assert.match(c.out, /build: 3\/3 ok \(3 up to date\)/);
});

test('incremental: spec, style, module, engine and output changes invalidate; hand edits still stop at exit 4', async () => {
  const d = exampleWorkspace();
  assert.equal((await build(d, IDS, {})).exit, EXIT.OK);
  // spec: only that asset (notes are not an input)
  const hf = path.join(d, 'assets/hero/asset.json'), h = readJSON(hf);
  writeJSON(hf, { ...h, notes: 'a note' });
  assert.equal(statuses(await build(d, ['hero'], {})).hero, 'up to date');
  h.animations[0].fps += 1;
  writeJSON(hf, h);
  assert.deepEqual(statuses(await build(d, IDS, {})), { hero: 'updated', wolf: 'up to date', farmer: 'up to date' });
  // style: every asset of that style
  const ws = loadWorkspace(d);
  const styleOf = (id) => readJSON(path.join(d, 'assets', id, 'asset.json')).style ?? ws.defaults.style;
  const sf = path.join(d, 'styles', `${styleOf('wolf')}.json`), st = readJSON(sf);
  st.paletteBudget = (st.paletteBudget ?? 64) + 1;
  writeJSON(sf, st);
  const r = statuses(await build(d, IDS, {}));
  for (const id of IDS) assert.equal(r[id] === 'up to date', styleOf(id) !== styleOf('wolf'), `${id}: ${r[id]}`);
  // engine: the pinned copy is an input of every asset (same px; the manifests record the new engine hash)
  fs.appendFileSync(path.join(d, '.pxa/engine/README.md'), '\nedited\n');
  assert.deepEqual(Object.values(statuses(await build(d, IDS, {}))), ['updated', 'updated', 'updated']);
  // outputs: a deleted output renders again; a hand-edited one is not skipped and conflicts
  fs.rmSync(out(d, 'wolf', 'png'));
  assert.equal(statuses(await build(d, ['wolf'], {})).wolf, 'updated');
  fs.appendFileSync(out(d, 'farmer', 'png'), Buffer.from([0]));
  const c = await build(d, ['farmer'], {});
  assert.equal(c.exit, EXIT.CONFLICT);
  assert.equal(c.results[0].status, 'conflict');
});

test('incremental: a failed build since the record renders again; a skip still warns about an edited engine', async () => {
  const d = exampleWorkspace();
  assert.equal((await build(d, ['hero'], {})).exit, EXIT.OK);
  // a failing change, then the spec restored: the failed report must not stay as the description of the outputs
  const hf = path.join(d, 'assets/hero/asset.json'), text = fs.readFileSync(hf, 'utf8'), h = JSON.parse(text);
  h.animations[0].motion = { kind: 'no-such-motion' };
  writeJSON(hf, h);
  assert.notEqual((await build(d, ['hero'], {})).exit, EXIT.OK);
  assert.equal(readJSON(path.join(d, 'build/hero.report.json')).ok, false);
  fs.writeFileSync(hf, text);
  const r = await build(d, ['hero'], {});
  assert.equal(r.results[0].status, 'unchanged', 'rendered, outputs byte-identical');
  assert.equal(readJSON(path.join(d, 'build/hero.report.json')).ok, true);
  assert.equal((await build(d, ['hero'], {})).results[0].status, 'up to date');
  // the pinned engine edited and the project file aligned by hand to the old hash: skipped assets still warn
  const pf = path.join(d, 'pxa.project.json'), p = readJSON(pf);
  writeJSON(pf, { ...p, engine: { ...p.engine, hash: 'sha256:' + '0'.repeat(64) } });
  const w = await build(d, ['hero'], {});
  assert.equal(w.results[0].status, 'up to date');
  assert.match(w.results[0].warnings.join('\n'), /differs from engine\.hash/);
});

test('incremental: a custom module file is an input', async () => {
  const d = exampleWorkspace('sd-hero', (w) => {
    const f = path.join(w, 'assets/hero/asset.json'), a = readJSON(f);
    a.module = 'asset.js';
    a.animations = [{ name: 'wave', frames: 2, fps: 8, views: ['side'], motion: { kind: 'custom' } }];
    writeJSON(f, a);
    fs.writeFileSync(path.join(w, 'assets/hero/asset.js'), "import { OFF } from './h.mjs';\nexport function pose(R) { const p = R.pose; p.legs = 'stand'; p.yaw = NaN; p.turn = 1; p.hands[0] = (0.3 + OFF) * R.H; p.hands[1] = 0.6 * R.H; }\n");
    fs.writeFileSync(path.join(w, 'assets/hero/h.mjs'), 'export const OFF = 0;\n');
  });
  assert.equal((await build(d, ['hero'], {})).exit, EXIT.OK);
  assert.equal(statuses(await build(d, ['hero'], {})).hero, 'up to date');
  fs.writeFileSync(path.join(d, 'assets/hero/h.mjs'), 'export const OFF = 0.1;\n');
  assert.equal(statuses(await build(d, ['hero'], {})).hero, 'updated');
});

test('incremental keys of scenes and props: the page, the style and the scene of a prop in its light', () => {
  const d = exampleWorkspace('scenes');
  const ws = loadWorkspace(d), all = listAssets(ws), eh = engineHash(path.join(d, '.pxa/engine'));
  const keys = () => Object.fromEntries(all.map((id) => [id, inputKey(ws, id, all, eh)]));
  const k0 = keys();
  assert.ok(Object.values(k0).every((k) => typeof k === 'string'), JSON.stringify(k0));
  assert.notDeepEqual(inputKey(ws, 'lamp', all, 'sha256:other'), k0.lamp, 'engine hash');
  fs.appendFileSync(path.join(d, 'assets/harbour/main.js'), '\n// edited\n');
  const k1 = keys();
  const moved = all.filter((id) => k1[id] !== k0[id]).sort();
  const inHarbourLight = all.filter((id) => readJSON(path.join(d, 'assets', id, 'asset.json')).light?.from === 'harbour');
  assert.deepEqual(moved, ['harbour', ...inHarbourLight].sort());
  fs.appendFileSync(path.join(d, 'assets/lamp/prop.js'), '\n// edited\n');
  assert.notEqual(keys().lamp, k1.lamp);
  // a broken spec has no key: the build reports the error instead of skipping
  fs.writeFileSync(path.join(d, 'assets/lamp/asset.json'), '{');
  assert.equal(inputKey(ws, 'lamp', all, eh), null);
});

test('pxa engine status: current engine, edited pinned copy, outputs with another engine', async () => {
  const d = exampleWorkspace();
  await build(d, ['hero'], {});
  let s = cli(['engine', 'status', '-C', d, '--json']).json();
  assert.equal(s.current, true);
  assert.equal(s.pinned.edited, false);
  assert.deepEqual(s.outputs.otherEngine, []);
  assert.equal(s.outputs.built, 1);
  fs.appendFileSync(path.join(d, '.pxa/engine/README.md'), '\nedited\n');
  await build(d, ['wolf'], {});
  const plain = cli(['engine', 'status', '-C', d]);
  assert.equal(plain.code, 0);
  assert.match(plain.out, /EDITED/);
  assert.match(plain.out, /the pinned copy was edited \(the skill is the recorded engine\), 1 engine file\(s\) differ: README\.md/);
  s = cli(['engine', 'status', '-C', d, '--json']).json();
  assert.deepEqual(s.files.changed, ['README.md']);
  assert.deepEqual(s.outputs.otherEngine, ['hero'], 'hero was built with the engine before the edit');
  assert.doesNotMatch(JSON.stringify(s), /[A-Za-z]:[\\/]|\/(home|Users)\//);
});

test('pxa engine update: compares in a temp copy, changes nothing without --accept, re-pins with it', async () => {
  const d = exampleWorkspace();
  assert.equal(cli(['engine', 'update', '-C', d, '--json']).json().current, true);
  // the pinned copy drifts from the skill (an older pin): same pixels, so every built asset compares "same"
  fs.appendFileSync(path.join(d, '.pxa/engine/README.md'), '\nolder pin\n');
  await build(d, ['hero', 'wolf'], {});
  const before = fs.readFileSync(path.join(d, 'pxa.project.json'));
  const r = cli(['engine', 'update', 'hero', 'wolf', 'toad', '-C', d, '--json']);
  assert.equal(r.code, 0, r.out);
  const j = r.json();
  assert.equal(j.current, false);
  assert.deepEqual(j.assets.map((a) => [a.id, a.status]), [['hero', 'same'], ['wolf', 'same'], ['toad', 'not built']]);
  assert.equal(j.accepted, false);
  assert.ok(before.equals(fs.readFileSync(path.join(d, 'pxa.project.json'))), 'nothing changes without --accept');
  assert.match(fs.readFileSync(path.join(d, '.pxa/engine/README.md'), 'utf8'), /older pin/);
  const a = cli(['engine', 'update', 'hero', '-C', d]);
  assert.equal(a.code, 0);
  assert.match(a.out, /same hero/);
  const acc = cli(['engine', 'update', 'hero', '--accept', '-C', d, '--json']).json();
  assert.equal(acc.accepted, true);
  assert.doesNotMatch(fs.readFileSync(path.join(d, '.pxa/engine/README.md'), 'utf8'), /older pin/);
  assert.equal(cli(['engine', 'status', '-C', d, '--json']).json().current, true);
  // the engine is an input: the next build renders again
  assert.equal(statuses(await build(d, ['hero'], {})).hero, 'updated');
  assert.equal(cli(['engine', 'update', 'nope', '-C', d]).code, EXIT.USAGE);
  assert.equal(cli(['engine', 'frobnicate', '-C', d]).code, EXIT.USAGE);
});

test('engine compare: sprite by sprite (moved rects, changed px, new and removed sprites), scenes by texture', async () => {
  const d = exampleWorkspace();
  const { png } = await loadEngine(d);
  const img = (w, h, f) => { const data = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) data.set(f(i % w, Math.floor(i / w)), i * 4); return { width: w, height: h, data }; };
  const A = path.join(d, 'cmpA'), B = path.join(d, 'cmpB'), C = path.join(d, 'cmpC');
  for (const x of [A, B, C]) fs.mkdirSync(x);
  const red = [255, 0, 0, 255], blue = [0, 0, 255, 255], green = [0, 255, 0, 255];
  fs.writeFileSync(path.join(A, 'x.png'), png.encodePNG(img(8, 4, (x) => (x < 4 ? red : blue)), { alpha: true }));
  fs.writeFileSync(path.join(B, 'x.png'), png.encodePNG(img(12, 4, (x) => (x < 4 ? blue : x < 8 ? green : blue)), { alpha: true }));
  fs.writeFileSync(path.join(C, 'x.png'), png.encodePNG(img(12, 4, (x) => (x < 4 ? blue : x < 8 ? red : blue)), { alpha: true }));
  const sheet = (pixels, sprites) => ({ format: 'pxa-sheet', asset: { sourceHash: 'h' }, texture: { file: 'x.png', pixels }, sprites });
  const s = (name, x) => ({ name, rect: [x, 0, 4, 4], pivot: [2, 3] });
  const oldM = sheet('p1', [s('a', 0), s('b', 4), s('gone', 4)]), newM = sheet('p2', [s('b', 0), s('a', 4), s('new', 8)]);
  const c = compareOutputs('x', A, B, oldM, newM, png.decodePNG);
  assert.equal(c.status, 'differs');
  assert.deepEqual([c.differ, c.added, c.removed], [['a'], ['new'], ['gone']]);
  // the same px at another place in the sheet is the same sprite
  const same = compareOutputs('x', A, C, sheet('p1', [s('a', 0), s('b', 4)]), sheet('p2', [s('a', 4), s('b', 8)]), png.decodePNG);
  assert.deepEqual([same.status, same.differ], ['same', []]);
  assert.equal(compareOutputs('x', A, B, { ...oldM, asset: { sourceHash: 'old' } }, newM, png.decodePNG).status, 'stale');
  const scene = (t) => ({ format: 'pxa-scene', asset: { sourceHash: 'h' }, textures: t.map(([file, pixels]) => ({ file, pixels })) });
  const sc = compareOutputs('s', A, B, scene([['s__a.png', '1'], ['s__b.png', '2'], ['s__c.png', '3']]), scene([['s__a.png', '1'], ['s__b.png', '9']]), png.decodePNG);
  assert.deepEqual([sc.status, sc.differ, sc.removed], ['differs', ['s__b.png'], ['s__c.png']]);
});
