#!/usr/bin/env node
// Refresh unity-sample/ (the clean Unity project of this repository) from a working Unity project.
//
//   node tools/unity-sample.mjs --from <Unity project> [--check]
//
// Only what TAKE lists is copied, so nothing else of the working project (Library, bought assets, experiments, editor
// tools such as an MCP bridge) can reach the repository. Packages/ is rewritten: the PXA package by a path inside this
// repository, no packages that are not from the Unity registry. --check reports differences and writes nothing (exit 1).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SAMPLE = 'unity-sample';
const PACKAGE = 'com.pixelcoreunity.pxa', PACKAGE_PATH = `file:../../unity/${PACKAGE}`;
const SCENES = ['Assets/__PxaDemo__/Village.unity', 'Assets/__PxaDemo__/Playground.unity'];

/** files and folders of the working project that belong to the sample; a folder brings its own .meta */
export const TAKE = [
  'Assets/Art/PXA', 'Assets/Samples', ...SCENES,
  'Assets/Settings/Renderer2D.asset', 'Assets/Settings/UniversalRP.asset',
  'Assets/DefaultVolumeProfile.asset', 'Assets/InputSystem_Actions.inputactions', 'Assets/UniversalRenderPipelineGlobalSettings.asset',
  'ArtSource/pxa/assets', 'ArtSource/pxa/styles', 'ArtSource/pxa/pxa.project.json',
  'ProjectSettings',
];
/** never copied although a folder above them is taken: art of a game that is made in the working project and is not part of the sample */
export const LEAVE = [/^(Assets\/Art\/PXA|ArtSource\/pxa\/assets)\/(dungeon|enemy|elite|boss|obj)_/];
const LIBRARY = 'Assets/Art/PXA/PxaVfxLibrary.asset';
/** the effect library lists every sheet of the working project: without the entries of the game */
export const withoutGame = (yaml) => yaml.replace(/^ {2}- key: (?:dungeon|enemy|elite|boss|obj)_[^\n]*\n(?: {4}[^\n]*\n)*/gm, '');
/** files of the sample written by hand, never touched here */
export const OWN = ['README.md', 'LICENSE', '.gitignore', 'ArtSource/pxa/.gitignore'];

const posix = (p) => p.split(path.sep).join('/');
const isText = (b) => !b.includes(0);
const lf = (b) => (isText(b) ? Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1') : b);

function filesBelow(root, rel) {
  const abs = path.join(root, rel);
  if (!fs.existsSync(abs)) throw new Error(`${rel}: not in the working project`);
  if (fs.statSync(abs).isFile()) return [rel];
  return fs.readdirSync(abs, { withFileTypes: true }).filter((e) => !e.name.startsWith('.') && !e.name.endsWith('~'))
    .flatMap((e) => filesBelow(root, `${rel}/${e.name}`)).filter((f) => !LEAVE.some((re) => re.test(f)));
}

/** @param {string} from the working project @returns {Map<string, Buffer>} the sample's files (LF text) */
export function collect(from) {
  const out = new Map();
  for (const take of TAKE) {
    for (const rel of filesBelow(from, take)) out.set(rel, lf(fs.readFileSync(path.join(from, rel))));
    if (out.has(LIBRARY)) out.set(LIBRARY, Buffer.from(withoutGame(out.get(LIBRARY).toString('utf8'))));
    // the .meta of the entry and of every folder above it (their GUIDs are references)
    if (take.startsWith('Assets/')) for (let p = take; p !== 'Assets'; p = path.posix.dirname(p)) {
      const meta = p + '.meta';
      if (fs.existsSync(path.join(from, meta))) out.set(meta, lf(fs.readFileSync(path.join(from, meta))));
    }
  }
  const json = (rel) => JSON.parse(fs.readFileSync(path.join(from, rel), 'utf8'));
  const manifest = json('Packages/manifest.json');
  const local = (v) => /^(file:|https?:|git|ssh)/.test(v);
  const dropped = Object.keys(manifest.dependencies).filter((k) => k !== PACKAGE && local(manifest.dependencies[k]));
  for (const k of dropped) delete manifest.dependencies[k];
  manifest.dependencies[PACKAGE] = PACKAGE_PATH;
  out.set('Packages/manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  // the lock file is left to Unity: it resolves the same registry versions, and a dropped package's own
  // dependencies would stay in it otherwise
  const guid = (rel) => /^guid: ([0-9a-f]{32})/m.exec(out.get(rel + '.meta')?.toString('utf8') ?? '')?.[1];
  const build = out.get('ProjectSettings/EditorBuildSettings.asset').toString('utf8');
  const list = SCENES.map((s) => `  - enabled: 1\n    path: ${s}\n    guid: ${guid(s)}\n`).join('');
  out.set('ProjectSettings/EditorBuildSettings.asset', Buffer.from(build.replace(/ {2}m_Scenes:\n(?: {2}- [^\n]*\n(?: {4}[^\n]*\n)*)*/, () => `  m_Scenes:\n${list}`)));
  return out;
}

/** differences between the wanted files and the sample folder: [{ rel, what }] */
export function compare(want, dir) {
  const diff = [];
  for (const [rel, data] of want) {
    const f = path.join(dir, rel);
    if (!fs.existsSync(f)) diff.push({ rel, what: 'missing' });
    else if (!lf(fs.readFileSync(f)).equals(data)) diff.push({ rel, what: 'differs' });
  }
  const skip = new Set(['Library', 'Temp', 'Logs', 'UserSettings', 'obj', '.pxa', 'build']);
  const walk = (d) => {
    for (const e of fs.existsSync(d) ? fs.readdirSync(d, { withFileTypes: true }) : []) {
      const abs = path.join(d, e.name), rel = posix(path.relative(dir, abs));
      if (e.isDirectory()) { if (!skip.has(e.name)) walk(abs); } else if (!want.has(rel) && !OWN.includes(rel) && !/\.(csproj|sln|slnx)$/.test(rel) && rel !== 'Packages/packages-lock.json') diff.push({ rel, what: 'extra' });
    }
  };
  walk(dir);
  return diff;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), i = args.indexOf('--from'), from = i >= 0 && args[i + 1] ? path.resolve(args[i + 1]) : null;
  if (!from || !fs.existsSync(path.join(from, 'ProjectSettings/ProjectVersion.txt'))) {
    console.error('usage: node tools/unity-sample.mjs --from <Unity project> [--check]'); process.exit(2);
  }
  const dir = path.join(ROOT, SAMPLE), want = collect(from), diff = compare(want, dir), check = args.includes('--check');
  for (const d of diff.slice(0, 40)) console.log(`${d.what.padEnd(8)} ${d.rel}`);
  if (diff.length > 40) console.log(`… ${diff.length - 40} more`);
  if (!check) {
    for (const { rel, what } of diff) {
      const f = path.join(dir, rel);
      if (what === 'extra') { fs.rmSync(f); continue; }
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.writeFileSync(f, want.get(rel));
    }
  }
  const mb = [...want.values()].reduce((a, b) => a + b.length, 0) / 1048576;
  console.log(`unity-sample: ${want.size} files, ${mb.toFixed(1)} MiB, ${diff.length} difference(s)${check ? '' : diff.length ? ' written' : ''}`);
  process.exit(check && diff.length ? 1 : 0);
}
