// Old workspaces render as they did (E-39): the example of commit 1ec5dac (before D-22 / D-24: meadow style with
// proportion "sd", hero with a sword in front / side / back, wolf) and the same assets on a style with no tier and no
// proportion. The fixture holds the sha256 of every sprite's RGBA as that commit's own pxa + engine drew it.
//
// Regenerate (only when the old commit should be read differently, never to make a change pass):
//   PXA_UPDATE_LEGACY=1 node --test skills/pxa/test/legacy.test.mjs
// That checks out commit 1ec5dac in a temporary git worktree, runs ITS `pxa init` + `pxa build --all` on a copy of
// fixtures/legacy-ws, and writes fixtures/legacy-upstream.json.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { build } from '../scripts/lib/build.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { decodePNG } from '../../pixelcore/scripts/lib/png.mjs';
import { HERE, REPO, tmpDir, readJSON, writeJSON } from './helpers.mjs';

const OLD = '1ec5dac';
const WS = path.join(HERE, 'fixtures/legacy-ws');
const FIXTURE = path.join(HERE, 'fixtures/legacy-upstream.json');
const IDS = ['hero', 'hero_bare', 'wolf', 'wolf_bare'];

/** sprite name → sha256 of its cell RGBA, from a built workspace */
function sprites(ws, id) {
  const dir = path.join(ws, 'build/out', id), m = readJSON(path.join(dir, `${id}.pxa.json`));
  const img = decodePNG(fs.readFileSync(path.join(dir, `${id}.png`)));
  return Object.fromEntries(m.sprites.map((s) => {
    const [x, y, w, h] = s.rect, hash = crypto.createHash('sha256');
    hash.update(Buffer.from(`${w}x${h} ${s.pivot.join(',')}\n`));
    for (let r = 0; r < h; r++) hash.update(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4));
    // the sprite name without the asset id, so hero and hero_bare compare directly
    return [s.name.slice(id.length + 2), hash.digest('hex')];
  }));
}

const copyWs = (tag) => { const d = path.join(tmpDir(tag), 'ws'); fs.cpSync(WS, d, { recursive: true }); return d; };

function generate() {
  const wt = path.join(tmpDir('legacy-wt'), 'old');
  const git = (...a) => execFileSync('git', a, { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('worktree', 'add', '--detach', wt, OLD);
  try {
    const ws = copyWs('legacy-old'), pxa = path.join(wt, 'skills/pxa/scripts/pxa.mjs');
    execFileSync(process.execPath, [pxa, 'init', ws], { stdio: 'pipe' });
    execFileSync(process.execPath, [pxa, 'build', '--all', '-C', ws], { stdio: 'pipe' });
    writeJSON(FIXTURE, { note: 'PXA_UPDATE_LEGACY=1 node --test skills/pxa/test/legacy.test.mjs rewrites this file', commit: OLD,
      assets: Object.fromEntries(['hero', 'wolf'].map((id) => [id, sprites(ws, id)])) });
  } finally { git('worktree', 'remove', '--force', wt); }
}

test(`legacy styles: the ${OLD} example (sd, sword) and a style with no tier / proportion draw every sprite as ${OLD} did`, async () => {
  if (process.env.PXA_UPDATE_LEGACY === '1') generate();
  const want = readJSON(FIXTURE);
  assert.equal(want.commit, OLD);
  const ws = copyWs('legacy-new');
  initWorkspace(ws);
  const r = await build(ws, [], { all: true });
  assert.deepEqual(r.results.map((x) => [x.id, x.ok]), IDS.map((id) => [id, true]), JSON.stringify(r.results.map((x) => x.error ?? x.details)));
  for (const id of ['hero_bare', 'wolf_bare']) {
    assert.ok(r.results.find((x) => x.id === id).warnings.some((w) => /no tier and no proportion: read as the old default "sd"/.test(w)), `${id} warns`);
  }
  for (const id of IDS) {
    const got = sprites(ws, id), exp = want.assets[id.replace('_bare', '')];
    assert.deepEqual(Object.keys(got), Object.keys(exp), `${id}: sprite names`);
    const differ = Object.keys(exp).filter((k) => got[k] !== exp[k]);
    assert.deepEqual(differ, [], `${id}: sprites drawn differently from ${OLD}`);
  }
  // the front attack holds the sword (the frames a z change of the blade would move)
  assert.ok(Object.keys(want.assets.hero).some((k) => k.startsWith('attack__front__')));
});
