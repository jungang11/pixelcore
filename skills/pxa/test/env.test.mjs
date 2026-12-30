import test from 'node:test';
import assert from 'node:assert/strict';
import { chromeCandidates, gpuOrder, gpuHint, nodeOk } from '../scripts/lib/env.mjs';
import { engineHash, listFiles, upstream } from '../scripts/lib/engine.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { tmpDir } from './helpers.mjs';

test('Chrome candidates: Windows standard installs incl. Edge, env override first', () => {
  // placeholder roots stand for %ProgramFiles%, %ProgramFiles(x86)%, %LocalAppData%
  const env = { PROGRAMFILES: '<pf>', 'PROGRAMFILES(X86)': '<pf86>', LOCALAPPDATA: '<lad>', CHROME: '<custom>\\chrome.exe' };
  const { paths, names } = chromeCandidates({ platform: 'win32', env, home: '<home>' });
  const chrome = (root) => `${root}\\Google\\Chrome\\Application\\chrome.exe`, edge = (root) => `${root}\\Microsoft\\Edge\\Application\\msedge.exe`;
  assert.equal(paths[0], '<custom>\\chrome.exe');
  for (const r of ['<pf>', '<pf86>', '<lad>']) assert.ok(paths.includes(chrome(r)), r);
  assert.ok(paths.includes(edge('<pf86>')));
  assert.ok(paths.indexOf(chrome('<pf>')) < paths.indexOf(edge('<pf86>')), 'Chrome before Edge');
  assert.ok(names.includes('msedge.exe'));
});

test('Chrome candidates: macOS and Linux', () => {
  const mac = chromeCandidates({ platform: 'darwin', env: {}, home: '/U' }).paths;
  assert.ok(mac.includes('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'));
  assert.ok(mac.includes('/U/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'));
  assert.ok(mac.some((p) => p.includes('Microsoft Edge')));
  const lin = chromeCandidates({ platform: 'linux', env: {}, home: '/h' }).paths;
  assert.ok(lin.includes('/usr/bin/google-chrome'));
  assert.ok(lin.includes('/snap/bin/chromium'));
});

test('GPU backend order: Windows vulkan then swiftshader; PX_GPU first', () => {
  assert.deepEqual(gpuOrder('win32', {}), ['vulkan', 'swiftshader']);
  assert.deepEqual(gpuOrder('darwin', {}), ['metal', 'swiftshader']);
  assert.deepEqual(gpuOrder('linux', { PX_GPU: 'swiftshader' }), ['swiftshader', 'hardware']);
  assert.deepEqual(gpuOrder('win32', { PX_GPU: 'auto' }), ['vulkan', 'swiftshader']);
  assert.match(gpuHint('vulkan', 'win32'), /\$env:PX_GPU="vulkan".*set PX_GPU=vulkan/);
  assert.match(gpuHint('metal', 'darwin'), /export PX_GPU=metal/);
});

test('node version gate', () => {
  assert.equal(nodeOk('22.0.0'), true);
  assert.equal(nodeOk('20.11.1'), false);
});

test('engine hash: LF-normalised, path ordered, dot-folders skipped', () => {
  const a = tmpDir('hash'), b = tmpDir('hash');
  fs.mkdirSync(path.join(a, 'x')); fs.mkdirSync(path.join(b, 'x'));
  fs.writeFileSync(path.join(a, 'x/m.js'), 'a\nb\n'); fs.writeFileSync(path.join(b, 'x/m.js'), 'a\r\nb\r\n');
  fs.mkdirSync(path.join(b, '.omc')); fs.writeFileSync(path.join(b, '.omc/state.json'), '{}');
  assert.equal(engineHash(a), engineHash(b));
  assert.deepEqual(listFiles(b), ['x/m.js']);
  fs.writeFileSync(path.join(b, 'x/m.js'), 'a\nc\n');
  assert.notEqual(engineHash(a), engineHash(b));
  assert.match(upstream().version, /^\d+\.\d+\.\d+/);
});

test('D-40 보존본을 고정해도 기존 프로젝트의 버전과 해시가 유지된다', async () => {
  const { pinEngine } = await import('../scripts/lib/engine.mjs');
  const { version, hash } = pinEngine(tmpDir('frozen'), '0.3');
  assert.equal(version, '0.3.0+pxa.9');
  assert.equal(hash, 'sha256:96a353e7599fd333ea8d3a8c191d30990573bb33bd5ac4800b224c475c1d97cb');
});
