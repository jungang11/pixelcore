#!/usr/bin/env node
// Make the package that people install: the Unity package with the pxa CLI, the pixelcore engine and the examples inside
// (Tools~, a folder Unity does not import), so that one install brings everything and the versions always fit.
//
//   node tools/pack-upm.mjs [--out dist/com.pixelcoreunity.pxa]
//
// The repository itself keeps no copy: the output is for a release (a branch, a tag or an archive).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
/** what goes into Tools~: [folder, what of it stays out] */
export const TOOLS = [
  ['skills/pxa', /^test(\/|$)/],
  ['skills/pixelcore', /^(?!assets(?:$|\/engine(?:$|\/))|scripts(?:$|\/lib(?:$|\/png\.mjs$))|SKILL\.md$)/],
  ['examples', /(^|\/)(\.pxa|build)(\/|$)/],
];
const LICENSES = ['LICENSE', 'NOTICE.md'];

const posix = (p) => p.split(path.sep).join('/');
function copy(from, to, skip) {
  let n = 0, bytes = 0;
  const walk = (rel) => {
    for (const e of fs.readdirSync(path.join(from, rel), { withFileTypes: true })) {
      const r = posix(path.join(rel, e.name));
      if (skip?.test(r) || e.name === '.DS_Store') continue;
      if (e.isDirectory()) { walk(r); continue; }
      const f = path.join(to, r);
      fs.mkdirSync(path.dirname(f), { recursive: true });
      fs.copyFileSync(path.join(from, r), f);
      n++; bytes += fs.statSync(f).size;
    }
  };
  walk('');
  return { n, bytes };
}

/** @param {string} out an empty or missing folder, or one this script made */
export function pack(out) {
  if (fs.existsSync(out) && fs.readdirSync(out).length) {
    if (!fs.existsSync(path.join(out, 'package.json')) || JSON.parse(fs.readFileSync(path.join(out, 'package.json'), 'utf8')).name !== 'com.pixelcoreunity.pxa') throw new Error(`${out} is not empty and not a packed package`);
    fs.rmSync(out, { recursive: true });
  }
  const parts = { package: copy(path.join(ROOT, 'unity/com.pixelcoreunity.pxa'), out) };
  for (const [dir, skip] of TOOLS) parts[dir] = copy(path.join(ROOT, dir), path.join(out, 'Tools~', dir), skip);
  for (const f of LICENSES) if (fs.existsSync(path.join(ROOT, f))) fs.copyFileSync(path.join(ROOT, f), path.join(out, 'Tools~', f));
  return parts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const i = process.argv.indexOf('--out'), out = path.resolve(i > 0 ? process.argv[i + 1] : path.join(ROOT, 'dist/com.pixelcoreunity.pxa'));
  const parts = pack(out);
  for (const [k, v] of Object.entries(parts)) console.log(`${k.padEnd(18)} ${String(v.n).padStart(4)} files  ${(v.bytes / 1048576).toFixed(1)} MiB`);
  console.log(`packed ${posix(path.relative(process.cwd(), out)) || out}`);
}
