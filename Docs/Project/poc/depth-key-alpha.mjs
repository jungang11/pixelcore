// PoC (2026-12-07): build an RGBA sprite from a GPU capture: alpha = 255 where the `depth` view is not sky (byte 0).
// Optionally compare the subject px against a second capture on another backdrop (background bleed test).
//
//   node Docs/Project/poc/depth-key-alpha.mjs final.png depth.png out_rgba.png [final2.png depth2.png]
//
// The captures come from `shot.mjs <page> --view final,depth` of a page whose backdrop is sky only
// (poc/gpu-figure-page.js, poc/gpu-prop-page.js). See 02_VERIFICATION_LOG.md V-05, V-06, V-08.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const { decodePNG, encodePNG } = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);

const [fin, dep, out, fin2, dep2] = process.argv.slice(2);
if (!fin || !dep || !out) { console.error('usage: depth-key-alpha.mjs final.png depth.png out.png [final2.png depth2.png]'); process.exit(2); }
const F = decodePNG(fs.readFileSync(fin)), D = decodePNG(fs.readFileSync(dep));
const o = new Uint8Array(F.data.length);
let opaque = 0;
for (let i = 0; i < o.length; i += 4) {
  const a = D.data[i] > 0 ? 255 : 0;                       // depth view byte = 255 - z byte; sky (z 255) -> 0
  if (a) { opaque++; o[i] = F.data[i]; o[i + 1] = F.data[i + 1]; o[i + 2] = F.data[i + 2]; }
  o[i + 3] = a;
}
fs.writeFileSync(out, encodePNG({ width: F.width, height: F.height, data: o }, { alpha: true }));
console.log('opaque px', opaque);
if (fin2 && dep2) {
  const F2 = decodePNG(fs.readFileSync(fin2)), D2 = decodePNG(fs.readFileSync(dep2));
  let n = 0, diff = 0;
  for (let i = 0; i < o.length; i += 4) {
    if (!(D.data[i] > 0 && D.data[i] === D2.data[i])) continue;
    n++;
    if (F.data[i] !== F2.data[i] || F.data[i + 1] !== F2.data[i + 1] || F.data[i + 2] !== F2.data[i + 2]) diff++;
  }
  console.log('subject px compared', n, 'differ across backdrops', diff);
}
