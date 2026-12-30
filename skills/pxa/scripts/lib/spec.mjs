// Workspace, project, style and asset loading: schema validation, semantic checks, defaults (proportion presets),
// and the resolved build model (rows = animation × view × facing, sprite names, source hash). 05 §2–§5.
import { checkPatches } from './patch.mjs';
import { expandKeys } from './tween.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { PxaError, EXIT, isId, lf, jsonHash, posix, parseHex } from './util.mjs';
import { hueRamp, rampProblem } from './color.mjs';

export const PROJECT_FILE = 'pxa.project.json';

// ---------------------------------------------------------------------------------------------------------------
// presets (style.tier × style.proportion). Explicit body.options always win.
// Legacy SD (D-17, WORK_LOG 2026-12-07 M1): head 0.5 at H 28 with build 1.3 / hem 0.3; legs ~0.24 of the height.
// ---------------------------------------------------------------------------------------------------------------
// tier × proportion (D-24, 15 §1): `tier` is the pixel-art quality level (hi: about 48 px, 6-step hue-shifted ramps,
// selective outline, 2 × 3 eyes with a glint; lo: about 28 px, 5 steps, coloured outline, 1 × 2 eyes), `proportion`
// the body (chibi / stylized / normal: head share and leg length). Neither is a character: a belly, a hair style, a
// hat or a skirt is a per-asset option. Both tiers turn on the opt-in body.js options (UPSTREAM.md "Local patches").
// The legacy values keep their old meaning: `sd` / `normal` without `tier` = the presets below, byte for byte (old
// workspaces render as before); `stardew` → lo + chibi, `dave` → hi + stylized. All four warn (deprecated).
// hd (D-29, 14 §15): the hi body at about 64 px (the harbour scene's figure scale), 4-step ramps (bigger clusters),
// 3 × 4 eyes, the mitt hand and boot silhouettes (P22) and the detail pass (detail.mjs) on every built frame.
// ---------------------------------------------------------------------------------------------------------------
const SD_QUAD = { L: 24, headSize: 0.25, legs: 0.32, girth: 0.46, snout: 0.7, earLen: 1.1, tailLen: 0.35 };
const HI_BIPED = {
  H: 48, sleeve: 'short', hairLen: 0, folds: 2, face: { flat: true }, arms: 0.85, taper: 0.1, chestW: 0.95, chestH: 1.2,
  limbs: 1.2, handSize: 1.35, handTone: 1, persp: 0.4, shoeSize: 1.25, fringe: 0.34, capScale: 1.08, tufts: true, hairSides: true, eyeW: 2, eyeH: 3, glint: true,
  walkBob: 2, headLag: 1, hairLag: 1, swingFront: 1.6, upright: true, tilt: 1, steadyShade: true, poseFolds: true,
};
const TIER_BIPED = {
  hi: HI_BIPED,
  hd: { ...HI_BIPED, H: 64, fringe: 0.26, handSize: 1.35, handTone: 2, eyeW: 3, eyeH: 4, walkBob: 3, handShape: 'mitt', shoeShape: 'boot' },
  lo: {
    H: 28, sleeve: 'short', hairLen: 0, folds: 0, face: { flat: true, white: false, mouth: false }, arms: 0.8, taper: 0.12, chestH: 1.3,
    limbs: 1.45, handSize: 1.5, handTone: 2, persp: 0.4, fringe: 0.34, capScale: 1.08, tufts: true, hairSides: true, eyeW: 1, eyeH: 2,
    walkBob: 2, swingFront: 1.4, upright: true, steadyShade: true,
  },
};
/** head share, hip height share of the body below the head, width, hem (just under the hips) per tier × proportion */
const PROPORTION_BIPED = {
  hi: {
    chibi: { head: 0.4, legLen: 0.66, build: 1.1, hem: 0.3 },
    stylized: { head: 0.28, legLen: 0.64, build: 1.0, hem: 0.38 },
    normal: { H: 52, head: 0.22, legLen: 0.64, build: 0.95, hem: 0.43, chestH: 1.1, eyeH: 2 },
  },
  hd: {
    chibi: { head: 0.4, legLen: 0.66, build: 1.1, hem: 0.3 },
    stylized: { head: 0.28, legLen: 0.64, build: 1.0, hem: 0.38 },
    normal: { H: 70, head: 0.22, legLen: 0.64, build: 0.95, hem: 0.43, chestH: 1.1, eyeH: 3 },
  },
  lo: {
    chibi: { head: 0.42, legLen: 0.68, build: 1.15, hem: 0.3 },
    stylized: { head: 0.36, legLen: 0.64, build: 1.05, hem: 0.35 },
    normal: { H: 32, head: 0.28, legLen: 0.58, build: 1.0, hem: 0.4 },
  },
};
/** legacy `proportion` values without `tier` (D-24) */
const LEGACY_BIPED = {
  sd: { H: 28, head: 0.5, build: 1.3, hem: 0.3, sleeve: 'short', hairLen: 0, folds: 1, face: true },
  normal: { H: 36, head: 0.25, build: 1.0, hem: 0.36, sleeve: 'long', hairLen: 0, folds: 2, face: true },
};
export const LEGACY_MAP = Object.freeze({ stardew: { tier: 'lo', proportion: 'chibi' }, dave: { tier: 'hi', proportion: 'stylized' } });
/**
 * The option preset of a plan for a resolved style (style.tier, style.proportion, style.legacy).
 * @param {string} plan @param {{ tier: string, proportion: string, legacy?: string | null }} st
 */
