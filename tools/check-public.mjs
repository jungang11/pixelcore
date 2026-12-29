#!/usr/bin/env node
// Public-release hygiene check for this repository (Node >= 22, no dependencies).
//
//   node tools/check-public.mjs [--json] [--max-mb <n>]
//
// Scans every tracked file and every untracked file that git does not ignore, outside the upstream paths, for:
//   abs-path   absolute local paths (drive-letter paths, /Users/<name>, /home/<name>, WSL /mnt/<d>/…, UNC \\<server>\<share>)
//   email      e-mail addresses
//   secret     token / key patterns (assignments of api keys, tokens, secrets; well-known key prefixes; private keys)
//   local-id   the current OS user name and host name
//   large      files larger than --max-mb (default 1 MiB, 8 MiB for skills/pxa/showcase.gif)
// Text chunks of PNG files (tEXt, zTXt, iTXt) are scanned with the same rules. It also checks that the upstream paths
// are byte-identical to the commit recorded in UPSTREAM.md ("Synced commit"), except files listed under "Local patches"
// whose every change since then is a committed, listed `upstream-patch:` commit that touches upstream paths and
// UPSTREAM.md only (D-19).
// A line that must hold such a pattern on purpose (a test of path validation) ends with the comment
// `check-public: allow`; this is honoured only under skills/pxa/test/ and tools/, and every use is listed as info.
// Exit 0 = clean, 1 = findings, 2 = could not run (no git, no UPSTREAM.md line).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const UPSTREAM_PATHS = ['skills/pixelcore', 'LICENSE', 'README.md', 'CHANGELOG.md', '.gitignore'];
const isUpstream = (f) => UPSTREAM_PATHS.some((p) => f === p || f.startsWith(p + '/'));
/** where `check-public: allow` is honoured */
export const ALLOW_DIRS = ['skills/pxa/test/', 'tools/'];

// --- content rules --------------------------------------------------------------------------------------------------
// Standard install roots are not personal; anything else after a drive letter is reported.
const DRIVE_OK = /^[A-Za-z]:[\\/]+(Program Files( \(x86\))?|Windows|ProgramData)([\\/]|$)/i;
/**
 * A documentation placeholder such as `C:\Users\<name>` or `C:\Users\…`: the matched text must end right before a
 * literal `<…>` placeholder or with `…`, and hold no folder of its own after the drive except Users/home.
 */
