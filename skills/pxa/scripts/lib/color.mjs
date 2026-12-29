// Colour helpers: OKLab / OKLCH conversion, hue-shifted ramp generation (style ramps `{ base, steps, hueShift }`) and
// the coloured outline pass (style `outlineMode`). Pure functions; integers 0xRRGGBB in and out.

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

/** sRGB의 CIE L* (0–100). OKLab의 L과 구분한다. */
export function lightness(rgb) {
  const y = 0.2126 * lin(rgb >> 16 & 255) + 0.7152 * lin(rgb >> 8 & 255) + 0.0722 * lin(rgb & 255);
  return y > (6 / 29) ** 3 ? 116 * Math.cbrt(y) - 16 : (29 / 3) ** 3 * y;
}

/** 0xRRGGBB → [L, a, b] (OKLab) */
export function toOklab(rgb) {
  const r = lin((rgb >> 16) & 255), g = lin((rgb >> 8) & 255), b = lin(rgb & 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

/** OKLab → linear sRGB [r, g, b] (may leave 0..1) */
function labToLinear(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const inGamut = (c) => c.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

/** OKLCH (hue in degrees) → 0xRRGGBB; chroma is reduced until the colour fits sRGB */
export function fromOklch(L, C, h) {
  const rad = (h * Math.PI) / 180;
  let c = labToLinear(L, C * Math.cos(rad), C * Math.sin(rad));
  if (!inGamut(c)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; if (inGamut(labToLinear(L, mid * Math.cos(rad), mid * Math.sin(rad)))) lo = mid; else hi = mid; }
    c = labToLinear(L, lo * Math.cos(rad), lo * Math.sin(rad));
  }
  const q = (v) => Math.max(0, Math.min(255, Math.round(gam(Math.max(0, Math.min(1, v))) * 255)));
  return (q(c[0]) << 16) | (q(c[1]) << 8) | q(c[2]);
}

/** 0xRRGGBB → [L, C, h°] */
export function toOklch(rgb) {
  const [L, a, b] = toOklab(rgb);
  const h = (Math.atan2(b, a) * 180) / Math.PI;
  return [L, Math.hypot(a, b), h < 0 ? h + 360 : h];
}

/** the index of the figure kit's mid (base) step for a ramp of n colours (figure.js: n <= 4 ? 1 : 2) */
export const midStep = (n) => (n <= 4 ? 1 : 2);

const COOL = 285, WARM = 75;   // OKLCH hues the shadows (blue-violet) and the lights (warm yellow-orange) turn toward
/** rotate hue h toward `to` by at most `deg` along the shorter arc, never past it */
function toward(h, to, deg) {
  let d = arc(h, to);
  if (Math.abs(d) > deg) d = Math.sign(d) * deg;
  return (h + d + 360) % 360;
}
/** signed shorter-arc hue difference from h to `to` (−180..180) */
const arc = (h, to) => ((to - h + 540) % 360) - 180;

/**
 * A hue-shifted ramp, dark → light, from one base colour. The base sits on the figure kit's mid step (index 1 for
 * up to 4 steps, else 2). Darker steps turn toward blue-violet and keep their chroma, lighter steps turn toward warm
 * yellow and lose chroma; lightness spreads from about 0.38 × L (5+ steps: the darkest step is a deep shadow dark
 * enough for an outline) or 0.62 × L (up to 4 steps: a plain shadow) to near white. Where both targets lie the same
 * way round the hue circle (blues, blue-greys: the shorter arc to warm passes through violet) the lights turn the
 * other way, so a ramp always shifts hue from dark to light. Lightness never decreases along the ramp, also for
 * bases at the ends (black, white, a base lighter than the usual top).
 * @param {number} base 0xRRGGBB @param {number} steps 2..16 @param {{ hueShift?: number }} [o] degrees at the ends (default 20)
 * @returns {number[]}
 */
export function hueRamp(base, steps, o = {}) {
  const n = Math.max(2, steps | 0), m = midStep(n), up = n - 1 - m, shift = o.hueShift ?? 20;
  const [Lb, Cb, hb] = toOklch(base);
  const neutral = Cb < 0.02;
  // with a mid step at index 2 the darkest step is a deep shadow that also serves as the outline (L about 0.16–0.3);
  // with index 1 (up to 4 steps) it is the only shadow step and stays lighter
  const L0 = m >= 2 ? Math.min(Lb * 0.85, Math.max(0.16, Math.min(0.3, Lb * 0.38))) : Math.min(Lb, Math.max(0.14, Lb * 0.62));
  const cap = Lb < 0.96 ? 0.96 : Lb + (1 - Lb) * 0.9;     // a base lighter than the usual top still gets lighter steps
  const Ltop = Lb + (cap - Lb) * (up >= 3 ? 0.8 : up === 2 ? 0.72 : 0.6);
  // the direction the lights turn: toward warm, unless that is the shadows' way round too
  const dS = Math.sign(arc(hb, COOL)), dW = Math.sign(arc(hb, WARM)), away = dS !== 0 && dW === dS;
  const lightHue = (deg) => (away ? (hb - dS * deg + 360) % 360 : toward(hb, WARM, deg));
  const out = [];
  for (let i = 0; i < m; i++) {
    const t = (m - i) / m;                           // 1 at the darkest step
    const L = L0 + (Lb - L0) * (1 - t) ** 0.9;
    const C = Math.max(Cb * (1 - 0.3 * t), (neutral ? 0.03 : 0.02) * t);
    out.push(fromOklch(L, C, neutral ? COOL : toward(hb, COOL, shift * t)));
  }
  out.push(base & 0xffffff);
  for (let k = 1; k <= up; k++) {
    const t = k / up;                                // 1 at the lightest step
    const L = Lb + (Ltop - Lb) * t ** 1.1, C = Cb * (1 - 0.55 * t);
    out.push(fromOklch(L, neutral ? Math.max(C, 0.02 * t) : C, neutral ? WARM : lightHue(shift * 0.75 * t)));
  }
  // after 8-bit rounding two steps can meet or swap (a dark step of a dark base, a light step of a light base): walk out
  // from the base and push each step away from its inner neighbour until it is a distinct, strictly darker / lighter
  // colour. A base too close to black or white has no room left: rampProblem() names it, the style warns.
  for (let i = m - 1; i >= 0; i--) out[i] = apart(out[i], out[i + 1], -1);
  for (let i = m + 1; i < n; i++) out[i] = apart(out[i], out[i - 1], 1);
  return out;
}

/** c moved in lightness (dir −1 darker, +1 lighter) until it differs from ref and lies on dir's side of it */
function apart(c, ref, dir) {
  const Lr = toOklch(ref)[0], ok = (x) => x !== ref && (toOklch(x)[0] - Lr) * dir > 1e-4;
  if (ok(c)) return c;
  let [L, C, h] = toOklch(c);
  for (let k = 0; k < 400; k++) {
    L += dir * 0.0025;
    if (L <= 0) return 0x000000;
    if (L >= 1) return 0xffffff;
    const x = fromOklch(L, C, h);
    if (ok(x)) return x;
  }
  return c;
}

/**
 * Why a generated ramp is not a clean ladder: repeated colours or a lightness that does not rise step by step (a base
 * at or near black or white leaves no room for darker / lighter steps). null when it is clean.
 * @param {number[]} ramp
 */
export function rampProblem(ramp) {
  const L = ramp.map((c) => toOklch(c & 0xffffff)[0]);
  if (new Set(ramp.map((c) => c & 0xffffff)).size < ramp.length) return 'repeats a colour';
  for (let i = 1; i < L.length; i++) if (!(L[i] > L[i - 1])) return `step ${i} is not lighter than step ${i - 1}`;
  return null;
}

// ---------------------------------------------------------------------------------------------------------------
// coloured outline (style.outlineMode, 05 §3): a post-process on a rendered cell. Every SILHOUETTE pixel (opaque, an
// empty 4-neighbour) drawn in the outline colour or in a ramp's darkest step (the figure kit's own sel-out) takes the
// darkest step of the material next to it; "selective" gives the lit side one step lighter. Only ramp colours are
// written, so the palette gate holds. Inner pixels in the outline colour (the eyes) stay as they are.
// ---------------------------------------------------------------------------------------------------------------
const NX = [-1, 1, 0, 0, -1, 1, -1, 1], NY = [0, 0, -1, 1, -1, -1, 1, 1];

/**
 * Index for recolourOutline: colour → ramp (first ramp in sorted name order wins), the set of darkest steps.
 * @param {Record<string, number[]>} ramps engine ramps by name (style order) @param {number} outline
 */
export function outlineIndex(ramps, outline) {
  const rampOf = new Map(), darkest = new Set();
  // sorted by ramp name: a colour two ramps share maps to the same ramp whatever order the style lists them in
  for (const r of Object.keys(ramps).sort().map((k) => ramps[k])) {
    darkest.add(r[0] & 0xffffff);
    for (const c of r) if (!rampOf.has(c & 0xffffff)) rampOf.set(c & 0xffffff, r);
  }
  return { rampOf, darkest, outline };
}

/**
 * Recolour the silhouette of an RGBA buffer in place.
 * @param {Uint8Array | Uint8ClampedArray} data RGBA @param {number} w @param {number} h
 * @param {'colour' | 'selective' | 'material'} mode @param {[number, number]} light screen direction toward the light
 * @param {ReturnType<typeof outlineIndex>} ix
 */
export function recolourOutline(data, w, h, mode, light, ix) {
  const col = new Int32Array(w * h).fill(-1);
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3]) col[i] = (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2];
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : col[y * w + x]);
  const ll = Math.hypot(light[0], light[1]) || 1, lx = light[0] / ll, ly = light[1] / ll;
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = col[y * w + x];
    if (c < 0 || (c !== ix.outline && !ix.darkest.has(c))) continue;
    if (at(x - 1, y) >= 0 && at(x + 1, y) >= 0 && at(x, y - 1) >= 0 && at(x, y + 1) >= 0) continue;   // not on the silhouette
    let fx = 0, fy = 0;
    for (let d = 0; d < 8; d++) if (at(x + NX[d], y + NY[d]) < 0) { fx += NX[d]; fy += NY[d]; }
    // the material: the pixel opposite an empty side first, then any 4-neighbour, then the diagonals
    let ramp = null;
    for (let d = 0; d < 4 && !ramp; d++) if (at(x + NX[d], y + NY[d]) < 0) ramp = matOf(at(x - NX[d], y - NY[d]));
    for (let d = 0; d < 8 && !ramp; d++) ramp = matOf(at(x + NX[d], y + NY[d]));
    if (!ramp) continue;
    const fl = Math.hypot(fx, fy), lit = mode !== 'colour' && fl > 0 && (fx * lx + fy * ly) / fl > 0.45;
    let nc;
    if (mode === 'material') {
      // no rim (17 §5.8): the edge is the tone just inside it, one step darker away from the light; the same tone on
      // the lit side. The tone inside is read along the inward direction (up to 3 px), past other edge px
      const ux = fl > 0 ? -fx / fl : 0, uy = fl > 0 ? -fy / fl : 0;
      let inner = -1, r = ramp;
      for (let k = 1; k <= 3 && inner < 0; k++) {
        const ci = at(Math.round(x + ux * k), Math.round(y + uy * k)), ri = matOf(ci);
        if (ri && !ix.darkest.has(ci)) { inner = ri.findIndex((q) => (q & 0xffffff) === ci); r = ri; }
      }
      if (inner < 0) inner = Math.max(1, midStep(ramp.length) - 1);
      nc = r[Math.max(0, inner - (lit ? 0 : 1))] & 0xffffff;
    } else {
      // the lit side one step up, but never onto the mid step the fill uses (index 1 of a ramp of up to 4 colours):
      // there a small ramp keeps its darkest step all round, or the outline would vanish on the lit side
      nc = (lit ? ramp[Math.max(0, midStep(ramp.length) - 1)] : ramp[0]) & 0xffffff;
    }
    if (nc === c) continue;
    const i = (y * w + x) * 4;
    data[i] = (nc >> 16) & 255; data[i + 1] = (nc >> 8) & 255; data[i + 2] = nc & 255;
    changed++;
  }
  if (mode === 'material') return changed;
  // clean-up: a silhouette px in an outline tone with no equal 8-neighbour (a 1 px step where the lit side meets the
  // shadow side, or two materials meet) takes the outline tone most of its silhouette neighbours have. Only outline
  // tones are written, so the palette holds; the inside of the figure is never touched.
  const tones = new Set([ix.outline]);
  for (const r of ix.rampOf.values()) { tones.add(r[0] & 0xffffff); tones.add(r[Math.max(0, midStep(r.length) - 1)] & 0xffffff); }
  for (let i = 0; i < w * h; i++) col[i] = data[i * 4 + 3] ? (data[i * 4] << 16) | (data[i * 4 + 1] << 8) | data[i * 4 + 2] : -1;
  const edge = (x, y) => at(x, y) >= 0 && (at(x - 1, y) < 0 || at(x + 1, y) < 0 || at(x, y - 1) < 0 || at(x, y + 1) < 0);
  const fix = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = col[y * w + x];
    if (c < 0 || !tones.has(c) || !edge(x, y)) continue;
    let same = false;
    const votes = new Map();
    for (let d = 0; d < 8; d++) {
      const xx = x + NX[d], yy = y + NY[d], n = at(xx, yy);
      if (n === c) { same = true; break; }
      if (n >= 0 && tones.has(n) && edge(xx, yy)) votes.set(n, (votes.get(n) ?? 0) + 1);
    }
    if (same || !votes.size) continue;
    let best = -1, bv = 0;
    for (const [n, v] of votes) if (v > bv || (v === bv && n < best)) { best = n; bv = v; }
    fix.push([y * w + x, best]);
  }
  for (const [p, nc] of fix) { const i = p * 4; data[i] = (nc >> 16) & 255; data[i + 1] = (nc >> 8) & 255; data[i + 2] = nc & 255; changed++; }
  return changed;

  function matOf(c) {
    if (c < 0 || c === ix.outline) return null;
    return ix.rampOf.get(c) ?? null;
  }
}