export function presetFor(plan, st) {
  if (st.legacy) {
    if (plan === 'biped') return LEGACY_BIPED[st.legacy];
    if (plan === 'quadruped') return st.legacy === 'sd' ? SD_QUAD : { L: 30 };
    return plan === 'tiny' ? { H: st.legacy === 'sd' ? 9 : 12 } : {};
  }
  if (plan === 'biped') return { ...TIER_BIPED[st.tier], ...PROPORTION_BIPED[st.tier][st.proportion] };
  if (plan === 'quadruped') return st.tier === 'hd' ? { L: 45 } : st.tier === 'hi' ? { L: 34 } : SD_QUAD;
  return plan === 'tiny' ? { H: st.tier === 'hd' ? 14 : st.tier === 'hi' ? 12 : 9 } : {};
}
/** style defaults per tier: steps of a generated (`base`) ramp, the outline pass (legacy: 6 steps, ink) */
export const TIER_STYLE = Object.freeze({
  hi: { steps: 6, outlineMode: 'selective' }, hd: { steps: 4, outlineMode: 'selective' }, lo: { steps: 4, outlineMode: 'colour' },
  legacy: { steps: 6, outlineMode: 'ink' },
});
/** the tiers drawn at the hi level of detail (hi, and hd: hi at a larger size): walk nod, secondary motion, Q13 */
export const hiFamily = (tier) => tier === 'hi' || tier === 'hd';

