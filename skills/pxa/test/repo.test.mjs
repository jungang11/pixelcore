// Repository tools: check-public rules (placeholders, WSL / UNC paths, PNG text chunks, the allow marker) and the
// fixed-GUID .meta files of the Unity package skeleton.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { scanText, pngTexts, localRule, RULES, localPatches, enginePatches, checkUpstream, sizeLimit } from '../../../tools/check-public.mjs';
import { LOCAL_PATCHES } from '../scripts/lib/engine.mjs';
import { expected, guidOf } from '../../../tools/unity-meta.mjs';
import { REPO, tmpDir } from './helpers.mjs';

// test inputs are assembled from parts so this file itself holds no path the checker would report
const D = 'C' + ':', BS = '\\', MNT = '/m' + 'nt', USERS = '/Us' + 'ers', HOME = '/ho' + 'me', AT = '@';
const flagged = (line) => scanText(line).findings.map((f) => f.text);

test('check-public: 대표 GIF 한 파일에만 기본 8 MiB 허용', () => {
  const gif = 'skills/pxa/showcase.gif';
  assert.equal(sizeLimit(gif), 8 * 1024 * 1024);
  assert.equal(sizeLimit('examples/showcase.gif'), 1024 * 1024);
  assert.equal(sizeLimit('skills/pxa/other.gif'), 1024 * 1024);
  assert.equal(sizeLimit(gif, 1024), 1024);
});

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
  const actual = fs.readFileSync(path.join(REPO, 'UPSTREAM.md'), 'utf8');
  assert.deepEqual([...new Set(localPatches(actual).flatMap(p => p.files))], ['README.md']);
  const own = enginePatches(actual);
  assert.ok(own.some((p) => p.files.includes('skills/pixelcore/assets/engine/anim/body.js')));
  // pxa's patch level (pinned version `<upstream>+pxa.<n>`) counts the same patches as the table
  const engine = own.filter((p) => p.files.some((f) => f.startsWith('skills/pixelcore/')));      // not a note in the README
  assert.equal(engine.length, LOCAL_PATCHES.length, 'skills/pxa/scripts/lib/engine.mjs LOCAL_PATCHES and UPSTREAM.md "Engine patches" disagree');
});

