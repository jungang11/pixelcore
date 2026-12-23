// body.patches (scripts/lib/patch.mjs): text drawings stamped on the hd biped at a joint.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, loadAsset } from '../scripts/lib/spec.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { expandKeys } from '../scripts/lib/tween.mjs';
import { REPO, exampleWorkspace, readJSON, writeJSON } from './helpers.mjs';

const PILOT = path.join(REPO, 'Docs/Project/spikes/s5/hero_drawn/asset.json');
const ws = (edit) => exampleWorkspace('sd-hero', (d) => {
  const a = readJSON(PILOT); if (edit) edit(a);
  fs.mkdirSync(path.join(d, 'assets/hero_drawn')); writeJSON(path.join(d, 'assets/hero_drawn/asset.json'), a);
});
const frame = (r, anim, view, i = 0) => r.rows[r.model.rows.findIndex((x) => x.anim.name === anim && x.view === view)].frames[i].data;

test('patches: the drawn hero passes every gate and quality measure; three views and a blink differ; the legs are the rig\'s', async () => {
  const S = loadWorkspace(ws()), a = await renderAsset(S, 'hero_drawn'), b = await renderAsset(S, 'hero64');
  assert.deepEqual((a.gates ?? []).filter((g) => (g.ok ?? g.pass) === false), []);
  assert.deepEqual(Object.entries(a.quality.q).filter(([, q]) => q.ok === false), []);
  const views = ['front', 'side', 'back'].map((v) => Buffer.from(frame(a, 'idle', v)));
  assert.ok(!views[0].equals(views[1]) && !views[0].equals(views[2]) && !views[1].equals(views[2]));
  const [w, h] = a.model.cell, legs = (r) => Buffer.from(frame(r, 'walk', 'side', 3)).subarray(w * (h - 28) * 4);
  assert.ok(legs(a).equals(legs(b)), 'the lower body is untouched');
  assert.ok(!Buffer.from(frame(a, 'idle', 'front', 5)).equals(views[0]), 'eyes closed on the blink frame');
});

test('patches: a wrong key, step, row length or tier is a spec error that names its place', () => {
  const fails = (edit, re) => assert.throws(() => loadAsset(loadWorkspace(ws(edit)), 'hero_drawn'), (e) => (e.details ?? []).some((d) => re.test(d)) || assert.fail(JSON.stringify(e.details)));
  fails((a) => { a.body.patches[0].keys.a = 'hair_brown:9'; }, /patches\[0\]\.keys\.a.*0\.\.3/);
  fails((a) => { a.body.patches[0].keys.a = 'nope:0'; }, /patches\[0\]\.keys\.a/);
  fails((a) => { a.body.patches[0].views.front.rows[3] += '.'; }, /views\.front\.rows\[3\]/);
  fails((a) => { a.body.patches[1].views.side.rows[0] = 'Z'.repeat(18); }, /"Z" is not in keys/);
  fails((a) => { a.style = 'seaside'; }, /patches.*tier hd/);
});

test('tween: eased in-betweens between keys (count, ends kept, a strike speeds up, null hands, a loop closes)', () => {
  const k = [{ bow: 0, hands: [0, 0.5, null, null], tween: 3, ease: 'in' }, { bow: 1, hands: [0.4, 0.5, 0.1, 0.4], dur: 2, smear: 1 }];
  const e = expandKeys(k, false);
  assert.equal(e.length, 5);
  assert.deepEqual([e[0].bow, e[4].bow, e[4].dur, e[4].smear], [0, 1, 2, 1]);
  const step = e.slice(1).map((x, i) => x.bow - e[i].bow);
  assert.ok(step.every((s, i) => !i || s > step[i - 1]), `ease in speeds up: ${step}`);
  assert.deepEqual(e[1].hands.slice(2), [null, null]);
  assert.ok(e.every((x) => x.tween === undefined && x.ease === undefined));
  assert.equal(expandKeys([{ bow: 0, tween: 1 }, { bow: 1, tween: 1 }], true).length, 4);
  const plain = [{ bow: 0 }, { bow: 1 }];
  assert.equal(expandKeys(plain, false), plain, 'without tween nothing is copied or changed');
});

test('adventurer: stance, streaming cape, sheathed sword and tweened attack pass every gate and quality measure', async () => {
  const dir = path.join(REPO, 'Docs/Project/spikes/s5/adventurer');
  const S = loadWorkspace(exampleWorkspace('sd-hero', (d) => {
    fs.mkdirSync(path.join(d, 'assets/adventurer')); fs.copyFileSync(path.join(dir, 'asset.json'), path.join(d, 'assets/adventurer/asset.json'));
    fs.copyFileSync(path.join(dir, 'adventure_hd.json'), path.join(d, 'styles/adventure_hd.json'));
  }));
  const r = await renderAsset(S, 'adventurer');
  assert.deepEqual((r.gates ?? []).filter((g) => (g.ok ?? g.pass) === false), []);
  assert.deepEqual(Object.entries(r.quality.q).filter(([, q]) => q.ok === false), []);
  const atk = r.model.anims.find((a) => a.name === 'attack');
  assert.ok(atk.frames > r.model.spec.animations.find((a) => a.name === 'attack').motion.keys.length, 'in-betweens were made');
  // the cape trails: its rear edge reaches farther behind in a run than standing
  const [w, h] = r.model.cell, rear = (anim, i) => { const d = frame(r, anim, 'side', i); for (let x = 0; x < w; x++) for (let y = 70; y < h - 12; y++) if (d[(y * w + x) * 4 + 3]) return x; return w; };
  assert.ok(rear('run', 3) < rear('walk', 3), `run ${rear('run', 3)} walk ${rear('walk', 3)}`);
});
