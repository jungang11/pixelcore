// Scene tests on the GPU (M3). Skipped when no Chrome / Edge is found (set CHROME=<path to the browser>; on Windows the
// engine needs PX_GPU=vulkan, the default).
//  1. The renderer patches P18 (layer view) and P19 (render mask) are opt-in: the example scene renders byte for byte
//     as with the renderer files of the 0.3.0 upstream commit (several views, several times).
//  2. `pxa build` of the example scene at 5 fps: every gate passes, the manifest is valid, a second build is unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { REPO, tmpDir, exampleWorkspace, cli, readJSON, writeJSON } from './helpers.mjs';
import { enginePatches } from '../../../tools/check-public.mjs';
import { findChrome } from '../scripts/lib/env.mjs';
import { LOCAL_PATCHES } from '../scripts/lib/engine.mjs';
import { openScene } from '../scripts/lib/scene-capture.mjs';
import { verifySceneIntegrity, sceneManifestProblems } from '../scripts/lib/scene-pack.mjs';

const ENGINE = path.join(REPO, 'skills/pxa/engine-0.3/assets/engine');
const SCENE = path.join(REPO, 'examples/scenes/assets/harbour');
const NO_CHROME = 'no Chrome / Edge found: GPU scene tests skipped (install one, or set CHROME=<path to the browser executable>)';
const chrome = findChrome();

test('PX_GPU 오타는 대체 백엔드가 있어도 doctor와 build 모두 실패한다', { skip: chrome ? false : NO_CHROME }, () => {
  const opts = { env: { PX_GPU: 'vulakn' } };
  const d = cli(['doctor', '--json'], opts);
  assert.equal(d.code, 3, d.out);
  const gpu = d.json().checks.find(c => c.id === 'gpu');
  assert.match(gpu.detail, /vulakn/);
  if (gpu.backend) assert.ok(gpu.hint.includes('PX_GPU='));
  const b = cli(['build', 'backdrop', '-C', exampleWorkspace('scenes')], opts);
  assert.equal(b.code, 3);
  assert.match(b.out + b.err, /vulakn[\s\S]*PX_GPU=/);
});

