import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { validate, loadSchema } from '../scripts/lib/schema.mjs';
import { REPO, readJSON } from './helpers.mjs';

const ex = (p) => readJSON(path.join(REPO, 'examples/sd-hero', p));
const errs = (name, v) => validate(loadSchema(name), v);

test('example workspace files are valid', () => {
  assert.deepEqual(errs('project', ex('pxa.project.json')), []);
  for (const s of ['meadow', 'seaside', 'farm']) assert.deepEqual(errs('style', ex(`styles/${s}.json`)), [], s);
  for (const a of ['hero', 'wolf', 'farmer']) assert.deepEqual(errs('asset', ex(`assets/${a}/asset.json`)), [], a);
  assert.deepEqual(errs('style', readJSON(path.join(REPO, 'skills/pxa/templates/style.starter.json'))), []);
  assert.deepEqual(errs('asset', readJSON(path.join(REPO, 'skills/pxa/templates/character.asset.json'))), []);
});

test('errors carry readable paths', () => {
  const a = ex('assets/hero/asset.json');
  a.animations[1].motion.kind = 'dance';
  a.cell = [48];
  a.extra = 1;
  const e = errs('asset', a);
  const at = (p) => e.find((x) => x.path === p);
  assert.ok(at('animations[1].motion.kind'), JSON.stringify(e));
  assert.match(at('animations[1].motion.kind').message, /one of/);
  assert.match(at('cell').message, /at least 2/);
  assert.match(at('extra').message, /not a known field/);
});

test('ids: double underscore and upper case are rejected', () => {
  const a = ex('assets/hero/asset.json');
  a.animations[0].name = 'walk__l';
  a.id = 'Hero';
  const e = errs('asset', a);
  assert.ok(e.some((x) => x.path === 'animations[0].name'));
  assert.ok(e.some((x) => x.path === 'id'));
});

test('anyOf, types, ranges, relative paths', () => {
  const k = loadSchema('asset');
  assert.equal(validate(k, { ...ex('assets/hero/asset.json'), pivot: [24.5, 46] }).length > 0, true);
  const p = ex('pxa.project.json');
  assert.ok(errs('project', { ...p, unity: { assetsRoot: 'C:/Game/Assets', outDir: 'Art' } }).some((x) => x.path === 'unity.assetsRoot'));   // check-public: allow
  assert.ok(errs('project', { ...p, unity: { assetsRoot: '/abs/Assets', outDir: 'Art' } }).some((x) => x.path === 'unity.assetsRoot'));
  assert.deepEqual(errs('project', { ...p, unity: { assetsRoot: '../../Assets', outDir: 'Art/PXA' } }), []);
  const h = ex('assets/hero/asset.json');
  h.animations[3].motion.keys[0].hands = [0.1, 'x', null, null];
  assert.ok(errs('asset', h).some((x) => x.path === 'animations[3].motion.keys[0].hands[1]'));
});
