// The pixelcore engine: where the upstream skill is, the pinned copy in a workspace (.pxa/engine/), its LF-normalised
// hash (05 §2), and loading it. Product code imports the PINNED copy so an upstream update never changes the output
// of an existing workspace by itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PxaError, EXIT, sha256, scrub } from './util.mjs';

export const PXA_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');   // skills/pxa

/** upstream files the CLI imports, copied to .pxa/engine/tools/ (M3 adds the GPU tools: harness, serve, …) */
export const PINNED_TOOLS = ['scripts/lib/png.mjs'];

/**
 * The upstream pixelcore skill folder: env PXA_PIXELCORE, else the sibling `../pixelcore` of skills/pxa.
 * @returns {{ root: string, engine: string, version: string }}
 */
export function upstream() {
  const cands = [process.env.PXA_PIXELCORE, path.resolve(PXA_ROOT, '../pixelcore')].filter(Boolean);
  for (const root of cands) {
    const engine = path.join(root, 'assets/engine');
    if (fs.existsSync(path.join(engine, 'pixelcore.js'))) {
      let version = '0.0.0';
      try { version = /version:\s*"?([0-9][^"\s]*)"?/.exec(fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8'))?.[1] ?? version; } catch { /* no SKILL.md */ }
      return { root, engine, version };
    }
  }
  throw new PxaError('pixelcore skill not found (expected next to skills/pxa as skills/pixelcore, or set PXA_PIXELCORE)', EXIT.ENV,
    { hint: 'install the pixelcore skill beside pxa, or point PXA_PIXELCORE at its folder' });
}

/** files below dir (POSIX relative, sorted), skipping dot-entries (tool state such as .omc/ must never be pinned) */
export function listFiles(dir) {
  const out = [];
  const walk = (d, rel) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name.startsWith('.')) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r);
      else if (e.isFile()) out.push(r);
    }
  };
  walk(dir, '');
  return out.sort();
}

/**
 * Hash of a pinned engine folder: for every file in path order, "<rel path>\0<LF-normalised content>\0".
 * Identical on every OS and with any git autocrlf setting.
 */
export function engineHash(dir) {
  const parts = [];
  for (const rel of listFiles(dir)) {
    const buf = fs.readFileSync(path.join(dir, rel));
    const text = buf.includes(0) ? buf : Buffer.from(buf.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
    parts.push(Buffer.from(rel + '\0'), text, Buffer.from('\0'));
  }
  return 'sha256:' + sha256(Buffer.concat(parts));
}

/**
 * Copy the upstream engine + tools + licence into <ws>/.pxa/engine/. Returns { version, hash, files }.
 * @param {string} wsDir
 */
export function pinEngine(wsDir) {
  const up = upstream();
  const dst = path.join(wsDir, '.pxa/engine');
  const tmp = dst + '.pxa-new';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const files = listFiles(up.engine);
  for (const rel of files) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.copyFileSync(path.join(up.engine, rel), path.join(tmp, rel));
  }
  for (const t of PINNED_TOOLS) {
    fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true });
    fs.copyFileSync(path.join(up.root, t), path.join(tmp, 'tools', path.basename(t)));
  }
  // MIT: the licence travels with every substantial copy (08 §6)
  const lic = [path.join(up.root, 'LICENSE'), path.resolve(up.root, '../../LICENSE')].find((p) => fs.existsSync(p));
  if (!lic) throw new PxaError('pixelcore LICENSE not found next to the skill or at the repository root', EXIT.ENV);
  fs.copyFileSync(lic, path.join(tmp, 'LICENSE.pixelcore'));
  fs.writeFileSync(path.join(tmp, 'README.md'),
    `# Pinned pixelcore engine\n\nCopied by \`pxa init\` from pixelcore ${up.version} (MIT, see LICENSE.pixelcore).\n` +
    'Do not edit: `pxa build` checks this folder against `engine.hash` in pxa.project.json.\n');
  fs.rmSync(dst, { recursive: true, force: true });
  fs.renameSync(tmp, dst);
  return { version: up.version, hash: engineHash(dst), files: files.length + PINNED_TOOLS.length + 2 };
}

/**
 * Placeholders for scrubbing messages (05 §7): the pinned and the upstream engine → <engine>, the pxa skill → <pxa>,
 * the workspace → <workspace> (home → ~ is added by scrub itself).
 * @param {string} [wsDir]
 * @returns {[string, string][]}
 */
export function scrubRoots(wsDir) {
  const roots = [[PXA_ROOT, '<pxa>']];
  try { roots.push([upstream().root, '<engine>']); } catch { /* no upstream */ }
  if (wsDir) roots.push([path.join(path.resolve(wsDir), '.pxa/engine'), '<engine>'], [path.resolve(wsDir), '<workspace>']);
  return roots;
}

const loaded = new Map();
/**
 * Import the pinned engine and PNG tools of a workspace.
 * @param {string} wsDir
 * @returns {Promise<{ E: any, png: { encodePNG: Function, decodePNG: Function }, dir: string }>}
 */
export async function loadEngine(wsDir) {
  const dir = path.join(wsDir, '.pxa/engine');
  if (loaded.has(dir)) return loaded.get(dir);
  if (!fs.existsSync(path.join(dir, 'pixelcore.js')) || !fs.existsSync(path.join(dir, 'tools/png.mjs'))) {
    throw new PxaError('no pinned engine in .pxa/engine of the workspace', EXIT.ENV,
      { hint: 'run `pxa init` in the workspace to pin the pixelcore engine' });
  }
  let E, png;
  try {
    E = await import(pathToFileURL(path.join(dir, 'pixelcore.js')).href);
    png = await import(pathToFileURL(path.join(dir, 'tools/png.mjs')).href);
    for (const f of ['createUiBuffer', 'setFrame', 'createBiped']) if (typeof E[f] !== 'function') throw new Error(`pixelcore.js exports no ${f}()`);
    if (typeof png.encodePNG !== 'function') throw new Error('tools/png.mjs exports no encodePNG()');
  } catch (e) {
    // a damaged or hand-edited pinned copy is an environment problem, not a gate failure
    throw new PxaError(`the pinned engine in .pxa/engine failed to load: ${scrub(e.message, [[dir, '<engine>'], [wsDir, '<workspace>']])}`, EXIT.ENV,
      { hint: 'restore .pxa/engine from VCS, or delete it and run `pxa init` to pin it again' });
  }
  const r = { E, png, dir };
  loaded.set(dir, r);
  return r;
}
