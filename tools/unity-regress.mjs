#!/usr/bin/env node
// Regeneration regression run (M4, 06 §M4, 07 §12): spec change → pxa build → Unity batchmode EditMode tests that the
// references survive (sprite fileIDs, clip / prefab / controller GUIDs, scene references, user curves and objects).
// Node >= 22, no dependencies.
//
//   node tools/unity-regress.mjs --project <Unity project> [--workspace <dir in the project>] [--assets hero,backdrop]
//                                [--scratch <dir>] [--unity <editor executable>] [--clean] [--keep-git-packages]
//                                [--negative] [--json]
//
// It never runs Unity on the source project (a project open in the Editor cannot be opened in batchmode, and the run
// edits specs and saves a scene): Assets/, Packages/, ProjectSettings/ and the pxa workspace are copied to
// <scratch>/project. In the copy only, the com.pixelcoreunity.pxa dependency points at this repository's package
// (absolute file: path) and git packages are dropped (tools such as an MCP bridge; --keep-git-packages keeps them).
// The copy's Library/ is kept between runs (a first run imports the whole project; later runs are faster); --clean
// starts from nothing. Guards: the copy and the source never overlap, the workspace is a folder of the project
// (not in Assets/ …), its output folder resolves into the copy's Assets/, and an existing <scratch>/project is only
// reused when it carries the runner's marker file (.pxa-regress-copy).
//
// Editor: --unity, else $PXA_UNITY, else the version in ProjectSettings/ProjectVersion.txt under the standard Unity Hub
// folders (Windows %ProgramFiles%\Unity\Hub\Editor, the Hub's secondary install path; macOS /Applications/Unity/Hub/
// Editor; Linux ~/Unity/Hub/Editor). Scratch: --scratch, else $PXA_REGRESS_SCRATCH, else <os temp>/pxa-regress.
//
// Passes: (1) Unity Baseline test — records identities, adds a user curve, a scene with a SpriteRenderer + Animator and
// a scene-prefab instance with an added child; (2) the spec changes below + `pxa build` of those assets (then once more:
// "up to date"); (3) Unity Verify test. Exit 0 = both passes passed. Times of every phase are printed.
//
// Spec changes per asset type: character = another ramp of its style for `top` (else the first ramp) and idle fps + 2;
// scene with scroll = scroll.x − 32; prop = size + 2 px in height (pivot kept on the base).
// --negative (control run): the character's first animation is also renamed, which renames its sprites and must break
// references; the run passes when Verify FAILS with broken references.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PXA = path.join(ROOT, 'skills/pxa/scripts/pxa.mjs');
const PACKAGE = path.join(ROOT, 'unity/com.pixelcoreunity.pxa');
const TESTS = path.join(ROOT, 'tools/unity-regress');
const PKG_ID = 'com.pixelcoreunity.pxa';

const die = (msg, code = 2) => { console.error(`unity-regress: ${msg}`); process.exit(code); };
const readJSON = (f) => { const t = fs.readFileSync(f, 'utf8'); return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); };
const writeJSON = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');
/** the first lines of the failure messages (the XML results and the log hold all of them) */
const brief = (failures = []) => {
  const lines = failures.join('\n').split('\n').filter(Boolean);
  if (!lines.length) return '';
  return `\n  ${lines.slice(0, 8).join('\n  ')}${lines.length > 8 ? `\n  … ${lines.length - 8} more line(s)` : ''}`;
};
const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;

export function parseArgs(argv) {
  const o = { assets: null, clean: false, keepGit: false, json: false, negative: false };
  const val = { '--project': 'project', '--workspace': 'workspace', '--assets': 'assets', '--scratch': 'scratch', '--unity': 'unity' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (val[a]) { if (i + 1 >= argv.length) die(`${a} needs a value`); o[val[a]] = argv[++i]; }
    else if (a === '--clean') o.clean = true;
    else if (a === '--keep-git-packages') o.keepGit = true;
    else if (a === '--json') o.json = true;
    else if (a === '--negative') o.negative = true;
    else if (a === '--help' || a === '-h') { o.help = true; }
    else die(`unknown option ${a}`);
  }
  if (typeof o.assets === 'string') o.assets = o.assets.split(',').map((s) => s.trim()).filter(Boolean);
  return o;
}

