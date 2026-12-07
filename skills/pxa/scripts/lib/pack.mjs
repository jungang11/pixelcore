// Sheet packing and the output manifest (05 §5). Rows = model.rows (animation × view × facing), columns = frames,
// `padding` px between cells and around the sheet. The manifest is engine-neutral (core/adapter split, 04 §10.1):
// image coordinates (top-left origin), edge pivots, no Unity fields.
import { PXA_VERSION, SCHEMA_VERSION, canonicalJSON, jsonHash, sha256, spriteId, hex6, pixelHash, PxaError, EXIT } from './util.mjs';

/** cell rectangles: rect(ri, fi) = [x, y, w, h] in the sheet */
export function layout(model) {
  const [w, h] = model.cell, p = model.padding;
  const cols = Math.max(...model.rows.map((r) => r.anim.frames));
  const width = cols * (w + p) + p, height = model.rows.length * (h + p) + p;
  const rect = (ri, fi) => [p + fi * (w + p), p + ri * (h + p), w, h];
  return { width, height, cols, rect };
}

/** blit the rendered cells into one RGBA sheet */
export function packSheet(model, rows) {
  const L = layout(model), [w, h] = model.cell;
  const data = new Uint8Array(L.width * L.height * 4);
  rows.forEach((r, ri) => r.frames.forEach((f, fi) => {
    const [ox, oy] = L.rect(ri, fi);
    for (let y = 0; y < h; y++) data.set(f.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * L.width + ox) * 4);
  }));
  return { width: L.width, height: L.height, data, layout: L };
}

/**
 * Build the manifest object (without `integrity`) and its canonical text (with it).
 * @param {any} model @param {{ width: number, height: number, data: Uint8Array, layout: any }} sheet
 * @param {{ pngSha: string, palette: number[], engine: { version: string, hash: string }, renderer?: 'cpu' | 'gpu', gpu?: string, alpha?: 'binary' | 'soft', extra?: Record<string, any> }} o
 *   alpha: texture.alpha (default binary); extra: more top-level fields (a prop's light / shadow)
 */
export function makeManifest(model, sheet, o) {
  const sprites = [], animations = [];
  model.rows.forEach((row, ri) => {
    // a sprite row (a prop's contact shadow): one sprite named by the prefix, no clip
    if (row.sprite) { sprites.push({ name: row.prefix, id: spriteId(model.id, row.prefix), rect: sheet.layout.rect(ri, 0), pivot: [...model.pivot] }); return; }
    const a = row.anim, frames = [];
    for (let fi = 0; fi < a.frames; fi++) {
      const name = `${row.prefix}__${fi}`;
      sprites.push({ name, id: spriteId(model.id, name), rect: sheet.layout.rect(ri, fi), pivot: [...model.pivot] });
      frames.push({ sprite: name, dur: a.durs[fi] });
    }
    const clip = { name: a.name, clip: row.clip, fps: a.fps, loop: a.loop, frames };
    if (model.viewsDeclared) clip.view = row.view;
    if (model.facing.flip === 'drawn' && row.clip.endsWith(`__${row.facing}`)) clip.facing = row.facing;
    animations.push(clip);
  });
  const m = {
    format: 'pxa-sheet',
    schema: SCHEMA_VERSION,
    generator: { name: 'pxa', version: PXA_VERSION, engine: `pixelcore ${o.engine.version}`, engineHash: o.engine.hash, renderer: o.renderer ?? 'cpu', ...(o.gpu ? { gpu: o.gpu } : {}) },
    asset: { id: model.id, type: model.type, sourceHash: model.sourceHash },
    texture: {
      file: `${model.id}.png`, width: sheet.width, height: sheet.height, ppu: model.ppu, filter: 'point', alpha: o.alpha ?? 'binary',
      sha256: o.pngSha, pixels: pixelHash(sheet.width, sheet.height, sheet.data),
    },
    lighting: 'baked',
    cell: { w: model.cell[0], h: model.cell[1], padding: model.padding },
    facing: { draw: model.facing.draw, flip: model.facing.flip },
    sprites,
    animations,
    palette: o.palette.map(hex6),
    ...(o.extra ?? {}),
  };
  checkManifestNumbers(m);
  m.integrity = jsonHash(m);
  return { manifest: m, text: canonicalJSON(m) };
}

/**
 * Manifest numbers must be finite and |x| < 1e15 (05 §12 E-32): importers in other languages then reproduce the
 * ECMAScript number text of the hash input without big-number formatting edge cases.
 */
export function checkManifestNumbers(v, at = 'manifest') {
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || Math.abs(v) >= 1e15) throw new PxaError(`${at}: number ${v} is outside the manifest range (finite, |x| < 1e15)`, EXIT.USAGE);
  } else if (Array.isArray(v)) v.forEach((x, i) => checkManifestNumbers(x, `${at}[${i}]`));
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) checkManifestNumbers(v[k], `${at}.${k}`);
}

/** recompute a manifest's integrity: true when the file is exactly what pxa wrote (after LF / formatting normalisation) */
export function verifyIntegrity(m) {
  if (!m || typeof m !== 'object' || m.format !== 'pxa-sheet' || typeof m.integrity !== 'string') return false;
  const { integrity, ...rest } = m;
  return jsonHash(rest) === integrity;
}

export const sha256Hex = (buf) => sha256(buf);
