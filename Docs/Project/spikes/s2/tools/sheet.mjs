// sheet.mjs — tile PNGs into one labelled sheet at an integer scale (nearest).
//   node sheet.mjs <out.png> --cols 2 --scale 1 a.png[=label] b.png[=label] ...
// Uses the upstream skill's read-only image helpers (PIXELCORE = path of skills/pixelcore; default: this repo's copy).
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const IMG = await import(pathToFileURL(path.join(SKILL, 'scripts/lib/image.mjs')).href);

const args = process.argv.slice(2), out = args.shift();
let cols = 2, scale = 1; const items = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--cols') cols = +args[++i];
  else if (args[i] === '--scale') scale = +args[++i];
  else { const [f, label] = args[i].split('='); items.push({ f, label: label ?? path.basename(f, '.png') }); }
}
const imgs = items.map((it) => ({ ...it, img: IMG.loadImage(it.f) }));
const cw = Math.max(...imgs.map((m) => m.img.width)) * scale, ch = Math.max(...imgs.map((m) => m.img.height)) * scale;
const rows = Math.ceil(imgs.length / cols), pad = 2, lab = 10;
const sheet = IMG.createImage(cols * (cw + pad) + pad, rows * (ch + lab + pad) + pad, [24, 22, 28, 255]);
imgs.forEach((m, i) => {
  const x = pad + (i % cols) * (cw + pad), y = pad + Math.floor(i / cols) * (ch + lab + pad);
  const src = scale === 1 ? m.img : IMG.resizeNearest(m.img, m.img.width * scale, m.img.height * scale);
  IMG.blit(sheet, src, x, y + lab);
  IMG.drawText(sheet, x, y + 1, m.label, [230, 230, 230, 255], 1);
});
IMG.saveImage(out, sheet);
console.log(`sheet: ${out} (${sheet.width}x${sheet.height}, ${imgs.length} tiles)`);
