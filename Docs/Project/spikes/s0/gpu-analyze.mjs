// S0 spike (2026-12-07): analyse the captures of gpu-page.js.
//   node Docs/Project/spikes/s0/gpu-analyze.mjs <shotsDir> <outDir>
// B: CPU raster of the same quadruped / createPlan frame vs GPU albedo (colour) + depth (mask).
// C: depth-key alpha of the lit prop; what the key throws away (contact shadow, bloom outside the subject), what the
//    bloom adds over the subject, and background bleed (sky vs wall).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as RIGS from './rigs.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const E = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/assets/engine/pixelcore.js')).href);
const { encodePNG, decodePNG } = await import(pathToFileURL(path.join(ROOT, 'skills/pxa/engine-0.3/scripts/lib/png.mjs')).href);
const [shots, out] = process.argv.slice(2).map((p) => path.resolve(p));
fs.mkdirSync(out, { recursive: true });
const rd = (n) => decodePNG(fs.readFileSync(path.join(shots, n)));
const W = 96, H = 64, PIVOT = { x: 48, y: 58 };
const res = {};

for (const who of ['quad', 'plan']) {
  E.setFrame(W, H, 1);
  const R = who === 'quad' ? RIGS.makeWolf(E) : RIGS.makeWalker(E);
  const buf = E.createUiBuffer(W, H);
  const p = R.pose; p.mode = 'walk'; p.yaw = NaN; p.turn = 1; p.stride = 0.25;
  R.build(); R.draw({ batch: { style() {}, rect: (x, y, w, h, c) => buf.rect(x, y, w, h, c) }, fx: null, time: 0 }, PIVOT.x, PIVOT.y - 1);
  const A = rd(`${who}_albedo.png`), D = rd(`${who}_depth.png`);
  let mask = 0, col = 0, n = 0;
  for (let i = 0; i < buf.data.length; i += 4) {
    const c = buf.data[i + 3] > 0, g = D.data[i] > 0;
    if (c) n++;
    if (c !== g) mask++;
    else if (c && (buf.data[i] !== A.data[i] || buf.data[i + 1] !== A.data[i + 1] || buf.data[i + 2] !== A.data[i + 2])) col++;
  }
  res[who] = { cpuOpaque: n, maskDiff: mask, colorDiff: col };
}
{
  const a = rd('quad.png'), b = rd('quad2.png');
  res.quadFinalRepeatIdentical = Buffer.compare(Buffer.from(a.data), Buffer.from(b.data)) === 0;
}

// C: lit prop
{
  const F = rd('prop.png'), D = rd('prop_depth.png'), Fw = rd('propw.png'), Dw = rd('propw_depth.png'), Fn = rd('propnb.png'), Dn = rd('propnb_depth.png');
  // the backdrop is not one colour (sky gradient, lighter bottom band): reference = the most common depth-0 colour per row
  const rowSky = (Fx, Dx) => Array.from({ length: H }, (_, y) => { const m = new Map(); for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Dx.data[i] > 0) continue; const k = (Fx.data[i] << 16) | (Fx.data[i + 1] << 8) | Fx.data[i + 2]; m.set(k, (m.get(k) ?? 0) + 1); } let best = 0, bn = -1; for (const [k, n] of m) if (n > bn) { bn = n; best = k; } return best; });
  const SK = rowSky(F, D), SKn = rowSky(Fn, Dn);
  const offSky = (Fx, SKx, i) => { const y = (i / 4 / W) | 0, c = SKx[y]; return Fx.data[i] !== (c >> 16) || Fx.data[i + 1] !== ((c >> 8) & 255) || Fx.data[i + 2] !== (c & 255); };
  const sky = SK[0];
  const o = new Uint8Array(F.data.length), lost = new Uint8Array(F.data.length);
  let opaque = 0, lostPx = 0, lostNoBloom = 0, bleed = 0, cmp = 0, bloomOverSubject = 0, maskNoBloomDiff = 0;
  const neq = (A, B, i) => A.data[i] !== B.data[i] || A.data[i + 1] !== B.data[i + 1] || A.data[i + 2] !== B.data[i + 2];
  for (let i = 0; i < o.length; i += 4) {
    const s = D.data[i] > 0;
    if (s) { opaque++; o[i] = F.data[i]; o[i + 1] = F.data[i + 1]; o[i + 2] = F.data[i + 2]; o[i + 3] = 255; }
    else if (offSky(F, SK, i)) {
      lostPx++; lost[i] = F.data[i]; lost[i + 1] = F.data[i + 1]; lost[i + 2] = F.data[i + 2]; lost[i + 3] = 255;
    }
    if (!(Dn.data[i] > 0) && offSky(Fn, SKn, i)) lostNoBloom++;
    if ((D.data[i] > 0) !== (Dn.data[i] > 0)) maskNoBloomDiff++;
    if (s && D.data[i] === Dw.data[i]) { cmp++; if (neq(F, Fw, i)) bleed++; }
    if (s && neq(F, Fn, i)) bloomOverSubject++;
  }
  fs.writeFileSync(path.join(out, 'c_prop_keyed.png'), encodePNG({ width: W, height: H, data: o }, { alpha: true }));
  fs.writeFileSync(path.join(out, 'c_prop_lost_by_key.png'), encodePNG({ width: W, height: H, data: lost }, { alpha: true }));
  // 4× previews: keyed on checker, and the raw final for reference
  const up = (img, s, checker) => { const ow = img.width * s, oh = img.height * s, d = new Uint8Array(ow * oh * 4);
    for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) { const si = (((y / s) | 0) * img.width + ((x / s) | 0)) * 4, di = (y * ow + x) * 4, a = (img.data[si + 3] ?? 255) / 255;
      const bgc = checker ? ((((x >> 3) + (y >> 3)) & 1) ? 150 : 124) : 0; for (let c = 0; c < 3; c++) d[di + c] = Math.round(img.data[si + c] * a + bgc * (1 - a)); d[di + 3] = 255; }
    return { width: ow, height: oh, data: d }; };
  fs.writeFileSync(path.join(out, 'c_prop_keyed_4x.png'), encodePNG(up({ width: W, height: H, data: o }, 4, true), { alpha: true }));
  fs.writeFileSync(path.join(out, 'c_prop_final_4x.png'), encodePNG(up(F, 4, false), { alpha: true }));
  res.prop = { skyTopRow: '#' + sky.toString(16).padStart(6, '0'), opaque, lostOutsideSubject_bloomOn: lostPx, lostOutsideSubject_bloomOff: lostNoBloom, maskDiffBloomOnOff: maskNoBloomDiff,
    subjectPxChangedByBloom: bloomOverSubject, bleedSkyVsWall: bleed, bleedCompared: cmp };
}
fs.writeFileSync(path.join(out, 'gpu-report.json'), JSON.stringify(res, null, 1) + '\n');
console.log(JSON.stringify(res));
