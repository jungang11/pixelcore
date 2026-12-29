// The effect asset type: every example passes its gates, loops close, specs are checked, a build is stable.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { exampleWorkspace, readJSON, writeJSON, cli, HERE } from './helpers.mjs';
import { decodePNG } from '../engine-0.3/scripts/lib/png.mjs';
import { build } from '../scripts/lib/build.mjs';
import { loadWorkspace, listAssets } from '../scripts/lib/spec.mjs';
import { loadVfx, KINDS } from '../scripts/lib/vfx.mjs';

const ws = exampleWorkspace('vfx');
const GOLDEN = path.join(HERE, 'fixtures/golden-vfx.json');

test('every example effect passes its gates and V1-V4, and its pixels are the recorded ones', async () => {
  const { results, exit } = await build(ws, [], { all: true });
  for (const r of results) {
    assert.ok(r.ok, `${r.id}: ${r.error}`);
    assert.deepEqual(Object.entries(r.quality.q).filter(([, v]) => !v.ok), [], r.id);
  }
  assert.equal(exit, 0);
  const got = Object.fromEntries(results.map((r) => [r.id, r.pixels]));
  if (process.env.PXA_UPDATE_GOLDEN) writeJSON(GOLDEN, got);
  assert.deepEqual(got, readJSON(GOLDEN));
  assert.ok((await build(ws, [], { all: true })).results.every((r) => r.status === 'up to date'));
});

test('the manifest carries the light and says what the place lights', () => {
  const m = readJSON(path.join(ws, 'build/out/fx_fire/fx_fire.pxa.json'));
  assert.equal(m.asset.type, 'vfx');
  assert.equal(m.effects.torch.lit, false);
  assert.ok(m.effects.torch.light.radius > 0);
  assert.equal(readJSON(path.join(ws, 'build/out/fx_dust/fx_dust.pxa.json')).effects.land.lit, true);
});

test('every kind is used by an example', () => {
  const W = loadWorkspace(ws), used = new Set(listAssets(W).flatMap((id) => loadVfx(W, id).anims.flatMap((a) => a.layers.map((l) => l.kind))));
  const burst = readJSON(path.join(HERE, '../references/fx_burst04.json'));
  for (const a of burst.animations) for (const l of a.layers) used.add(l.kind);
  assert.deepEqual(Object.keys(KINDS).filter((k) => !used.has(k) && k !== 'draw'), []);
});

test('a one-shot effect that is eaten up early loses its empty frames; a drawn layer works', async () => {
  const d = exampleWorkspace('vfx', (x) => {
    fs.mkdirSync(path.join(x, 'assets/fx_t'));
    writeJSON(path.join(x, 'assets/fx_t/asset.json'), { schema: 1, id: 'fx_t', type: 'vfx', cell: [32, 32], animations: [
      { name: 'a', fps: 20, frames: 10, layers: [{ kind: 'star', ramp: 'impact', r: [6, 10], w: [5, 1], to: 0.4 }] },
      { name: 'b', fps: 20, frames: 2, layers: [{ kind: 'draw', at: [-1, -1], keys: { a: 'gold:3' }, frames: [['aa', 'aa'], ['##', 'aa']] }] }] });
  });
  const { results: [r] } = await build(d, ['fx_t']);
  assert.ok(r.ok, r.error);
  const m = readJSON(path.join(d, 'build/out/fx_t/fx_t.pxa.json'));
  assert.equal(m.animations[0].frames.length, 4);
  assert.equal(m.animations[1].frames.length, 2);
});

test('mistakes in a spec are named', () => {
  const bad = (edit) => {
    const f = path.join(ws, 'assets/fx_hit/asset.json'), keep = fs.readFileSync(f, 'utf8'), a = JSON.parse(keep);
    edit(a.animations[0]); writeJSON(f, a);
    try { const r = cli(['build', 'fx_hit', '-C', ws]); assert.equal(r.code, 2, r.out + r.err); return r.out + r.err; } finally { fs.writeFileSync(f, keep); }
  };
  assert.match(bad((a) => { a.layers[0].ramp = 'nope'; }), /no ramp "nope"/);
  assert.match(bad((a) => { a.layers[0].thick = 3; }), /thick: is not a field of "ring"/);
  assert.match(bad((a) => { a.layers[0].tones = [0, 9]; }), /tones/);
  assert.match(bad((a) => { a.durs = [1]; }), /durs/);
  assert.match(bad((a) => { a.layers[0].to = 0.05; }), /the end of the life/);
});

test('0.4.0 불과 연기는 투명한 단발 VFX로 고정되고 재빌드 시 재사용된다', async () => {
  const id = 'fx_burst04', spec = readJSON(path.join(HERE, '../references/fx_burst04.json'));
  const dir = exampleWorkspace('vfx', root => {
    fs.mkdirSync(path.join(root, 'assets', id));
    writeJSON(path.join(root, 'assets', id, 'asset.json'), spec);
  });
  const { results: [r] } = await build(dir, [id]);
  assert.ok(r.ok, r.error);
  assert.equal(r.pixels, 'sha256:a24a30f65b89a087691199f6502f3af12c6aea5dc852c7a9f5a01b085db8a904');
  assert.ok(Object.values(r.quality.q).every(v => v.ok));
  const out = path.join(dir, 'build/out', id, id);
  const manifest = readJSON(out + '.pxa.json');
  assert.equal(manifest.asset.type, 'vfx');
  assert.deepEqual(manifest.animations.map(a => [a.name, a.frames.length]), [['ignite', 11], ['smoke', 23]]);
  const { data } = decodePNG(fs.readFileSync(out + '.png'));
  assert.deepEqual(new Set(data.filter((_, i) => i % 4 === 3)), new Set([0, 255]));
  assert.equal((await build(dir, [id])).results[0].status, 'up to date');
  for (const change of [{ loop: true }, { layers: [{ kind: 'matter04', ramp: 'fire' }] }]) {
    writeJSON(path.join(dir, 'assets', id, 'asset.json'), { ...spec, animations: [{ ...spec.animations[0], ...change }] });
    assert.throws(() => loadVfx(loadWorkspace(dir), id), /error/);
  }
});