/** the editor version a project was saved with */
export function projectVersion(project) {
  const f = path.join(project, 'ProjectSettings/ProjectVersion.txt');
  const m = fs.existsSync(f) ? /m_EditorVersion:\s*(\S+)/.exec(fs.readFileSync(f, 'utf8')) : null;
  return m ? m[1] : null;
}

/** candidate editor executables for a version, in order (standard Unity Hub locations; no machine-specific paths) */
export function editorCandidates(version, env = process.env, platform = process.platform) {
  const out = [];
  if (platform === 'win32') {
    const pf = env.ProgramFiles ?? env.PROGRAMFILES ?? env.ProgramW6432;
    const roots = pf ? [path.join(pf, 'Unity', 'Hub', 'Editor')] : [];
    try {
      const sec = env.APPDATA && JSON.parse(fs.readFileSync(path.join(env.APPDATA, 'UnityHub', 'secondaryInstallPath.json'), 'utf8'));
      if (typeof sec === 'string' && sec) roots.push(sec);
    } catch { /* no Hub settings */ }
    for (const r of roots) out.push(path.join(r, version, 'Editor', 'Unity.exe'));
  } else if (platform === 'darwin') {
    out.push(`/Applications/Unity/Hub/Editor/${version}/Unity.app/Contents/MacOS/Unity`);
  } else {
    out.push(path.join(os.homedir(), 'Unity', 'Hub', 'Editor', version, 'Editor', 'Unity'));
  }
  return out;
}

function findEditor(o, project) {
  if (o.unity) return fs.existsSync(o.unity) ? o.unity : die(`--unity ${o.unity}: not found`, 3);
  if (process.env.PXA_UNITY) return fs.existsSync(process.env.PXA_UNITY) ? process.env.PXA_UNITY : die('PXA_UNITY points at no file', 3);
  const v = projectVersion(project);
  if (!v) die('no ProjectSettings/ProjectVersion.txt: pass --unity <editor executable> or set PXA_UNITY', 3);
  const hit = editorCandidates(v).find((p) => fs.existsSync(p));
  return hit ?? die(`Unity ${v} not found in the Unity Hub folders: install it, or pass --unity / set PXA_UNITY`, 3);
}

/** the pxa workspace inside the project (pxa.project.json whose unity.assetsRoot is this project's Assets) */
function findWorkspace(project, rel) {
  if (rel) {
    const d = path.resolve(project, rel);
    if (!fs.existsSync(path.join(d, 'pxa.project.json'))) die(`--workspace ${rel}: no pxa.project.json there`);
    return d;
  }
  const skip = new Set(['Assets', 'Library', 'Temp', 'Logs', 'Packages', 'ProjectSettings', 'UserSettings', 'obj', '.git']);
  const hits = [];
  const walk = (d, depth) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (!e.isDirectory() || skip.has(e.name) || e.name.startsWith('.')) continue;
      const sub = path.join(d, e.name);
      if (fs.existsSync(path.join(sub, 'pxa.project.json'))) hits.push(sub);
      else if (depth < 2) walk(sub, depth + 1);
    }
  };
  walk(project, 0);
  if (hits.length !== 1) die(hits.length ? `several pxa workspaces (${hits.map((h) => path.relative(project, h)).join(', ')}): pass --workspace` : 'no pxa workspace (pxa.project.json) in the project: pass --workspace');
  return hits[0];
}

