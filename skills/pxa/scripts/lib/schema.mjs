// Zero-dependency validator for the JSON Schema subset used by skills/pxa/schema/*.schema.json.
// Supported: type (string | string[]), enum, const, pattern, minLength, maxLength, minimum, maximum,
// exclusiveMinimum, minItems, maxItems, uniqueItems, items, properties, required, additionalProperties
// (boolean | schema), propertyNames, anyOf, $ref ("#/$defs/<name>"). `default`, `description`, `title`,
// `$id`, `$schema`, `examples` are annotations. Errors carry a readable path: `animations[2].motion.kind`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCHEMA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../schema');
const cache = new Map();

/** load skills/pxa/schema/<name>.schema.json */
export function loadSchema(name) {
  if (!cache.has(name)) cache.set(name, JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, `${name}.schema.json`), 'utf8')));
  return cache.get(name);
}

const typeOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const isType = (v, t) => {
  const k = typeOf(v);
  return t === k || (t === 'number' && k === 'integer');
};
const join = (p, key) => (typeof key === 'number' ? `${p}[${key}]` : p ? `${p}.${key}` : key);
const show = (v) => { const s = JSON.stringify(v); return s && s.length > 40 ? s.slice(0, 37) + '…' : s; };
const deepEq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Validate `value` against `schema`. Returns a list of { path, message } (empty = valid).
 * @param {any} schema @param {any} value @param {{ root?: any, path?: string, max?: number }} [o]
 */
export function validate(schema, value, o = {}) {
  const root = o.root ?? schema, errors = [], max = o.max ?? 50;
  const err = (p, message) => { if (errors.length < max) errors.push({ path: p || '(root)', message }); };

  const resolve = (s) => {
    if (s && s.$ref) {
      const m = /^#\/\$defs\/(.+)$/.exec(s.$ref);
      if (!m || !root.$defs || !root.$defs[m[1]]) throw new Error(`schema: unresolved $ref ${s.$ref}`);
      return { ...root.$defs[m[1]], ...Object.fromEntries(Object.entries(s).filter(([k]) => k !== '$ref')) };
    }
    return s;
  };

  const check = (sIn, v, p) => {
    const s = resolve(sIn);
    if (s === true || s === undefined) return true;
    if (s === false) { err(p, 'is not allowed'); return false; }
    const before = errors.length;
    if (s.anyOf) {
      const ok = s.anyOf.some((alt) => validate(resolve(alt), v, { root }).length === 0);
      if (!ok) {
        // report the alternative whose type matches, else a summary
        const typed = s.anyOf.map(resolve).find((alt) => alt.type && [].concat(alt.type).some((t) => isType(v, t)));
        if (typed) check(typed, v, p); else err(p, `must be ${s.anyOf.map((a) => resolve(a).type ?? 'a listed form').join(' or ')}`);
      }
    }
    if (s.type) {
      const types = [].concat(s.type);
      if (!types.some((t) => isType(v, t))) { err(p, `must be ${types.join(' or ')}, got ${typeOf(v)} ${show(v)}`); return false; }
    }
    if (s.const !== undefined && !deepEq(v, s.const)) err(p, `must be ${show(s.const)}`);
    if (s.enum && !s.enum.some((e) => deepEq(e, v))) err(p, `must be one of ${s.enum.map(show).join(', ')}, got ${show(v)}`);
    if (typeof v === 'string') {
      if (s.minLength !== undefined && v.length < s.minLength) err(p, `must have at least ${s.minLength} characters`);
      if (s.maxLength !== undefined && v.length > s.maxLength) err(p, `must have at most ${s.maxLength} characters`);
      if (s.pattern && !new RegExp(s.pattern).test(v)) err(p, `${show(v)} does not match ${s.patternText ?? s.pattern}`);
    }
    if (typeof v === 'number') {
      if (s.minimum !== undefined && v < s.minimum) err(p, `must be >= ${s.minimum}, got ${v}`);
      if (s.maximum !== undefined && v > s.maximum) err(p, `must be <= ${s.maximum}, got ${v}`);
      if (s.exclusiveMinimum !== undefined && v <= s.exclusiveMinimum) err(p, `must be > ${s.exclusiveMinimum}, got ${v}`);
    }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) err(p, `must have at least ${s.minItems} item(s), got ${v.length}`);
      if (s.maxItems !== undefined && v.length > s.maxItems) err(p, `must have at most ${s.maxItems} item(s), got ${v.length}`);
      if (s.uniqueItems && new Set(v.map((x) => JSON.stringify(x))).size !== v.length) err(p, 'must not repeat items');
      if (s.items) v.forEach((x, i) => check(s.items, x, join(p, i)));
    }
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      for (const k of s.required ?? []) if (!(k in v)) err(join(p, k), 'is required');
      const props = s.properties ?? {};
      for (const [k, x] of Object.entries(v)) {
        if (s.propertyNames) check(s.propertyNames, k, join(p, k) + ' (key)');
        if (k in props) check(props[k], x, join(p, k));
        else if (s.additionalProperties === false) err(join(p, k), `is not a known field${Object.keys(props).length ? ` (known: ${Object.keys(props).join(', ')})` : ''}`);
        else if (s.additionalProperties && typeof s.additionalProperties === 'object') check(s.additionalProperties, x, join(p, k));
      }
    }
    return errors.length === before;
  };

  check(schema, value, o.path ?? '');
  return errors;
}

/** one line per error: "<file>: <path>: <message>" */
export const formatErrors = (file, errors) => errors.map((e) => `${file}: ${e.path}: ${e.message}`);
