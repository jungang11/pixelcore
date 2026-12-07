// Scene tests on the GPU (M3). Skipped when no Chrome / Edge is found (set CHROME=<path to the browser>; on Windows the
// engine needs PX_GPU=vulkan, the default).
//  1. The renderer patches P18 (layer view) and P19 (render mask) are opt-in: the example scene renders byte for byte
//     as with the renderer files of the synced upstream commit (several views, several times).
//  2. `pxa build` of the example scene at 5 fps: every gate passes, the manifest is valid, a second build is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO, tmpDir, exampleWorkspace, cli, readJSON, writeJSON } from './helpers.mjs';
import { localPatches } from '../../../tools/check-public.mjs';
import { findChrome } from '../scripts/lib/env.mjs';
import { LOCAL_PATCHES } from '../scripts/lib/engine.mjs';
import { openScene } from '../scripts/lib/scene-capture.mjs';
import { verifySceneIntegrity, sceneManifestProblems } from '../scripts/lib/scene-pack.mjs';

const ENGINE = path.join(REPO, 'skills/pixelcore/assets/engine');
const SCENE = path.join(REPO, 'examples/scenes/assets/harbour');
const NO_CHROME = 'no Chrome / Edge found: GPU scene tests skipped (install one, or set CHROME=<path to the browser executable>)';
const chrome = findChrome();

test('renderer patches P18 / P19 are opt-in: default renders equal the synced upstream renderer', { skip: chrome ? false : NO_CHROME }, async (t) => {
  const upstreamText = fs.readFileSync(path.join(REPO, 'UPSTREAM.md'), 'utf8');
  const synced = /Synced commit:\s*`([0-9a-f]{7,40})`/.exec(upstreamText)[1];
  const prefix = 'skills/pixelcore/assets/engine/';
  // the renderer files the fork patches: from UPSTREAM.md (committed patches) and engine.mjs LOCAL_PATCHES (markers)
  const gfx = [...new Set([...localPatches(upstreamText).flatMap((p) => p.files), ...LOCAL_PATCHES.map((p) => prefix + p.file)])]
    .filter((f) => f.startsWith(`${prefix}gfx/`));
  for (const f of ['renderer.js', 'passes/gbuffer.js', 'shaders/gbuffer.glsl.js']) if (!gfx.includes(`${prefix}gfx/${f}`)) gfx.push(`${prefix}gfx/${f}`);
  // the original renderer: this checkout's engine with every patched gfx file as it is at the synced commit
  const base = path.join(tmpDir('render-defaults'), 'engine');
  fs.cpSync(ENGINE, base, { recursive: true });
  for (const f of gfx) {
    const text = execFileSync('git', ['show', `${synced}:${f}`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    fs.writeFileSync(path.join(base, f.slice(prefix.length)), text);
  }
  const png = await import(pathToFileURL(path.join(REPO, 'skills/pixelcore/scripts/lib/png.mjs')).href);
  const VIEWS = ['final', 'depth', 'albedo', 'normal', 'light', 'bloom', 'sun', 'gi'];
  const grab = async (dir) => {
    let s;
    try { s = await openScene({ sceneDir: SCENE, engineDir: dir, size: [640, 360], decodePNG: png.decodePNG }); } catch (e) {
      if (e.code === 3) return t.skip(`no WebGL2 page: ${e.message}`);
      throw e;
    }
    try {
      await s.load([]);
      const out = {};
      for (const time of [0, 1.3, 4.5]) {
        await s.seek(time);
        for (const v of VIEWS) out[`${v}@${time}`] = Buffer.from((await s.capture(v)).data);
      }
      out.patched = (await s.info()).mask;
      return out;
    } finally { await s.close(); }
  };
  const want = await grab(base);
  if (!want) return;
  const got = await grab(ENGINE);
  if (!got) return;
  assert.equal(want.patched, false, 'the reconstructed renderer is the unpatched one');
  assert.equal(got.patched, true);
  const differ = Object.keys(want).filter((k) => k !== 'patched' && !want[k].equals(got[k]));
  assert.deepEqual(differ, [], `views differ from the synced renderer: ${differ.join(', ')}`);
});

test('pxa build of the example scene (5 fps): gates, manifest, unchanged rebuild', { skip: chrome ? false : NO_CHROME, timeout: 600000 }, (t) => {
  const ws = exampleWorkspace('scenes', (d) => {
    const f = path.join(d, 'assets/harbour/asset.json'), a = readJSON(f);
    a.loop.fps = 5;
    writeJSON(f, a);
  });
  const r = cli(['build', 'harbour', '-C', ws, '--json']);
  if (r.code === 3) { t.skip(`GPU unavailable: ${r.json().results?.[0]?.error ?? r.out}`); return; }
  const res = r.json().results[0];
  assert.equal(r.code, 0, `${res.error ?? ''} ${JSON.stringify(res.gates.filter((g) => !g.ok))}`);
  assert.deepEqual(res.gates.filter((g) => !g.ok), []);
  assert.ok(res.scene.recompose.pctDifferMean < 2, `recompose ${res.scene.recompose.pctDifferMean} %`);
  const out = path.join(ws, 'build/out/harbour'), m = readJSON(path.join(out, 'harbour.pxa.json'));
  assert.equal(m.format, 'pxa-scene');
  assert.equal(verifySceneIntegrity(m), true);
  assert.deepEqual(sceneManifestProblems(m), []);
  assert.equal(m.loop.frames, 30);
  const ids = m.layers.map((L) => L.id);
  for (const id of ['sky', 'wheel', 'wheel_light', 'smoke1', 'gull3', 'rays', 'haze', 'beacon', 'glints', 'fore']) assert.ok(ids.includes(id), `element ${id}`);
  assert.ok(ids.includes('surface_back') && ids.includes('surface_front'), 'the play layer is split around the wheel');
  assert.ok(ids.indexOf('surface_back') < ids.indexOf('wheel') && ids.indexOf('wheel') < ids.indexOf('surface_front'));
  for (const tx of m.textures) assert.ok(fs.existsSync(path.join(out, tx.file)), tx.file);
  assert.doesNotMatch(fs.readFileSync(path.join(out, 'harbour.pxa.json'), 'utf8'), /[A-Za-z]:[\\/]|\/(home|Users)\//);
  const again = cli(['build', 'harbour', '-C', ws, '--json']);
  assert.equal(again.code, 0);
  assert.equal(again.json().results[0].status, 'unchanged', 'the GPU bake is deterministic: same bytes, nothing written');
});
