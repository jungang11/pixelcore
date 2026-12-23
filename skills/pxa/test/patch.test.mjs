// body.patches (scripts/lib/patch.mjs): text drawings stamped on the hd biped at a joint.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, loadAsset } from '../scripts/lib/spec.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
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