function placeholder(m, line, at) {
  const next = line.slice(at + m.length);
  const before = m.endsWith('…') ? m.slice(0, -1) : m;
  if (!(m.endsWith('…') || /^<[^<>\s]+>/.test(next))) return false;
  return /^[A-Za-z]:(?:\\\\?|\/)*(?:(?:Users|home)(?:\\\\?|\/)*)?$/i.test(before);
}
export const RULES = [
  { rule: 'abs-path', re: /\b[A-Za-z]:(?:\\\\?|\/)[^\s`'"<>|*?:]{2,}/g,
    skip: (m, line, at) => DRIVE_OK.test(line.slice(at)) || placeholder(m, line, at) },
  { rule: 'abs-path', re: /(?<![\w.-])\/(?:Users|home)\/(?!Shared\b)[A-Za-z0-9._-]{2,}/g },
  // WSL: /mnt/<drive letter>/<folder>
  { rule: 'abs-path', re: /(?<![\w.-])\/mnt\/[a-z]\/[A-Za-z0-9._-]{2,}/g },
  // UNC: two backslashes, server, ONE backslash, share; or the JSON-escaped form with every backslash doubled.
  // (An escaped single backslash in source code, "\\Google\\Chrome", has two at both places and is not a UNC path.)
  { rule: 'abs-path', re: /(?<![\w\\])(?:\\{2}[A-Za-z0-9._-]{2,}\\[A-Za-z0-9.$_-]+|\\{4}[A-Za-z0-9._-]{2,}\\{2}[A-Za-z0-9.$_-]+)/g },
  { rule: 'email', re: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g, skip: (m) => /@(example\.(com|org)|users\.noreply\.github\.com)$/i.test(m) },
  { rule: 'secret', re: /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|secret|password|passwd)\b\s*[:=]\s*['"][^'"\s]{8,}['"]/gi },
  { rule: 'secret', re: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{30,}\b|\bsk-[A-Za-z0-9_-]{20,}\b|\bAKIA[0-9A-Z]{16}\b|\bxox[abprs]-[A-Za-z0-9-]{10,}\b|\bAIza[0-9A-Za-z_-]{35}\b/g },
  { rule: 'secret', re: new RegExp('-{5}BEGIN [A-Z ]*PRIVATE KEY-{5}', 'g') },
];
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** the machine this runs on: its user and host names must not appear in the files */
export function localRule(names) {
  const L = names.filter((n) => n && n.length >= 3 && !/^localhost$/i.test(n));
  return L.length ? { rule: 'local-id', re: new RegExp(`(?<![A-Za-z0-9])(?:${L.map(esc).join('|')})(?![A-Za-z0-9])`, 'gi') } : null;
}

const ALLOW_RE = /check-public: allow\s*$/;
/**
 * Scan text. Returns { findings: [{ rule, line, text }], allowed: [line…] }.
 * @param {string} text @param {{ rules?: any[], allow?: boolean }} [o]
 */
export function scanText(text, o = {}) {
  const rules = o.rules ?? RULES, findings = [], allowed = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (ALLOW_RE.test(line)) {
      if (o.allow) { allowed.push(i + 1); return; }
    }
    for (const r of rules) {
      r.re.lastIndex = 0;
      for (const m of line.matchAll(r.re)) if (!(r.skip && r.skip(m[0], line, m.index))) findings.push({ rule: r.rule, line: i + 1, text: r.rule === 'local-id' ? '<local user or host name>' : m[0] });
    }
  });
  return { findings, allowed };
}

/** text chunks of a PNG: [{ type, keyword, text }] (tEXt latin1, zTXt deflate, iTXt UTF-8, maybe deflate) */
export function pngTexts(buf) {
  const out = [];
  if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return out;
  for (let p = 8; p + 8 <= buf.length;) {
    const len = buf.readUInt32BE(p), type = buf.toString('latin1', p + 4, p + 8), data = buf.subarray(p + 8, p + 8 + len);
    p += 12 + len;
    try {
      if (type === 'tEXt') { const z = data.indexOf(0); out.push({ type, keyword: data.toString('latin1', 0, z), text: data.toString('latin1', z + 1) }); }
      else if (type === 'zTXt') { const z = data.indexOf(0); out.push({ type, keyword: data.toString('latin1', 0, z), text: zlib.inflateSync(data.subarray(z + 2)).toString('latin1') }); }
      else if (type === 'iTXt') {
        const z = data.indexOf(0), comp = data[z + 1];
        const l1 = data.indexOf(0, z + 3), l2 = data.indexOf(0, l1 + 1);
        const body = data.subarray(l2 + 1);
        out.push({ type, keyword: data.toString('latin1', 0, z), text: (comp ? zlib.inflateSync(body) : body).toString('utf8') + ' ' + data.toString('utf8', l1 + 1, l2) });
      }
    } catch { out.push({ type, keyword: '?', text: '' }); }
    if (type === 'IEND') break;
  }
  return out;
}

/**
 * Rows of the "## Local patches" table of UPSTREAM.md: [{ commits: [hash…], files: [path…] }]. A row's first cell holds
 * the commit hash(es) in backticks, its second cell the patched files in backticks; a row without a hash lists nothing.
 * @param {string} text
 */
export function localPatches(text) {
  return patchRows(text.split(/^## Local patches[ \t]*\r?$/m)[1]);
}

export function enginePatches(text) {
  return patchRows(text.split(/^## Engine patches[ \t]*\r?$/m)[1]);
}

function patchRows(sec) {
  if (!sec) return [];
  const rows = [];
  for (const line of sec.split(/^## /m)[0].split(/\r?\n/)) {
    if (!line.startsWith('|') || /^\|\s*-/.test(line)) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const tick = (c) => [...(c ?? '').matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    const commits = tick(cells[0]).filter((x) => /^[0-9a-f]{7,40}$/.test(x)), files = tick(cells[1]);
    if (commits.length && files.length) rows.push({ commits, files });
  }
  return rows;
}

/**
 * Upstream files of merge commit mc whose content differs from the automatic merge of its parents. Two parents: the
 * tree of `git merge-tree --write-tree` (exit 1 = conflicts, the tree then holds conflict markers, so any resolution
 * counts). More parents (octopus, which git refuses to make with conflicts): files that differ from every parent.
 * @param {(...a: string[]) => string} git @param {string} mc @param {string[]} parents
 */
export function evilFiles(git, mc, parents) {
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  if (parents.length === 2) {
    let out;
    try { out = git('merge-tree', '--write-tree', '--no-messages', parents[0], parents[1]); } catch (e) {
      if (e.status !== 1 || !e.stdout) throw e;        // 1 = merged with conflicts; anything else is a failure
      out = String(e.stdout);
    }
    const tree = lines(out)[0];
    return lines(git('diff', '--name-only', tree, mc, '--', ...UPSTREAM_PATHS));
  }
  let evil = null;
  for (const p of parents) {
    const diff = new Set(lines(git('diff', '--name-only', p, mc, '--', ...UPSTREAM_PATHS)));
    evil = evil === null ? diff : new Set([...evil].filter((f) => diff.has(f)));
  }
  return [...(evil ?? [])];
}

/**
 * The upstream rule (D-19): upstream paths equal the synced commit, except files listed under "Local patches" whose
 * every change since then is a committed, listed `upstream-patch:` commit touching upstream paths (and UPSTREAM.md)
 * only. A merge commit whose version of an upstream file differs from git's automatic merge of its parents (an "evil
 * merge": an edit inside the merge, or a conflict resolved by hand) is reported too: `git log --no-merges` would not see it.
 * Returns { synced, findings: [{ rule, file, text }] } or { error } (exit 2).
 * @param {(...a: string[]) => string} git runs git in the repository @param {string} upstreamText UPSTREAM.md
 */
export function checkUpstream(git, upstreamText) {
  const m = upstreamText.match(/Synced commit:\s*`([0-9a-f]{7,40})`/);
  if (!m) return { error: 'UPSTREAM.md has no "Synced commit: `<hash>`" line' };
  const synced = m[1], findings = [];
  const add = (rule, file, text) => findings.push({ rule, file, text });
  const patches = localPatches(upstreamText);
  const listedFiles = new Set(patches.flatMap((p) => p.files)), listedCommits = patches.flatMap((p) => p.commits);
  const listed = (h) => listedCommits.some((c) => h.startsWith(c));
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean);
  try {
    const changed = lines(git('diff', '--name-only', synced, '--', ...UPSTREAM_PATHS));
    for (const f of changed) {
      if (!listedFiles.has(f)) { add('upstream-changed', f, `differs from ${synced} and is not listed under UPSTREAM.md "Local patches"`); continue; }
      if (git('diff', '--name-only', 'HEAD', '--', f).trim()) add('upstream-uncommitted', f, 'a patched upstream file has uncommitted changes (commit them as an upstream-patch: commit)');
      for (const h of lines(git('log', '--no-merges', '--format=%H', `${synced}..HEAD`, '--', f))) {
        if (!listed(h)) add('upstream-unlisted', f, `changed by commit ${h.slice(0, 10)}, which is not listed under UPSTREAM.md "Local patches"`);
      }
    }
    for (const f of lines(git('ls-files', '-o', '--exclude-standard', '--', ...UPSTREAM_PATHS))) add('upstream-changed', f, 'untracked file inside an upstream path');
    // evil merges: per merge since the synced commit, the upstream files whose committed version differs from what
    // git merges automatically (git merge-tree): a hand edit inside the merge, or a hand-resolved conflict. A clean
    // automatic merge of an upstream change with a local patch (different hunks of one file) is not reported.
    for (const line of lines(git('rev-list', '--merges', '--parents', `${synced}..HEAD`))) {
      const [mc, ...parents] = line.split(/\s+/);
      for (const f of evilFiles(git, mc, parents)) add('upstream-merge', f, `merge ${mc.slice(0, 10)} differs from the automatic merge of its parents (edited or hand-resolved inside the merge): take one side in the merge, then re-apply the local patch as an upstream-patch: commit`);
    }
  } catch (e) { return { error: `git diff against ${synced} failed: ${e.message.split('\n')[0]}` }; }
  // each listed commit: an `upstream-patch:` commit that touches upstream paths (and UPSTREAM.md) only
  for (const h of [...listedCommits, ...enginePatches(upstreamText).flatMap(p => p.commits)]) {
    let subject, files;
    try {
      subject = git('log', '-1', '--format=%s', h).trim();
      files = lines(git('show', '--name-only', '--format=', h));
    } catch { add('upstream-patch', 'UPSTREAM.md', `listed commit ${h} not found`); continue; }
    if (!subject.startsWith('upstream-patch:')) add('upstream-patch', 'UPSTREAM.md', `listed commit ${h} is not an "upstream-patch:" commit`);
    const mixed = files.filter((f) => !isUpstream(f) && f !== 'UPSTREAM.md');
    if (mixed.length) add('upstream-patch', 'UPSTREAM.md', `listed commit ${h} also changes ${mixed.slice(0, 3).join(', ')}${mixed.length > 3 ? ', …' : ''}`);
  }
  return { synced, findings };
}

// --- run ------------------------------------------------------------------------------------------------------------
export function sizeLimit(file, maxBytes) {
  return maxBytes ?? (file === 'skills/pxa/showcase.gif' ? 8 : 1) * 1024 * 1024;
}

function run() {
  const args = process.argv.slice(2);
  const JSON_OUT = args.includes('--json');
  const mbArg = args.indexOf('--max-mb');
  const maxBytes = mbArg >= 0 ? Math.round(Number(args[mbArg + 1]) * 1024 * 1024) : undefined;
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const fail = (msg) => { console.error(`check-public: ${msg}`); process.exit(2); };

  /** @type {{ rule: string, file: string, line?: number, text?: string }[]} */
  const findings = [], info = [];
  const add = (rule, file, line, text) => findings.push({ rule, file, ...(line ? { line } : {}), ...(text ? { text: text.slice(0, 160) } : {}) });

  let files;
  try { files = git('ls-files', '-co', '--exclude-standard', '-z').split('\0').filter(Boolean); } catch (e) { fail(`git failed: ${e.message}`); }

  const names = [];
  try { names.push(os.userInfo().username); } catch { /* no user info */ }
  names.push(os.hostname());
  const local = localRule(names);
  const rules = local ? [...RULES, local] : RULES;

  const BINARY_EXT = /\.(png|jpe?g|gif|webp|bmp|ico|mp4|webm|wav|ogg|mp3|zip|gz|7z|tar|pdf|ttf|otf|woff2?)$/i;
  let scanned = 0, pngs = 0;
  for (const f of files) {
    if (isUpstream(f)) continue;
    const abs = path.join(ROOT, f);
    let st;
    try { st = fs.statSync(abs); } catch { continue; }   // deleted in the work tree
    if (!st.isFile()) continue;
    if (st.size > sizeLimit(f, maxBytes)) add('large', f, 0, `${(st.size / 1048576).toFixed(2)} MiB`);
    if (/\.png$/i.test(f)) {
      pngs++;
      for (const c of pngTexts(fs.readFileSync(abs))) {
        for (const x of scanText(`${c.keyword} ${c.text}`, { rules }).findings) add(x.rule, `${f} (${c.type})`, 0, x.text);
      }
      continue;
    }
    if (BINARY_EXT.test(f)) continue;
    const buf = fs.readFileSync(abs);
    if (buf.includes(0)) continue;   // other binary
    scanned++;
    const r = scanText(buf.toString('utf8'), { rules, allow: ALLOW_DIRS.some((d) => f.startsWith(d)) });
    for (const x of r.findings) add(x.rule, f, x.line, x.text);
    for (const l of r.allowed) info.push({ file: f, line: l });
  }

  // --- upstream paths unchanged vs the synced commit ----------------------------------------------------------------
  let upstreamText = '';
  try { upstreamText = fs.readFileSync(path.join(ROOT, 'UPSTREAM.md'), 'utf8'); } catch { /* missing */ }
  const up = checkUpstream(git, upstreamText);
  if (up.error) fail(up.error);
  const synced = up.synced;
  for (const x of up.findings) add(x.rule, x.file, 0, x.text);

  // D-40. 보존본은 원작 허용 목록에 넣지 않고 분리 당시 트리와 별도 비교한다.
  const frozen = 'skills/pxa/engine-0.3';
  for (const f of git('diff', '--name-only', '8a7e3d2', '--', frozen).split('\n').filter(Boolean))
    add('engine-changed', f, 0, '보존한 0.3.0+pxa.9와 다릅니다');
  for (const f of git('ls-files', '-o', '--exclude-standard', '--', frozen).split('\n').filter(Boolean))
    add('engine-changed', f, 0, '보존본에 추적되지 않은 파일이 있습니다');

  const result = { ok: findings.length === 0, synced, files: files.length, scanned, pngs, findings, allowed: info };
  if (JSON_OUT) process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  else {
    for (const x of findings.slice(0, 200)) console.log(`${x.rule.padEnd(16)} ${x.file}${x.line ? `:${x.line}` : ''}  ${x.text ?? ''}`);
    if (findings.length > 200) console.log(`… ${findings.length - 200} more`);
    for (const x of info) console.log(`info  allow           ${x.file}:${x.line}  (check-public: allow)`);
    console.log(`check-public: ${result.ok ? 'PASS' : 'FAIL'} — ${findings.length} finding(s), ${scanned} text files and ${pngs} PNG scanned, ${info.length} allowed line(s), upstream vs ${synced}`);
  }
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run();
