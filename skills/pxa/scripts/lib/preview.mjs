// Preview images (not outputs): a contact sheet with the 1× sheet and a 4× nearest-neighbour copy on a checker, and
// an optional animated GIF (only when ffmpeg is on PATH; ffmpeg is never bundled, 08 §5).
import fs from 'node:fs';
import os from 'node:os';
import { writeAtomic } from './io.mjs';
import { loadEngine } from './engine.mjs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const C0 = [0x7c, 0x7c, 0x86], C1 = [0x96, 0x96, 0xa0];

/** draw img at (ox, oy) × scale onto an opaque checker canvas */
function blitScaled(out, W, img, ox, oy, scale) {
  for (let y = 0; y < img.height * scale; y++) for (let x = 0; x < img.width * scale; x++) {
    const s = (((y / scale) | 0) * img.width + ((x / scale) | 0)) * 4, d = ((oy + y) * W + ox + x) * 4, a = img.data[s + 3] / 255;
    for (let c = 0; c < 3; c++) out[d + c] = Math.round(img.data[s + c] * a + out[d + c] * (1 - a));
  }
}
function checker(W, H, cell = 8) {
  const out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = (y * W + x) * 4, bg = ((((x / cell) | 0) + ((y / cell) | 0)) & 1) ? C1 : C0;
    out[d] = bg[0]; out[d + 1] = bg[1]; out[d + 2] = bg[2]; out[d + 3] = 255;
  }
  return out;
}

/** 1× sheet on top, `scale`× below, 8 px gutter */
export function contactSheet(sheet, scale = 4) {
  const G = 8, W = Math.max(sheet.width, sheet.width * scale) + 2 * G, H = sheet.height + sheet.height * scale + 3 * G;
  const data = checker(W, H);
  blitScaled(data, W, sheet, G, G, 1);
  blitScaled(data, W, sheet, G, 2 * G + sheet.height, scale);
  return { width: W, height: H, data };
}

// 빌드된 시트에서 처음 여섯 클립을 한 칸씩 뽑는다. 증분 빌드는 기존 판을 그대로 쓴다.
export async function quickView(ws, result) {
  const name = 'build/' + result.id + '.sample.png', file = path.join(ws.dir, name);
  if (result.status === 'up to date' && fs.existsSync(file)) return name;
  const base = path.join(ws.outRoot, result.id, result.id);
  const m = JSON.parse(fs.readFileSync(base + '.pxa.json', 'utf8'));
  if (m.format !== 'pxa-sheet') return;
  const { png } = await loadEngine(ws.dir);
  const src = png.decodePNG(fs.readFileSync(base + '.png'));
  const { w, h } = m.cell, cols = Math.min(m.animations.length, 6, Math.max(1, Math.floor(480 / w)));
  const width = cols * (w + 2), data = new Uint8Array(width * h * 4);
  for (const [i, clip] of m.animations.slice(0, cols).entries()) {
    const frame = clip.frames[clip.name === 'idle' ? 0 : Math.floor(clip.frames.length / 2)];
    const [x, y] = m.sprites.find(s => s.name === frame.sprite).rect;
    for (let j = 0; j < h; j++) {
      const start = ((y + j) * src.width + x) * 4;
      data.set(src.data.subarray(start, start + w * 4), (j * width + i * (w + 2) + 1) * 4);
    }
  }
  writeAtomic(file, png.encodePNG(contactSheet({ width, height: h, data }), { alpha: false }));
  return name;
}

let ffmpegOk = null;
export function hasFfmpeg() {
  if (ffmpegOk === null) { try { ffmpegOk = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0; } catch { ffmpegOk = false; } }
  return ffmpegOk;
}

/**
 * Animated GIF: every row plays its own clip (fps, dur) side by side in one strip per row, scale 3, 24 fps timeline.
 * Returns false when ffmpeg is missing or fails.
 */
export function writeGif(file, model, rows, encodePNG, scale = 3) {
  if (!hasFfmpeg()) return false;
  const [w, h] = model.cell, G = 2, FPS = 24;
  const lens = model.rows.map((r) => r.anim.durs.reduce((s, d) => s + d, 0) / r.anim.fps);
  const T = Math.min(8, Math.max(...lens)), n = Math.max(1, Math.round(T * FPS));
  const cols = Math.min(model.rows.length, 6), lines = Math.ceil(model.rows.length / cols);
  const W = cols * (w * scale + G) + G, H = lines * (h * scale + G) + G;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxa-gif-'));
  try {
    for (let k = 0; k < n; k++) {
      const data = checker(W, H, 6), t = k / FPS;
      model.rows.forEach((r, ri) => {
        const a = r.anim, len = lens[ri];
        let u = a.loop ? (t % len) * a.fps : Math.min(t, len - 1e-9) * a.fps, fi = 0;
        while (fi < a.frames - 1 && u >= a.durs[fi]) { u -= a.durs[fi]; fi++; }
        const f = rows[ri].frames[fi];
        blitScaled(data, W, { width: w, height: h, data: f.data }, G + (ri % cols) * (w * scale + G), G + Math.floor(ri / cols) * (h * scale + G), scale);
      });
      fs.writeFileSync(path.join(tmp, `f_${String(k).padStart(4, '0')}.png`), encodePNG({ width: W, height: H, data }, { alpha: false }));
    }
    const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(tmp, 'f_%04d.png'),
      '-vf', 'split[a][b];[a]palettegen=reserve_transparent=0[p];[b][p]paletteuse=dither=none', '-loop', '0', file]);
    return r.status === 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}
