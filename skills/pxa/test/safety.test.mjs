// Custom-module determinism (imports scanned and hashed, fresh instances per render pass), no absolute paths in
// failure output, damaged pinned engine = environment error, outputs never leave Assets / the workspace.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build } from '../scripts/lib/build.mjs';
import { loadWorkspace, loadAsset, moduleGraph } from '../scripts/lib/spec.mjs';
import { EXIT, PxaError, scrub } from '../scripts/lib/util.mjs';
import { cli, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

/** the example with a custom-motion row on the hero driven by assets/hero/asset.js */
function customWs(files) {
  return exampleWorkspace('sd-hero', (d) => {
    const f = path.join(d, 'assets/hero/asset.json'), a = readJSON(f);
    a.module = 'asset.js';
    a.animations = [{ name: 'wave', frames: 2, fps: 8, views: ['side'], motion: { kind: 'custom' } }];
    writeJSON(f, a);
    for (const [name, text] of Object.entries(files)) { const f2 = path.join(d, 'assets/hero', name); fs.mkdirSync(path.dirname(f2), { recursive: true }); fs.writeFileSync(f2, text); }
  });
}
const POSE = "export function pose(R, anim, i, n) { const p = R.pose; p.legs = 'stand'; p.yaw = NaN; p.turn = 1; p.hands[0] = (0.3 + OFF * 0.2) * R.H; p.hands[1] = 0.6 * R.H; }\n";

const leaks = (text) => {
  const home = os.homedir();
  return /[A-Za-z]:[\\/]/.test(text) || text.includes(home) || text.includes(home.split(path.sep).join('/')) || /file:\/\//.test(text);
};

test('custom module: banned calls in an imported helper are found (also bracket forms)', () => {
  const cases = [
    'export const OFF = Math.random();', "export const OFF = Math['random']();", 'export const OFF = Date.now() % 2;',
    'export const OFF = new Date().getSeconds();', 'export const OFF = Date().length;', 'export const OFF = performance.now();',
    'export const OFF = crypto.getRandomValues(new Uint8Array(1))[0];', "export const OFF = crypto['randomUUID']().length;",
  ];
  for (const helper of cases) {
    const d = customWs({ 'asset.js': `import { OFF } from './lib/helper.mjs';\n${POSE}`, 'lib/helper.mjs': `// helper\n${helper}\n` });
    let err = null;
    try { loadAsset(loadWorkspace(d), 'hero'); } catch (e) { err = e; }
    assert.ok(err instanceof PxaError && err.code === EXIT.USAGE, helper);
    assert.match(err.message, /^assets\/hero\/lib\/helper\.mjs:2: /, helper);
  }
});

test('custom module: only relative imports inside the workspace; computed import() refused', () => {
  const graph = (entry, extra = {}) => {
    const d = customWs({ 'asset.js': entry, ...extra });
    return () => moduleGraph(d, path.join(d, 'assets/hero/asset.js'), 'assets/hero/asset.json');
  };
  assert.throws(graph(`import fs from 'node:fs';\n${POSE}`), /import "node:fs" is not allowed/);
  assert.throws(graph(`import x from 'lodash';\n${POSE}`), /import "lodash" is not allowed/);
  assert.throws(graph(`const m = await import('./' + 'x.mjs');\n${POSE}`), /computed specifier/);
  assert.throws(graph(`import x from '../../../outside.mjs';\n${POSE}`), /outside the workspace/);
  assert.throws(graph(`import x from '../../.pxa/engine/pixelcore.js';\n${POSE}`), /do not import the pinned engine/);
  const files = graph(`import { OFF } from './h.mjs';\nexport { OFF as X } from "./h.mjs";\n${POSE}`, { 'h.mjs': "import { K } from './k.mjs';\nexport const OFF = K;\n", 'k.mjs': 'export const K = 1;\n' })();
  assert.deepEqual(Object.keys(files).sort(), ['assets/hero/asset.js', 'assets/hero/h.mjs', 'assets/hero/k.mjs']);
});

test('custom module: every imported file is part of sourceHash', () => {
  const d = customWs({ 'asset.js': `import { OFF } from './h.mjs';\n${POSE}`, 'h.mjs': 'export const OFF = 0;\n' });
  const h1 = loadAsset(loadWorkspace(d), 'hero').sourceHash;
  fs.writeFileSync(path.join(d, 'assets/hero/h.mjs'), 'export const OFF = 1;\n');
  assert.notEqual(loadAsset(loadWorkspace(d), 'hero').sourceHash, h1);
  fs.writeFileSync(path.join(d, 'assets/hero/h.mjs'), 'export const OFF = 1;\r\n');
  assert.equal(loadAsset(loadWorkspace(d), 'hero').sourceHash, loadAsset(loadWorkspace(d), 'hero').sourceHash);
});

test('custom module: state set while a helper loads is caught by the deterministic gate (fresh instances)', async () => {
  // no banned word: a load counter on globalThis differs between the two render passes only if the helper is reloaded
  const d = customWs({
    'asset.js': `import { OFF } from './h.mjs';\n${POSE}`,
    'h.mjs': 'globalThis.__pxaLoads = (globalThis.__pxaLoads ?? 0) + 1;\nexport const OFF = globalThis.__pxaLoads % 2;\n',
  });
  const r = await build(d, ['hero'], {});
  assert.equal(r.exit, EXIT.GATE, JSON.stringify(r.results[0].error));
  assert.equal(r.results[0].gates.find((g) => g.id === 'deterministic').ok, false);
  // a clean module passes twice in the same process
  fs.writeFileSync(path.join(d, 'assets/hero/h.mjs'), 'export const OFF = 1;\n');
  assert.equal((await build(d, ['hero'], {})).exit, EXIT.OK);
  assert.equal((await build(d, ['hero'], { rebuild: true })).results[0].status, 'unchanged');
});

test('failure messages and --json output hold no absolute paths', async () => {
  // a module that throws its own location (file:// URL) and a path from the OS
  const d = customWs({ 'asset.js': "import os from './os.mjs';\nexport function pose() { throw new Error('broken at ' + import.meta.url + ' home ' + os); }\n", 'os.mjs': 'export default 1;\n' });
  fs.writeFileSync(path.join(d, 'assets/hero/os.mjs'), `export default ${JSON.stringify(os.homedir() + path.sep + 'x')};\n`);
  const r = await build(d, ['hero'], {});
  assert.equal(r.exit, EXIT.GATE);
  const text = JSON.stringify(r.results);
  assert.match(r.results[0].error, /render failed: broken at <workspace>\/assets\/hero\/asset\.js\?pxa-fresh=\d+ home ~/);
  assert.ok(!leaks(text), text);
  assert.ok(!leaks(fs.readFileSync(path.join(d, 'build/hero.report.json'), 'utf8')));
  const c = cli(['build', 'hero', '-C', d, '--json']);
  assert.equal(c.code, EXIT.GATE);
  assert.ok(!leaks(c.out), c.out);
  const plain = cli(['build', 'hero', '-C', d]);
  assert.ok(!leaks(plain.out + plain.err), plain.out + plain.err);
  // a top-level error (no workspace) through the CLI
  const nows = cli(['build', 'hero', '-C', path.join(d, 'nope'), '--json']);
  assert.equal(nows.code, EXIT.USAGE);
  assert.ok(!leaks(nows.out), nows.out);
  assert.equal(scrub('at file:///' + 'C:' + '/a/b.js and ' + 'C:' + '\\x\\y'), 'at <path> and <path>');
});

test('a damaged pinned engine is an environment error (exit 3), message without paths', async () => {
  const d = exampleWorkspace();
  fs.writeFileSync(path.join(d, '.pxa/engine/pixelcore.js'), 'export const = ;\n');
  const r = await build(d, ['wolf'], {});
  assert.equal(r.exit, EXIT.ENV);
  assert.match(r.results[0].error, /pinned engine in \.pxa\/engine failed to load/);
  assert.ok(!leaks(JSON.stringify(r.results)));
  assert.equal(cli(['build', 'wolf', '-C', d]).code, EXIT.ENV);
});

test('outputs stay inside Assets or the workspace ("..": assetsRoot only)', () => {
  const d = exampleWorkspace();
  const pf = path.join(d, 'pxa.project.json'), p = readJSON(pf);
  const tryWs = (edit) => { const q = structuredClone(p); edit(q); writeJSON(pf, q); try { loadWorkspace(d); return null; } catch (e) { return e; } };
  assert.equal(tryWs((q) => { q.unity = { assetsRoot: '../../Assets', outDir: 'Art/PXA' }; }), null);
  for (const out of ['../Art', 'Art/../../x', './Art', 'Art/./x']) {
    const e = tryWs((q) => { q.unity = { assetsRoot: '../../Assets', outDir: out }; });
    assert.ok(e && e.code === EXIT.USAGE, out);
  }
  for (const out of ['../out', 'build/../../out']) assert.equal(tryWs((q) => { delete q.unity; q.output = out; })?.code, EXIT.USAGE, out);
  assert.equal(tryWs((q) => { delete q.unity; q.output = 'dist/sheets'; }), null);
  writeJSON(pf, p);
});
