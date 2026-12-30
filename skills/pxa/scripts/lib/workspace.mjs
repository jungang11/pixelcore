// `pxa init` and `pxa new`: create a workspace (pxa.project.json, styles/, assets/, .pxa/engine pinned copy,
// .gitignore) and spec templates. A workspace lives in the game project, outside Assets (D-05).
import fs from 'node:fs';
import path from 'node:path';
import { engineSeries, pinEngine, engineHash, PXA_ROOT } from './engine.mjs';
import { PROJECT_FILE, loadWorkspace, missingStyle } from './spec.mjs';
import { PxaError, EXIT, canonicalJSON, isId, posix } from './util.mjs';
import { writeAtomic, exists } from './io.mjs';
import { validate, loadSchema, formatErrors } from './schema.mjs';

const TEMPLATES = path.join(PXA_ROOT, 'templates');
const readTemplate = (name) => JSON.parse(fs.readFileSync(path.join(TEMPLATES, name), 'utf8'));

/** the Unity project root at or above dir (has Assets/ and ProjectSettings/) */
function findUnityProject(dir) {
  let d = path.resolve(dir);
  for (;;) {
    if (exists(path.join(d, 'Assets')) && exists(path.join(d, 'ProjectSettings'))) return d;
    const up = path.dirname(d);
    if (up === d) return null;
    d = up;
  }
}

/**
 * Create or complete a workspace. Existing files are kept; the engine is pinned only when missing, or again on purpose
 * with `updateEngine` (the current upstream copy replaces .pxa/engine and engine.hash; outputs change on the next build).
 * @param {string} dir @param {{ unity?: string, updateEngine?: boolean, engine?: string }} o  unity: output folder inside Assets (e.g. "Art/PXA")
 */
export function initWorkspace(dir, o = {}) {
  const ws = path.resolve(dir);
  fs.mkdirSync(ws, { recursive: true });
  const done = [], notes = [];
  const pf = path.join(ws, PROJECT_FILE);
  let project;
  if (exists(pf)) {
    // an existing project file must be valid before init completes it (no TypeError on a missing defaults block)
    const text = fs.readFileSync(pf, 'utf8');
    try { project = JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch (e) {
      throw new PxaError(`${PROJECT_FILE}: invalid JSON (${e.message})`, EXIT.USAGE, { hint: `fix or delete ${PROJECT_FILE}, then run pxa init again` });
    }
    const errors = project && typeof project === 'object' && !Array.isArray(project) ? validate(loadSchema('project'), project) : [{ path: '', message: 'must be an object' }];
    if (errors.length) throw new PxaError(`${PROJECT_FILE}: ${errors.length} schema error(s); init keeps existing files and does not repair them`, EXIT.USAGE,
      { details: formatErrors(PROJECT_FILE, errors), hint: `fix ${PROJECT_FILE}, or delete it to start over` });
    done.push(`kept ${PROJECT_FILE}`);
  } else {
    project = { schema: 1, defaults: { style: 'starter', ppu: 32, padding: 1 } };
    done.push(`created ${PROJECT_FILE}`);
  }
  if (o.unity !== undefined) {
    const out = posix(o.unity).replace(/^\/+|\/+$/g, '').replace(/^Assets\//, '');
    if (!out || /^[A-Za-z]:|^\.\.|\/\.\.\//.test(out)) throw new PxaError(`--unity wants a folder inside Assets, e.g. Art/PXA (got "${o.unity}")`, EXIT.USAGE);
    const unityRoot = findUnityProject(ws);
    let assetsRoot = '../../Assets';
    if (unityRoot) assetsRoot = posix(path.relative(ws, path.join(unityRoot, 'Assets')));
    else notes.push(`no Unity project (Assets/ + ProjectSettings/) above the workspace: assetsRoot set to ${assetsRoot}; edit ${PROJECT_FILE} if needed`);
    project.unity = { assetsRoot, outDir: out };
    notes.push('Unity project: add "*.pxa.json text eol=lf" to its .gitattributes and commit the PNG .meta files (05 §8, §11)');
  }
  // styles
  const styles = path.join(ws, 'styles');
  fs.mkdirSync(styles, { recursive: true });
  const want = project.defaults.style;
  if (!exists(path.join(styles, `${want}.json`))) {
    const st = readTemplate('style.starter.json');
    st.id = want;
    writeAtomic(path.join(styles, `${want}.json`), canonicalJSON(st));
    done.push(`created styles/${want}.json`);
  }
  fs.mkdirSync(path.join(ws, 'assets'), { recursive: true });
  // engine
  const engDir = path.join(ws, '.pxa/engine');
  const series = engineSeries(project.engine?.version);
  if (o.engine && project.engine && o.engine !== series && !o.updateEngine)
    throw new PxaError('Use --update-engine to switch engines in an existing workspace', EXIT.USAGE);
  if (exists(path.join(engDir, 'pixelcore.js')) && project.engine && !o.updateEngine) {
    const h = engineHash(engDir);
    if (h !== project.engine.hash) notes.push(`.pxa/engine differs from engine.hash in ${PROJECT_FILE} (edited?); builds will warn`);
    done.push(`kept .pxa/engine (pixelcore ${project.engine.version})`);
  } else {
    const before = project.engine?.hash;
    const r = pinEngine(ws, o.engine ?? series);
    project.engine = { source: 'pixelcore', version: r.version, hash: r.hash };
    done.push(`${before ? 're-' : ''}pinned pixelcore ${r.version} in .pxa/engine (${r.files} files)${before ? (before === r.hash ? ', unchanged' : ', engine.hash updated') : ''}`);
  }
  const errors = validate(loadSchema('project'), project);
  if (errors.length) throw new PxaError(`${PROJECT_FILE}: schema errors`, EXIT.USAGE, { details: formatErrors(PROJECT_FILE, errors) });
  writeAtomic(pf, canonicalJSON(project));
  const gi = path.join(ws, '.gitignore');
  if (!exists(gi)) {
    writeAtomic(gi, '# pxa workspace: caches and previews are local; the pinned engine (.pxa/engine) is meant to be committed\n.pxa/cache/\n.pxa/*.pxa-*\nbuild/\n.*.tmp\n');
    done.push('created .gitignore');
  }
  return { dir: ws, done, notes, project };
}

/**
 * Write assets/<id>/asset.json from a template.
 * @param {string} wsDir @param {string} type @param {string} id @param {{ style?: string }} o
 */
export function newAsset(wsDir, type, id, o = {}) {
  if (type !== 'character') throw new PxaError(`pxa new: type "${type}" has no template yet (v1: character)`, EXIT.USAGE);
  if (!isId(id)) throw new PxaError(`"${id}" is not a valid id (lower case, digits, single underscores, <= 48 chars)`, EXIT.USAGE);
  if (o.style !== undefined && !isId(o.style)) throw new PxaError(`--style "${o.style}" is not a valid style id (lower case, digits, single underscores, <= 48 chars)`, EXIT.USAGE);
  const ws = loadWorkspace(wsDir);
  const file = path.join(ws.dir, 'assets', id, 'asset.json');
  if (exists(file)) throw new PxaError(`assets/${id}/asset.json already exists`, EXIT.CONFLICT);
  const spec = readTemplate('character.asset.json');
  spec.id = id;
  spec.style = o.style ?? ws.defaults.style;
  if (!exists(path.join(ws.dir, 'styles', `${spec.style}.json`))) throw missingStyle(ws, spec.style);
  writeAtomic(file, canonicalJSON(spec));
  return { file: posix(path.relative(ws.dir, file)) };
}
