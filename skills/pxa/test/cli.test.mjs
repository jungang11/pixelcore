import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { cli, tmpDir, exampleWorkspace, readJSON, REPO } from './helpers.mjs';
import { hasFfmpeg } from '../scripts/lib/preview.mjs';

test('help, version, unknown command / option', () => {
  assert.equal(cli(['--help']).code, 0);
  assert.match(cli(['--version']).out, /^\d+\.\d+\.\d+/);
  assert.equal(cli(['frobnicate']).code, 2);
  assert.equal(cli(['build', '--bogus']).code, 2);
  // --json applies to help and version too: one JSON document on stdout
  const h = cli(['--help', '--json']);
  assert.equal(h.code, 0);
  assert.match(h.json().help, /pxa doctor/);
  assert.deepEqual(cli(['--version', '--json']).json(), { ok: true, version: cli(['--version']).out.trim() });
  assert.equal(cli(['frobnicate', '--json']).json().exit, 2);
});

test('entry point runs through a symlink / junction to the skill folder', (t) => {
  const link = path.join(tmpDir('link'), 'pxa');
  try { fs.symlinkSync(path.join(REPO, 'skills/pxa'), link, 'junction'); } catch (e) { t.skip(`cannot link here: ${e.code}`); return; }
  const r = spawnSync(process.execPath, [path.join(link, 'scripts/pxa.mjs'), '--version'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^\d+\.\d+\.\d+/);
});

test('init: an invalid existing pxa.project.json is a usage error (no crash, no change)', () => {
  for (const text of ['{ "schema": 1 }', '{ not json', '[]']) {
    const d = path.join(tmpDir('badinit'), 'ws');
    fs.mkdirSync(d, { recursive: true });
    fs.writeFileSync(path.join(d, 'pxa.project.json'), text);
    const r = cli(['init', d, '--json']);
    assert.equal(r.code, 2, text + r.out + r.err);
    assert.ok(!/TypeError/.test(r.out + r.err), r.out + r.err);
    assert.ok(!/[A-Za-z]:[\\/]/.test(r.out), r.out);
    assert.equal(fs.readFileSync(path.join(d, 'pxa.project.json'), 'utf8'), text);
    assert.equal(fs.existsSync(path.join(d, '.pxa')), false);
  }
});

test('doctor --cpu --json: one JSON document, exit 0', () => {
  const r = cli(['doctor', '--cpu', '--json']);
  assert.equal(r.code, 0, r.out + r.err);
  const j = r.json();
  assert.equal(j.ok, true);
  assert.ok(j.checks.some((c) => c.id === 'node' && c.ok));
  assert.ok(j.checks.some((c) => c.id === 'pixelcore' && c.ok));
});

test('doctor: no bundled engine or override → exit 3', () => {
  // a copy of skills/pxa without the bundled engine
  const root = tmpDir('alone');
  fs.cpSync(path.join(REPO, 'skills/pxa'), path.join(root, 'skills/pxa'), { recursive: true, filter: f => path.basename(f) !== 'engine-0.3' });
  const r = spawnSync(process.execPath, [path.join(root, 'skills/pxa/scripts/pxa.mjs'), 'doctor', '--cpu', '--json'],
    { encoding: 'utf8', env: { ...process.env, PXA_PIXELCORE: '' } });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.equal(JSON.parse(r.stdout).checks.find((c) => c.id === 'pixelcore').ok, false);
});

test('init → new → build → check → preview through the CLI', () => {
  const d = path.join(tmpDir('cli'), 'ws');
  let r = cli(['init', d, '--json']);
  assert.equal(r.code, 0, r.err);
  assert.ok(fs.existsSync(path.join(d, '.pxa/engine/pixelcore.js')));
  assert.ok(fs.existsSync(path.join(d, '.pxa/engine/LICENSE.pixelcore')));
  assert.ok(fs.existsSync(path.join(d, '.pxa/engine/tools/png.mjs')));
  assert.match(fs.readFileSync(path.join(d, '.gitignore'), 'utf8'), /\.pxa\/cache\//);
  const p = readJSON(path.join(d, 'pxa.project.json'));
  assert.match(p.engine.hash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(cli(['new', 'character', 'knight', '-C', d]).code, 0);
  assert.equal(cli(['new', 'character', 'knight', '-C', d]).code, 4, 'existing spec is not overwritten');
  assert.equal(cli(['new', 'character', 'Bad__id', '-C', d]).code, 2);
  r = cli(['check', 'knight', '-C', d, '--json']);
  assert.equal(r.code, 0, r.out);
  assert.equal(fs.existsSync(path.join(d, 'build/out/knight')), false, 'check writes no outputs');
  assert.equal(readJSON(path.join(d, 'build/knight.report.json')).status, 'not written (dry run)', 'check writes the report (05 §7)');
  assert.equal(cli(['new', 'character', 'squire', '-C', d, '--style', 'Bad__Style']).code, 2);
  assert.equal(cli(['new', 'character', 'squire', '-C', d, '--style', '../x']).code, 2);
  assert.equal(fs.existsSync(path.join(d, 'assets/squire')), false);
  r = cli(['build', 'knight', '-C', d, '--json']);
  assert.equal(r.code, 0, r.out);
  const j = r.json();
  assert.equal(j.results[0].status, 'new');
  assert.ok(fs.existsSync(path.join(d, 'build/out/knight/knight.pxa.json')));
  r = cli(['build', 'knight', '-C', d, '--no-write', '--json']);
  assert.equal(r.json().results[0].status, 'not written (dry run)');
  r = cli(['preview', 'knight', '-C', d, '--no-gif']);
  assert.equal(r.code, 0, r.err);
  assert.ok(fs.existsSync(path.join(d, 'build/knight.preview.png')));
  if (hasFfmpeg()) {
    r = cli(['preview', 'knight', '-C', d, '--json', '--scale', '1']);
    assert.equal(r.json().gif, 'build/knight.preview.gif');
    assert.ok(fs.existsSync(path.join(d, 'build/knight.preview.gif')));
  }
  assert.equal(cli(['build', '-C', d]).code, 2, 'no ids and no --all');
  assert.equal(cli(['build', 'ghost', '-C', d]).code, 2);
});

test('init --unity finds the Unity project and writes Assets-relative output', () => {
  const root = tmpDir('unity');
  fs.mkdirSync(path.join(root, 'Game/Assets'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Game/ProjectSettings'), { recursive: true });
  const d = path.join(root, 'Game/ArtSource/pxa');
  assert.equal(cli(['init', d, '--unity', 'Art/PXA']).code, 0);
  assert.deepEqual(readJSON(path.join(d, 'pxa.project.json')).unity, { assetsRoot: '../../Assets', outDir: 'Art/PXA' });
  assert.equal(cli(['new', 'character', 'hero', '-C', d]).code, 0);
  const r = cli(['build', 'hero', '-C', d, '--json']);
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.json().results[0].outputs, ['Art/PXA/hero/hero.png', 'Art/PXA/hero/hero.pxa.json']);
  assert.ok(fs.existsSync(path.join(root, 'Game/Assets/Art/PXA/hero/hero.png')));
});

test('exit codes: schema error 2, no pinned engine 3, not a workspace 2', () => {
  const d = exampleWorkspace();
  const f = path.join(d, 'assets/hero/asset.json'), a = readJSON(f);
  a.animations[0].motion.kind = 'dance';
  fs.writeFileSync(f, JSON.stringify(a));
  let r = cli(['build', 'hero', '-C', d]);
  assert.equal(r.code, 2);
  assert.match(r.out + r.err, /animations\[0\]\.motion\.kind/);
  fs.rmSync(path.join(d, '.pxa'), { recursive: true });
  r = cli(['build', 'wolf', '-C', d]);
  assert.equal(r.code, 3);
  assert.equal(cli(['build', '--all'], { cwd: tmpDir('empty') }).code, 2);
});
