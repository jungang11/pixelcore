// Workspace, project, style and asset loading: schema validation, semantic checks, defaults (proportion presets),
// and the resolved build model (rows = animation × view × facing, sprite names, source hash). 05 §2–§5.
import fs from 'node:fs';
import path from 'node:path';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { PxaError, EXIT, isId, lf, jsonHash, posix } from './util.mjs';

export const PROJECT_FILE = 'pxa.project.json';

// ---------------------------------------------------------------------------------------------------------------
// proportion presets (style.proportion, D-17). Explicit body.options always win.
// SD: a big head on a short, broad body. Tuned on the example hero (WORK_LOG 2026-12-07 M1): head 0.5 at H 28 with
// build 1.3 / hem 0.3 reads as chibi at 1× without a custom drawHead; head 0.55 at H 24 leaves legs too short to keep
// the feet on the ground row, and hairLen > 0 covers the face from the front.
// ---------------------------------------------------------------------------------------------------------------
export const PRESETS = Object.freeze({
  biped: {
    sd: { H: 28, head: 0.5, build: 1.3, hem: 0.3, sleeve: 'short', hairLen: 0, folds: 1, face: true },
    normal: { H: 36, head: 0.25, build: 1.0, hem: 0.36, sleeve: 'long', hairLen: 0, folds: 2, face: true },
  },
  quadruped: {
    sd: { L: 24, headSize: 0.25, legs: 0.32, girth: 0.46, snout: 0.7, earLen: 1.1, tailLen: 0.35 },
    normal: { L: 30 },
  },
  plan: { sd: {}, normal: {} },
  tiny: { sd: { H: 9 }, normal: { H: 12 } },
});

/** option whitelist per plan: name → type check (05 §4.2: numbers, strings, booleans of the upstream options) */
const num = (lo, hi) => (v) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? null : `a number in ${lo}..${hi}`;
const int = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi ? null : `an integer in ${lo}..${hi}`;
const oneOf = (...xs) => (v) => (xs.includes(v) ? null : `one of ${xs.map((x) => JSON.stringify(x)).join(', ')}`);
const bool = (v) => (typeof v === 'boolean' ? null : 'true or false');
const hex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? null : 'a colour "#rrggbb"');
const OPTIONS = {
  biped: {
    H: num(10, 160), head: num(0.15, 0.6), build: num(0.5, 2), hem: num(0, 0.8), sleeve: oneOf('long', 'short'),
    hairLen: num(0, 1), belt: bool, folds: int(0, 4), face: bool, eyes: bool, brow: hex, smooth: bool,
  },
  quadruped: {
    L: num(8, 160), legs: num(0.1, 1), girth: num(0.2, 1), headSize: num(0.08, 0.4), neck: num(0, 0.6), snout: num(0, 2),
    ears: oneOf('up', 'flop', 'round', 'none'), earLen: num(0, 2), tailLen: num(0, 1.5), tailW: num(0.01, 0.3), smooth: bool,
  },
  tiny: { H: int(6, 14) },
};
/** ramp roles per plan: [required, optional] */
const ROLES = {
  biped: [['skin', 'top'], ['legs', 'shoes', 'hair', 'over']],
  quadruped: [['coat'], ['belly', 'dark']],
  tiny: [['skin', 'top', 'legs'], ['hair', 'carry']],
  plan: [[], []],
};
/** motion kinds per plan */
const KINDS = {
  biped: ['stand', 'walk', 'run', 'climb', 'states', 'keys', 'custom'],
  quadruped: ['stand', 'walk', 'keys', 'custom'],
  plan: ['stand', 'walk', 'custom'],
  tiny: ['stand', 'walk'],
};
/** key fields per plan (05 §4.2 keys; every key resets the others) */
const KEY_FIELDS = {
  biped: ['dur', 'hands', 'bow', 'lean', 'crouch', 'nod', 'look', 'blink', 'dx', 'flash', 'parts', 'notes'],
  quadruped: ['dur', 'head', 'tail', 'ear', 'pitch', 'lift', 'look', 'blink', 'dx', 'flash', 'notes'],
};
const DEFAULT_FRAMES = { stand: 4, walk: 8, run: 8, climb: 8 };
const LOOPED = new Set(['stand', 'walk', 'run', 'climb']);
/** views with a left/right side (a drawn facing makes l and r rows only for these) */
export const SIDED = new Set(['side', 'threeQuarter', 'threeQuarterBack']);