/** copy the project parts the run needs; keep the copy's Library unless clean */
function copyProject(src, dst, wsRel, clean) {
  // every delete stays inside the copy (guards against a scratch / workspace option that points elsewhere)
  const rm = (p) => {
    if (!isInside(p, dst)) die(`refusing to delete ${p}: outside the scratch copy`);
    fs.rmSync(p, { recursive: true, force: true });
  };
  // only a folder this runner made is ever cleared: an existing, unrelated <scratch>/project is refused
  if (fs.existsSync(dst) && fs.readdirSync(dst).length && !isRunnerCopy(dst))
    die(`${dst} exists and was not made by unity-regress (no ${MARK}): pick another --scratch`);
  if (clean) rm(dst);
  fs.mkdirSync(dst, { recursive: true });
  fs.writeFileSync(path.join(dst, MARK), 'a scratch copy made by tools/unity-regress.mjs; safe to delete\n');
  const lock = path.join(dst, 'Temp', 'UnityLockfile');
  if (fs.existsSync(lock)) {
    try { fs.rmSync(lock); } catch { die(`an editor has the scratch copy open (${lock}): close it first`, 3); }
  }
  for (const part of ['Assets', 'Packages', 'ProjectSettings', wsRel]) {
    const to = path.join(dst, part);
    if (to === dst || !isInside(to, dst)) die(`refusing to copy ${part}: not a folder inside the project`);
    rm(to);
    const root = path.join(src, part), ws = part === wsRel;
    fs.cpSync(root, to, {
      recursive: true,
      // the workspace's previews, reports and build records (its top-level build/ and .pxa/cache) are local state
      filter: (s) => !ws || !/^[\\/](build|\.pxa[\\/]cache)([\\/]|$)/.test(s.slice(root.length)),
    });
  }
}

const MARK = '.pxa-regress-copy';
/** the copy carries the marker (or, from runs before the marker, the injected test folder) */
const isRunnerCopy = (dst) => fs.existsSync(path.join(dst, MARK)) || fs.existsSync(path.join(dst, 'Assets/__PxaRegress__/Editor/PxaRegressionTests.cs'));

/** a path in a comparable form: real path when it exists, case-folded on Windows */
export function canon(p) {
  let r = path.resolve(p);
  try { r = fs.realpathSync.native(r); } catch { /* not there yet */ }
  return process.platform === 'win32' ? r.toLowerCase() : r;
}

/** a is b or inside b */
export function isInside(a, b) {
  const A = canon(a), B = canon(b);
  return A === B || A.startsWith(B.endsWith(path.sep) ? B : B + path.sep);
}

