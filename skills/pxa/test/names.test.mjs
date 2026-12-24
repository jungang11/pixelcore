import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadWorkspace, loadAsset, defaultBreath } from '../scripts/lib/spec.mjs';
import { EXIT, PxaError } from '../scripts/lib/util.mjs';
import { nameClash } from '../scripts/lib/gates.mjs';
import { REPO, hdWorkspace, tmpDir, readJSON, writeJSON } from './helpers.mjs';

/** a copy of the example workspace (no engine needed: loadAsset only reads specs) */
function ws(edit) {
  const d = path.join(tmpDir('names'), 'ws');
  fs.cpSync(path.join(REPO, 'examples/sd-hero'), d, { recursive: true });
  const f = path.join(d, 'assets/hero/asset.json');
  if (edit) { const a = readJSON(f); edit(a); writeJSON(f, a); }
  return loadWorkspace(d);
}
const names = (m) => m.rows.flatMap((r) => Array.from({ length: r.anim.frames }, (_, i) => `${r.prefix}__${i}`));

test('declared views add a view segment; rows = animation x view (asset view order)', () => {
  const m = loadAsset(ws(), 'hero');
  assert.deepEqual(m.rows.map((r) => r.clip), ['idle__front', 'idle__side', 'idle__back', 'walk__front', 'walk__side', 'walk__back',
    'run__front', 'run__side', 'run__back', 'attack__front', 'attack__side', 'attack__back', 'hurt__front', 'hurt__side', 'hurt__back']);
  assert.ok(names(m).includes('hero__attack__side__5'));
});

test('names-unique gate: case-insensitive clip and sprite clashes are found', () => {
  const row = (clip, frames, id = 'hero') => ({ clip, prefix: `${id}__${clip}`, anim: { frames } });
  assert.equal(nameClash([row('idle', 4), row('walk', 8)]), null);
  assert.equal(nameClash(loadAsset(ws(), 'hero').rows), null);
  assert.equal(nameClash([row('idle', 4), row('Idle', 2)]), 'clip Idle');
  // two clips whose sprite names meet: "a" frame 10 vs "a__1" frame 0 cannot happen with ids, but the gate must see it
  assert.equal(nameClash([row('walk__side', 2), { clip: 'walk_side', prefix: 'hero__walk__side', anim: { frames: 1 } }]), 'sprite hero__walk__side__0');
});

test('pivot.y keeps the 1 px border (2..h-1); ignored motion fields are errors', () => {
  const err = (edit) => { try { loadAsset(ws(edit), 'hero'); return null; } catch (e) { return e; } };
  assert.ok(err((a) => { a.pivot = [36, 80]; }).details.some((d) => /pivot\[1\]: must be 2\.\.79/.test(d)));
  assert.equal(err((a) => { a.pivot = [36, 79]; }), null);
  let e = err((a) => { a.animations.push({ name: 'jump', fps: 10, views: ['side'], motion: { kind: 'states', seq: ['rise'], parts: { weapon: true } } }); });
  assert.ok(e && e.details.some((d) => /motion\.parts: is not used by kind "states"/.test(d)), String(e?.details));
  e = err((a) => { a.animations[0].motion.tail = 0.5; });
  assert.ok(e && e.details.some((d) => /motion\.tail: is a quadruped/.test(d)), String(e?.details));
});

test('no views field: no view segment; drawn facing adds l/r for side views only', () => {
  let m = loadAsset(ws((a) => { delete a.views; for (const x of a.animations) delete x.views; }), 'hero');
  assert.deepEqual(m.rows.map((r) => r.clip), ['idle', 'walk', 'run', 'attack', 'hurt']);
  assert.equal(names(m)[0], 'hero__idle__0');
  m = loadAsset(ws((a) => { a.facing.flip = 'drawn'; }), 'hero');
  assert.deepEqual(m.rows.slice(0, 4).map((r) => r.clip), ['idle__front', 'idle__side__r', 'idle__side__l', 'idle__back']);
  assert.equal(m.rows[2].turn, -1);
});

test('animation names: duplicates and unknown views are schema/usage errors (exit 2)', () => {
  const err = (edit) => { try { loadAsset(ws(edit), 'hero'); return null; } catch (e) { return e; } };
  let e = err((a) => { a.animations[1].name = 'idle'; });
  assert.ok(e instanceof PxaError && e.code === EXIT.USAGE);
  assert.ok(e.details.some((d) => /used twice/.test(d)));
  e = err((a) => { a.animations[2].views = ['threeQuarter']; });
  assert.ok(e.details.some((d) => /not one of the asset views/.test(d)));
  e = err((a) => { a.animations[0].motion.breath = [0, 1]; });
  assert.ok(e.details.some((d) => /2 value\(s\) for 6 frame\(s\)/.test(d)));
  e = err((a) => { a.body.options = { wings: 2 }; });
  assert.ok(e.details.some((d) => /is not a biped option/.test(d)));
  e = err((a) => { a.body.ramps.top = 'nope'; });
  assert.ok(e.details.some((d) => /has no ramp "nope"/.test(d)));
});

