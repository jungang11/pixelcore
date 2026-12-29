// Scene lights (M5, D-28; 05 §13.6), CPU only: the emissive mask, light tracking over the loop (ids, runs, warnings),
// bands and glow elements on the synthetic yard scene, the manifest contract, the spec field, and the Unity fixture
// (unity/com.pixelcoreunity.pxa/Tests/Editor/Fixtures~/scene_lit, rewritten with PXA_UPDATE_FIXTURE=1).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { REPO, tmpDir, writeJSON } from './helpers.mjs';
import { createDecomposer, recompose, compareFrames } from '../scripts/lib/scene-decompose.mjs';
import { emissiveMask, trackLights, sceneLights, kindName, linearToHex, lightsImage, cropGlowForScroll, defaultRadius } from '../scripts/lib/scene-lights.mjs';
import { makeSceneManifest, verifySceneIntegrity, sceneManifestProblems } from '../scripts/lib/scene-pack.mjs';
import { loadScene } from '../scripts/lib/scene.mjs';
import { STATIC_ENV, RUNTIME_HALO_ENV } from '../scripts/lib/scene-capture.mjs';
import { spriteId, EXIT, PXA_VERSION, jsonHash, canonicalJSON } from '../scripts/lib/util.mjs';

const W = 24, H = 12, N = 4;
const A = [10, 20, 30], B = [200, 100, 50], C = [90, 90, 90], GL = [255, 230, 160], WIN = [250, 200, 120];
const img = () => ({ final: new Uint8Array(W * H * 4), depth: new Uint8Array(W * H * 4), id: new Uint8Array(W * H * 4) });
const put = (o, x, y, rgb, g, id) => {
  const i = (y * W + x) * 4;
  o.final.set(rgb, i); o.final[i + 3] = 255;
  o.depth.fill(g, i, i + 3); o.depth[i + 3] = 255;
  o.id.fill(id, i, i + 3); o.id[i + 3] = 255;
};
/** back (id 1) everywhere with a lit window at (2..3, 2); mid (id 2) x 8..11; front (id 3) x >= 18 with lamp glass at (20..21, 7..8) */
function scene(only = null) {
  const o = img();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const glass = x >= 20 && x <= 21 && y >= 7 && y <= 8, win = x >= 2 && x <= 3 && y === 2;
    if (x >= 18 && (!only || only === 'front')) put(o, x, y, glass ? GL : B, 100, 3);
    else if (x >= 8 && x < 12 && (!only || only === 'mid')) put(o, x, y, C, 40, 2);
    else if (!only || only === 'back') put(o, x, y, win ? WIN : A, 10, 1);
  }
  return o;
}
/** the engine's 'emissive' view of that scene: emitters show albedo, everything else one flat grey */
function emissiveView(only = null) {
  const d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, glass = x >= 20 && x <= 21 && y >= 7 && y <= 8, win = x >= 2 && x <= 3 && y === 2;
    // the same owner rule as scene(): front, else mid, else back (a masked render of one layer draws only that one)
    const owner = x >= 18 && (!only || only === 'front') ? 'front' : x >= 8 && x < 12 && (!only || only === 'mid') ? 'mid' : !only || only === 'back' ? 'back' : null;
    d.set(owner === 'front' && glass ? GL : owner === 'back' && win ? WIN : [5, 5, 5], i);
    d[i + 3] = 255;
  }
  return { width: W, height: H, data: d };
}
const LAYERS = [{ name: 'back', id: 1, parallax: [0.5, 0.5] }, { name: 'mid', id: 2, parallax: [0.75, 0.75] }, { name: 'front', id: 3, parallax: [1, 1] }];
/** the lights the page adds per frame: the lantern flickers (frame 2 dim), the moon is unnamed on frame 3 only … */
const LIGHT_FRAMES = Array.from({ length: N }, (_, f) => [
  { name: 'lantern', x: 21, y: 8, color: [1, 0.4342, 0.1329], intensity: f === 2 ? 1.1 : 2.2, radius: 40, kind: 'point', important: true },
  { name: 'moon', x: 13, y: 2, color: [0.5, 0.6, 1], intensity: 0.5, radius: 120, kind: 0, soft: true },
]);

function decompose(lit = true) {
  const D = createDecomposer({ W, H, N, layers: LAYERS });
  D.setBase({ ...scene(), ...(lit ? { em: emissiveMask(emissiveView()).mask } : {}) });
  for (const L of LAYERS) D.addMask(L.name, { ...scene(L.name), ...(lit ? { em: emissiveMask(emissiveView(L.name)).mask } : {}) });
  return D.finish();
}