/** point the package at this repository (absolute file: path) and drop git packages, in the copy only */
export function rewriteManifest(manifest, lock, { packageDir, keepGit }) {
  const dropped = [];
  for (const [name, v] of Object.entries(manifest.dependencies ?? {})) {
    if (name === PKG_ID) manifest.dependencies[name] = `file:${packageDir.split(path.sep).join('/')}`;
    else if (!keepGit && /^(git\+|git@|https?:\/\/.*\.git)|\.git([?#]|$)/.test(v)) { delete manifest.dependencies[name]; dropped.push(name); }
  }
  if (!manifest.dependencies?.[PKG_ID]) die(`the project does not depend on ${PKG_ID}`);
  if (lock?.dependencies) for (const name of [PKG_ID, ...dropped]) delete lock.dependencies[name];
  return dropped;
}

/** apply the regression's spec change to one asset of the copy's workspace; returns a description */
export function changeSpec(ws, id, negative = false) {
  const f = path.join(ws, 'assets', id, 'asset.json'), a = readJSON(f);
  if (a.type === 'character') {
    const project = readJSON(path.join(ws, 'pxa.project.json'));
    const style = readJSON(path.join(ws, 'styles', `${a.style ?? project.defaults.style}.json`));
    const used = new Set(Object.values(a.body?.ramps ?? {}));
    const other = Object.keys(style.ramps).find((r) => !used.has(r)) ?? Object.keys(style.ramps)[0];
    const was = a.body.ramps.top;
    a.body.ramps.top = other;
    a.animations[0].fps += 2;
    const renamed = negative ? `${a.animations[0].name} renamed ${a.animations[0].name}x (negative control)` : '';
    if (negative) a.animations[0].name += 'x';
    writeJSON(f, a);
    return `character: body.ramps.top ${was} → ${other}, ${a.animations[0].name} fps → ${a.animations[0].fps}${renamed ? `, ${renamed}` : ''}`;
  }
  if (a.type === 'scene') {
    if (!a.scroll) die(`${id}: the regression changes scenes through scroll.x; pick a scene with scroll`);
    a.scroll.x -= 32;
    writeJSON(f, a);
    return `scene: scroll.x → ${a.scroll.x}`;
  }
  if (a.type === 'prop') {
    a.size[1] += 2;
    if (a.pivot) a.pivot[1] += 2;
    writeJSON(f, a);
    return `prop: size → ${a.size.join('x')}`;
  }
  return die(`${id}: no regression change for type ${a.type}`);
}

function runUnity(editor, project, test, dir, results, log) {
  const args = ['-batchmode', '-nographics', '-projectPath', project, '-runTests', '-testPlatform', 'EditMode',
    '-testFilter', `PixelcoreUnity.Pxa.Regression.PxaRegressionTests.${test}`, '-testResults', results, '-logFile', log];
  fs.rmSync(results, { force: true });
  return new Promise((resolve) => {
    const t0 = Date.now();
    const p = spawn(editor, args, { env: { ...process.env, PXA_REGRESS_DIR: dir }, stdio: 'ignore' });
    const timer = setTimeout(() => p.kill(), 60 * 60 * 1000);
    p.on('exit', (code) => { clearTimeout(timer); resolve({ code, ms: Date.now() - t0, ...readResults(results), console: pxaLines(log) }); });
    p.on('error', (e) => { clearTimeout(timer); resolve({ code: -1, ms: Date.now() - t0, error: e.message }); });
  });
}

/** NUnit3 XML: the run's counts and the failure message of each failed test */
export function readResults(file) {
  if (!fs.existsSync(file)) return { total: 0, passed: 0, failed: 0, skipped: 0, failures: ['no test results (compile error or license problem? see the log)'] };
  const x = fs.readFileSync(file, 'utf8');
  const run = /<test-run\b[^>]*>/.exec(x)?.[0] ?? '';
  const n = (k) => Number(new RegExp(`\\b${k}="(\\d+)"`).exec(run)?.[1] ?? 0);
  const failures = [...x.matchAll(/<test-case\b[^>]*name="([^"]+)"[^>]*result="Failed"[\s\S]*?<message><!\[CDATA\[([\s\S]*?)\]\]><\/message>/g)].map((m) => `${m[1]}: ${m[2].trim()}`);
  return { total: n('total'), passed: n('passed'), failed: n('failed'), skipped: n('skipped'), failures };
}

/** the [PXA] lines of an editor log, with their level (an error / warning line is followed by its Debug call) */
export function pxaLines(log) {
  if (!fs.existsSync(log)) return { errors: [], warnings: [], info: [] };
  const L = fs.readFileSync(log, 'utf8').split(/\r?\n/), out = { errors: [], warnings: [], info: [] };
  L.forEach((l, i) => {
    if (!/^\[PXA/.test(l)) return;
    const next = L.slice(i + 1, i + 4).join('\n');
    (/Debug:LogError|Debug:LogException/.test(next) ? out.errors : /Debug:LogWarning/.test(next) ? out.warnings : out.info).push(l);
  });
  return out;
}

async function main() {
  const o = parseArgs(process.argv.slice(2));
  if (o.help) {
    const lines = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1);
    console.log(lines.slice(0, lines.findIndex((l) => !l.startsWith('//'))).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    return 0;
  }
  const src = path.resolve(o.project ?? process.env.PXA_REGRESS_PROJECT ?? die('--project <Unity project> is required (or PXA_REGRESS_PROJECT)'));
  if (!fs.existsSync(path.join(src, 'Assets')) || !fs.existsSync(path.join(src, 'ProjectSettings'))) die(`${src} is not a Unity project (Assets/ + ProjectSettings/)`);
  const editor = findEditor(o, src);
  const wsSrc = findWorkspace(src, o.workspace), wsRel = path.relative(src, wsSrc);
  if (!wsRel || path.isAbsolute(wsRel) || wsRel.split(/[\\/]/)[0] === '..' || !isInside(wsSrc, src)) die('--workspace must be a folder inside the project');
  if (['Assets', 'Packages', 'ProjectSettings', 'Library', 'Temp'].includes(wsRel.split(/[\\/]/)[0])) die('--workspace must not be inside Assets/, Packages/, ProjectSettings/, Library/ or Temp/');
  const scratch = path.resolve(o.scratch ?? process.env.PXA_REGRESS_SCRATCH ?? path.join(os.tmpdir(), 'pxa-regress'));
  const proj = path.join(scratch, 'project'), ws = path.join(proj, wsRel);
  // the copy and the source must not overlap in either direction (the copy's folders are deleted and rewritten)
  if (isInside(scratch, src) || isInside(src, proj) || isInside(proj, src)) die('the scratch folder must be outside the source project, and the source project outside <scratch>/project');
  const T = {}, t = Date.now();
  const report = { project: '<project>', open: fs.existsSync(path.join(src, 'Temp', 'UnityLockfile')), editor: path.basename(path.dirname(path.dirname(editor))) };
  const say = (s) => { if (!o.json) console.log(s); };
  say(`source project ${report.open ? 'is open in the Editor (Temp/UnityLockfile)' : 'is not open'}: working on a copy`);

  // 0. copy, rewrite the package manifest, inject the tests
  copyProject(src, proj, wsRel, o.clean);
  const mf = path.join(proj, 'Packages/manifest.json'), lf = path.join(proj, 'Packages/packages-lock.json');
  const manifest = readJSON(mf), lock = fs.existsSync(lf) ? readJSON(lf) : null;
  report.droppedPackages = rewriteManifest(manifest, lock, { packageDir: PACKAGE, keepGit: o.keepGit });
  writeJSON(mf, manifest);
  if (lock) writeJSON(lf, lock);
  const inj = path.join(proj, 'Assets/__PxaRegress__/Editor');
  fs.mkdirSync(inj, { recursive: true });
  for (const f of fs.readdirSync(TESTS)) fs.copyFileSync(path.join(TESTS, f), path.join(inj, f));
  const project = readJSON(path.join(ws, 'pxa.project.json'));
  if (!project.unity) die('the workspace has no unity block (pxa init --unity <folder>)');
  // pxa build in the copy must write into the copy's Assets, never back into the source project
  const outRoot = path.resolve(ws, project.unity.assetsRoot ?? '../../Assets', project.unity.outDir ?? '');
  if (!isInside(outRoot, path.join(proj, 'Assets'))) die('the workspace\'s unity.assetsRoot does not point at this project\'s Assets/');
  const assetIds = fs.readdirSync(path.join(ws, 'assets')).filter((id) => fs.existsSync(path.join(ws, 'assets', id, 'asset.json')));
  const ids = o.assets ?? ['hero', 'backdrop'].filter((id) => assetIds.includes(id));
  if (!ids.length) die('no asset to change: pass --assets <id,…>');
  for (const id of ids) if (!assetIds.includes(id)) die(`asset ${id} is not in the workspace`);
  const type = (id) => readJSON(path.join(ws, 'assets', id, 'asset.json')).type;
  const plan = { outDir: `Assets/${project.unity.outDir}`, sheets: ids.filter((id) => type(id) !== 'scene'), scenes: ids.filter((id) => type(id) === 'scene') };
  writeJSON(path.join(scratch, 'plan.json'), plan);
  fs.rmSync(path.join(scratch, 'state.json'), { force: true });
  T.copy = Date.now() - t;
  say(`copy: ${secs(T.copy)} (dropped ${report.droppedPackages.join(', ') || 'no packages'}); changing ${ids.join(', ')}`);

  // 1. baseline
  const b = await runUnity(editor, proj, 'Baseline', scratch, path.join(scratch, 'baseline.xml'), path.join(scratch, 'baseline.log'));
  T.baseline = b.ms;
  say(`unity baseline: ${b.passed}/${b.total} passed in ${secs(b.ms)} (exit ${b.code})${brief(b.failures)}`);
  report.baseline = b;
  if (b.failed || !b.passed) return finish(report, T, o, 1);

  // 2. spec changes + pxa build (then once more: up to date)
  const t2 = Date.now();
  report.changes = Object.fromEntries(ids.map((id) => [id, changeSpec(ws, id, o.negative)]));
  for (const [id, c] of Object.entries(report.changes)) say(`  ${id}: ${c}`);
  const pxa = (args) => spawnSync(process.execPath, [PXA, ...args, '-C', ws, '--json'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  const r1 = pxa(['build', ...ids]);
  let res1;
  try { res1 = JSON.parse(r1.stdout).results; } catch { res1 = []; }
  T.build = Date.now() - t2;
  report.build = res1.map((x) => ({ id: x.id, status: x.status, ok: x.ok, ms: x.ms?.total, error: x.error }));
  say(`pxa build: ${report.build.map((x) => `${x.id} ${x.status}${x.error ? ` (${x.error})` : ''}`).join(', ')} in ${secs(T.build)}`);
  if (r1.status !== 0 || report.build.some((x) => x.status !== 'updated')) return finish(report, T, o, 1);
  const t3 = Date.now();
  let again;
  try { again = JSON.parse(pxa(['build', ...ids]).stdout).results.map((x) => x.status); } catch { again = ['no result']; }
  T.rebuild = Date.now() - t3;
  report.upToDate = again;
  say(`pxa build again: ${again.join(', ')} in ${secs(T.rebuild)}`);
  if (again.length !== ids.length || again.some((s) => s !== 'up to date')) { say('the second build was not up to date (incremental build broken)'); return finish(report, T, o, 1); }

  // 3. verify
  const v = await runUnity(editor, proj, 'Verify', scratch, path.join(scratch, 'verify.xml'), path.join(scratch, 'verify.log'));
  T.verify = v.ms;
  report.verify = v;
  say(`unity verify: ${v.passed}/${v.total} passed in ${secs(v.ms)} (exit ${v.code})${brief(v.failures)}`);
  if (o.negative) {
    // the control passes when Verify caught the renamed sprites as broken references
    const caught = v.failed > 0 && v.failures.some((x) => /broken reference|lost its sprite|sprite curve/.test(x));
    say(`negative control: Verify ${caught ? 'failed as expected (broken references found)' : 'did NOT catch the renamed sprites'}`);
    return finish(report, T, o, caught ? 0 : 1);
  }
  return finish(report, T, o, v.failed || !v.passed || v.console?.errors?.length ? 1 : 0);
}

function finish(report, T, o, code) {
  report.ms = { ...T, total: Object.values(T).reduce((a, b) => a + b, 0) };
  report.ok = code === 0;
  for (const k of ['baseline', 'verify']) {
    const c = report[k]?.console;
    if (!c) continue;
    for (const l of [...c.info.filter((x) => x.startsWith('[PXA-REGRESS]')), ...c.errors.map((x) => `error: ${x}`), ...c.warnings.slice(0, 5).map((x) => `warning: ${x}`)]) if (!o.json) console.log(`  ${k}: ${l}`);
  }
  if (o.json) console.log(JSON.stringify(report, null, 2));
  else console.log(`unity-regress: ${report.ok ? 'PASS' : 'FAIL'} (copy ${secs(T.copy ?? 0)}, baseline ${secs(T.baseline ?? 0)}, build ${secs(T.build ?? 0)}, verify ${secs(T.verify ?? 0)}; total ${secs(report.ms.total)})`);
  return code;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main().then((c) => { process.exitCode = c; }, (e) => { console.error(e.stack); process.exitCode = 1; });