test('keys: frames and durations follow the keys; source hash ignores notes', () => {
  const m = loadAsset(ws(), 'hero');
  const atk = m.anims.find((a) => a.name === 'attack');
  assert.equal(atk.frames, 7);
  assert.deepEqual(atk.durs, [3, 2, 2, 3, 2, 2, 2]);
  assert.equal(atk.loop, false);
  assert.equal(atk.grounded, true);
  const m2 = loadAsset(ws((a) => { a.notes = 'changed'; a.animations[0].notes = 'x'; }), 'hero');
  assert.equal(m2.sourceHash, m.sourceHash);
  const m3 = loadAsset(ws((a) => { a.animations[0].fps = 7; }), 'hero');
  assert.notEqual(m3.sourceHash, m.sourceHash);
});

test('default breath is whole px −1..1 and periodic', () => {
  assert.deepEqual(defaultBreath(4), [-1, 0, 1, 0]);
  assert.deepEqual(defaultBreath(1), [0]);
  for (const n of [2, 3, 5, 6, 8]) assert.equal(defaultBreath(n).length, n);
});

test('presets: tier x proportion (hi/stylized hero, lo/chibi farmer, legacy sd meadow); explicit options win', () => {
  const legacy = loadAsset(ws(), 'legacy');
  assert.equal(legacy.style.legacy, 'sd');
  assert.equal(legacy.body.options.head, 0.5);
  const hi = loadAsset(ws(), 'hero').body.options;
  assert.equal(hi.H, 48);
  assert.ok(1 / hi.head >= 3 && 1 / hi.head <= 4, '3–4 heads (stylized)');
  assert.deepEqual([hi.belly, hi.eyeW, hi.eyeH, hi.glint, hi.arms > 0, hi.fringe > 0, hi.legLen > 0.5], [undefined, 2, 3, true, true, true, true]);
  const lo = loadAsset(ws(), 'farmer');
  assert.deepEqual([lo.style.tier, lo.style.proportion], ['lo', 'chibi']);
  assert.equal(lo.body.options.H, 28);
  assert.ok(1 / lo.body.options.head >= 2 && 1 / lo.body.options.head <= 2.5, '2–2.5 heads');
  assert.ok(lo.body.options.limbs > 1 && lo.body.options.arms > 0);
  assert.equal(loadAsset(loadWorkspace(hdWorkspace()), 'merchant').body.options.belly, 1, 'the belly is a character choice');
  const own = loadAsset(ws((a) => { a.body.options = { head: 0.3, belly: 0 }; }), 'hero').body.options;
  assert.deepEqual([own.head, own.belly, own.H], [0.3, 0, 48]);
});

test('quality options are validated (type and range, face object fields)', () => {
  const err = (opts) => { try { loadAsset(ws((a) => { a.body.options = opts; }), 'hero'); return null; } catch (e) { return e.details.join('\n'); } };
  assert.equal(err({ arms: 0.8, limbs: 1.4, eyeW: 2, eyeH: 3, glint: true, selout: true, face: { flat: true, white: false, mouth: '#aa3344' } }), null);
  assert.match(err({ limbs: 4 }), /body\.options\.limbs: must be a number in 0\.5\.\.2\.5/);
  assert.match(err({ eyeW: 1.5 }), /body\.options\.eyeW: must be an integer in 1\.\.4/);
  assert.match(err({ tufts: 1 }), /body\.options\.tufts: must be true or false/);
  assert.match(err({ face: { flat: 'yes' } }), /body\.options\.face: must be .*flat is true or false/);
  assert.match(err({ face: { glow: true } }), /body\.options\.face: .*not "glow"/);
  assert.match(err({ face: { white: true } }), /body\.options\.face: .*white is false or a colour/);
});

test('styles: base ramps are generated (steps by tier), keys xor base, outlineMode default by tier', () => {
  const W = ws();
  const sea = loadAsset(W, 'hero').style, farm = loadAsset(W, 'farmer').style, meadow = loadAsset(W, 'legacy').style;
  assert.deepEqual([sea.outlineMode, farm.outlineMode, meadow.outlineMode], ['selective', 'colour', 'ink']);
  assert.equal(sea.ramps.skin.colors.length, 6);
  assert.equal(farm.ramps.skin.colors.length, 4);
  assert.equal(sea.ramps.trousers.colors.length, 5, 'explicit steps win');
  assert.equal(meadow.ramps.skin.colors, undefined, 'keys ramps stay rampFrom');
  const styleErr = (edit) => {
    const f = path.join(W.dir, 'styles/farm.json'), s = readJSON(f); edit(s); writeJSON(f, s);
    try { loadAsset(loadWorkspace(W.dir), 'farmer'); return null; } catch (e) { return [e.message, ...(e.details ?? [])].join('\n'); }
  };
  assert.match(styleErr((s) => { s.ramps.top.keys = ['#000000', '#ffffff']; }), /ramps\.top: give either keys .* not both/);
  assert.match(styleErr((s) => { delete s.ramps.top.base; delete s.ramps.top.keys; }), /ramps\.top: give either keys .* not neither/);
});
