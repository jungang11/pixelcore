// Repository tools: check-public rules (placeholders, WSL / UNC paths, PNG text chunks, the allow marker) and the
// fixed-GUID .meta files of the Unity package skeleton.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { scanText, pngTexts, localRule, RULES, localPatches } from '../../../tools/check-public.mjs';
import { expected, guidOf } from '../../../tools/unity-meta.mjs';
import { REPO } from './helpers.mjs';

// test inputs are assembled from parts so this file itself holds no path the checker would report
const D = 'C' + ':', BS = '\\', MNT = '/m' + 'nt', USERS = '/Us' + 'ers', HOME = '/ho' + 'me', AT = '@';
const flagged = (line) => scanText(line).findings.map((f) => f.text);

test('check-public: placeholders only for literal <…> or "…" after the drive / Users folder', () => {
  assert.deepEqual(flagged(`see ${D}${BS}Users${BS}<name>${BS}x`), []);
  assert.deepEqual(flagged(`see ${D}${BS}Users${BS}…`), []);
  assert.deepEqual(flagged(`see ${D}/Program Files/Google/Chrome`), []);
  assert.equal(flagged(`see ${D}${BS}Users${BS}alice${BS}<x>`).length, 1, 'a real user name before a placeholder');
  assert.equal(flagged(`see ${D}${BS}Users${BS}alice${BS}…`).length, 1, 'a real user name before an ellipsis');
  assert.equal(flagged(`see ${D}/work/game`).length, 1);
});

test('check-public: WSL and UNC paths; escaped backslashes in code are not UNC', () => {
  assert.equal(flagged(`cd ${MNT}/c${USERS}/alice`).length, 1);
  assert.equal(flagged(`cd ${MNT}/d/projects`).length, 1);
  assert.equal(flagged(`open ${BS}${BS}fileserver${BS}art`).length, 1);
  assert.equal(flagged(`"${BS.repeat(4)}fileserver${BS.repeat(2)}art"`).length, 1, 'JSON-escaped UNC');
  assert.deepEqual(flagged(`const p = \`\${root}${BS}${BS}Google${BS}${BS}Chrome\`;`), []);
  assert.deepEqual(flagged('/mnt/<drive>/…'), []);
});

test('check-public: the allow marker works only where the caller allows it', () => {
  const line = `x = '${D}/abs/path';   // check-public: allow`;
  assert.equal(scanText(line).findings.length, 1);
  const r = scanText(line, { allow: true });
  assert.deepEqual([r.findings.length, r.allowed], [0, [1]]);
  assert.equal(localRule(['alice', 'localhost', 'ab']).re.source.includes('localhost'), false);
  assert.ok(RULES.length >= 6);
});

test('check-public: PNG tEXt / zTXt / iTXt chunks are extracted', () => {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    return Buffer.concat([len, Buffer.from(type, 'latin1'), data, Buffer.alloc(4)]);   // CRC not checked by the scanner
  };
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const z = (s) => zlib.deflateSync(Buffer.from(s));
  const png = Buffer.concat([sig,
    chunk('tEXt', Buffer.from(`Source\0${D}${USERS}/alice/a.psd`, 'latin1')),
    chunk('zTXt', Buffer.concat([Buffer.from('Comment\0\0', 'latin1'), z(`by alice${AT}corp.test`)])),
    chunk('iTXt', Buffer.concat([Buffer.from('Author\0\x01\0en\0\0', 'latin1'), z(`${HOME}/alice`)])),
    chunk('IEND', Buffer.alloc(0))]);
  const t = pngTexts(png);
  assert.deepEqual(t.map((c) => c.type), ['tEXt', 'zTXt', 'iTXt']);
  const hits = t.map((c) => [...new Set(scanText(`${c.keyword} ${c.text}`).findings.map((f) => f.rule))]);
  assert.deepEqual(hits, [['abs-path'], ['email'], ['abs-path']]);
});

test('check-public: UPSTREAM.md "Local patches" rows (hashes and files in backticks; rows without a hash list nothing)', () => {
  const md = ['# UPSTREAM', '', '## Local patches', '', '| Commit | Files | Reason | Re-apply |', '|---|---|---|---|',
    '| `abc1234` | `skills/pixelcore/assets/engine/anim/body.js` | opt-in options | cherry-pick |',
    '| `def5678`, `0123abcd` | `a.js`, `b.js` | two commits | |', '| (pending) | `c.js` | not committed | |', '', '## Next', '| `9999999` | `z.js` | | |'].join('\r\n');
  assert.deepEqual(localPatches(md), [
    { commits: ['abc1234'], files: ['skills/pixelcore/assets/engine/anim/body.js'] },
    { commits: ['def5678', '0123abcd'], files: ['a.js', 'b.js'] },
  ]);
  assert.deepEqual(localPatches('# no section'), []);
  // the repository's own table names the body.js patch
  const own = localPatches(fs.readFileSync(path.join(REPO, 'UPSTREAM.md'), 'utf8'));
  assert.ok(own.some((p) => p.files.includes('skills/pixelcore/assets/engine/anim/body.js')));
});

test('unity package: every file and folder has a committed .meta with GUID md5(repo path)', () => {
  const list = expected(REPO);
  assert.ok(list.some((x) => x.rel === 'unity/com.pixelcoreunity.pxa/package.json'));
  assert.ok(list.some((x) => x.rel === 'unity/com.pixelcoreunity.pxa/Editor'));
  for (const x of list) {
    const text = fs.readFileSync(x.meta, 'utf8').replace(/\r\n/g, '\n');
    assert.equal(text, x.text, `${x.rel}.meta (run node tools/unity-meta.mjs)`);
    assert.match(text, new RegExp(`^guid: ${crypto.createHash('md5').update(x.rel).digest('hex')}$`, 'm'));
  }
  assert.equal(guidOf('unity/com.pixelcoreunity.pxa/package.json'), '800cff5f4af1885583fcaeb7e339877b');   // frozen
  assert.match(fs.readFileSync(path.join(REPO, 'unity/com.pixelcoreunity.pxa/Editor.meta'), 'utf8'), /folderAsset: yes/);
});
