import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { layout, verifyIntegrity, checkManifestNumbers } from '../scripts/lib/pack.mjs';
import { canonicalJSON, compactJSON, spriteId, jsonHash, pixelHash, lf } from '../scripts/lib/util.mjs';

const model = (cell, padding, rows) => ({ cell, padding, rows: rows.map((n) => ({ anim: { frames: n } })) });

test('layout: 05 §5.2 example 48x48, padding 1, 8 frames, 3 rows = 393x148', () => {
  const L = layout(model([48, 48], 1, [4, 8, 3]));
  assert.equal(L.width, 393);
  assert.equal(L.height, 148);
  assert.deepEqual(L.rect(0, 0), [1, 1, 48, 48]);
  assert.deepEqual(L.rect(1, 7), [1 + 7 * 49, 1 + 49, 48, 48]);
  assert.deepEqual(L.rect(2, 2), [99, 99, 48, 48]);
});

test('layout: padding 0 and non-square cells', () => {
  const L = layout(model([56, 40], 0, [4, 8]));
  assert.equal(L.width, 8 * 56);
  assert.equal(L.height, 80);
  assert.deepEqual(L.rect(1, 3), [168, 40, 56, 40]);
  const P = layout(model([56, 40], 2, [1]));
  assert.deepEqual([P.width, P.height], [60, 44]);
});

test('sprite id = md5("pxa/" + asset + "/" + name), stable', () => {
  const want = crypto.createHash('md5').update('pxa/hero/hero__idle__0').digest('hex');
  assert.equal(spriteId('hero', 'hero__idle__0'), want);
  assert.equal(spriteId('hero', 'hero__idle__0'), 'b58af4d7165006778c0c81163011cbce');   // frozen: Unity fileIDs follow from it
  assert.notEqual(spriteId('hero', 'hero__idle__1'), want);
  assert.match(spriteId('a', 'b'), /^[0-9a-f]{32}$/);
});

test('canonical JSON: sorted keys, LF, -0, inline short primitive containers', () => {
  const t = canonicalJSON({ b: 1, a: [1, 2], c: { z: -0, y: 'x' }, d: [{ k: 1 }] });
  assert.equal(t, '{\n  "a": [1, 2],\n  "b": 1,\n  "c": { "y": "x", "z": 0 },\n  "d": [\n    { "k": 1 }\n  ]\n}\n');
  assert.ok(!t.includes('\r'));
  assert.equal(jsonHash({ a: 1, b: 2 }), jsonHash({ b: 2, a: 1 }));
  assert.throws(() => canonicalJSON({ a: NaN }));
});

test('hash input is the compact canonical JSON (JCS-like), independent of the pretty format', () => {
  assert.equal(compactJSON({ b: [1, 2.5, -0, 'x"y'], a: { d: null, c: true }, e: undefined, 'é': 1 }), '{"a":{"c":true,"d":null},"b":[1,2.5,0,"x\\"y"],"é":1}');
  assert.equal(compactJSON({ n: 1e21, m: 0.1 }), '{"m":0.1,"n":1e+21}');   // JSON.stringify number text
  // frozen: a C# importer reproduces exactly this
  assert.equal(jsonHash({ b: 2, a: [1, 'x'] }), 'sha256:8cbd548a32262b76a6536efe4e7ba86a0e811fcd0475d83a43e10acd0615aa37');
  // the pretty format may inline or not: the hash does not change
  const long = { k: Array.from({ length: 40 }, (_, i) => i) };
  assert.ok(canonicalJSON(long).split('\n').length > 3);
  assert.equal(jsonHash(JSON.parse(canonicalJSON(long))), jsonHash(long));
});

test('pretty canonical JSON: inline when inline text + indent <= 100 (the key is not counted)', () => {
  const k = 'k'.repeat(60), ones = (n) => Array.from({ length: n }, () => 1);   // "[1, 1, …]" is 3n characters
  assert.equal(canonicalJSON({ [k]: ones(32) }).split('\n').length, 4);        // 96 + indent 2 = 98: one line
  assert.equal(canonicalJSON({ [k]: ones(33) }).split('\n').length, 3 + 2 + 33); // 99 + 2 = 101: one item per line
});

test('integrity survives formatting and CRLF, catches edits', () => {
  const m = { format: 'pxa-sheet', schema: 1, texture: { sha256: 'x' }, sprites: [] };
  m.integrity = jsonHash(m);
  const crlf = canonicalJSON(m).replace(/\n/g, '\r\n');
  assert.equal(verifyIntegrity(JSON.parse(crlf)), true);
  assert.equal(verifyIntegrity(JSON.parse(JSON.stringify(m))), true);
  assert.equal(verifyIntegrity({ ...m, schema: 2 }), false);
  assert.equal(verifyIntegrity({ format: 'other' }), false);
  assert.equal(lf('a\r\nb\rc'), 'a\nb\nc');
});

test('pixel hash covers size and bytes', () => {
  const d = new Uint8Array(16);
  assert.notEqual(pixelHash(2, 2, d), pixelHash(4, 1, d));
  assert.match(pixelHash(2, 2, d), /^sha256:[0-9a-f]{64}$/);
});

test('manifest numbers: finite and |x| < 1e15 (E-32)', () => {
  checkManifestNumbers({ a: [1, 2.5, -3], b: { c: 999999999999999 } });
  assert.throws(() => checkManifestNumbers({ a: [1, 1e15] }), /manifest\.a\[1\]: number 1000000000000000 is outside/);
  assert.throws(() => checkManifestNumbers({ fps: Infinity }), /outside the manifest range/);
  assert.throws(() => checkManifestNumbers({ x: { y: NaN } }), /manifest\.x\.y/);
  assert.throws(() => checkManifestNumbers({ x: -1e15 }));
});