// ---- the upstream rule on a throw-away repository: history, listed patches, evil merges ---------------------------
function repo(base = 'a\nb\nc\n') {
  const d = tmpDir('git');
  const env = { ...process.env, GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't' + AT + 'example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't' + AT + 'example.com' };
  const git = (...a) => execFileSync('git', a, { cwd: d, encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q', '-b', 'main'); git('config', 'core.autocrlf', 'false');
  const put = (f, text) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), text); };
  const commit = (msg) => { git('add', '-A'); git('commit', '-q', '-m', msg); return git('rev-parse', 'HEAD').trim(); };
  put('skills/pixelcore/body.js', base); put('LICENSE', 'mit\n'); put('mine.txt', 'x\n');
  const synced = commit('upstream');
  const table = (rows, s = synced) => `Synced commit: \`${s}\`\n\n## Local patches\n\n| Commit | Files |\n|---|---|\n${rows.map(([h, f]) => `| \`${h}\` | \`${f}\` |`).join('\n')}\n`;
  const check = (rows, s) => checkUpstream(git, table(rows, s)).findings.map((x) => `${x.rule} ${x.file}`);
  return { d, git, put, commit, synced, check };
}

test('check-public (git): a listed upstream-patch commit passes; unlisted, mixed or uncommitted changes do not', () => {
  const R = repo();
  assert.deepEqual(R.check([]), []);
  R.put('skills/pixelcore/body.js', 'a\nB\nc\n');
  const p1 = R.commit('upstream-patch: body.js option');
  assert.deepEqual(R.check([[p1.slice(0, 7), 'skills/pixelcore/body.js']]), []);
  assert.deepEqual(R.check([]), ['upstream-changed skills/pixelcore/body.js']);
  // a second change not listed
  R.put('skills/pixelcore/body.js', 'a\nB\nC\n');
  const p2 = R.commit('upstream-patch: more');
  assert.deepEqual(R.check([[p1, 'skills/pixelcore/body.js']]), ['upstream-unlisted skills/pixelcore/body.js']);
  assert.deepEqual(R.check([[p1, 'skills/pixelcore/body.js'], [p2, 'skills/pixelcore/body.js']]), []);
  // a listed commit with the wrong subject, or that also changes a file of the fork
  R.put('skills/pixelcore/body.js', 'a\nB\nC\nd\n'); R.put('mine.txt', 'y\n');
  const p3 = R.commit('feat: mixed');
  assert.deepEqual(R.check([[p1, 'skills/pixelcore/body.js'], [p2, 'skills/pixelcore/body.js'], [p3, 'skills/pixelcore/body.js']]),
    ['upstream-patch UPSTREAM.md', 'upstream-patch UPSTREAM.md']);
  // uncommitted edits of a patched file; an untracked file in an upstream path; a listed hash that does not exist
  R.put('skills/pixelcore/body.js', 'dirty\n'); R.put('skills/pixelcore/new.js', 'n\n');
  const rows = [[p1, 'skills/pixelcore/body.js'], [p2, 'skills/pixelcore/body.js'], [p3, 'skills/pixelcore/body.js'], ['deadbee', 'skills/pixelcore/body.js']];
  const got = R.check(rows);
  for (const want of ['upstream-uncommitted skills/pixelcore/body.js', 'upstream-changed skills/pixelcore/new.js']) assert.ok(got.includes(want), `${want} in ${got}`);
  assert.equal(got.filter((x) => x === 'upstream-patch UPSTREAM.md').length, 3, 'the missing hash is reported');
  assert.match(checkUpstream(R.git, 'no line').error, /Synced commit/);
});

test('check-public (git): an upstream sync that git merges cleanly into a patched file passes; edits inside the merge and hand-resolved conflicts do not', () => {
  const lines12 = Array.from({ length: 12 }, (_, i) => `l${i}`).join('\n') + '\n';
  const edit = (text, i, v) => { const L = text.split('\n'); L[i] = v; return L.join('\n'); };
  const R = repo(lines12), body = 'skills/pixelcore/body.js';
  R.put(body, edit(lines12, 1, 'LOCAL')); const p1 = R.commit('upstream-patch: local option');
  const rows = [[p1, body]];
  // upstream changes another hunk of the same file; the sync merge is automatic and its result differs from both parents
  R.git('checkout', '-q', '-b', 'up', R.synced);
  R.put(body, edit(lines12, 10, 'UPSTREAM')); const u1 = R.commit('upstream 2');
  R.git('checkout', '-q', 'main');
  R.git('merge', '-q', '--no-ff', '-m', 'sync upstream', 'up');
  assert.equal(fs.readFileSync(path.join(R.d, body), 'utf8'), edit(edit(lines12, 1, 'LOCAL'), 10, 'UPSTREAM'));
  assert.deepEqual(R.check(rows, u1), [], 'a clean automatic merge is not an evil merge (Synced commit moved to the new upstream)');
  // the next sync touches the patched line: a conflict; resolving it by hand inside the merge is reported
  R.git('checkout', '-q', 'up');
  R.put(body, edit(edit(lines12, 10, 'UPSTREAM'), 1, 'UP2')); const u2 = R.commit('upstream 3');
  R.git('checkout', '-q', 'main');
  assert.throws(() => R.git('merge', '-q', '--no-ff', '-m', 'sync upstream 3', 'up'));
  R.put(body, edit(edit(lines12, 1, 'LOCAL+UP2'), 10, 'UPSTREAM'));
  R.git('add', '-A'); R.git('commit', '-q', '-m', 'sync upstream 3 (resolved)');
  assert.deepEqual(R.check(rows, u2), ['upstream-merge skills/pixelcore/body.js'], 'a hand-resolved conflict in an upstream file');
});

test('check-public (git): an evil merge (upstream file content no parent had) is reported; a clean merge is not', () => {
  const R = repo();
  R.put('skills/pixelcore/body.js', 'a\nB\nc\n');
  const p1 = R.commit('upstream-patch: body.js option');
  const rows = [[p1, 'skills/pixelcore/body.js']];
  // a side branch that changes only the fork's own file, merged cleanly: nothing to report
  R.git('checkout', '-q', '-b', 'side', R.synced);
  R.put('mine.txt', 'side\n'); R.commit('side work');
  R.git('checkout', '-q', 'main');
  R.git('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
  assert.deepEqual(R.check(rows), []);
  // the same kind of merge, but the merge commit itself edits the patched upstream file (amended into the merge)
  R.git('checkout', '-q', '-b', 'side2', R.synced);
  R.put('other.txt', 'side2\n'); R.commit('side work 2');
  R.git('checkout', '-q', 'main');
  R.git('merge', '-q', '--no-ff', '--no-commit', 'side2');
  R.put('skills/pixelcore/body.js', 'a\nB\nc\nEVIL\n');
  R.git('add', '-A'); R.git('commit', '-q', '-m', 'merge side2');
  const got = R.check(rows);
  assert.deepEqual(got, ['upstream-merge skills/pixelcore/body.js'], 'git log --no-merges alone would miss this change');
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