// ---------------------------------------------------------------------------------------------------------------

/** read JSON; messages name the workspace-relative path only (reports never hold absolute paths) */
const readJSON = (file, what, rel) => {
  let text;
  try { text = fs.readFileSync(file, 'utf8'); } catch { throw new PxaError(`${what} not found: ${rel}`, EXIT.USAGE); }
  try { return JSON.parse(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text); } catch (e) { throw new PxaError(`${rel}: invalid JSON (${e.message})`, EXIT.USAGE); }
};

function check(name, value, file, rel) {
  const errors = validate(loadSchema(name), value);
  if (errors.length) throw new PxaError(`${rel}: ${errors.length} schema error(s)`, EXIT.USAGE, { details: formatErrors(rel, errors) });
}

/** find the workspace (folder with pxa.project.json) at or above `from` */
export function findWorkspace(from) {
  let d = path.resolve(from);
  for (;;) {
    if (fs.existsSync(path.join(d, PROJECT_FILE))) return d;
    const up = path.dirname(d);
    if (up === d) throw new PxaError(`no ${PROJECT_FILE} here or above`, EXIT.USAGE, { hint: 'run `pxa init` first, or pass -C <workspace>' });
    d = up;
  }
}

/** load and validate pxa.project.json; resolve the output root */
export function loadWorkspace(dir) {
  const project = readJSON(path.join(dir, PROJECT_FILE), PROJECT_FILE, PROJECT_FILE);
  check('project', project, path.join(dir, PROJECT_FILE), PROJECT_FILE);
  const d = { ppu: 32, padding: 1, maxTextureSize: 4096, ...project.defaults };
  // outputs stay inside Assets (or inside the workspace): `..` is allowed in unity.assetsRoot only (05 §2)
  const inside = (root, p) => { const r = path.relative(root, p); return r !== '' && !r.startsWith('..') && !path.isAbsolute(r); };
  const hasDotDot = (p) => posix(p).split('/').some((s) => s === '..' || s === '.');
  let outRoot, outBase;
  if (project.unity) {
    const assets = path.resolve(dir, project.unity.assetsRoot);
    if (hasDotDot(project.unity.outDir)) throw new PxaError(`${PROJECT_FILE}: unity.outDir "${project.unity.outDir}" may not contain "." or ".." segments (a folder inside Assets)`, EXIT.USAGE);
    outRoot = path.resolve(assets, project.unity.outDir);
    if (!inside(assets, outRoot)) throw new PxaError(`${PROJECT_FILE}: unity.outDir must be a folder inside unity.assetsRoot`, EXIT.USAGE);
    outBase = assets;                    // report paths relative to Assets (05 §6)
  } else {
    const out = project.output ?? 'build/out';
    if (hasDotDot(out)) throw new PxaError(`${PROJECT_FILE}: output "${out}" may not contain "." or ".." segments (a folder inside the workspace)`, EXIT.USAGE);
    outRoot = path.resolve(dir, out);
    if (!inside(dir, outRoot)) throw new PxaError(`${PROJECT_FILE}: output must be a folder inside the workspace`, EXIT.USAGE);
    outBase = dir;
  }
  return { dir, project, defaults: d, outRoot, outBase };
}

/** every asset id in the workspace (folders of assets/ with an asset.json), sorted */
export function listAssets(ws) {
  const root = path.join(ws.dir, 'assets');
  if (!fs.existsSync(root)) return [];
  return fs.readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && fs.existsSync(path.join(root, e.name, 'asset.json'))).map((e) => e.name).sort();
}

/** load and validate a style; fill defaults */
export function loadStyle(ws, id) {
  const rel = `styles/${id}.json`;
  const s = readJSON(path.join(ws.dir, rel), `style "${id}"`, rel);
  check('style', s, path.join(ws.dir, rel), rel);
  if (s.id !== id) throw new PxaError(`${rel}: id "${s.id}" must equal the file name "${id}"`, EXIT.USAGE);
  return {
    light: [-0.55, -0.83], unit: 1, paletteBudget: 48, proportion: 'sd', bloom: 'off', ppu: ws.defaults.ppu,
    ...s, ramps: Object.fromEntries(Object.entries(s.ramps).map(([k, r]) => [k, { steps: 6, ...r }])), rel,
  };
}