/** option whitelist per plan: name → type check (05 §4.2: numbers, strings, booleans of the upstream options) */
const num = (lo, hi) => (v) => typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? null : `a number in ${lo}..${hi}`;
const int = (lo, hi) => (v) => Number.isInteger(v) && v >= lo && v <= hi ? null : `an integer in ${lo}..${hi}`;
const oneOf = (...xs) => (v) => (xs.includes(v) ? null : `one of ${xs.map((x) => JSON.stringify(x)).join(', ')}`);
const bool = (v) => (typeof v === 'boolean' ? null : 'true or false');
const hex = (v) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? null : 'a colour "#rrggbb"');
/** an object with these fields only (each checked) */
const obj = (fields) => (v) => {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return `an object with ${Object.keys(fields).join(', ')}`;
  for (const [k, x] of Object.entries(v)) {
    if (!fields[k]) return `an object with ${Object.keys(fields).join(', ')} (not "${k}")`;
    const m = fields[k](x); if (m) return `an object whose ${k} is ${m}`;
  }
  return null;
};
const either = (...ts) => (v) => (ts.some((t) => t(v) === null) ? null : ts.map((t) => t(undefined)).join(' or '));
const no = (v) => (v === false ? null : 'false');
/** upstream FaceOptions: lift steps, flat face patch, eye / white / mouth colours (false = none) */
const FACE_FIELDS = obj({ lift: int(1, 3), flat: bool, eye: hex, white: either(no, hex), mouth: either(no, hex) });
const FACE = (v) => (typeof v === 'boolean' ? null : FACE_FIELDS(v));
const OPTIONS = {
  biped: {
    H: num(10, 160), head: num(0.15, 0.6), build: num(0.5, 2), hem: num(0, 0.8), sleeve: oneOf('long', 'short'),
    hairLen: num(0, 1), belt: bool, folds: int(0, 4), face: FACE, eyes: bool, brow: hex, smooth: bool,
    // character-quality options (opt-in body.js patch, UPSTREAM.md "Local patches"; 14 §6.1 P1–P6)
    arms: num(0, 1.2), taper: num(0, 0.4), chestW: num(0.5, 1.6), chestH: num(0.5, 2), belly: num(0, 1.5),
    limbs: num(0.5, 2.5), handSize: num(0.5, 3), shoeSize: num(0.5, 3), fringe: num(0, 1), tufts: bool, capScale: num(0.8, 1.4),
    hairSides: bool, eyeW: int(1, 4), eyeH: int(1, 5), glint: bool, selout: bool,
    // quality bar (15; second body.js patch): leg length, tied hair, a flared hem, a hat, armour
    legLen: num(0.35, 0.7), ponytail: num(0, 1), skirt: num(0, 1.5), hatShape: oneOf('cap', 'helmet', 'pointy'),
    topFinish: oneOf('matte', 'metal', 'gloss'), handTone: int(0, 2), persp: num(0, 1),
    // motion (17 §5; third body.js patch): walk bob, head and hair lag, end-on arm swing and shoulder dip
    // resolution (D-29; body.js patch P22): hand and shoe silhouettes; walkBob up to 4 for figures over 72 px
    handShape: oneOf('ball', 'mitt'), shoeShape: oneOf('round', 'boot'),
    // a beard's length under the chin (body.ramps.beard; tier hd detail pass)
    beardLen: num(0, 0.3),
    // a held forward bend of the upper body in stand, walk and keys, radians (an old figure's stoop; render.mjs)
    stoop: num(0, 0.6),
    // a skirt's hem opens with the stride: its corners below the hips follow the feet (side views; render.mjs)
    skirtSwing: num(0, 1),
    // a hunched upper back in every pose: the spine curves forward above the waist, the shoulders rise, the head sinks
    // into them and a rounded hump shows over the back (0..1; render.mjs hunch)
    hunch: num(0, 1),
    // the top garment's back hem hangs straighter: its corner behind the hips is pulled toward them (side views)
    hemFall: num(0, 1),
    // a hair bun: a round knot high on the back of the head, radius / H (render.mjs bun; needs body.ramps.hair)
    bun: num(0, 0.15),
    // tier hd detail pass, front face: no dark nose tip on a short face, no dark jaw corners over the chin (detail.mjs)
    softJaw: bool,
    walkBob: int(1, 4), headLag: num(0, 1), hairLag: num(0, 1), swingFront: num(0, 2), sway: int(0, 2), upright: bool, tilt: int(0, 2), steadyShade: bool, poseFolds: bool,
  },
  quadruped: {
    L: num(8, 160), legs: num(0.1, 1), girth: num(0.2, 1), headSize: num(0.08, 0.4), neck: num(0, 0.6), snout: num(0, 2),
    ears: oneOf('up', 'flop', 'round', 'none'), earLen: num(0, 2), tailLen: num(0, 1.5), tailW: num(0.01, 0.3), smooth: bool,
  },
  tiny: { H: int(6, 14) },
};
/** ramp roles per plan: [required, optional] */
const ROLES = {
  // (hands, greaves, apron, beard: drawn by the tier hd detail pass only, 14 §15.3)
  biped: [['skin', 'top'], ['legs', 'shoes', 'hair', 'over', 'hat', 'hands', 'greaves', 'apron', 'beard']],
  quadruped: [['coat'], ['belly', 'dark']],
  tiny: [['skin', 'top', 'legs'], ['hair', 'carry']],
  plan: [[], []],
};
/** motion kinds per plan */
const KINDS = {
  biped: ['stand', 'walk', 'run', 'climb', 'states', 'keys', 'custom'],
  quadruped: ['stand', 'walk', 'keys', 'custom'],
  plan: ['stand', 'walk', 'keys', 'custom'],
  tiny: ['stand', 'walk'],
};
/** key fields per plan (05 §4.2 keys; every key resets the others) */
const KEY_FIELDS = {
  biped: ['dur', 'tween', 'ease', 'spin', 'show', 'sweep', 'feetUp', 'hands', 'handsZ', 'feet', 'bow', 'lean', 'crouch', 'nod', 'look', 'blink', 'dx', 'flash', 'smear', 'parts', 'notes'],
  quadruped: ['dur', 'head', 'tail', 'ear', 'pitch', 'lift', 'look', 'blink', 'dx', 'flash', 'notes'],
  plan: ['dur', 'crouch', 'lean', 'nod', 'look', 'bob', 'blink', 'dx', 'flash', 'notes'],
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
  for (const e of errors) if (e.path.endsWith('.show')) e.message += ' — show takes one string. Use the same when on multiple patches.';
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

export function missingStyle(ws, id) {
  const dir = path.join(ws.dir, 'styles');
  const ids = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true })
    .filter(e => e.isFile() && e.name.endsWith('.json')).map(e => e.name.slice(0, -5)).filter(isId).sort() : [];
  const fix = ids.length ? `Set style to one of these names: ${ids.join(', ')}` : 'Run pxa init to create the starter style.';
  return new PxaError(`style "${id}" not found: styles/${id}.json. ${fix}`, EXIT.USAGE);
}