const MODEL = { id: 'yard', size: [W, H], ppu: 16, padding: 1, maxTextureSize: 4096, loop: { seconds: 2, fps: 2 }, N, sourceHash: 'sha256:' + '0'.repeat(64), movers: [], fx: [], gates: { maxRecomposeError: 2, maxMemoryMB: 64 } };
const LIT = { ...MODEL, lights: { halo: 'baked', glow: true, reach: 4 } };

test('emissive mask: the flat grey of the debug view is "off", everything else an emitter', () => {
  const m = emissiveMask(emissiveView());
  assert.equal(m.off, 0x050505);
  assert.equal(m.count, 4 + 2);
  assert.equal(m.mask[8 * W + 21], 1);
  assert.equal(m.mask[0], 0);
});

test('lights over the loop: ids from names, runs when they change, fallbacks with warnings', () => {
  const { tracks, warnings } = trackLights(LIGHT_FRAMES, N);
  assert.deepEqual(warnings, []);
  assert.deepEqual(tracks.map((t) => t.id), ['lantern', 'moon']);
  assert.deepEqual(tracks[0].runs, [{ dur: 2, on: true, intensity: 2.2, at: [21, 8] }, { dur: 1, on: true, intensity: 1.1, at: [21, 8] }, { dur: 1, on: true, intensity: 2.2, at: [21, 8] }]);
  assert.equal(tracks[1].runs, null, 'a light that never changes has no runs');
  // a light missing on some frames is "off" there; unnamed and repeated names get fallback ids and warnings
  const t2 = trackLights([[{ x: 1, y: 1 }, { name: 'a', x: 2, y: 2 }, { name: 'a', x: 3, y: 3 }], [{ x: 1, y: 1 }], [], [{ x: 1, y: 1 }]], 4);
  assert.deepEqual(t2.tracks.map((t) => t.id), ['light0', 'a', 'a_2']);
  assert.deepEqual(t2.tracks[0].runs.map((r) => [r.dur, r.on]), [[2, true], [1, false], [1, true]]);
  assert.equal(t2.warnings.length, 2, t2.warnings.join('\n'));
  assert.equal(kindName(1), 'point');
  assert.equal(kindName('glow'), 'glow');
  assert.equal(kindName(undefined), 'plain');
  assert.equal(linearToHex([1, 0.4342, 0.1329]), '#ffb066');
});

test('glow per band: emitters of a light get its own element, the rest one per element; bands and fallbacks', () => {
  const dec = decompose();
  const statics = dec.elements.filter((e) => e.kind === 'static');
  const L = sceneLights({ statics, frames: LIGHT_FRAMES, W, H, N, reach: 4 });
  assert.deepEqual(L.warnings, []);
  assert.deepEqual(L.glow.map((g) => `${g.id}:${g.px}`), ['back__glow:2', 'front__glow__lantern:4']);
  const lantern = L.lights.find((l) => l.id === 'lantern'), moon = L.lights.find((l) => l.id === 'moon');
  assert.equal(lantern.layer, 'front');
  assert.deepEqual(lantern.parallax, [1, 1]);
  assert.deepEqual(lantern.glow, ['front__glow__lantern']);
  assert.deepEqual(lantern.color, { space: 'linear', linear: [1, 0.4342, 0.1329], srgb: '#ffb066' });
  assert.equal(lantern.frames.length, 3);
  assert.equal(moon.layer, null, 'nothing near it but the farthest layer: the play plane');
  assert.equal(moon.kind, 'plain');
  assert.equal(moon.soft, true);
  // glow px are exactly the emitters, in the colours of their static element (recomposing over it changes nothing)
  const g = L.glow[1], c = g.cells[0];
  assert.deepEqual(g.at, [20, 7]);
  assert.deepEqual([...c.data.subarray(0, 4)], [...GL, 255]);
  const base = recompose(dec.elements, 0, W, H), withGlow = recompose([...dec.elements, ...L.glow.map((x) => ({ ...x, kind: 'static' }))], 0, W, H);
  assert.equal(compareFrames(base, withGlow).pctDiffer, 0);
  // a wider reach: the moon's band is its nearest emitter (the lantern glass, 8.6 px; the window is 10 px), and an
  // emitter goes to the nearest light of its own band (the glass stays the lantern's, the window has none)
  const wide = sceneLights({ statics, frames: LIGHT_FRAMES, W, H, N, reach: 16 });
  assert.equal(wide.lights.find((l) => l.id === 'moon').layer, 'front');
  assert.deepEqual(wide.glow.map((x) => x.id), ['back__glow', 'front__glow__lantern']);
  const moonLeft = LIGHT_FRAMES.map((fr) => fr.map((l) => (l.name === 'moon' ? { ...l, x: 6 } : l)));
  const near = sceneLights({ statics, frames: moonLeft, W, H, N, reach: 16 });
  assert.equal(near.lights.find((l) => l.id === 'moon').layer, 'back');
  assert.deepEqual(near.glow.map((x) => x.id), ['back__glow__moon', 'front__glow__lantern']);
  // glow off: lights only
  assert.deepEqual(sceneLights({ statics, frames: LIGHT_FRAMES, W, H, N, reach: 4, glow: false }).glow, []);
  // no light: a warning, the glow stays
  const none = sceneLights({ statics, frames: [[], [], [], []], W, H, N });
  assert.equal(none.lights.length, 0);
  assert.match(none.warnings[0], /no light/);
  assert.equal(none.glow.length, 2);
  // the check image shows only glow at full brightness
  const im = lightsImage(dec.elements, L.glow, L.lights, W, H);
  assert.deepEqual([...im.data.subarray((7 * W + 20) * 4, (7 * W + 20) * 4 + 3)], GL);
  assert.deepEqual([...im.data.subarray((11 * W + 23) * 4, (11 * W + 23) * 4 + 3)], B.map((v) => Math.floor(v / 3)));
  // scrolling scenes crop glow like its element
  const cr = cropGlowForScroll(L.glow, W, 16, 2);
  assert.equal(cr.glow.every((x) => x.kind === 'glow'), true);
});

