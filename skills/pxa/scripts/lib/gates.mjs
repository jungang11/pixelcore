// Gates T0/T1 (06 §5): objective checks that decide whether a build may be written. Each gate reports the first
// failure and one line of advice. Warnings (lone-px, frame-unique) never fail a build.
import { pixelHash, sha256 } from './util.mjs';
import { flashColor } from './render.mjs';

const same = (a, b) => a.length === b.length && Buffer.compare(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.from(b.buffer, b.byteOffset, b.byteLength)) === 0;
const rowHash = (r, w, h) => sha256(Buffer.concat(r.frames.map((f) => Buffer.from(pixelHash(w, h, f.data))))).slice(0, 16);

/**
 * Run the frame gates.
 * @param {any} model @param {any[]} rows pass 1 (spec order) @param {any[] | null} rows2 pass 2 (shuffled order, fresh rigs)
 * @param {Set<number>} palette style palette (ramps ∪ outline)
 * @param {{ sheet: { width: number, height: number, data: Uint8Array } }} o
 */
/**
 * The first clip or sprite name that repeats case-insensitively (Windows / macOS file systems, Unity sub-asset names),
 * or null. rows: [{ clip, prefix, anim: { frames } }]
 */
export function nameClash(rows) {
  const names = new Set(), clips = new Set();
  for (const r of rows) {
    const c = r.clip.toLowerCase();
    if (clips.has(c)) return `clip ${r.clip}`;
    clips.add(c);
    for (let fi = 0; fi < r.anim.frames; fi++) {
      const s = `${r.prefix}__${fi}`.toLowerCase();
      if (names.has(s)) return `sprite ${r.prefix}__${fi}`;
      names.add(s);
    }
  }
  return null;
}

