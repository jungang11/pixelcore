// Body plans and motions the example does not cover: createPlan, tiny, run / states / custom, drawn facing, 3/4 view.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { build } from '../scripts/lib/build.mjs';
import { decodePNG } from '../../pixelcore/scripts/lib/png.mjs';
import { EXIT } from '../scripts/lib/util.mjs';
import { exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

const asset = (d, id, a) => { fs.mkdirSync(path.join(d, 'assets', id), { recursive: true }); writeJSON(path.join(d, 'assets', id, 'asset.json'), { schema: 1, id, type: 'character', ...a }); };

let W;
test.before(async () => {
  W = exampleWorkspace('sd-hero', (d) => {
    const sf = path.join(d, 'styles/meadow.json'), st = readJSON(sf);
    st.ramps.hide = { keys: ['#101a0c', '#22381a', '#3c5a2a', '#648a44', '#9ec070'], steps: 5 };
    st.ramps.pad = { keys: ['#1a1008', '#3a2410', '#5c3c1c', '#86603a'], steps: 4 };
    writeJSON(sf, st);
    asset(d, 'walker', { cell: [64, 48], pivot: [32, 46], body: { plan: 'plan', options: { scale: 0.5,
      body: { ramp: 'hide', v: 30, ru: 28, rv: 21, across: 1.3, tilt: 0.12 }, head: { ramp: 'hide', u: 22, v: 12, ru: 17, rv: 14, across: 1.45 },
      eyes: { u: 9, v: 12, spread: 12, w: 3, h: 3, glint: '#f4f0d8' },
      limbs: [{ kind: 'leg', ramp: 'hide', at: [-18, -10, 22], len: [16, 16], bend: 1, r: [10, 6, 4], foot: [14, 4], footRamp: 'pad', home: 6 },
        { kind: 'leg', ramp: 'hide', at: [18, -12, 18], len: [11, 11], bend: -1, r: [6, 4.4, 3.6], foot: [8, 3.2], footRamp: 'pad', home: 4 }],
      gait: { table: 'walk', stance: 0.7, halfStride: 10, lift: 5, bob: 1 } } },
      animations: [{ name: 'idle', fps: 6, motion: { kind: 'stand' } }, { name: 'walk', fps: 12, motion: { kind: 'walk' } }] });
    asset(d, 'crowd', { cell: [16, 16], pivot: [8, 15], body: { plan: 'tiny', ramps: { skin: 'skin', top: 'top', legs: 'legs', hair: 'hair' } },
      animations: [{ name: 'idle', frames: 1, fps: 1, motion: { kind: 'stand' } }, { name: 'walk', frames: 4, fps: 8, motion: { kind: 'walk' } }] });
    asset(d, 'runner', { cell: [56, 52], pivot: [24, 48], views: ['side', 'threeQuarter'], facing: { flip: 'drawn' }, module: 'asset.js',
      body: { plan: 'biped', ramps: { skin: 'skin', top: 'top', legs: 'legs', hair: 'hair' } },
      animations: [{ name: 'idle', fps: 6, motion: { kind: 'stand', blink: [2] } }, { name: 'run', fps: 12, views: ['side'], motion: { kind: 'run' } },
        { name: 'jump', fps: 10, views: ['side'], motion: { kind: 'states', seq: ['anticipate', 'rise', 'apex', { state: 'fall', dur: 2 }, 'land'] } },
        { name: 'wave', frames: 4, fps: 8, views: ['side'], motion: { kind: 'custom' } }] });
    fs.writeFileSync(path.join(d, 'assets/runner/asset.js'),
      "export function pose(R, anim, i, n) { const p = R.pose; p.legs = 'stand'; p.yaw = NaN; p.turn = anim.facing === 'l' ? -1 : 1;\n" +
      '  p.hands[0] = 0.3 * R.H; p.hands[1] = (0.7 + 0.15 * Math.sin(2 * Math.PI * i / n)) * R.H; }\n');
  });
});

test('plan, tiny, run / states / custom and drawn facing build with every gate passing', async () => {
  const r = await build(W, ['walker', 'crowd', 'runner'], {});
  assert.equal(r.exit, EXIT.OK, JSON.stringify(r.results.map((x) => [x.id, x.error, x.details])));
  const m = readJSON(path.join(W, 'build/out/runner/runner.pxa.json'));
  assert.deepEqual(m.animations.map((a) => a.clip).slice(0, 4), ['idle__side__r', 'idle__side__l', 'idle__threeQuarter__r', 'idle__threeQuarter__l']);
  assert.equal(m.animations.find((a) => a.clip === 'jump__side__r').frames[3].dur, 2);
  assert.equal(m.animations.find((a) => a.clip === 'run__side__l').facing, 'l');
});

test('drawn left = right mirrored about the pivot edge and shifted 1 px (S0, D-16)', () => {
  const m = readJSON(path.join(W, 'build/out/runner/runner.pxa.json'));
  const img = decodePNG(fs.readFileSync(path.join(W, 'build/out/runner/runner.png')));
  const by = Object.fromEntries(m.sprites.map((s) => [s.name, s]));
  const a = (s, x, y) => { const [sx, sy, w, h] = s.rect; return x >= 0 && x < w && y < h ? img.data[((sy + y) * img.width + sx + x) * 4 + 3] > 0 : false; };
  for (const clip of m.animations.filter((x) => x.facing === 'r')) {
    const left = m.animations.find((x) => x.clip === clip.clip.replace(/__r$/, '__l'));
    clip.frames.forEach((f, i) => {
      const R = by[f.sprite], L = by[left.frames[i].sprite], [, , w, h] = R.rect;
      let diff = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a(R, 2 * R.pivot[0] - x, y) !== a(L, x, y)) diff++;
      assert.equal(diff, 0, `${clip.clip}#${i}`);
    });
  }
});

test('custom module: Math.random is refused (exit 2)', async () => {
  fs.appendFileSync(path.join(W, 'assets/runner/asset.js'), 'export const noise = () => Math.random();\n');
  const r = await build(W, ['runner'], { write: false });
  assert.equal(r.exit, EXIT.USAGE);
  assert.match(r.results[0].error, /Math\.random/);
});
