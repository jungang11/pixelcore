// The pixelcore engine: where the upstream skill is, the pinned copy in a workspace (.pxa/engine/), its LF-normalised
// hash (05 §2), and loading it. Product code imports the PINNED copy so an upstream update never changes the output
// of an existing workspace by itself.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PxaError, EXIT, sha256, scrub } from './util.mjs';
import { renameRetry } from './io.mjs';

export const PXA_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');   // skills/pxa

/** upstream files the CLI imports, copied to .pxa/engine/tools/ (M3 adds the GPU tools: harness, serve, …) */
export const PINNED_TOOLS = ['scripts/lib/png.mjs'];

const DEFAULT_ENGINE = '0.4';

export function engineSeries(version) {
  if (!version) return DEFAULT_ENGINE;
  return version?.startsWith('0.4.') ? '0.4' : '0.3';
}

/**
 * The upstream pixelcore skill folder: PXA 보존본 우선. 별도 설치 시 PXA_PIXELCORE로 호환 엔진을 지정한다.
 * @returns {{ root: string, engine: string, version: string }}
 */
export function upstream(series = DEFAULT_ENGINE) {
  if (series === '0.4') {
    const root = path.resolve(PXA_ROOT, '../pixelcore');
    if (!fs.existsSync(path.join(root, 'SKILL.md'))) throw new PxaError('Restore skills/pixelcore 0.4.0', EXIT.ENV);
    if (!/version:\s*"?0\.4\.0"?\s/m.test(fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8')))
      throw new PxaError('Expected pixelcore 0.4.0', EXIT.ENV);
    return { root, engine: path.join(root, 'assets/engine'), base: '0.4.0', version: '0.4.0+pxa.9', patches: LOCAL_PATCHES };
  }
  if (series !== '0.3') throw new PxaError('Use --engine 0.3 or --engine 0.4', EXIT.USAGE);
  const cands = [path.join(PXA_ROOT, 'engine-0.3'), process.env.PXA_PIXELCORE].filter(Boolean);
  for (const root of cands) {
    const engine = path.join(root, 'assets/engine');
    if (fs.existsSync(path.join(engine, 'pixelcore.js'))) {
      let version = '0.0.0';
      try { version = /version:\s*"?([0-9][^"\s]*)"?/.exec(fs.readFileSync(path.join(root, 'SKILL.md'), 'utf8'))?.[1] ?? version; } catch { /* no SKILL.md */ }
      if (version !== '0.3.0') continue;
      const patches = localPatches(engine);
      return { root, engine, version: patches.length ? `${version}+pxa.${patches.length}` : version, base: version, patches };
    }
  }
  throw new PxaError('pixelcore skill not found (expected skills/pxa/engine-0.3 or PXA_PIXELCORE)', EXIT.ENV,
    { hint: 'restore engine-0.3 or set PXA_PIXELCORE to a compatible pixelcore 0.3.0 folder' });
}

/**
 * The fork's local patches to upstream files (UPSTREAM.md "Local patches"), in order, each recognised by a marker in
 * the patched file: the pinned version becomes `<upstream version>+pxa.<n>` (n = patches present), so a manifest
 * says which patched engine drew it. A plain upstream install has none and keeps its own version.
 */
export const LOCAL_PATCHES = Object.freeze([
  { id: 'P1-P6', file: 'anim/body.js', marker: 'o.arms', what: 'body.js opt-in character quality options (D-22): arms, taper, chest, belly, limbs, hands, shoes, fringe, tufts, hair cap, hair sides, eyes, glint, selout' },
  { id: 'P7-P15', file: 'anim/body.js', marker: 'o.legLen', what: 'body.js opt-in quality-bar options (D-24, 15): legLen, ponytail, skirt, hat / hatShape, topFinish, handTone, persp, pose.handZ, pose.trail; eye px kept on the skin, J.sz with arms' },
  { id: 'P16', file: 'anim/body.js', marker: 'J.legR', what: 'body.js S3 review fixes: sized eyes clipped px by px to the skin, the eye white beside a glint, joint J.legR (leg radius, for the Q1 measure)' },
  { id: 'P17', file: 'anim/body.js', marker: 'o.walkBob', what: 'body.js opt-in motion options (S3 pass 2): walkBob, headLag, hairLag, swingFront, sway' },
  { id: 'P18', file: 'gfx/shaders/gbuffer.glsl.js', marker: 'LAYER_ID_FS', what: "renderer debug view 'layer': the baked layer that owns each px (M3 scene decomposition)" },
  { id: 'P19', file: 'gfx/renderer.js', marker: 'setRenderMask', what: 'renderer.setRenderMask: draw only some layers, lit by the whole scene (M3 scene decomposition)' },
  { id: 'P20', file: 'anim/body.js', marker: 'o.upright', what: 'body.js / figure.js opt-in motion options (S3 pass 3): upright, tilt, steadyShade (part formThrough), poseFolds' },
  { id: 'P21', file: 'anim/states.js', marker: 'o.runReach', what: 'states.js runReach (extended run legs), body.js profile walk shoulders and knee light (S3 pass 4)' },
  { id: 'P22', file: 'anim/body.js', marker: 'o.handShape', what: 'body.js opt-in hand and boot silhouettes (D-29 tier hd): handShape mitt, shoeShape boot' },
]);

/** @param {string} engineDir @returns {Array<typeof LOCAL_PATCHES[number]>} the patches the engine folder carries */
export function localPatches(engineDir) {
  const out = [];
  for (const p of LOCAL_PATCHES) {
    let text = '';
    try { text = fs.readFileSync(path.join(engineDir, p.file), 'utf8'); } catch { /* no such file */ }
    if (!text.includes(p.marker)) break;              // patches stack: a later one needs the earlier ones
    out.push(p);
  }
  return out;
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
export function pinEngine(wsDir, series = DEFAULT_ENGINE) {
  const up = upstream(series);
  const dst = path.join(wsDir, '.pxa/engine');
  const tmp = dst + '.pxa-new';
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(tmp, { recursive: true });
  const files = listFiles(up.engine);
  for (const rel of files) {
    fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true });
    fs.copyFileSync(path.join(up.engine, rel), path.join(tmp, rel));
  }
  if (series === '0.4') {
    const patches = JSON.parse(fs.readFileSync(path.join(PXA_ROOT, 'engine-0.4/patches.json'), 'utf8'));
    for (const [file, changes] of Object.entries(patches)) {
      const target = path.join(tmp, file);
      let source = fs.readFileSync(target, 'utf8').replace(/\r\n/g, '\n');
      for (const [before, after] of changes) {
        if (!source.includes(before) || source.indexOf(before) !== source.lastIndexOf(before))
          throw new PxaError(`Cannot apply the 0.4 patch to ${file}`, EXIT.ENV);
        source = source.replace(before, () => after);
      }
      fs.writeFileSync(target, source);
    }
    const legacy = upstream('0.3').engine;
    const anim = path.join(legacy, 'anim');
    // 기존 공개 장면에서 쓰는 0.4 삭제 API. 새 장면은 0.4의 lobes와 marks를 직접 사용한다.
    for (const [file, name, particles] of [
      ['paint/air', 'cloudField'], ['paint/backdrop', 'fogBank'], ['core/period', 'loopParticles'],
      ['fxkit/plane', 'createPerspPlane', '../marks/shared.js'], ['fxkit/emitters', 'createPuffs', '../gfx/passes/fx.js'],
    ]) {
      const src = fs.readFileSync(path.join(legacy, file + '.js'), 'utf8');
      fs.writeFileSync(path.join(tmp, file + '-pxa.js'), particles ? src.replace('../phys/particles.js', particles) : src);
      fs.appendFileSync(path.join(tmp, 'pixelcore.js'), `export { ${name} } from './${file}-pxa.js';\n`);
    }
    fs.copyFileSync(path.join(anim, 'body.js'), path.join(tmp, 'anim/body.js'));
    fs.copyFileSync(path.join(anim, 'plan.js'), path.join(tmp, 'anim/pxa-plan.js'));
  }
  for (const t of PINNED_TOOLS) {
    fs.mkdirSync(path.join(tmp, 'tools'), { recursive: true });
    fs.copyFileSync(path.join(up.root, t), path.join(tmp, 'tools', path.basename(t)));
  }
  // MIT: the licence travels with every substantial copy (08 §6)
  const lic = [path.join(up.root, 'LICENSE'), path.resolve(up.root, '../../LICENSE')].find((p) => fs.existsSync(p));
  if (!lic) throw new PxaError('pixelcore LICENSE not found next to the skill or at the repository root', EXIT.ENV);
  fs.copyFileSync(lic, path.join(tmp, 'LICENSE.pixelcore'));
  const patched = up.patches.length
    ? `\nLocal patches of the pxa fork (opt-in options; without them the engine draws as upstream ${up.base}; UPSTREAM.md "Local patches"):\n\n` +
      up.patches.map((p) => `- ${p.id} \`${p.file}\`: ${p.what}\n`).join('')
    : '';
  fs.writeFileSync(path.join(tmp, 'README.md'),
    `# Pinned pixelcore engine\n\nCopied by \`pxa init\` from pixelcore ${up.version} (MIT, see LICENSE.pixelcore).\n` +
    'Do not edit: `pxa build` checks this folder against `engine.hash` in pxa.project.json.\n' + patched);
  swapIn(tmp, dst);
  return { version: up.version, hash: engineHash(dst), files: listFiles(dst).length };
}