export function runGates(model, rows, rows2, palette, o) {
  const [w, h] = model.cell, gates = [];
  const g = (id, tier, ok, extra = {}) => gates.push({ id, tier, ok, ...extra });
  const where = (ri, fi) => `${model.rows[ri].clip}#${fi}`;
  const each = (fn) => { for (let ri = 0; ri < rows.length; ri++) for (let fi = 0; fi < rows[ri].frames.length; fi++) { const r = fn(rows[ri].frames[fi], ri, fi); if (r) return r; } return null; };
  const count = (fn) => { let n = 0; rows.forEach((r) => r.frames.forEach((f) => { if (fn(f)) n++; })); return n; };

  // T0 deterministic: a second render in a shuffled row order with fresh rigs gives the same RGBA (also order isolation)
  if (rows2) {
    const diff = rows.map((r, ri) => (rowHash(r, w, h) === rowHash(rows2[ri], w, h) ? null : model.rows[ri].clip)).filter(Boolean);
    g('deterministic', 'T0', diff.length === 0, diff.length ? { first: diff[0], rows: diff, fix: 'something in the pose carries state between frames or rows (custom module?); report it' } : {});
  }

  const odd = count((f) => f.alphaOdd > 0);
  g('alpha-binary', 'T0', odd === 0, odd ? { first: each((f, ri, fi) => (f.alphaOdd ? where(ri, fi) : null)), frames: odd, fix: 'a semi-transparent draw call; CPU figures should be opaque' } : {});

  const empty = each((f, ri, fi) => (f.opaque === 0 ? where(ri, fi) : null));
  g('non-empty', 'T0', !empty, empty ? { first: empty, fix: 'nothing was drawn: check pivot and cell (the figure may be outside the cell)' } : {});

  const fit = each((f, ri, fi) => (f.overflow || f.border ? `${where(ri, fi)} (outside ${f.overflow} px, on the 1 px border ${f.border} px)` : null));
  const dropped = rows.reduce((s, r) => s + r.dropped, 0);
  g('fits-cell', 'T0', !fit && dropped === 0, fit || dropped
    ? { first: fit ?? `figure display list dropped ${dropped} rect(s)`, fix: 'enlarge cell (include weapon reach) or move pivot; keep 1 px of empty border' } : {});

  // T0 palette: unique colours within budget and inside the style palette (∪ the hit-flash colours the spec asks for)
  const allowed = new Set(palette);
  const outline = parseInt(model.style.outline.slice(1), 16);
  const flashes = new Set(model.anims.flatMap((a) => (a.kind === 'keys' ? a.motion.keys.map((k) => k.flash ?? 0) : [])).filter((x) => x > 0));
  // colours written explicitly in body.options ("#rrggbb": a brow, a plan's eye glint) are part of the design
  const scan = (v) => { if (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) allowed.add(parseInt(v.slice(1), 16)); else if (v && typeof v === 'object') Object.values(v).forEach(scan); };
  scan(model.body.options);
  const base = new Set(allowed);
  for (const amt of flashes) for (const c of [...allowed]) allowed.add(flashColor(c, amt, outline));
  const used = new Set(), foreign = new Set();
  const d = o.sheet.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { const c = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; used.add(c); if (!allowed.has(c)) foreign.add(c); }
  const budget = model.style.paletteBudget;
  // hd (D-29): the budget counts the art's colours; the hit-flash tints of them (a game may tint in a shader instead)
  // are counted apart, so a hurt flash does not double the count
  const flashApart = model.style.tier === 'hd', flashOnly = flashApart ? [...used].filter((c) => allowed.has(c) && !base.has(c)).length : 0;
  const counted = used.size - flashOnly;
  g('palette', 'T0', counted <= budget && foreign.size === 0, {
    colors: counted, budget, ...(flashApart ? { flash: flashOnly } : {}),
    ...(counted > budget ? { first: `${counted} colours > budget ${budget}`, fix: 'fewer ramps or steps, or raise style.paletteBudget' } : {}),
    ...(foreign.size ? { first: `${foreign.size} colour(s) outside the style palette`, fix: 'a colour came from outside the style ramps (custom module?)' } : {}),
  });

  // T0 texture-size
  const big = Math.max(o.sheet.width, o.sheet.height);
  g('texture-size', 'T0', big <= model.maxTextureSize, big > model.maxTextureSize ? { first: `${o.sheet.width}x${o.sheet.height} > ${model.maxTextureSize}`, fix: 'fewer frames per row, smaller cell, or split the asset' } : {});

  // T0 names-unique: sprite and clip names, compared case-insensitively (Windows / macOS file systems)
  // (spec validation already makes ids lower case and unique; this gate guards the naming code itself and custom rows)
  const clash = nameClash(model.rows);
  g('names-unique', 'T0', !clash, clash ? { first: clash, fix: 'rename the animation' } : {});

  // T0 lone-px (warning only, 06 §5): opaque pixels with no 8-neighbour of the same colour (S3: a 4-neighbour count
  // reported every step of a diagonal 1 px line as noise)
  const ratio = lonePx(o.sheet);
  g('lone-px', 'T0', true, { level: ratio < 0.01 ? 'info' : 'warn', ratio: Math.round(ratio * 10000) / 10000,
    ...(ratio >= 0.01 ? { first: `${(ratio * 100).toFixed(1)} % of opaque px have no equal 8-neighbour (> 1 %, warning only)` } : {}) });

  // T1 seam: loop rows, frame(T) == frame(0)
  const seamBad = rows.map((r, ri) => (r.seam && !same(r.seam.data, r.frames[0].data) ? model.rows[ri].clip : null)).filter(Boolean);
  g('seam', 'T1', seamBad.length === 0, seamBad.length ? { first: seamBad[0], rows: seamBad, fix: 'the motion is not periodic over the frames (use whole strides; breath and blink lists repeat)' } : {});

  // T1 pivot-stable: grounded rows keep the lowest opaque row on pivot.y − 1 (edge pivot)
  const want = model.pivot[1] - 1;
  const ground = each((f, ri, fi) => (model.rows[ri].anim.grounded && f.lowest !== want ? `${where(ri, fi)} lowest row ${f.lowest}, want ${want}` : null));
  g('pivot-stable', 'T1', !ground, ground ? { first: ground, fix: 'a grounded pose lifts or sinks the feet (keys: drop "grounded", or check crouch)' } : {});

  // T1 frame-unique (warning): consecutive identical frames should be one frame with a longer dur
  const dups = [];
  rows.forEach((r, ri) => { for (let fi = 1; fi < r.frames.length; fi++) if (same(r.frames[fi].data, r.frames[fi - 1].data)) dups.push(where(ri, fi)); });
  g('frame-unique', 'T1', true, { level: dups.length ? 'warn' : 'info', ...(dups.length ? { first: dups[0], frames: dups.length, fix: 'merge equal neighbours into one key with dur' } : {}) });

  return { gates, palette: [...used].sort((a, b) => a - b) };
}

/**
 * Share of opaque pixels none of whose 8 neighbours has the same colour (lone-px gate).
 * @param {{ width: number, height: number, data: Uint8Array | Uint8ClampedArray }} img
 */
export function lonePx(img) {
  const W = img.width, H = img.height, d = img.data;
  const px = (x, y) => (x < 0 || y < 0 || x >= W || y >= H || !d[(y * W + x) * 4 + 3] ? -1 : (d[(y * W + x) * 4] << 16) | (d[(y * W + x) * 4 + 1] << 8) | d[(y * W + x) * 4 + 2]);
  let lone = 0, opaque = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = px(x, y); if (c < 0) continue;
    opaque++;
    let same = false;
    for (let dy = -1; dy <= 1 && !same; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && px(x + dx, y + dy) === c) { same = true; break; }
    if (!same) lone++;
  }
  return opaque ? lone / opaque : 0;
}

/** T0 manifest-clean: no absolute paths, drive letters, home paths or e-mail addresses in the manifest text */
export function manifestClean(text) {
  const bad = /[A-Za-z]:[\\/]|\\\\|(^|["\s])\/(Users|home|root|tmp|var|private)\/|~[\\/]|[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}/m.exec(text);
  return { id: 'manifest-clean', tier: 'T0', ok: !bad, ...(bad ? { first: bad[0], fix: 'a path or address leaked into the manifest' } : {}) };
}
