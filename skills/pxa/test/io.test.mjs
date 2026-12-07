// Atomic writes: rename retry on Windows sharing errors (simulated), hidden temp names, temp cleanup on failure and
// on SIGINT / SIGTERM.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { renameRetry, writeAtomic, tempName } from '../scripts/lib/io.mjs';
import { HERE, tmpDir } from './helpers.mjs';

const failing = (codes) => {
  let n = 0;
  const fn = (a, b) => { if (n < codes.length) { const e = new Error(codes[n]); e.code = codes[n++]; throw e; } n++; fs.renameSync(a, b); };
  fn.calls = () => n;
  return fn;
};

test('renameRetry: EPERM / EBUSY are retried, other errors are not, retries end', () => {
  const d = tmpDir('io');
  fs.writeFileSync(path.join(d, 'a'), 'x');
  const r = failing(['EPERM', 'EBUSY']);
  assert.equal(renameRetry(path.join(d, 'a'), path.join(d, 'b'), 7, r), 2);
  assert.equal(r.calls(), 3);
  assert.equal(fs.readFileSync(path.join(d, 'b'), 'utf8'), 'x');
  const other = failing(['ENOENT']);
  assert.throws(() => renameRetry(path.join(d, 'b'), path.join(d, 'c'), 7, other), { code: 'ENOENT' });
  assert.equal(other.calls(), 1);
  const always = failing(Array(10).fill('EACCES'));
  assert.throws(() => renameRetry(path.join(d, 'b'), path.join(d, 'c'), 3, always), { code: 'EACCES' });
  assert.equal(always.calls(), 3);
});

test('writeAtomic: hidden temp name (Unity ignores dot files); temp removed when the rename fails', () => {
  const d = tmpDir('io');
  const f = path.join(d, 'hero.png');
  assert.equal(path.basename(tempName(f)), `.hero.png.${process.pid}.tmp`);
  writeAtomic(f, 'one', { rename: failing(['EBUSY']) });
  assert.equal(fs.readFileSync(f, 'utf8'), 'one');
  assert.throws(() => writeAtomic(f, 'two', { rename: failing(Array(10).fill('EPERM')) }), { code: 'EPERM' });
  assert.equal(fs.readFileSync(f, 'utf8'), 'one', 'target untouched');
  assert.deepEqual(fs.readdirSync(d), ['hero.png'], 'no temp file left');
});

test('SIGINT / SIGTERM: pending temp files are removed, exit 130 / 143', () => {
  // Windows cannot deliver a catchable signal to a child, so the child emits it to itself (same handler path)
  const io = pathToFileURL(path.join(HERE, '../scripts/lib/io.mjs')).href;
  for (const [sig, code] of [['SIGINT', 130], ['SIGTERM', 143]]) {
    const d = tmpDir('sig'), t = path.join(d, '.x.png.1.tmp');
    const src = `import fs from 'node:fs'; import { trackTemp } from ${JSON.stringify(io)};
      fs.writeFileSync(${JSON.stringify(t)}, 'partial'); trackTemp(${JSON.stringify(t)});
      setTimeout(() => {}, 10000); process.emit(${JSON.stringify(sig)});`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8' });
    assert.equal(r.status, code, r.stderr);
    assert.equal(fs.existsSync(t), false, sig);
  }
});
