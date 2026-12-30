// The loop around building: status, examples, new --from, watch, the agents' guide; and the package for release.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli, tmpDir, readJSON, writeJSON, REPO } from './helpers.mjs';
import { watch } from '../scripts/lib/studio.mjs';
import { pack } from '../../../tools/pack-upm.mjs';

function unityWorkspace() {
  const root = tmpDir('studio');
  for (const d of ['Assets', 'ProjectSettings']) fs.mkdirSync(path.join(root, d));
  const ws = path.join(root, 'ArtSource/pxa');
  assert.equal(cli(['init', ws, '--unity', 'Art/PXA']).code, 0);
  return { root, ws };
}
const { root, ws } = unityWorkspace();
const state = (id) => cli(['status', '-C', ws, '--json']).json().assets.find((a) => a.id === id)?.state;

test('new --from copies an example with its style; status follows build, edit and failure', () => {
  assert.equal(cli(['new', '--from', 'fx_hit', 'fx_bang', '-C', ws]).code, 0);
  assert.ok(fs.existsSync(path.join(ws, 'styles/effects.json')));
  assert.equal(readJSON(path.join(ws, 'assets/fx_bang/asset.json')).id, 'fx_bang');
  assert.equal(state('fx_bang'), 'not built');
  assert.equal(cli(['build', 'fx_bang', '-C', ws]).code, 0);
  assert.equal(state('fx_bang'), 'up to date');
  const f = path.join(ws, 'assets/fx_bang/asset.json'), a = readJSON(f);
  a.seed = 9; writeJSON(f, a);
  assert.equal(state('fx_bang'), 'changed');
  writeJSON(f, { ...a, cell: [20, 20], pivot: [10, 10] });
  assert.equal(cli(['build', 'fx_bang', '-C', ws]).code, 1);
  assert.equal(state('fx_bang'), 'failed');
  fs.writeFileSync(f, '{');
  assert.equal(state('fx_bang'), 'broken');
  writeJSON(f, a);
  assert.equal(cli(['new', '--from', 'fx_hit', 'fx_bang', '-C', ws]).code, 4, 'never over an asset that is there');
  assert.equal(cli(['new', '--from', 'nothing', 'x', '-C', ws]).code, 2);
  assert.match(cli(['examples']).out, /vfx +fx_slash/);
});

test('watch builds an asset when its spec is saved', async () => {
  const lines = [];
  let stop;
  const run = watch(ws, { log: (l) => lines.push(l), quiet: 120, stop: new Promise((r) => { stop = r; }) });
  await new Promise((r) => setTimeout(r, 300));
  const f = path.join(ws, 'assets/fx_bang/asset.json'), a = readJSON(f);
  a.seed = 11; writeJSON(f, a);
  for (let i = 0; i < 100 && !lines.some((l) => l.startsWith('fx_bang: ')); i++) await new Promise((r) => setTimeout(r, 100));
  stop(); await run;
  assert.ok(lines.some((l) => /^fx_bang: (new|updated)/.test(l)), lines.join('\n'));
});

test('agents writes its part of AGENTS.md and leaves the rest alone', () => {
  assert.equal(cli(['agents', '-C', ws]).code, 0);
  const f = path.join(root, 'AGENTS.md');
  assert.match(fs.readFileSync(f, 'utf8'), /ArtSource\/pxa\/assets\/<id>\/asset\.json/);
  assert.equal(fs.readFileSync(path.join(root, 'CLAUDE.md'), 'utf8'), '@AGENTS.md\n');
  fs.writeFileSync(f, `# Mine\n\n${fs.readFileSync(f, 'utf8').replace('Never edit or draw', 'NEVER')}\nEnd of mine\n`);
  assert.equal(cli(['agents', '-C', ws]).code, 0);
  const t = fs.readFileSync(f, 'utf8');
  assert.match(t, /^# Mine\n/); assert.match(t, /End of mine\n$/); assert.match(t, /Never edit or draw/);
  assert.equal(t.split('pxa:begin').length, 2);
});

test('the packed package holds the CLI, the engine, the examples and works from there', () => {
  const out = path.join(tmpDir('pack'), 'pkg');
  pack(out);
  for (const f of ['package.json', 'Editor/PxaStudioWindow.cs', 'Tools~/LICENSE', 'Tools~/skills/pxa/SKILL.md', 'Tools~/skills/pxa/engine-0.3/assets/engine/anim/body.js', 'Tools~/skills/pxa/engine-0.3/LICENSE', 'Tools~/skills/pixelcore/assets/engine/pixelcore.js', 'Tools~/skills/pixelcore/scripts/lib/png.mjs', 'Tools~/skills/pxa/engine-0.4/patches.json', 'Tools~/examples/vfx/assets/fx_hit/asset.json']) assert.ok(fs.existsSync(path.join(out, f)), f);
  assert.equal(fs.existsSync(path.join(out, 'Tools~/skills/pxa/test')), false);
  const other = path.join(tmpDir('packed'), 'ws'), pxa = path.join(out, 'Tools~/skills/pxa/scripts/pxa.mjs');
  assert.equal(cli(['init', other], { script: pxa }).code, 0);
  assert.equal(readJSON(path.join(other, 'pxa.project.json')).engine.version, '0.4.0+pxa.9');
  assert.equal(cli(['new', '--from', 'fx_tell', 'fx_a', '-C', other], { script: pxa }).code, 0);
  assert.equal(cli(['build', 'fx_a', '-C', other], { script: pxa }).code, 0);
  assert.throws(() => pack(REPO), /not empty/);
});