/**
 * Replace folder `dst` by `tmp`: dst → dst.pxa-old, tmp → dst, then delete the old copy. A swap cut short earlier (dst
 * missing, dst.pxa-old there) is undone first. When the second rename fails the old copy goes back; if even that
 * fails it stays in dst.pxa-old and the next run puts it back. tmp stays for the next run to clear.
 * Renames are retried for about 5 s: on Windows a virus scanner often still holds the files just copied into tmp.
 * @param {string} tmp @param {string} dst
 * @param {{ rename?: (a: string, b: string) => void, renameOnce?: (a: string, b: string) => void }} [io] test seams: the
 *   whole rename, or the single attempt that is retried
 */
export function swapIn(tmp, dst, io = {}) {
  const rename = io.rename ?? ((a, b) => renameRetry(a, b, 9, io.renameOnce));
  const old = dst + '.pxa-old', rel = path.basename(path.dirname(dst)) + '/' + path.basename(dst);
  const hint = 'close programs that hold files in .pxa (an editor, a virus scanner), then run pxa init --update-engine again';
  if (!fs.existsSync(dst) && fs.existsSync(old)) {
    try { rename(old, dst); } catch (e) {
      throw new PxaError(`the previous engine is still in ${rel}.pxa-old and could not be moved back (${e.code ?? e.message}); nothing else changed`, EXIT.ENV, { hint });
    }
  }
  fs.rmSync(old, { recursive: true, force: true });
  const had = fs.existsSync(dst);
  if (had) {
    try { rename(dst, old); } catch (e) {
      throw new PxaError(`re-pinning the engine failed: ${rel} could not be moved aside (${e.code ?? e.message}); the current engine is unchanged`, EXIT.ENV, { hint });
    }
  }
  try { rename(tmp, dst); } catch (e) {
    let back = !had;
    if (had) { try { fs.rmSync(dst, { recursive: true, force: true }); rename(old, dst); back = true; } catch { /* left in .pxa-old: the next run moves it back */ } }
    const where = !had ? 'no engine was pinned before' : back ? `the previous engine is back in ${rel}` : `the previous engine is in ${rel}.pxa-old (the next run puts it back)`;
    throw new PxaError(`re-pinning the engine failed (${e.code ?? e.message}); ${where}`, EXIT.ENV, { hint });
  }
  if (had) fs.rmSync(old, { recursive: true, force: true });
}

/**
 * Placeholders for scrubbing messages (05 §7): the pinned and the upstream engine → <engine>, the pxa skill → <pxa>,
 * the workspace → <workspace> (home → ~ is added by scrub itself).
 * @param {string} [wsDir]
 * @returns {[string, string][]}
 */
export function scrubRoots(wsDir) {
  const roots = [[PXA_ROOT, '<pxa>']];
  for (const series of ['0.3', '0.4']) {
    try { roots.push([upstream(series).root, '<engine>']); } catch { /* no upstream */ }
  }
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