test('renderer patches P18 / P19 are opt-in: default renders equal the 0.3.0 upstream renderer', { skip: chrome ? false : NO_CHROME }, async (t) => {
  const upstreamText = fs.readFileSync(path.join(REPO, 'UPSTREAM.md'), 'utf8');
  const synced = /Engine base:\s*`([0-9a-f]{7,40})`/.exec(upstreamText)[1];
  const prefix = 'skills/pixelcore/assets/engine/';
  // the renderer files the fork patches: from UPSTREAM.md (committed patches) and engine.mjs LOCAL_PATCHES (markers)
  const gfx = [...new Set([...enginePatches(upstreamText).flatMap((p) => p.files), ...LOCAL_PATCHES.map((p) => prefix + p.file)])]
    .filter((f) => f.startsWith(`${prefix}gfx/`));
  for (const f of ['renderer.js', 'passes/gbuffer.js', 'shaders/gbuffer.glsl.js']) if (!gfx.includes(`${prefix}gfx/${f}`)) gfx.push(`${prefix}gfx/${f}`);
  // the original renderer: this checkout's engine with every patched gfx file as it is at the synced commit
  const base = path.join(tmpDir('render-defaults'), 'engine');
  fs.cpSync(ENGINE, base, { recursive: true });
  for (const f of gfx) {
    const text = execFileSync('git', ['show', `${synced}:${f}`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    fs.writeFileSync(path.join(base, f.slice(prefix.length)), text);
  }
  const png = await import(pathToFileURL(path.join(REPO, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);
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
  const again = cli(['build', 'harbour', '--rebuild', '-C', ws, '--json']);
  assert.equal(again.code, 0);
  assert.equal(again.json().results[0].status, 'unchanged', 'the GPU bake is deterministic: same bytes, nothing written');
  const skip = cli(['build', 'harbour', '-C', ws, '--json']);
  assert.equal(skip.json().results[0].status, 'up to date', 'unchanged inputs and outputs: not rendered');
});

test('pxa build of the example props and the static backdrop: gates, sheet / scene manifests, unchanged rebuild; previews', { skip: chrome ? false : NO_CHROME, timeout: 600000 }, (t) => {
  const ws = exampleWorkspace('scenes');
  const PROPS = ['barrel', 'crate', 'bollard', 'lamp', 'sign', 'plant'];
  const r = cli(['build', ...PROPS, 'backdrop', '-C', ws, '--json']);
  if (r.code === 3) { t.skip(`GPU unavailable: ${r.json().results?.[0]?.error ?? r.out}`); return; }
  const res = r.json().results;
  assert.equal(r.code, 0, res.map((x) => `${x.id}: ${x.error ?? 'ok'}`).join('; '));
  for (const id of PROPS) {
    const out = path.join(ws, 'build/out', id), text = fs.readFileSync(path.join(out, `${id}.pxa.json`), 'utf8'), m = JSON.parse(text);
    assert.equal(m.format, 'pxa-sheet', id);
    assert.equal(m.generator.renderer, 'gpu', id);
    assert.ok(m.sprites.every((s) => s.name.startsWith(`${id}__`)), `${id}: sprite names`);
    assert.ok(fs.existsSync(path.join(out, `${id}.png`)));
    assert.doesNotMatch(text, /[A-Za-z]:[\\/]|\/(home|Users)\//);
    assert.equal(typeof m.generator.gpu, 'string', `${id}: the GPU backend is recorded`);
  }
  const anims = (id) => readJSON(path.join(ws, 'build/out', id, `${id}.pxa.json`)).animations.map((a) => [a.clip, a.frames.length]);
  assert.deepEqual(anims('lamp'), [['flicker', 8]]);
  assert.deepEqual(anims('barrel'), [['idle', 1]]);
  // the quay props in the harbour's light (05 §14.4): a shadow sprite without a clip, soft alpha, scale gate passed
  for (const id of ['barrel', 'crate', 'bollard']) {
    const m = readJSON(path.join(ws, 'build/out', id, `${id}.pxa.json`)), rr = res.find((x) => x.id === id);
    assert.equal(m.light.from, 'harbour', id);
    assert.equal(m.texture.alpha, 'soft', id);
    assert.equal(m.shadow.sprite, `${id}__shadow`, id);
    assert.ok(m.sprites.some((x) => x.name === `${id}__shadow`), `${id}: the shadow sprite`);
    assert.equal(rr.gates.find((g) => g.id === 'scale')?.ok, true, `${id}: scale gate`);
    assert.equal(rr.gates.find((g) => g.id === 'shadow')?.ok, true, `${id}: shadow gate`);
  }
  assert.equal(readJSON(path.join(ws, 'build/out/lamp/lamp.pxa.json')).texture.alpha, 'binary', 'a standalone prop keeps binary alpha');
  const b = readJSON(path.join(ws, 'build/out/backdrop/backdrop.pxa.json'));
  assert.equal(b.format, 'pxa-scene');
  assert.deepEqual(b.loop, { seconds: 0, fps: 1, frames: 1 });
  assert.ok(b.layers.every((L) => L.kind === 'static' && !L.cells), 'a static background has no animated element');
  assert.deepEqual(sceneManifestProblems(b), []);
  // a scrolling backdrop (scroll x 320): the bake is wider than the view, each layer cropped to its reach, no hole
  assert.deepEqual(b.view, [640, 360]);
  assert.deepEqual(b.scroll, { x: 320 });
  assert.ok(b.size[0] > 640 + 320, `bake width ${b.size[0]}`);
  for (const L of b.layers) {
    const p = L.parallax[0], need = 640 + Math.ceil(p * 320);
    assert.ok(L.size[0] >= need && L.size[0] <= need + 4, `${L.id}: ${L.size[0]} px for parallax ${p}`);
  }
  const g = r.json().results.find((x) => x.id === 'backdrop').gates.find((x) => x.id === 'scroll-cover');
  assert.equal(g?.ok, true, 'scroll-cover gate');
  const again = cli(['build', ...PROPS, 'backdrop', '--rebuild', '-C', ws, '--json']);
  assert.equal(again.code, 0);
  assert.deepEqual(again.json().results.map((x) => x.status), new Array(PROPS.length + 1).fill('unchanged'));
  // the harbour's main.js is an input of the props in its light, not of the standalone lamp
  fs.appendFileSync(path.join(ws, 'assets/harbour/main.js'), '\n// edited\n');
  const inc = cli(['build', ...PROPS, 'backdrop', '-C', ws, '--json']).json().results;
  assert.deepEqual(inc.filter((x) => x.status !== 'up to date').map((x) => x.id).sort(), ['barrel', 'bollard', 'crate']);
  // previews: a prop (sheet + gif) and the still scene (sheet, no gif)
  const pp = cli(['preview', 'lamp', '-C', ws, '--json']);
  assert.equal(pp.code, 0);
  assert.ok(pp.json().files.includes('build/lamp.preview.png'));
  const ps = cli(['preview', 'backdrop', '-C', ws, '--json']);
  assert.equal(ps.code, 0);
  assert.equal(ps.json().still, true);
  assert.equal(ps.json().gif, null);
  assert.deepEqual(ps.json().failed, [], 'the preview reports the build gates');
  assert.ok(ps.json().gates.some((g) => g.id === 'recompose'));
  assert.ok(fs.existsSync(path.join(ws, 'build/backdrop.preview.png')));
  assert.ok(ps.json().files.includes('build/backdrop.scroll.png'), 'a scrolling scene previews both ends of the travel');
});

test('pxa build of the example workshop (5 fps): gates, gears and pendulum as movers', { skip: chrome ? false : NO_CHROME, timeout: 600000 }, (t) => {
  const ws = exampleWorkspace('scenes', (d) => {
    const f = path.join(d, 'assets/workshop/asset.json'), a = readJSON(f);
    a.loop.fps = 5;
    writeJSON(f, a);
  });
  const r = cli(['build', 'workshop', '-C', ws, '--json']);
  if (r.code === 3) { t.skip(`GPU unavailable: ${r.json().results?.[0]?.error ?? r.out}`); return; }
  const res = r.json().results[0];
  assert.equal(r.code, 0, `${res.error ?? ''} ${JSON.stringify(res.gates.filter((g) => !g.ok))}`);
  assert.ok(res.scene.recompose.pctDifferMean < 2, `recompose ${res.scene.recompose.pctDifferMean} %`);
  const m = readJSON(path.join(ws, 'build/out/workshop/workshop.pxa.json'));
  assert.equal(m.loop.frames, 30);
  const ids = m.layers.map((L) => L.id);
  for (const id of ['sky', 'gear1', 'gear5', 'gear6', 'pendulum', 'beams', 'motes', 'flames', 'fore']) assert.ok(ids.includes(id), `element ${id}`);
  assert.equal(verifySceneIntegrity(m), true);
  // the animated preview: sampled frames, the loop GIF (with ffmpeg), the build gates
  const pv = cli(['preview', 'workshop', '-C', ws, '--json']);
  assert.equal(pv.code, 0);
  const p = pv.json();
  assert.deepEqual(p.sampled, [0, 4, 8, 11, 15, 19, 23, 26]);
  assert.deepEqual(p.failed, []);
  assert.ok(fs.existsSync(path.join(ws, 'build/workshop.preview.png')));
  if (p.ffmpeg) assert.ok(fs.existsSync(path.join(ws, 'build/workshop.preview.gif')));
});

test('pxa build of the example scene with lights (5 fps): lights, glow = emissive px of their element, runtime halo', { skip: chrome ? false : NO_CHROME, timeout: 900000 }, async (t) => {
  const png = await import(pathToFileURL(path.join(REPO, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);
  const build = (lights) => {
    const ws = exampleWorkspace('scenes', (d) => {
      const f = path.join(d, 'assets/harbour/asset.json'), a = readJSON(f);
      a.loop.fps = 5;
      a.lights = lights;
      // without lights an fx cannot follow one (D-30): the haze then sits on the layer behind it
      if (lights === undefined) for (const x of a.fx) { delete x.follows; delete x.mode; }
      writeJSON(f, a);
    });
    const r = cli(['build', 'harbour', '-C', ws, '--json']);
    return { ws, r };
  };
  const { ws, r } = build(true);
  if (r.code === 3) { t.skip(`GPU unavailable: ${r.json().results?.[0]?.error ?? r.out}`); return; }
  const res = r.json().results[0];
  assert.equal(r.code, 0, `${res.error ?? ''} ${JSON.stringify(res.gates.filter((g) => !g.ok))}`);
  const out = path.join(ws, 'build/out/harbour'), m = readJSON(path.join(out, 'harbour.pxa.json'));
  assert.equal(verifySceneIntegrity(m), true);
  assert.deepEqual(sceneManifestProblems(m), []);
  assert.equal(m.halo, 'baked');
  assert.deepEqual(m.lights.map((l) => l.id), ['lamp', 'door', 'window']);
  const lamp = m.lights.find((l) => l.id === 'lamp');
  assert.equal(lamp.layer, 'surface_front');
  assert.equal(lamp.color.space, 'linear');
  assert.match(lamp.color.srgb, /^#[0-9a-f]{6}$/);
  assert.ok(lamp.glow.length === 1 && m.glow.find((g) => g.id === lamp.glow[0]).px > 50, 'the lamp glass glows');
  assert.ok(!m.glow.some((g) => g.of === 'sky'), 'the sky has no glow');
  // every glow px is a px of its element, same colour (the glow only marks the element's emissive px)
  const layers = Object.fromEntries(m.layers.map((L) => [L.id, L]));
  for (const g of m.glow) {
    const L = layers[g.of];
    const gi = png.decodePNG(fs.readFileSync(path.join(out, g.texture))), li = png.decodePNG(fs.readFileSync(path.join(out, L.texture)));
    let n = 0;
    for (let y = 0; y < g.size[1]; y++) for (let x = 0; x < g.size[0]; x++) {
      const k = (y * gi.width + x) * 4;
      if (!gi.data[k + 3]) continue;
      n++;
      const lx = g.at[0] + x - L.at[0], ly = g.at[1] + y - L.at[1], j = (ly * li.width + lx) * 4;
      assert.deepEqual([...li.data.subarray(j, j + 4)], [...gi.data.subarray(k, k + 4)], `${g.id} px ${x},${y}`);
    }
    assert.equal(n, g.px, g.id);
  }
  assert.ok(fs.existsSync(path.join(ws, 'build/harbour.lights.png')), 'the lights preview');
  // an fx that follows a light (D-30): the lamp's haze is added light in linear on the lamp's band
  const haze = m.layers.find((L) => L.id === 'haze');
  assert.equal(haze.blend, 'add-linear');
  assert.equal(haze.light, 'lamp');
  assert.deepEqual(haze.parallax, lamp.parallax);
  // the other layers are those of the build without lights (glow and lights are extra sections only)
  const { ws: ws0, r: r0 } = build(undefined);
  assert.equal(r0.code, 0);
  const m0 = readJSON(path.join(ws0, 'build/out/harbour/harbour.pxa.json'));
  const haze0 = m0.layers.find((L) => L.id === 'haze');
  assert.equal(haze0.blend, 'over');
  assert.equal(haze0.light, undefined);
  assert.notDeepEqual(haze0.parallax, lamp.parallax, 'without follows the haze takes the layer behind it (E-66)');
  assert.deepEqual(m.layers.filter((L) => L.id !== 'haze'), m0.layers.filter((L) => L.id !== 'haze'));
  assert.equal(m0.lights, undefined);
  for (const tx of m0.textures) if (tx.file !== haze0.texture) assert.ok(fs.readFileSync(path.join(out, tx.file)).equals(fs.readFileSync(path.join(ws0, 'build/out/harbour', tx.file))), tx.file);
  // halo runtime: the engine bloom / breath are off while baking, the manifest says so
  const { ws: ws2, r: r2 } = build({ halo: 'runtime' });
  assert.equal(r2.code, 0, JSON.stringify(r2.json().results[0].gates.filter((g) => !g.ok)));
  const m2 = readJSON(path.join(ws2, 'build/out/harbour/harbour.pxa.json'));
  assert.equal(m2.halo, 'runtime');
  assert.deepEqual(m2.lights.map((l) => l.id), ['lamp', 'door', 'window']);
});
