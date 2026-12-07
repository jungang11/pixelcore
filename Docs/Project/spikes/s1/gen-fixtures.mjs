// S1 spike fixture generator: hand-made sheets (solid coloured, numbered cells) + <id>.pxa.json.
// Usage: node gen-fixtures.mjs <outDir>   → <outDir>/<variant>/hero.png + hero.pxa.json
// Node >= 22 built-ins only. Not pixelcore output; mimics the 05 §5 manifest shape.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync, crc32 } from 'node:zlib';
import { createHash } from 'node:crypto';

const ASSET = 'hero', CW = 16, CH = 16, PAD = 1, PPU = 16;
const sha = (b) => createHash('sha256').update(b).digest('hex');
const md5 = (s) => createHash('md5').update(s).digest('hex');

function png(w, h, rgba) {
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// opts: rows = [{anim, frames:[i...]}] in sheet order; reverseCols; palette shift; pivot
function build({ rows, anims, hue = 0, reverseCols = false, pivot = [8, 14] }) {
  const maxCols = Math.max(...rows.map((r) => r.frames.length));
  const W = maxCols * (CW + PAD) + PAD, H = rows.length * (CH + PAD) + PAD;
  const buf = Buffer.alloc(W * H * 4);
  const put = (x, y, c) => { const o = (y * W + x) * 4; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = 255; };
  const base = { idle: [60, 120, 220], walk: [220, 90, 60] };
  const sprites = [];
  rows.forEach((row, r) => {
    row.frames.forEach((fi, k) => {
      const col = reverseCols ? row.frames.length - 1 - k : k;
      const x0 = PAD + col * (CW + PAD), y0 = PAD + r * (CH + PAD);
      const b = base[row.anim];
      const c = [(b[0] + hue + fi * 15) % 256, (b[1] + hue * 2 + fi * 10) % 256, (b[2] + hue * 3) % 256];
      for (let y = 0; y < CH; y++) for (let x = 0; x < CW; x++) {
        const edge = x === 0 || y === 0 || x === CW - 1 || y === CH - 1;
        put(x0 + x, y0 + y, edge ? [16, 16, 24] : c);
      }
      for (let n = 0; n <= fi; n++) put(x0 + 2 + n * 2, y0 + 2, [255, 255, 255]); // frame number = dots
      const name = `${ASSET}__${row.anim}__${fi}`;
      sprites.push({ name, id: md5(`pxa/${ASSET}/${name}`), rect: [x0, y0, CW, CH], pivot, border: [0, 0, 0, 0] });
    });
  });
  const bytes = png(W, H, buf);
  sprites.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const manifest = {
    format: 'pxa-sheet', schema: 1,
    generator: { name: 'pxa-s1-fixture', version: '0.0.0', engine: 'none', engineHash: '', renderer: 'cpu' },
    asset: { id: ASSET, type: 'character', sourceHash: '' },
    texture: { file: `${ASSET}.png`, width: W, height: H, ppu: PPU, filter: 'point', sha256: sha(bytes), pixels: 'sha256:' + sha(buf) },
    secondary: [], cell: { w: CW, h: CH, padding: PAD }, sprites,
    animations: anims.map(([name, n, fps, loop]) => ({ name, fps, loop,
      frames: Array.from({ length: n }, (_, i) => ({ sprite: `${ASSET}__${name}__${i}`, dur: 1 })) })),
    palette: [], flip: 'unity',
  };
  return { bytes, json: JSON.stringify(manifest, null, 2) + '\n' };
}

const seq = (n) => Array.from({ length: n }, (_, i) => i);
const A = (idleN, walkN) => [['idle', idleN, 6, true], ['walk', walkN, 12, true]];
const variants = {
  v1: { rows: [{ anim: 'idle', frames: seq(4) }, { anim: 'walk', frames: seq(4) }], anims: A(4, 4) },
  a: { rows: [{ anim: 'idle', frames: seq(4) }, { anim: 'walk', frames: seq(4) }], anims: A(4, 4), hue: 70 },
  b: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(4) }], anims: A(4, 4), hue: 70, reverseCols: true },
  c: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 70, reverseCols: true },
  d: { rows: [{ anim: 'walk', frames: seq(3) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 3), hue: 70, reverseCols: true },
  d2: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 70, reverseCols: true },
  i: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 70, reverseCols: true, pivot: [8, 15] },
  j: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 140, reverseCols: true, pivot: [8, 15] },
  // manifest-only edits on the j pixels (same PNG bytes)
  i2: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 140, reverseCols: true, pivot: [8, 13] },
  i3: { rows: [{ anim: 'walk', frames: seq(4) }, { anim: 'idle', frames: seq(5) }], anims: A(5, 4), hue: 140, reverseCols: true, pivot: [8, 12] },
};
const out = process.argv[2];
if (!out) { console.error('usage: node gen-fixtures.mjs <outDir>'); process.exit(2); }
for (const [k, v] of Object.entries(variants)) {
  const { bytes, json } = build(v);
  mkdirSync(join(out, k), { recursive: true });
  writeFileSync(join(out, k, `${ASSET}.png`), bytes);
  writeFileSync(join(out, k, `${ASSET}.pxa.json`), json);
  console.log(k, bytes.length, 'bytes');
}
