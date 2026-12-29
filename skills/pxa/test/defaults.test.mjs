// The fork's local patches to upstream body.js are opt-in (UPSTREAM.md "Local patches"): with none of the new options
// createBiped / createStates draw exactly what the 0.3.0 upstream commit drew. The fixture holds sha256 digests of a
// matrix of default-option renders (option sets × views × poses, plus createStates poses) made with the ORIGINAL
// engine of the synced commit; this test renders the same matrix with the patched engine of this checkout.
//
// Regenerate (only after an upstream sync, never to make a patch pass):
//   PXA_UPDATE_DEFAULTS=1 node --test skills/pxa/test/defaults.test.mjs
// That copies the engine to a temp folder, puts back every patched file as it is at the synced commit
// (`git show <synced>:<file>`) and renders the matrix there.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { HERE, REPO, tmpDir, readJSON, writeJSON } from './helpers.mjs';
import { enginePatches } from '../../../tools/check-public.mjs';

const FIXTURE = path.join(HERE, 'fixtures/defaults-upstream.json');
const ENGINE = path.join(REPO, 'skills/pxa/engine-0.3/assets/engine');

const OPTS = [
  {}, { H: 28, head: 0.5, build: 1.3, hem: 0.3, sleeve: 'short', hairLen: 0, folds: 1, face: true },
  { H: 36, head: 0.25, face: true, sleeve: 'long', folds: 2 }, { H: 20 }, { H: 48, head: 0.31, belt: true, face: { lift: 2, white: false } },
  { H: 30, hairLen: 0.2, face: true, brow: 0x1a0c08 }, { H: 64, over: true, folds: 4 }, { H: 24, eyes: false, hair: false },
  { H: 30, brow: 0x112233 }, { H: 40, smooth: true, face: true, hairLen: 0.1 }, { H: 16, build: 0.8 },
];
const VIEWS = ['side', 'front', 'back', 'threeQuarter', 'threeQuarterBack', 'sideLeft'];
const POSES = [
  (p) => { p.legs = 'stand'; }, (p) => { p.legs = 'walk'; p.stride = 0.3; }, (p) => { p.legs = 'sit'; p.bow = 0.2; },
  (p) => { p.legs = 'kneel'; p.hands[0] = 5; p.hands[1] = 12; }, (p) => { p.legs = 'stand'; p.blink = 1; p.breath = 1; p.look = 1; p.nod = 0.2; },
  (p) => { p.legs = 'ride'; p.lean = 0.1; }, (p) => { p.legs = 'stand'; p.crouch = 2; p.hands[0] = 10; p.hands[1] = 20; p.hands[2] = -4; p.hands[3] = 14; },
];
const STATES = ['idle', 'run', 'rise', 'apex', 'fall', 'land', 'climb', 'anticipate'];

/** the matrix with the engine module E → { "<option set>|<view>": digest, "states|<state>": digest } */
function matrix(E) {
  const R = (k, n) => E.rampFrom(k, n);
  const rp = {
    skin: R([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6), hair: R([0x1a0c08, 0x4a2414, 0x86482a, 0xc07a48], 4),
    top: R([0x2a0c14, 0x6a1c2c, 0xb03a48, 0xe0707a, 0xf8b8b0], 6), legs: R([0x0c1020, 0x1c2848, 0x34487a, 0x5a74a8, 0x9ab0d4], 6),
    over: R([0x202020, 0x606060, 0xa0a0a0, 0xe0e0e0], 4),
  };
  const draw = (rig, size, x, y) => {
    const buf = E.createUiBuffer(size, size);
    rig.draw({ batch: { style() {}, rect: (a, b, w, h, c, al) => buf.rect(a, b, w, h, c, al) }, fx: null, time: 0 }, x, y);
    return buf.data;
  };
  const out = {};
  OPTS.forEach((o, oi) => {
    for (const v of VIEWS) {
      const h = crypto.createHash('sha256');
      for (const pose of POSES) {
        E.setFrame(128, 128, 1);
        const opts = { outline: 0x0b0a0e, light: [-0.55, -0.83], skin: rp.skin, top: rp.top, legs: rp.legs, ...o };
        if (o.hair !== false) opts.hair = rp.hair; else delete opts.hair;
        if (o.over) opts.over = rp.over;
        const rig = E.createBiped(opts), p = rig.pose;
        p.yaw = v === 'side' || v === 'sideLeft' ? NaN : E.VIEWS[v];
        p.turn = v === 'sideLeft' ? -1 : 1;
        pose(p);
        rig.build();
        h.update(draw(rig, 128, 64, 100));
      }
      out[`${oi}|${v}`] = h.digest('hex');
    }
  });
  for (const st of STATES) {
    const h = crypto.createHash('sha256');
    for (const k of [0, 0.4]) {
      E.setFrame(96, 96, 1);
      const rig = E.createBiped({ outline: 0x0b0a0e, skin: rp.skin, top: rp.top, legs: rp.legs, hair: rp.hair, H: 30, face: true });
      E.createStates(rig).pose(st, k, 1);
      rig.build();
      h.update(draw(rig, 96, 48, 80));
    }
    out[`states|${st}`] = h.digest('hex');
  }
  return out;
}

const importEngine = (dir) => import(pathToFileURL(path.join(dir, 'pixelcore.js')).href);

test('default options draw as the 0.3.0 upstream engine (patches are opt-in)', async () => {
  const upstreamText = fs.readFileSync(path.join(REPO, 'UPSTREAM.md'), 'utf8');
  const synced = /Engine base:\s*`([0-9a-f]{7,40})`/.exec(upstreamText)[1];
  if (process.env.PXA_UPDATE_DEFAULTS === '1') {
    // the original engine: this checkout's engine with every patched file as it is at the synced commit
    const base = path.join(tmpDir('defaults'), 'engine');
    fs.cpSync(ENGINE, base, { recursive: true });
    const prefix = 'skills/pixelcore/assets/engine/';
    for (const f of new Set(enginePatches(upstreamText).flatMap((p) => p.files))) {
      if (!f.startsWith(prefix)) continue;
      const text = execFileSync('git', ['show', `${synced}:${f}`], { cwd: REPO, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
      fs.writeFileSync(path.join(base, f.slice(prefix.length)), text);
    }
    writeJSON(FIXTURE, { note: 'PXA_UPDATE_DEFAULTS=1 node --test skills/pxa/test/defaults.test.mjs rewrites this file', synced, renders: matrix(await importEngine(base)) });
  }
  const want = readJSON(FIXTURE);
  assert.equal(want.synced, synced, 'UPSTREAM.md names another synced commit: regenerate the fixture after the sync');
  const got = matrix(await importEngine(ENGINE));
  const differ = Object.keys(want.renders).filter((k) => got[k] !== want.renders[k]);
  assert.deepEqual(differ, [], `default-option renders differ from upstream ${synced}: ${differ.slice(0, 8).join(', ')}`);
  assert.equal(Object.keys(got).length, OPTS.length * VIEWS.length + STATES.length);
});