test('no emissive view = the decomposition of before (no glowPx), and the default static env is unchanged', () => {
  const plain = decompose(false);
  assert.equal(plain.elements.some((e) => 'glowPx' in e), false);
  assert.deepEqual(STATIC_ENV, { lights: { breath: 0 } });
  assert.deepEqual(RUNTIME_HALO_ENV, { lights: { breath: 0 }, bloom: { enabled: false } });
});

async function packLit(encodePNG) {
  const dec = decompose();
  const L = sceneLights({ statics: dec.elements.filter((e) => e.kind === 'static'), frames: LIGHT_FRAMES, W, H, N, reach: 4 });
  return makeSceneManifest(LIT, dec.elements, { encodePNG, palette: [0x0a141e], engine: { version: '0.2.0+pxa.8', hash: 'sha256:' + '1'.repeat(64) }, gpu: 'vulkan', lights: L.lights, glow: L.glow });
}

test('manifest: lights and glow only when asked for, valid contract, glow textures with stable sprite ids', async () => {
  const fake = (im) => Buffer.from(`png:${im.width}x${im.height}:${Buffer.from(im.data).toString('base64')}`);
  const dec = decompose(false);
  const off = makeSceneManifest(MODEL, dec.elements, { encodePNG: fake, palette: [0x0a141e], engine: { version: '0.2.0+pxa.8', hash: 'sha256:' + '1'.repeat(64) }, gpu: 'vulkan' });
  assert.equal('lights' in off.manifest || 'glow' in off.manifest || 'halo' in off.manifest, false, 'off = no new keys');
  const p = await packLit(fake), m = p.manifest;
  assert.equal(m.halo, 'baked');
  assert.deepEqual(m.glow.map((g) => [g.id, g.of, g.light ?? null, g.texture, g.sprite, g.order]), [
    ['back__glow', 'back', null, 'yard__back__glow.png', 'yard__back__glow', 0],
    ['front__glow__lantern', 'front', 'lantern', 'yard__front__glow__lantern.png', 'yard__front__glow__lantern', 2]]);
  assert.equal(m.textures.length, m.layers.length + 2);
  for (const t of m.textures) for (const s of t.sprites) assert.equal(s.id, spriteId('yard', s.name));
  assert.deepEqual(sceneManifestProblems(m), []);
  assert.equal(verifySceneIntegrity(JSON.parse(p.text)), true);
  const bad = structuredClone(m);
  bad.lights[0].glow.push('nope');
  bad.lights.push({ ...bad.lights[1] });
  bad.glow[0].of = 'cart';
  const P = sceneManifestProblems(bad);
  assert.ok(P.some((x) => /glow nope/.test(x)) && P.some((x) => /light id "moon" twice/.test(x)) && P.some((x) => /unknown static layer/.test(x)), P.join('\n'));
});

