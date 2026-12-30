// Golden RGBA hashes, determinism, order isolation, pivot, overwrite protection (06 M1 tests).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { build } from '../scripts/lib/build.mjs';
import { decodePNG, encodePNG } from '../engine-0.3/scripts/lib/png.mjs';
import { EXIT, PXA_VERSION, jsonHash } from '../scripts/lib/util.mjs';
import { HERE, exampleWorkspace, hdWorkspace, readJSON, writeJSON } from './helpers.mjs';

const GOLDEN = path.join(HERE, 'fixtures/golden.json');
const IDS = ['adventurer', 'blacksmith', 'child', 'elder', 'farmer', 'hero', 'hero64', 'innkeeper', 'knight', 'legacy', 'mage', 'merchant', 'toad', 'villager', 'wolf'];   // the example's assets (build --all order)
const out = (ws, id, ext) => path.join(ws, 'build/out', id, `${id}.${ext}`);

/** sprite name → sha256 of its cell's RGBA, from the written PNG + manifest */
function cells(ws, id) {
  const m = readJSON(out(ws, id, 'pxa.json')), img = decodePNG(fs.readFileSync(out(ws, id, 'png')));
  const res = {};
  for (const s of m.sprites) {
    const [x, y, w, h] = s.rect, hash = crypto.createHash('sha256');
    for (let r = 0; r < h; r++) hash.update(img.data.subarray(((y + r) * img.width + x) * 4, ((y + r) * img.width + x + w) * 4));
    res[s.name] = hash.digest('hex');
  }
  return { m, img, res };
}

let A;   // the example, built once
test.before(async () => {
  A = exampleWorkspace('sd-hero', undefined, '0.3');
  const r = await build(A, [], { all: true });
  assert.equal(r.exit, EXIT.OK, JSON.stringify(r.results.map((x) => [x.id, x.error, x.details])));
});

test('golden: RGBA hashes of the example roster (hi, lo, legacy default-option biped, quadruped, createPlan)', () => {
  const got = Object.fromEntries(IDS.map((id) => {
    const m = readJSON(out(A, id, 'pxa.json'));
    const { integrity, ...manifest } = m;
    assert.equal(manifest.generator.version, PXA_VERSION);
    assert.equal(jsonHash(manifest), integrity, id);
    // 최초 골든의 생성기 버전으로만 되돌려 나머지 모든 필드와 해시 알고리즘을 비교한다.
    manifest.generator.version = '0.1.0';
    return [id, { pixels: m.texture.pixels, size: [m.texture.width, m.texture.height], sprites: m.sprites.length, integrity: jsonHash(manifest) }];
  }));
  const engineHash = readJSON(out(A, 'hero', 'pxa.json')).generator.engineHash;
  if (process.env.PXA_UPDATE_GOLDEN === '1') {
    fs.mkdirSync(path.dirname(GOLDEN), { recursive: true });
    writeJSON(GOLDEN, { note: 'PXA_UPDATE_GOLDEN=1 node --test skills/pxa/test rewrites this file', engineHash, assets: got });
  }
  const want = readJSON(GOLDEN);
  assert.equal(engineHash, want.engineHash, 'the pinned engine changed (upstream sync?): review the pixel diff, then update the golden');
  assert.deepEqual(got, want.assets);
});

test('golden: the first hd roster (the detail pass without hand-placed drawings)', async () => {
  const W = hdWorkspace(), ids = fs.readdirSync(path.join(HERE, 'fixtures/hd-roster')).map((f) => f.replace('.json', ''));
  const r = await build(W, ids, {});
  assert.equal(r.exit, EXIT.OK);
  const got = Object.fromEntries(ids.map((id) => [id, readJSON(out(W, id, 'pxa.json')).texture.pixels]));
  const file = path.join(HERE, 'fixtures/golden-hd-roster.json');
  if (process.env.PXA_UPDATE_GOLDEN === '1') writeJSON(file, got);
  assert.deepEqual(got, readJSON(file));
});

test('determinism: a second render changes nothing (unchanged, identical bytes)', async () => {
  const before = IDS.map((id) => [fs.readFileSync(out(A, id, 'png')), fs.readFileSync(out(A, id, 'pxa.json'))]);
  const r = await build(A, [], { all: true, rebuild: true });   // --rebuild: render although the inputs are unchanged
  assert.equal(r.exit, EXIT.OK);
  assert.deepEqual(r.results.map((x) => x.status), IDS.map(() => 'unchanged'));
  IDS.forEach((id, i) => {
    assert.ok(before[i][0].equals(fs.readFileSync(out(A, id, 'png'))));
    assert.ok(before[i][1].equals(fs.readFileSync(out(A, id, 'pxa.json'))));
  });
});