/** load and validate a style; fill defaults */
export function loadStyle(ws, id) {
  const rel = `styles/${id}.json`;
  if (!fs.existsSync(path.join(ws.dir, rel))) throw missingStyle(ws, id);
  const s = readJSON(path.join(ws.dir, rel), `style "${id}"`, rel);
  check('style', s, path.join(ws.dir, rel), rel);
  if (s.id !== id) throw new PxaError(`${rel}: id "${s.id}" must equal the file name "${id}"`, EXIT.USAGE);
  // tier × proportion (D-24); legacy proportion values without a tier keep working with a warning
  const errs = [], warnings = [];
  let tierId = s.tier, prop = s.proportion, legacy = null;
  if (!tierId) {
    if (prop === undefined || prop === 'sd' || prop === 'normal') {
      // a style older than D-24 (no tier; no proportion = the old default "sd") renders as it did (E-39)
      legacy = prop ?? 'sd';
      warnings.push(`${rel}: ${prop === undefined ? 'no tier and no proportion: read as the old default "sd"' : `proportion "${prop}" without tier`} is deprecated (the old ${legacy} preset, ink outline); use tier "hi" | "hd" | "lo" + proportion "chibi" | "stylized" | "normal" (D-24)`);
    } else if (LEGACY_MAP[prop]) {
      warnings.push(`${rel}: proportion "${prop}" is deprecated: read as tier "${LEGACY_MAP[prop].tier}" + proportion "${LEGACY_MAP[prop].proportion}" (D-24)`);
      ({ tier: tierId, proportion: prop } = LEGACY_MAP[prop]);
    } else tierId = 'hi';
  } else if (prop === 'sd' || LEGACY_MAP[prop]) errs.push(`${rel}: proportion "${prop}" is a legacy value: with tier give "chibi", "stylized" or "normal"`);
  prop = legacy ?? prop ?? 'stylized';
  const tier = TIER_STYLE[legacy ? 'legacy' : tierId];
  const ramps = Object.fromEntries(Object.entries(s.ramps).map(([k, r]) => {
    if ((r.keys === undefined) === (r.base === undefined)) errs.push(`${rel}: ramps.${k}: give either keys (interpolated) or base (hue-shifted ramp), not ${r.keys ? 'both' : 'neither'}`);
    if (r.hueShift !== undefined && r.base === undefined) errs.push(`${rel}: ramps.${k}.hueShift: only with base`);
    if (r.base === undefined) return [k, { steps: 6, ...r }];
    // a generated ramp: the colours are fixed here (also part of the source hash), not interpolated by rampFrom
    const steps = r.steps ?? tier.steps;
    const colors = hueRamp(parseHex(r.base), steps, { hueShift: r.hueShift }), problem = rampProblem(colors);
    if (problem) warnings.push(`${rel}: ramps.${k}: base ${r.base} × ${steps} steps ${problem} (too close to black or white for ${steps} distinct steps: fewer steps or a lighter / darker base)`);
    return [k, { ...r, steps, colors }];
  }));
  // the detail pass's own colours (tier hd): named in style.detail; without them it falls back to ramps by name
  const hasRamp = (name) => Object.hasOwn(s.ramps, name);
  for (const [k, name] of Object.entries(s.detail ?? {})) if (!hasRamp(name)) errs.push(`${rel}: detail.${k}: no ramp "${name}"`);
  if (s.detail && tierId !== 'hd') warnings.push(`${rel}: detail is read by tier hd only; ignored here`);
  if (tierId === 'hd') {
    const fb = { white: ['hair_white', 'the skin ramp'], accent: ['gold', 'steel'] };
    for (const [k, [a, b]] of Object.entries(fb)) {
      if (s.detail?.[k]) continue;
      const got = hasRamp(a) ? `ramp "${a}"` : k === 'white' ? b : hasRamp(b) ? `ramp "${b}"` : 'nothing (not drawn)';
      warnings.push(`${rel}: tier hd without detail.${k}: the detail pass takes ${got}; name a ramp in detail.${k}`);
    }
  }
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });
  return {
    light: [-0.55, -0.83], unit: 1, paletteBudget: 48, bloom: 'off', ppu: ws.defaults.ppu, outlineMode: tier.outlineMode,
    ...s, tier: legacy ? null : tierId, proportion: prop, legacy, ramps, rel, warnings,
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

/**
 * Option combinations that draw nothing (or not what they say): warnings, not errors (presets set some of these for
 * every character, e.g. hairSides or fringe, so those warn only when the asset gives them itself).
 * @param {Record<string, any>} o resolved options @param {Record<string, string>} ramps @param {(m: string) => void} W
 * @param {Record<string, any>} [given] the asset's own body.options
 */
export function optionWarnings(o, ramps, W, given = o) {
  const face = o.face && typeof o.face === 'object' ? o.face : o.face ? {} : null;
  const H = o.H ?? 30;
  if (o.glint && !face) W('body.options.glint: needs face (the glint is a face mark)');
  else if (o.glint && face.white === false) W('body.options.glint: face.white is false, so there is no glint colour');
  if (!ramps.hair) {
    for (const k of ['fringe', 'tufts', 'capScale', 'hairSides', 'ponytail', 'hairLen']) if (given[k]) W(`body.options.${k}: no hair ramp (body.ramps.hair), nothing is drawn`);
  } else {
    if (given.hairSides && !o.hairLen) W('body.options.hairSides: only changes long hair (hairLen > 0)');
    if (o.tufts && !o.fringe) W('body.options.tufts: only drawn with fringe');
    if (o.ponytail && o.hairLen) W('body.options.ponytail with hairLen: the long hair hides most of the tail');
  }
  if (given.beardLen !== undefined && !ramps.beard) W('body.options.beardLen: no beard ramp (body.ramps.beard), no beard is drawn');
  if (o.hatShape && !ramps.hat) W('body.options.hatShape: no hat ramp (body.ramps.hat), no hat is drawn');
  if (o.belly && o.belt) W('body.options.belly with belt: the belt band (0.12 H) crosses the belly');
  if ((o.eyeW ?? 1) > Math.max(1, Math.floor(H / 16))) W(`body.options.eyeW ${o.eyeW} at H ${H}: wider than H / 16; eye px off the skin are clipped`);
  if ((o.eyeH ?? 2) > Math.max(1, Math.floor(H / 12))) W(`body.options.eyeH ${o.eyeH} at H ${H}: taller than H / 12`);
  if (o.skirt && (o.hem ?? 0.36) > 0.32) W('body.options.skirt with a high hem: the flare shows as a wide tunic, not a skirt');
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
  const W = (m) => warnings.push(m);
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
  const preset = presetFor(plan, style);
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
  // show는 키 한 개의 상태 이름이고 여러 패치에서 그 상태를 함께 쓸 수 있다.
  const shown = new Set(a.animations.flatMap(an => an.motion.keys?.map(k => k.show) ?? []).filter(Boolean));
  const used = new Set((a.body.patches ?? []).flatMap(p => [p.when, ...(p.unless ?? [])]).filter(Boolean));
  const suggest = (word, names) => {
    const distance = (s) => {
      let prev = Array.from({ length: word.length + 1 }, (_, i) => i);
      for (const ch of s) {
        const row = [prev[0] + 1];
        for (let i = 0; i < word.length; i++) row.push(Math.min(row[i] + 1, prev[i + 1] + 1, prev[i] + (word[i] !== ch)));
        prev = row;
      }
      return prev.at(-1);
    };
    const best = [...names].sort((a, b) => distance(a) - distance(b))[0];
    return best ? 'Did you mean "' + best + '"?' : 'Add a matching name.';
  };
  for (const s of shown) if (!used.has(s)) W('show "' + s + '" has no matching when/unless. ' + suggest(s, used));
  for (const s of used) if (s !== 'sheathed' && !shown.has(s)) W('when/unless "' + s + '" has no matching show. ' + suggest(s, shown));
  const patches = a.body.patches ?? null;
  if (patches) {
    if (plan !== 'biped' || style.tier !== 'hd') E('body.patches', 'is supported on a biped with a tier hd style only. Use tier hd or draw sprite text frames.');
    else for (const [at, msg] of checkPatches(patches, style, (n) => style.ramps[n].colors?.length ?? style.ramps[n].steps)) E(`body.patches${at}`, msg);
  }

  // views and facing
  const viewsDeclared = Array.isArray(a.views);
  const views = a.views ?? ['side'];
  const facing = { draw: 'right', flip: 'runtime', ...a.facing };
  if (plan === 'tiny' && views.some((v) => v !== 'side')) E('views', 'a tiny figure has the side view only');
  warnings.push(...style.warnings);
  if (plan === 'biped') optionWarnings(options, ramps, W, given);
  // hd: the detail pass draws the eyes and brows; the engine's own marks would cover them
  if (plan === 'biped' && style.tier === 'hd') {
    if (given.brow) W('body.options.brow with tier hd: the detail pass draws the brows; the engine brow is drawn over them');
    if (given.face === false) W('body.options.face false with tier hd: the eyes are filled with the outline over the detailed eyes');
  }
  if (plan === 'biped' && style.tier !== 'hd') for (const r of ['hands', 'greaves', 'apron', 'beard']) if (ramps[r]) W(`body.ramps.${r}: drawn by the tier hd detail pass only; ignored at tier ${style.tier ?? 'legacy'}`);
  if (plan === 'biped' && style.tier === 'hd') {
    const st = (r) => style.ramps[ramps[r]]?.steps;
    if (ramps.hands && st('hands') !== st('skin')) W(`body.ramps.hands: ramp "${ramps.hands}" has ${st('hands')} steps, the skin ramp ${st('skin')}: no gauntlets are drawn (give a ramp of the skin's length)`);
    if (ramps.apron && options.topFinish === 'metal') W('body.ramps.apron with a metal top: no apron is drawn');
  }
  if (plan === 'biped' && (options.hairLen ?? 0) > 0 && !options.hairSides && views.some((v) => v === 'front' || v === 'threeQuarter')) {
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
    // run: createStates' run cycle, seen from any view (front / back: the same pose turned end-on)
    if (['climb', 'states'].includes(kind) && aviews.some((v) => v !== 'side')) E(`${p}.views`, `motion "${kind}" is drawn by createStates in the side view only`);
    if (kind === 'run' && aviews.some((v) => v !== 'side' && v !== 'front' && v !== 'back')) E(`${p}.views`, 'motion "run" is drawn in the side, front and back views');
    let frames = an.frames, durs, motion = m;
    if (kind === 'keys') {
      if (!m.keys) E(`${p}.motion.keys`, 'is required for kind "keys"');
      const keys = m.keys ?? [];
      const all = expandKeys(keys, an.loop ?? LOOPED.has(kind));      // with the in-betweens (key.tween)
      if (frames !== undefined && frames !== all.length) E(`${p}.frames`, `is ${frames} but motion.keys has ${all.length} key(s)`);
      if (all !== keys) motion = { ...m, keys: all };
      frames = all.length;
      durs = all.map((k) => k.dur ?? 1);
      const allowed = KEY_FIELDS[plan] ?? [];
      keys.forEach((k, ki) => {
        for (const f of Object.keys(k)) if (!allowed.includes(f)) E(`${p}.motion.keys[${ki}].${f}`, `is not a ${plan} key field (have: ${allowed.join(', ')})`);
        if (k.parts?.weapon && !weapon) E(`${p}.motion.keys[${ki}].parts.weapon`, 'needs body.weapon');
        if (k.smear !== undefined && !(weapon && (k.parts?.weapon ?? m.parts?.weapon))) E(`${p}.motion.keys[${ki}].smear`, 'needs body.weapon shown on that key (parts.weapon)');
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
      // per-frame lengths (17 §5.1): hold the extremes of a stand, ease a cycle
      if (m.durs !== undefined) {
        if (kind === 'custom') E(`${p}.motion.durs`, 'is not used by kind "custom"');
        else if (m.durs.length !== frames) E(`${p}.motion.durs`, `has ${m.durs.length} value(s) for ${frames} frame(s)`);
        else durs = m.durs.slice();
      }
    }
    if (m.durs !== undefined && (kind === 'keys' || kind === 'states')) E(`${p}.motion.durs`, `is not for kind "${kind}" (give each key or seq item its dur)`);
    if (m.parts?.weapon && !weapon) E(`${p}.motion.parts.weapon`, 'needs body.weapon');
    // fields the renderer would ignore are errors, not silent no-ops
    if (m.parts !== undefined && !['stand', 'walk', 'keys'].includes(kind)) E(`${p}.motion.parts`, `is not used by kind "${kind}" (stand, walk, keys only; a custom module sets rig.weapon.on itself)`);
    if (m.tail !== undefined && !(plan === 'quadruped' && (kind === 'stand' || kind === 'walk'))) E(`${p}.motion.tail`, 'is a quadruped stand / walk field (tail sway)');
    if (kind === 'custom' && !a.module) E(`${p}.motion.kind`, '"custom" needs a module (asset.js) with pose(rig, anim, i, n)');
    for (const f of ['keys', 'seq']) if (m[f] !== undefined && kind !== (f === 'keys' ? 'keys' : 'states')) E(`${p}.motion.${f}`, `is only for kind "${f === 'keys' ? 'keys' : 'states'}"`);
    for (const f of ['breath', 'blink']) if (m[f] !== undefined && kind !== 'stand') E(`${p}.motion.${f}`, 'is only for kind "stand"');
    if (m.bow !== undefined && kind !== 'run') E(`${p}.motion.bow`, 'is only for kind "run" (stand: motion.pose.bow, keys: each key\'s bow)');
    if (m.air !== undefined && kind !== 'run') E(`${p}.motion.air`, 'is only for kind "run"');
    if (m.stride !== undefined && kind !== 'walk') E(`${p}.motion.stride`, 'is only for kind "walk"');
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
    return { name: an.name, fps: an.fps, loop, kind, motion, frames, durs, views: aviews, breath, blink, grounded, index: ai };
  });
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs });

  const moduleFiles = a.module ? moduleGraph(ws.dir, path.join(ws.dir, 'assets', id, a.module), rel) : null;

  const model = {
    id, type: a.type, rel, spec: a, style, cell: [w, h], pivot, padding: a.padding ?? ws.defaults.padding,
    ppu: a.ppu ?? style.ppu ?? ws.defaults.ppu, seed: a.seed ?? 1, maxTextureSize: ws.defaults.maxTextureSize,
    views, viewsDeclared, facing, body: { plan, options, ramps, weapon, patches, raw: a.body }, anims, warnings,
    module: a.module ? path.join(ws.dir, 'assets', id, a.module) : null,
    sourceHash: jsonHash({
      asset: stripNotes(a), style: stripNotes({ ...style, rel: undefined }), defaults: { padding: ws.defaults.padding, ppu: ws.defaults.ppu },
      module: moduleFiles,
    }),
  };
  model.rows = expandRows(model);
  return model;
}