test('spec: lights true / object, halo values, off by default (source hash of a spec without it is unchanged)', () => {
  const d = tmpDir('scene-lights-spec'), a = path.join(d, 'assets', 'yard');
  fs.mkdirSync(a, { recursive: true });
  fs.writeFileSync(path.join(a, 'main.js'), '// page\n');
  const ws = { dir: d, defaults: { ppu: 32, padding: 1, maxTextureSize: 4096 } };
  const SPEC = { schema: 1, id: 'yard', type: 'scene', size: [64, 32], loop: { seconds: 2, fps: 10 } };
  writeJSON(path.join(a, 'asset.json'), SPEC);
  const m0 = loadScene(ws, 'yard');
  assert.equal(m0.lights, null);
  writeJSON(path.join(a, 'asset.json'), { ...SPEC, lights: true });
  assert.deepEqual(loadScene(ws, 'yard').lights, { halo: 'baked', glow: true, reach: 16 });
  writeJSON(path.join(a, 'asset.json'), { ...SPEC, lights: { halo: 'runtime', glow: false, reach: 8, notes: 'n' } });
  const m2 = loadScene(ws, 'yard');
  assert.deepEqual(m2.lights, { halo: 'runtime', glow: false, reach: 8 });
  assert.notEqual(m2.sourceHash, m0.sourceHash);
  assert.equal(m0.lightHash, m0.sourceHash, 'no lights: props see the same scene hash as before');
  assert.equal(m2.lightHash, m0.sourceHash, 'turning lights on does not rebuild the props built in this light');
  for (const bad of [{ halo: 'soft' }, false, { extra: 1 }]) {
    writeJSON(path.join(a, 'asset.json'), { ...SPEC, lights: bad });
    assert.throws(() => loadScene(ws, 'yard'), (e) => e.code === EXIT.USAGE, JSON.stringify(bad));
  }
});

test('Unity fixture Fixtures~/scene_lit is what the decomposition writes (PXA_UPDATE_FIXTURE=1 rewrites it)', async () => {
  const png = await import(pathToFileURL(path.join(REPO, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);
  const p = await packLit((im, o) => png.encodePNG(im, o));
  const dir = path.join(REPO, 'unity/com.pixelcoreunity.pxa/Tests/Editor/Fixtures~/scene_lit');
  assert.equal(p.manifest.generator.version, PXA_VERSION);
  assert.ok(verifySceneIntegrity(p.manifest));
  assert.equal(p.text, canonicalJSON(p.manifest));
  // 기존 Unity 견본을 유지하면서 생성기 버전 외에는 바이트 단위로 비교한다.
  const { integrity, ...fixture } = JSON.parse(p.text);
  fixture.generator.version = '0.1.0';
  fixture.integrity = jsonHash(fixture);
  const want = [...p.files.map((f) => [f.file, Buffer.from(f.bytes)]), ['yard.pxa.json', Buffer.from(canonicalJSON(fixture))]];
  if (process.env.PXA_UPDATE_FIXTURE === '1') {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    for (const [f, b] of want) fs.writeFileSync(path.join(dir, f), b);
  }
  assert.deepEqual(fs.readdirSync(dir).sort(), want.map(([f]) => f).sort());
  for (const [f, b] of want) assert.ok(fs.readFileSync(path.join(dir, f)).equals(b), `${f} differs from the generated fixture`);
});

test('engine defaults and limits: radius 64 x unit, non-numbers, long duplicate names stay ids; scroll crop recounts glow', () => {
  assert.equal(defaultRadius(640, 360), 64);
  assert.equal(defaultRadius(1280, 720), 128);
  const long = 'a'.repeat(48);
  const fr = [[{ name: long, x: 1, y: 1 }, { name: long, x: 2, y: 2 }]];
  const { tracks, warnings } = trackLights(fr, 1);
  assert.deepEqual(tracks.map((t) => t.id), [long, `${'a'.repeat(46)}_2`]);
  assert.ok(tracks.every((t) => t.id.length <= 48 && /^[a-z][a-z0-9]*(_[a-z0-9]+)*$/.test(t.id)));
  assert.equal(warnings.length, 1);
  // an unnamed light first seen on a later frame still warns (once)
  assert.equal(trackLights([[], [{ x: 0, y: 0 }], [{ x: 0, y: 0 }]], 3).warnings.length, 1);
  const L = sceneLights({ statics: [], frames: [[{ name: 'lamp', x: 3, y: 3, intensity: 'x' }]], W: 1280, H: 720, N: 1 });
  assert.equal(L.lights[0].radius, 128, 'default radius of the frame');
  assert.equal(L.lights[0].intensity, 1, 'a non-number intensity is the engine default');
  // scroll crop: a glow whose px all fall outside the camera's reach is dropped even when its box is inside, px recounted
  const cell = (w, h, on) => { const data = new Uint8Array(w * h * 4); for (const [x, y] of on) data[(y * w + x) * 4 + 3] = 255; return { width: w, height: h, data }; };
  const glow = [
    { id: 'a__glow', of: 'a', kind: 'glow', parallax: [1, 1], cells: [cell(40, 1, [[0, 0], [39, 0]])], at: [0, 0], px: 2 },
    { id: 'b__glow', of: 'b', kind: 'glow', parallax: [1, 1], cells: [cell(2, 1, [[0, 0]])], at: [50, 0], px: 1 },
  ];
  const c = cropGlowForScroll(glow, 100, 60, 20, ['a']);
  assert.deepEqual(c.dropped.sort(), ['b__glow']);
  assert.ok(c.glow.every((g) => g.px >= 1));
});