test('determinism: a fresh workspace in another folder gives byte-identical outputs', async () => {
  const B = exampleWorkspace('sd-hero', undefined, '0.3');
  const r = await build(B, [...IDS].reverse(), {});   // other asset order, same process (engine globals shared)
  assert.equal(r.exit, EXIT.OK);
  for (const id of IDS) {
    assert.ok(fs.readFileSync(out(A, id, 'png')).equals(fs.readFileSync(out(B, id, 'png'))), id);
    assert.ok(fs.readFileSync(out(A, id, 'pxa.json')).equals(fs.readFileSync(out(B, id, 'pxa.json'))), id);
  }
});

test('order isolation: shuffled animations and views give the same pixels per sprite', async () => {
  const C = exampleWorkspace('sd-hero', (d) => {
    const f = path.join(d, 'assets/hero/asset.json'), a = readJSON(f);
    a.animations.reverse();
    a.views = ['back', 'front', 'side'];
    writeJSON(f, a);
  });
  const r = await build(C, ['hero'], {});
  assert.equal(r.exit, EXIT.OK);
  const a = cells(A, 'hero').res, c = cells(C, 'hero').res;
  assert.deepEqual(Object.keys(c).sort(), Object.keys(a).sort());
  for (const k of Object.keys(a)) assert.equal(c[k], a[k], k);
});

test('pivot: grounded sprites have their lowest opaque row on pivot.y - 1', () => {
  for (const id of IDS) {
    const { m, img } = cells(A, id);
    // idle, walk and attack stand on the ground, except an attack that leaps (keys with a bob: the toad)
    const spec = readJSON(path.join(A, 'assets', id, 'asset.json'));
    const leaps = (name) => (spec.animations.find((x) => x.name === name)?.motion.keys ?? []).some((k) => k.bob > 0);
    const grounded = new Set(m.animations.filter((x) => ['idle', 'walk', 'attack'].includes(x.name) && !leaps(x.name)).flatMap((x) => x.frames.map((f) => f.sprite)));
    for (const s of m.sprites.filter((x) => grounded.has(x.name))) {
      const [x, y, w, h] = s.rect;
      let lowest = -1;
      for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (img.data[((y + r) * img.width + x + c) * 4 + 3]) lowest = r;
      assert.equal(lowest, s.pivot[1] - 1, s.name);
    }
  }
});

