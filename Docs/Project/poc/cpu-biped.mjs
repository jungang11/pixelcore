// PoC (2026-12-07): rasterise a biped's display list on the CPU in Node (no browser) and write an RGBA PNG.
// Verified result: mask and colours identical to the GPU `albedo` view of the same pose (02_VERIFICATION_LOG.md V-07).
//
//   node Docs/Project/poc/cpu-biped.mjs [out.png] [gpu_albedo.png gpu_depth.png]
//
// The optional GPU captures come from poc/gpu-figure-page.js shot with `--view albedo,depth --t 0.25`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const E = (p) => pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/assets/engine', p)).href;
const { setFrame } = await import(E('core/scale.js'));
const { rampFrom } = await import(E('gfx/palette.js'));
const { cycle } = await import(E('core/period.js'));
const A = await import(E('anim/index.js'));
const { createUiBuffer } = await import(E('ui/uimock.js'));
const { encodePNG, decodePNG } = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);

const [out = 'cpu-biped.png', gpuAlbedo, gpuDepth] = process.argv.slice(2);
setFrame(64, 64);
const KEY = [-0.55, -0.83];
const SKIN = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
const COAT = rampFrom([0x0e1420, 0x223448, 0x3c5a74, 0x6688a0, 0xa4c0cc], 6);
const CLOTH = rampFrom([0x16130f, 0x34302a, 0x5a544a, 0x8a8474, 0xc8c2ae], 6);
const HAIR = rampFrom([0x0e0a0a, 0x2a1c18, 0x4c3428, 0x74523a], 4);
const R = A.createBiped({ H: 44, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: 0x0b0a0e, belt: true, light: KEY, z: 0.38 });

const buf = createUiBuffer(64, 64);                         // transparent RGBA8 software target
const batch = { style() {}, rect: (x, y, w, h, c) => buf.rect(x, y, w, h, c) };   // all R.draw needs
const p = R.pose; p.yaw = NaN; p.turn = 1; p.legs = 'walk'; p.stride = cycle(0.25, 1, 1);
const t0 = performance.now();
R.build(); R.draw({ batch, fx: null, time: 0.25 }, 32, 58);  // root (pivot) = between the feet on the ground
console.log('cpu frame ms', (performance.now() - t0).toFixed(1));
fs.writeFileSync(out, encodePNG({ width: 64, height: 64, data: new Uint8Array(buf.data.buffer) }, { alpha: true }));

if (gpuAlbedo && gpuDepth) {
  const G = decodePNG(fs.readFileSync(gpuAlbedo)), D = decodePNG(fs.readFileSync(gpuDepth));
  let maskDiff = 0, colDiff = 0;
  for (let i = 0; i < buf.data.length; i += 4) {
    const c = buf.data[i + 3] > 0, g = D.data[i] > 0;
    if (c !== g) maskDiff++;
    else if (c && (buf.data[i] !== G.data[i] || buf.data[i + 1] !== G.data[i + 1] || buf.data[i + 2] !== G.data[i + 2])) colDiff++;
  }
  console.log({ maskDiff, colDiff });
}