const stripNotes = (v) => {
  if (Array.isArray(v)) return v.map(stripNotes);
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'notes').map(([k, x]) => [k, stripNotes(x)]));
  return v;
};

/** default stand breath in whole px: a triangle −1 → 1 → −1 over the loop (2 px out-to-in reads at 1×; S0 §5 #1) */
export function defaultBreath(n) {
  if (n < 2) return [0];
  return Array.from({ length: n }, (_, i) => { const f = i / n; return Math.round(f < 0.5 ? -1 + 4 * f : 3 - 4 * f); });
}

// ---------------------------------------------------------------------------------------------------------------
// custom modules (05 §4.5): the module and every file it imports are scanned for nondeterminism and hashed
// ---------------------------------------------------------------------------------------------------------------
/** sources of unseeded randomness or the clock; also bracket access such as Math['random'] */
export const BANNED = [
  [/\bMath\s*(?:\.\s*random\b|\[\s*['"`]random['"`]\s*\])/, 'Math.random'],
  [/\bDate\s*(?:\.\s*now\b|\[\s*['"`]now['"`]\s*\]|\()/, 'Date.now / Date()'],
  [/\bnew\s+Date\b/, 'new Date'],
  [/\bperformance\s*(?:\.\s*now\b|\[\s*['"`]now['"`]\s*\])/, 'performance.now'],
  [/\bcrypto\s*(?:\.\s*(?:getRandomValues|randomUUID|randomBytes|randomInt)\b|\[\s*['"`](?:getRandomValues|randomUUID|randomBytes|randomInt)['"`]\s*\])/, 'crypto random'],
];
/** module specifiers: static import / export-from / side-effect import / dynamic import() */
const SPECIFIERS = /\b(?:import|export)\s+(?:[^'"`;]*?\s+from\s+)?['"]([^'"]+)['"]|\bimport\s*\(\s*(['"`])([^'"`]*)\2\s*\)|\bimport\s*\(/g;

/**
 * Walk a custom module and its relative imports. Returns { "<workspace-relative path>": LF text } (sorted keys via
 * the canonical hash). Throws USAGE for banned calls, bare / absolute / computed imports or files outside the workspace.
 * @param {string} wsDir @param {string} entry absolute path of asset.js @param {string} rel the asset.json path (messages)
 */
export function moduleGraph(wsDir, entry, rel) {
  const files = {};
  const relOf = (f) => posix(path.relative(wsDir, f));
  const visit = (file, from) => {
    const r = relOf(file);
    if (r.startsWith('..') || path.isAbsolute(r)) throw new PxaError(`${from}: imports a file outside the workspace`, EXIT.USAGE);
    if (r.startsWith('.pxa/')) throw new PxaError(`${from}: do not import the pinned engine; it is passed in (ctx.E in build(), the rig in pose())`, EXIT.USAGE);
    if (files[r] !== undefined) return;
    let text;
    try { text = lf(fs.readFileSync(file, 'utf8')); } catch { throw new PxaError(`${from}: module "${r}" not found`, EXIT.USAGE); }
    files[r] = text;
    for (const [re, what] of BANNED) {
      const m = re.exec(text);
      if (m) {
        const line = text.slice(0, m.index).split('\n').length;
        throw new PxaError(`${r}:${line}: ${what} is not allowed in a custom module or the files it imports (outputs must be deterministic)`, EXIT.USAGE,
          { hint: 'derive variation from the frame index or a seeded generator of your own' });
      }
    }
    for (const m of text.matchAll(SPECIFIERS)) {
      const spec = m[1] ?? m[3];
      if (spec === undefined || (m[2] === '`' && spec.includes('${'))) throw new PxaError(`${r}: import() with a computed specifier cannot be checked`, EXIT.USAGE);
      if (!spec.startsWith('./') && !spec.startsWith('../')) {
        throw new PxaError(`${r}: import "${spec}" is not allowed (relative files only; the engine is passed in as ctx.E / rig)`, EXIT.USAGE);
      }
      visit(path.resolve(path.dirname(file), spec), r);
    }
  };
  visit(entry, rel);
  return files;
}

/** rows of the sheet: animation order × view (asset order) × facing (r, l) */
function expandRows(model) {
  const rows = [];
  for (const a of model.anims) {
    for (const view of model.views.filter((v) => a.views.includes(v))) {
      const facings = model.facing.flip === 'drawn' && SIDED.has(view) ? ['r', 'l'] : [model.facing.draw === 'left' ? 'l' : 'r'];
      for (const f of facings) {
        const segs = [a.name];
        if (model.viewsDeclared) segs.push(view);
        if (model.facing.flip === 'drawn' && SIDED.has(view)) segs.push(f);
        const clip = segs.join('__');
        rows.push({ anim: a, view, facing: f, turn: f === 'l' ? -1 : 1, clip, prefix: `${model.id}__${clip}` });
      }
    }
  }
  return rows;
}

/**
 * Load one asset with its style and resolve the build model. Throws PxaError(USAGE) with every error found.
 * @param {ReturnType<typeof loadWorkspace>} ws @param {string} id
 */
export function loadAsset(ws, id) {
  if (!isId(id)) throw new PxaError(`"${id}" is not a valid asset id`, EXIT.USAGE);
  const rel = `assets/${id}/asset.json`;
  const file = path.join(ws.dir, rel);
  const a = readJSON(file, `asset "${id}"`, rel);
  check('asset', a, file, rel);
  const errs = [], warnings = [];
  const E = (p, m) => errs.push(`${rel}: ${p}: ${m}`);
  if (a.id !== id) E('id', `"${a.id}" must equal the folder name "${id}"`);
  if (a.type !== 'character') {
    throw new PxaError(`${rel}: type "${a.type}" is not built yet (v1 builds character; prop/background: M3, ui: M5)`, EXIT.USAGE);
  }
  if (a.renderer === 'gpu') E('renderer', 'character renders on the CPU path in v1 ("auto" or "cpu")');
  if (!a.cell) E('cell', 'is required for a character');
  if (!a.body) E('body', 'is required for a character');
  if (!a.animations) E('animations', 'is required for a character');
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });

  const style = loadStyle(ws, a.style ?? ws.defaults.style);
  const [w, h] = a.cell;
  const pivot = a.pivot ?? [Math.floor(w / 2), h - 2];
  if (pivot[0] < 1 || pivot[0] > w - 1) E('pivot[0]', `must be inside the cell (1..${w - 1})`);
  // the bottom row of the cell is the fits-cell border, so the feet row (pivot.y - 1) is at most h - 2
  if (pivot[1] < 2 || pivot[1] > h - 1) E('pivot[1]', `must be 2..${h - 1}: the feet row is pivot.y - 1 and the cell keeps a 1 px empty border`);

  // body
  const plan = a.body.plan;
  const preset = PRESETS[plan][style.proportion] ?? {};
  const given = a.body.options ?? {};
  if (OPTIONS[plan]) {
    for (const [k, v] of Object.entries(given)) {
      const t = OPTIONS[plan][k];
      if (!t) E(`body.options.${k}`, `is not a ${plan} option (known: ${Object.keys(OPTIONS[plan]).join(', ')}; callbacks need asset.js)`);
      else { const m = t(v); if (m) E(`body.options.${k}`, `must be ${m}, got ${JSON.stringify(v)}`); }
    }
  }
  const options = { ...preset, ...given };
  const ramps = a.body.ramps ?? {};
  const [req, opt] = ROLES[plan];
  for (const r of req) if (!ramps[r]) E(`body.ramps.${r}`, `is required for a ${plan}`);
  for (const [role, name] of Object.entries(ramps)) {
    if (plan !== 'plan' && !req.includes(role) && !opt.includes(role)) E(`body.ramps.${role}`, `is not a ${plan} ramp role (roles: ${[...req, ...opt].join(', ')})`);
    if (!style.ramps[name]) E(`body.ramps.${role}`, `style "${style.id}" has no ramp "${name}"`);
  }
  if (plan === 'plan') {
    // ramp names inside the plan options (`ramp`, `footRamp`, …) must exist in the style
    const walk = (v, p) => {
      if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${p}[${i}]`));
      else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
        if (/ramp$/i.test(k) && typeof x === 'string' && !style.ramps[x]) E(`${p}.${k}`, `style "${style.id}" has no ramp "${x}"`);
        else if (typeof x === 'function') E(`${p}.${k}`, 'functions need asset.js');
        else walk(x, `${p}.${k}`);
      }
    };
    walk(options, 'body.options');
    if (!options.body) E('body.options.body', 'is required for a plan (createPlan body mass)');
  }
  const weapon = a.body.weapon ? { len: 0.3, ...a.body.weapon } : null;
  if (weapon) {
    if (plan !== 'biped') E('body.weapon', 'is supported on a biped only');
    if (!style.ramps[weapon.ramp]) E('body.weapon.ramp', `style "${style.id}" has no ramp "${weapon.ramp}"`);
    if (weapon.hilt && !style.ramps[weapon.hilt]) E('body.weapon.hilt', `style "${style.id}" has no ramp "${weapon.hilt}"`);
  }

  // views and facing
  const viewsDeclared = Array.isArray(a.views);
  const views = a.views ?? ['side'];
  const facing = { draw: 'right', flip: 'runtime', ...a.facing };
  if (plan === 'tiny' && views.some((v) => v !== 'side')) E('views', 'a tiny figure has the side view only');
  if (plan === 'biped' && (options.hairLen ?? 0) > 0 && views.some((v) => v === 'front' || v === 'threeQuarter')) {
    warnings.push('body.options.hairLen > 0 with a front view: hair below the jaw is drawn over the face from the front (S0)');
  }
  if (plan === 'biped' && ramps.over && views.includes('front')) warnings.push('body.ramps.over with a front view reads as a flat board from the front (S0)');
  if (plan === 'quadruped' && views.some((v) => v === 'front' || v === 'back')) warnings.push('quadruped front/back views are thin end-on silhouettes (S0 quality: partial)');
  if (a.bloom && a.bloom !== 'off') warnings.push(`bloom "${a.bloom}" has no effect on the CPU path`);
  for (const k of ['variants', 'shadow', 'outputs']) if (a[k] !== undefined) warnings.push(`${k} is reserved and ignored in v1`);

  // animations
  const names = new Set();
  const anims = a.animations.map((an, ai) => {
    const p = `animations[${ai}]`, m = an.motion, kind = m.kind;
    if (names.has(an.name)) E(`${p}.name`, `"${an.name}" is used twice`);
    names.add(an.name);
    if (!KINDS[plan].includes(kind)) E(`${p}.motion.kind`, `"${kind}" is not available for a ${plan} (have: ${KINDS[plan].join(', ')})`);
    const aviews = an.views ?? views;
    for (const v of aviews) if (!views.includes(v)) E(`${p}.views`, `"${v}" is not one of the asset views (${views.join(', ')})`);
    if (['run', 'climb', 'states'].includes(kind) && aviews.some((v) => v !== 'side')) E(`${p}.views`, `motion "${kind}" is drawn by createStates in the side view only`);
    let frames = an.frames, durs;
    if (kind === 'keys') {
      if (!m.keys) E(`${p}.motion.keys`, 'is required for kind "keys"');
      const keys = m.keys ?? [];
      if (frames !== undefined && frames !== keys.length) E(`${p}.frames`, `is ${frames} but motion.keys has ${keys.length} key(s)`);
      frames = keys.length;
      durs = keys.map((k) => k.dur ?? 1);
      const allowed = KEY_FIELDS[plan] ?? [];
      keys.forEach((k, ki) => {
        for (const f of Object.keys(k)) if (!allowed.includes(f)) E(`${p}.motion.keys[${ki}].${f}`, `is not a ${plan} key field (have: ${allowed.join(', ')})`);
        if (k.parts?.weapon && !weapon) E(`${p}.motion.keys[${ki}].parts.weapon`, 'needs body.weapon');
      });
    } else if (kind === 'states') {
      if (!m.seq) E(`${p}.motion.seq`, 'is required for kind "states"');
      const seq = m.seq ?? [];
      if (frames !== undefined && frames !== seq.length) E(`${p}.frames`, `is ${frames} but motion.seq has ${seq.length} item(s)`);
      frames = seq.length;
      durs = seq.map((s) => (typeof s === 'object' ? s.dur ?? 1 : 1));
    } else {
      if (frames === undefined) {
        if (kind === 'custom') E(`${p}.frames`, 'is required for kind "custom"');
        frames = DEFAULT_FRAMES[kind] ?? 1;
      }
      durs = new Array(frames).fill(1);
    }
    if (m.parts?.weapon && !weapon) E(`${p}.motion.parts.weapon`, 'needs body.weapon');
    // fields the renderer would ignore are errors, not silent no-ops
    if (m.parts !== undefined && !['stand', 'walk', 'keys'].includes(kind)) E(`${p}.motion.parts`, `is not used by kind "${kind}" (stand, walk, keys only; a custom module sets rig.weapon.on itself)`);
    if (m.tail !== undefined && !(plan === 'quadruped' && (kind === 'stand' || kind === 'walk'))) E(`${p}.motion.tail`, 'is a quadruped stand / walk field (tail sway)');
    if (kind === 'custom' && !a.module) E(`${p}.motion.kind`, '"custom" needs a module (asset.js) with pose(rig, anim, i, n)');
    for (const f of ['keys', 'seq']) if (m[f] !== undefined && kind !== (f === 'keys' ? 'keys' : 'states')) E(`${p}.motion.${f}`, `is only for kind "${f === 'keys' ? 'keys' : 'states'}"`);
    for (const f of ['breath', 'blink']) if (m[f] !== undefined && kind !== 'stand') E(`${p}.motion.${f}`, 'is only for kind "stand"');
    if (m.strides !== undefined && kind !== 'walk') E(`${p}.motion.strides`, 'is only for kind "walk"');
    if (m.grounded !== undefined && kind !== 'keys') E(`${p}.motion.grounded`, 'is only for kind "keys" (stand and walk are always grounded)');
    let breath = null, blink = new Set();
    if (kind === 'stand') {
      if (Array.isArray(m.breath)) { if (m.breath.length !== frames) E(`${p}.motion.breath`, `has ${m.breath.length} value(s) for ${frames} frame(s)`); breath = m.breath; }
      else breath = m.breath === false || plan === 'tiny' ? new Array(frames).fill(0) : defaultBreath(frames);
      if (Array.isArray(m.blink)) { for (const b of m.blink) if (b >= frames) E(`${p}.motion.blink`, `frame ${b} >= frames ${frames}`); blink = new Set(m.blink); }
      else if (m.blink === true) blink = new Set([frames - 1]);
      if (blink.has(0)) warnings.push(`${an.name}: a blink on frame 0 is also the loop seam frame`);
    }
    const loop = an.loop ?? LOOPED.has(kind);
    const grounded = kind === 'stand' || kind === 'walk' || (kind === 'keys' && m.grounded === true);
    return { name: an.name, fps: an.fps, loop, kind, motion: m, frames, durs, views: aviews, breath, blink, grounded, index: ai };
  });
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });

  const moduleFiles = a.module ? moduleGraph(ws.dir, path.join(ws.dir, 'assets', id, a.module), rel) : null;

  const model = {
    id, type: a.type, rel, spec: a, style, cell: [w, h], pivot, padding: a.padding ?? ws.defaults.padding,
    ppu: a.ppu ?? style.ppu ?? ws.defaults.ppu, seed: a.seed ?? 1, maxTextureSize: ws.defaults.maxTextureSize,
    views, viewsDeclared, facing, body: { plan, options, ramps, weapon, raw: a.body }, anims, warnings,
    module: a.module ? path.join(ws.dir, 'assets', id, a.module) : null,
    sourceHash: jsonHash({
      asset: stripNotes(a), style: stripNotes({ ...style, rel: undefined }), defaults: { padding: ws.defaults.padding, ppu: ws.defaults.ppu },
      module: moduleFiles,
    }),
  };
  model.rows = expandRows(model);
  return model;
}