test('manifest: engine-neutral contract fields, relative file, LF, no absolute paths', () => {
  const text = fs.readFileSync(out(A, 'hero', 'pxa.json'), 'utf8'), m = JSON.parse(text);
  assert.ok(!text.includes('\r'));
  assert.equal(m.format, 'pxa-sheet');
  assert.equal(m.texture.file, 'hero.png');
  assert.equal(m.texture.alpha, 'binary');
  assert.equal(m.lighting, 'baked');
  assert.deepEqual(m.facing, { draw: 'right', flip: 'runtime' });
  assert.equal(m.sprites.length, 111);
  assert.equal(m.animations.find((x) => x.clip === 'attack__side').frames.map((f) => f.dur).join(','), '3,2,2,3,2,2,2');
  assert.ok(!/unity|Unity/.test(Object.keys(m).join()));
  assert.ok(!/[A-Za-z]:[\\/]|\/Users\/|\/home\//.test(text));
  const sha = crypto.createHash('sha256').update(fs.readFileSync(out(A, 'hero', 'png'))).digest('hex');
  assert.equal(m.texture.sha256, sha);
});

test('overwrite protection: hand-edited PNG or manifest → exit 4; --force; foreign files need --adopt', async () => {
  const D = exampleWorkspace();
  assert.equal((await build(D, ['wolf'], {})).exit, EXIT.OK);
  const png = out(D, 'wolf', 'png'), man = out(D, 'wolf', 'pxa.json');
  // CRLF from git autocrlf is not an edit
  fs.writeFileSync(man, fs.readFileSync(man, 'utf8').replace(/\n/g, '\r\n'));
  let r = await build(D, ['wolf'], {});
  assert.equal(r.exit, EXIT.OK);
  assert.equal(r.results[0].status, 'unchanged');
  // a pixel painted by hand: a valid PNG with one changed pixel (decoded, edited, encoded again)
  const img = decodePNG(fs.readFileSync(png));
  const at = img.data.findIndex((v, i) => i % 4 === 3 && v === 255) - 3;
  img.data[at] ^= 0xff;
  fs.writeFileSync(png, encodePNG(img, { alpha: true }));
  assert.equal(decodePNG(fs.readFileSync(png)).width, img.width, 'still a readable PNG');
  r = await build(D, ['wolf'], {});
  assert.equal(r.exit, EXIT.CONFLICT);
  assert.match(r.results[0].error, /build\/out\/wolf\/wolf\.png was edited by hand/);
  assert.ok(!fs.readFileSync(png).equals(fs.readFileSync(out(A, 'wolf', 'png'))), 'the edited file is kept');
  r = await build(D, ['wolf'], { force: true });
  assert.equal(r.exit, EXIT.OK);
  assert.ok(fs.readFileSync(png).equals(fs.readFileSync(out(A, 'wolf', 'png'))));
  // a manifest edited by hand
  const m = readJSON(man); m.cell.padding = 3; writeJSON(man, m);
  assert.equal((await build(D, ['wolf'], {})).exit, EXIT.CONFLICT);
  assert.equal((await build(D, ['wolf'], { adopt: true })).exit, EXIT.CONFLICT, '--adopt does not cover edits');
  assert.equal((await build(D, ['wolf'], { force: true })).exit, EXIT.OK);
  // files that pxa did not write
  fs.rmSync(man); fs.writeFileSync(png, 'not ours');
  assert.equal((await build(D, ['wolf'], {})).exit, EXIT.CONFLICT);
  r = await build(D, ['wolf'], { adopt: true });
  assert.equal(r.exit, EXIT.OK);
  assert.equal(r.results[0].status, 'adopted');
  // a damaged manifest (ours or not): --adopt refuses, the message names the manifest, only --force writes
  fs.writeFileSync(man, '{ "format": "pxa-sheet", "spri');
  for (const opt of [{}, { adopt: true }]) {
    r = await build(D, ['wolf'], opt);
    assert.equal(r.exit, EXIT.CONFLICT, JSON.stringify(opt));
    assert.match(r.results[0].error, /build\/out\/wolf\/wolf\.pxa\.json exists but is not valid JSON/);
  }
  assert.equal(fs.readFileSync(man, 'utf8'), '{ "format": "pxa-sheet", "spri', 'kept');
  assert.equal((await build(D, ['wolf'], { force: true })).results[0].status, 'forced');
  // no temp files left behind (hidden ".<file>.<pid>.tmp")
  assert.deepEqual(fs.readdirSync(path.dirname(png)).filter((f) => f.endsWith('.tmp')), []);
});

test('a write failure of one asset does not stop the others (status "write failed", exit 3)', async () => {
  const G = exampleWorkspace();
  // a FILE where the hero output folder should be: mkdir fails for hero only
  fs.mkdirSync(path.join(G, 'build/out'), { recursive: true });
  fs.writeFileSync(path.join(G, 'build/out/hero'), 'in the way');
  const r = await build(G, ['hero', 'wolf'], {});
  assert.deepEqual(r.results.map((x) => [x.id, x.status]), [['hero', 'write failed'], ['wolf', 'new']]);
  assert.equal(r.results[0].exit, EXIT.ENV);
  assert.equal(r.exit, EXIT.ENV);
  assert.ok(fs.existsSync(out(G, 'wolf', 'pxa.json')));
  for (const x of r.results) for (const k of ['id', 'ok', 'exit', 'status', 'gates', 'warnings', 'outputs', 'ms']) assert.ok(k in x, `${x.id}.${k}`);
  assert.ok(!/[A-Za-z]:[\\/]/.test(JSON.stringify(r.results)), r.results[0].error);
  assert.ok(fs.existsSync(path.join(G, 'build/hero.report.json')));
});

test('gates: a cell too small fails fits-cell, writes nothing, exit 1', async () => {
  const F = exampleWorkspace('sd-hero', (d) => {
    const f = path.join(d, 'assets/hero/asset.json'), a = readJSON(f);
    a.cell = [56, 72]; a.pivot = [28, 70];   // the S0 finding: the sword tip leaves a narrow cell in the strike
    writeJSON(f, a);
  });
  const r = await build(F, ['hero'], {});
  assert.equal(r.exit, EXIT.GATE);
  assert.equal(r.results[0].gates.find((g) => g.id === 'fits-cell').ok, false);
  assert.match(r.results[0].gates.find((g) => g.id === 'fits-cell').first, /attack__side/);
  assert.equal(fs.existsSync(out(F, 'hero', 'png')), false);
  assert.ok(fs.existsSync(path.join(F, 'build/hero.report.json')));
});

test('report: timing split and workspace-relative outputs', () => {
  const rep = readJSON(path.join(A, 'build/hero.report.json'));
  for (const k of ['engine', 'spec', 'render', 'verify', 'gates', 'encode', 'write', 'total']) assert.equal(typeof rep.ms[k], 'number', k);
  assert.deepEqual(rep.outputs, ['build/out/hero/hero.png', 'build/out/hero/hero.pxa.json']);
});
