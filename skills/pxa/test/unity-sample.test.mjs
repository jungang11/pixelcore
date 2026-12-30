// unity-sample/ (the Unity project of this repository) stays a true copy of what it shows: its workspace holds the same
// specs as examples/, its imported package sample is the package's Samples~, it lists registry packages and the
// local PXA package only, and its generated sheets are the ones pxa wrote (integrity).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO, readJSON } from './helpers.mjs';
import { decodePNG } from '../engine-0.3/scripts/lib/png.mjs';
import { normalsOf } from '../scripts/lib/normals.mjs';

const SAMPLE = path.join(REPO, 'unity-sample');
const text = (f) => fs.readFileSync(f, 'latin1').replace(/\r\n/g, '\n');
const files = (d, rel = '') => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(d, `${rel}${e.name}/`) : [rel + e.name])).sort();

test('unity-sample: the workspace specs are the examples (examples/sd-hero, examples/scenes, examples/vfx)', () => {
  const ws = path.join(SAMPLE, 'ArtSource/pxa');
  for (const id of fs.readdirSync(path.join(ws, 'assets'))) {
    const src = ['sd-hero', 'scenes', 'vfx'].map((w) => path.join(REPO, 'examples', w, 'assets', id)).find((d) => fs.existsSync(d));
    assert.ok(src, `${id}: not an example`);
    assert.deepEqual(files(path.join(ws, 'assets', id)), files(src), id);
    for (const f of files(src)) assert.equal(text(path.join(ws, 'assets', id, f)), text(path.join(src, f)), `${id}/${f}`);
  }
});

const pkg = path.join(REPO, 'unity/com.pixelcoreunity.pxa');
const { displayName, version, samples } = readJSON(path.join(pkg, 'package.json'));
for (const sample of samples) test(`unity-sample: ${sample.displayName} matches ${sample.path}`, () => {
  const src = path.join(pkg, sample.path);
  const dir = path.join(SAMPLE, 'Assets/Samples', displayName, version, sample.displayName);
  assert.deepEqual(files(dir), files(src));
  for (const f of files(src)) assert.equal(text(path.join(dir, f)), text(path.join(src, f)), f);
});

test('Firelight의 벽과 바닥은 PXA가 만든 노멀 맵을 사용한다', () => {
  const dir = path.join(pkg, 'Samples~/Firelight');
  const image = (name) => decodePNG(fs.readFileSync(path.join(dir, name)));
  const { data, width, height } = image('Hearth.png');
  assert.deepEqual(image('Hearth__normal.png'), { width, height, data: normalsOf(data, width, height) });
  const guid = /^guid: (\w+)/m.exec(text(path.join(dir, 'Hearth__normal.png.meta')))[1];
  const meta = text(path.join(dir, 'Hearth.png.meta'));
  assert.ok(meta.includes(guid) && meta.includes('_NormalMap'));
});

test('unity-sample: nothing of a game made in the working project, not even a name in a list', () => {
  const name = /(?<![A-Za-z0-9])(dungeon|enemy|elite|boss|obj)_[a-z]/;
  const bad = files(SAMPLE).filter((f) => name.test(path.basename(f)) || (/\.(asset|unity|prefab|json|cs|md|controller|anim)$/.test(f) && name.test(fs.readFileSync(path.join(SAMPLE, f), 'utf8'))));
  assert.deepEqual(bad, []);
});

test('unity-sample: no file by others (fonts, audio, models)', () => {
  const bad = files(path.join(SAMPLE, 'Assets')).filter((f) => /\.(ttf|otf|wav|mp3|ogg|fbx|psd|unitypackage)(\.meta)?$/i.test(f));
  assert.deepEqual(bad, []);
});

test('unity-sample: registry packages plus the local PXA package; build scenes exist', () => {
  const deps = readJSON(path.join(SAMPLE, 'Packages/manifest.json')).dependencies;
  for (const [k, v] of Object.entries(deps)) {
    if (k === 'com.pixelcoreunity.pxa') assert.ok(fs.existsSync(path.join(SAMPLE, 'Packages', v.replace(/^file:/, ''), 'package.json')), v);
    else assert.match(v, /^\d+\.\d+\.\d+/, `${k}: ${v} is not a registry version`);
  }
  const scenes = [...text(path.join(SAMPLE, 'ProjectSettings/EditorBuildSettings.asset')).matchAll(/path: (\S+)\n {4}guid: (\S+)/g)];
  assert.ok(scenes.length >= 2);
  for (const [, p, guid] of scenes) assert.ok(text(path.join(SAMPLE, p + '.meta')).includes(guid), p);
});
