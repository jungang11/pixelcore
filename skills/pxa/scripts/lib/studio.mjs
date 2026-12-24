// The loop around building, for a person or an AI agent at work in a game project:
//   status   what is in the workspace and what needs a build · watch   build what was saved, when it was saved
//   new --from   start from an example · agents   the guide an AI agent of the game project reads
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, listAssets, PROJECT_FILE } from './spec.mjs';
import { build, inputKey } from './build.mjs';
import { upToDate } from './incremental.mjs';
import { engineHash, PXA_ROOT, listFiles } from './engine.mjs';
import { writeAtomic, exists, readIf } from './io.mjs';
import { PxaError, EXIT, canonicalJSON, isId, posix } from './util.mjs';

const readJSON = (f) => { const t = fs.readFileSync(f, 'utf8'); return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); };

/**
 * Every asset: { id, type, style, state, animations, notes?, error? }. state: "up to date" | "changed" (spec, style, module, engine
 * or pxa itself since the last build, or never built here) | "not built" (no output yet) | "failed" (the last build) | "broken" (the spec does not load).
 */
export function status(wsDir) {
  const ws = loadWorkspace(wsDir), all = listAssets(ws);
  let engineH = null;
  try { engineH = engineHash(path.join(ws.dir, '.pxa/engine')); } catch { /* not pinned: nothing is up to date */ }
  const assets = all.map((id) => {
    let a = {};
    try { a = readJSON(path.join(ws.dir, 'assets', id, 'asset.json')); } catch (e) { return { id, type: '?', state: 'broken', error: `invalid JSON: ${e.message}` }; }
    const out = { id, type: a.type ?? '?', style: a.style ?? ws.defaults.style, animations: (a.animations ?? []).map((x) => x.name) };
    if (a.notes) out.notes = a.notes;
    const key = engineH ? inputKey(ws, id, all, engineH) : null;
    let report = null;
    try { report = readJSON(path.join(ws.dir, 'build', `${id}.report.json`)); } catch { /* never built here */ }
    if (engineH && !key) out.state = 'broken';
    else if (report?.ok === false) { out.state = 'failed'; out.error = report.error; }
    else if (key && upToDate(ws, id, key)) out.state = 'up to date';
    else out.state = exists(path.join(ws.outRoot, id, `${id}.pxa.json`)) ? 'changed' : 'not built';
    return out;
  });
  return { workspace: ws.dir, unity: ws.project.unity ?? null, engine: engineH ? ws.project.engine?.version ?? null : null, styles: fs.readdirSync(path.join(ws.dir, 'styles')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(), assets };
}

/** which assets a changed file touches: its own folder; a style: every asset that uses it; else none */
export function touched(ws, rel, assets) {
  const p = posix(rel).split('/');
  if (p[0] === 'assets' && p[1]) return assets.filter((a) => a.id === p[1]).map((a) => a.id);
  if (p[0] === 'styles' && p[1]?.endsWith('.json')) return assets.filter((a) => a.style === p[1].slice(0, -5)).map((a) => a.id);
  return [];
}

/**
 * Builds what is saved until `stop` resolves (or for ever). A save is taken once the files have been quiet for `quiet` ms.
 * @param {string} wsDir @param {{ log: (line: string) => void, quiet?: number, stop?: Promise<any>, gpu?: boolean }} o  gpu false: props and scenes are named, not built
 */
export async function watch(wsDir, o) {
  const ws = loadWorkspace(wsDir), quiet = o.quiet ?? 400, waiting = new Set();
  let last = 0, over = false;
  const note = (dir) => (_e, name) => { if (!name || /(^|[\\/])\.|\.tmp$|~$/.test(name)) return; waiting.add(path.join(dir, name)); last = Date.now(); };
  const watchers = ['assets', 'styles'].map((d) => fs.watch(path.join(ws.dir, d), { recursive: true }, note(d)));
  o.stop?.then(() => { over = true; });
  o.log(`watching ${listAssets(ws).length} asset(s); save a spec to build it`);
  try {
    while (!over) {
      await new Promise((r) => setTimeout(r, Math.min(150, quiet)));
      if (!waiting.size || Date.now() - last < quiet) continue;
      const files = [...waiting];
      waiting.clear();
      const known = status(ws.dir).assets, ids = [...new Set(files.flatMap((f) => touched(ws, f, known)))].filter((id) => known.find((a) => a.id === id).state !== 'up to date');
      const heavy = o.gpu === false ? ids.filter((id) => ['prop', 'scene'].includes(known.find((a) => a.id === id).type)) : [];
      for (const id of heavy) o.log(`${id}: changed (GPU asset: pxa build ${id})`);
      const run = ids.filter((id) => !heavy.includes(id));
      if (!run.length) continue;
      const { results } = await build(ws.dir, run, {});
      for (const r of results) o.log(r.ok ? `${r.id}: ${r.status}${r.ms?.total ? ` in ${Math.round(r.ms.total)} ms` : ''}` : `${r.id}: FAILED ${r.error}${r.details?.length ? ` | ${r.details.slice(0, 3).join(' | ')}` : ''}${r.hint ? ` → ${r.hint}` : ''}`);
    }
  } finally { for (const w of watchers) w.close(); }
}

/** the example workspaces that come with pxa (repository or package): [{ id, type, dir, ws }] */
export function examples() {
  const root = path.resolve(PXA_ROOT, '../../examples'), out = [];
  if (!exists(root)) return out;
  for (const w of fs.readdirSync(root, { withFileTypes: true })) {
    const dir = path.join(root, w.name, 'assets');
    if (!w.isDirectory() || !exists(dir)) continue;
    for (const id of fs.readdirSync(dir)) { const f = path.join(dir, id, 'asset.json'); if (exists(f)) { const a = readJSON(f); out.push({ id, type: a.type, style: a.style ?? readJSON(path.join(root, w.name, PROJECT_FILE)).defaults.style, dir: path.join(dir, id), ws: path.join(root, w.name) }); } }
  }
  return out.sort((a, b) => (a.type < b.type ? -1 : a.type > b.type ? 1 : a.id < b.id ? -1 : 1));
}

/** a new asset as a copy of an example (its style comes along when the workspace has none of that name) */
export function newFrom(wsDir, type, id, from, o = {}) {
  if (!isId(id)) throw new PxaError(`"${id}" is not a valid id (lower case, digits, single underscores, <= 48 chars)`, EXIT.USAGE);
  const ws = loadWorkspace(wsDir), list = examples(), ex = list.find((e) => e.id === from && (!type || e.type === type));
  if (!ex) throw new PxaError(`no example "${from}"${type ? ` of type ${type}` : ''}`, EXIT.USAGE, { hint: `pxa examples lists them: ${list.filter((e) => !type || e.type === type).map((e) => e.id).join(', ')}` });
  const dir = path.join(ws.dir, 'assets', id);
  if (exists(dir)) throw new PxaError(`assets/${id} already exists`, EXIT.CONFLICT);
  const style = o.style ?? ex.style, target = path.join(ws.dir, 'styles', `${style}.json`), done = [];
  if (!exists(target)) {
    const src = path.join(ex.ws, 'styles', `${style}.json`);
    if (!exists(src)) throw new PxaError(`style "${style}" not found in styles/`, EXIT.USAGE);
    fs.copyFileSync(src, target);
    done.push(`styles/${style}.json`);
  }
  for (const rel of listFiles(ex.dir)) { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.copyFileSync(path.join(ex.dir, rel), f); }
  const spec = readJSON(path.join(dir, 'asset.json'));
  spec.id = id; spec.style = style;
  writeAtomic(path.join(dir, 'asset.json'), canonicalJSON(spec));
  done.push(`assets/${id}/`);
  return { files: done, type: ex.type };
}

const BEGIN = '<!-- pxa:begin (written by `pxa agents`; edits inside are replaced) -->', END = '<!-- pxa:end -->';
/** the guide for AI agents of a game project */
export function guideText(o) {
  return `${BEGIN}
## Pixel art in this project (pxa)

All sprites, effects and backgrounds are generated: specs in \`${o.ws}/assets/<id>/asset.json\`, outputs in \`Assets/${o.out}/<id>/\`.
**Never edit or draw a PNG in \`Assets/${o.out}\`.** Change the spec and build; Unity takes the result over and every reference stays.

\`\`\`sh
P="node ${o.cli}"          # run in ${o.ws}
$P status                  # what there is, what needs a build
$P examples                # what can be copied; $P new --from <example> <id>
$P build <id>              # render, check, write to Assets/ (or let "$P watch" do it at every save)
$P look <id> --frames walk.side.*      # see frames big: build/<id>.look.png. Look at your own work before you say it is done
$P rig <id> --view side --anchor head  # the bare figure as text, to place drawings by
\`\`\`

Read before the first asset of a kind (in \`${o.skill}\`): \`SKILL.md\` (workflow, rules), then \`references/drawing.md\` +
\`spec.md\` (characters), \`references/vfx.md\` (effects), \`references/scenes-props.md\` (backgrounds, props),
\`references/unity.md\` (what Unity makes of it).

- Ids, animation names and views are references: do not rename what a scene uses.
- Match the cast: same style file, scale (\`H\`) and light as the characters beside it. Compare with \`$P look <new> <old>\`.
- Finish when the gates pass, the quality line has no MISS you cannot explain, and you have looked at every animation.
- No downloaded or bought images in specs. Report what you could not solve instead of hiding it.
${END}
`;
}

/** writes the guide into the game project's AGENTS.md (its marked part only) and a CLAUDE.md that points to it when there is none */
export function writeAgents(wsDir) {
  const ws = loadWorkspace(wsDir);
  if (!ws.project.unity) throw new PxaError('this workspace has no Unity project (pxa init --unity <folder in Assets>)', EXIT.USAGE);
  const root = path.dirname(path.resolve(ws.dir, ws.project.unity.assetsRoot)), done = [];
  const rel = (p) => { const r = posix(path.relative(root, p)); return r.startsWith('..') && r.split('../').length > 4 ? posix(p) : r; };
  const inWs = posix(path.relative(ws.dir, path.join(PXA_ROOT, 'scripts/pxa.mjs')));
  const text = guideText({ ws: posix(path.relative(root, ws.dir)), out: ws.project.unity.outDir, cli: inWs, skill: rel(PXA_ROOT) });
  const f = path.join(root, 'AGENTS.md'), old = readIf(f, 'utf8');
  let next = text;
  if (old !== null) {
    const a = old.indexOf('<!-- pxa:begin'), b = old.indexOf(END);
    next = a >= 0 && b > a ? old.slice(0, a) + text.trimEnd() + old.slice(b + END.length) : `${old.trimEnd()}\n\n${text}`;
  }
  if (next !== old) { writeAtomic(f, next); done.push(old === null ? 'created AGENTS.md' : 'updated AGENTS.md'); } else done.push('AGENTS.md is current');
  const c = path.join(root, 'CLAUDE.md');
  if (!exists(c)) { writeAtomic(c, '@AGENTS.md\n'); done.push('created CLAUDE.md'); }
  return { root, done };
}
