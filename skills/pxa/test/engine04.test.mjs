// SPDX-License-Identifier: MIT
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { tmpDir } from './helpers.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { engineStatus, engineUpdate } from '../scripts/lib/engine-cmd.mjs';
import { loadEngine, localPatches } from '../scripts/lib/engine.mjs';

test('명시한 경우에만 프로젝트 엔진을 전환하고 재고정과 비교에서도 계열을 유지한다', async () => {
  const dir = tmpDir('engine04');
  initWorkspace(dir);
  assert.equal(engineStatus(dir).pinned.version, '0.4.0+pxa.9');
  initWorkspace(dir, { engine: '0.3', updateEngine: true });
  initWorkspace(dir, { updateEngine: true });
  const first = engineStatus(dir).pinned;
  assert.equal(first.version, '0.3.0+pxa.9');
  assert.throws(() => initWorkspace(dir, { engine: '0.4' }), /--update-engine/);
  assert.throws(() => initWorkspace(dir, { engine: '0.5', updateEngine: true }), /--engine/);
  assert.equal(engineStatus(dir).pinned.hash, first.hash);
  initWorkspace(dir, { engine: '0.4', updateEngine: true });
  initWorkspace(dir, { updateEngine: true });
  const status = engineStatus(dir);
  assert.equal(status.pinned.version, '0.4.0+pxa.9');
  assert.ok(status.current);
  assert.ok((await engineUpdate(dir, [])).current);
  const { E, dir: pinned } = await loadEngine(dir);
  assert.equal(localPatches(pinned).length, 9);
  for (const [file, name] of [['lobes.js', 'createLobes'], ['marks.js', 'createMarks']]) {
    const module = await import(pathToFileURL(path.join(pinned, file)).href);
    assert.equal(typeof module[name], 'function', name);
  }
  for (const name of ['createBiped', 'createPlan', 'createQuadruped', 'cloudField'])
    assert.equal(typeof E[name], 'function', name);
});
