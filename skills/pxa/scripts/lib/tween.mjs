// In-betweens for motion "keys" (biped): a key with `tween: n` gets n frames between itself and the next key, eased by
// its `ease`. The rig draws every frame, so smoother motion costs one number in the spec, not more drawing.
// Easing is where weight comes from: 'in' speeds up into the next key (a strike), 'out' settles into it (a recovery).
export const EASES = { linear: (t) => t, in: (t) => t * t, out: (t) => 1 - (1 - t) ** 2, inout: (t) => t * t * (3 - 2 * t) };
const NUM = { bow: 0, lean: 0, nod: 0, look: 0, flash: 0, spin: 0 }, WHOLE = { crouch: 0, dx: 0 }, LISTS = ['hands', 'handsZ', 'feet', 'feetUp'];

/** @param {any[]} keys @param {boolean} loop the last key's tween leads back to the first @returns {any[]} */
export function expandKeys(keys, loop) {
  if (!keys.some((k) => k.tween)) return keys;
  const out = [];
  keys.forEach((k, i) => {
    const { tween = 0, ease = 'inout', ...own } = k;
    out.push(own);
    const next = keys[i + 1] ?? (loop ? keys[0] : null);
    if (!next) return;
    for (let j = 1; j <= tween; j++) {
      const e = EASES[ease](j / (tween + 1)), f = {}, mix = (a, b) => Math.round((a + (b - a) * e) * 1e4) / 1e4;
      for (const n in NUM) if (k[n] !== undefined || next[n] !== undefined) f[n] = mix(k[n] ?? 0, next[n] ?? 0);
      for (const n in WHOLE) if (k[n] !== undefined || next[n] !== undefined) f[n] = Math.round(mix(k[n] ?? 0, next[n] ?? 0));
      // a hanging hand (null) has no place to start from: it takes the nearer key's
      for (const n of LISTS) if (k[n] || next[n]) { const near = e < 0.5 ? k[n] : next[n]; f[n] = (k[n] ?? next[n]).map((_, q) => { const a = k[n]?.[q], b = next[n]?.[q]; return typeof a === 'number' && typeof b === 'number' ? mix(a, b) : near?.[q] ?? null; }); }
      if (k.blink && next.blink) f.blink = k.blink;
      if (k.parts) f.parts = k.parts;
      if (k.show) f.show = k.show;
      out.push(f);
    }
  });
  return out;
}
