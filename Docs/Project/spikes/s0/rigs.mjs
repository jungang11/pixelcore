// S0 spike (2026-12-07): rig factories shared by the Node CPU spike (s0.mjs) and the GPU comparison page (gpu-page.js).
// No imports: every engine symbol comes in through `E` (the pixelcore barrel), so the browser page can copy this file
// next to its main.js and build the very same rigs.

export const KEY = [-0.55, -0.83];
export const OUTLINE = 0x0b0a0e;

/** @param {any} E */
export function ramps(E) {
  const r = (keys, n = 6) => E.rampFrom(keys, n);
  return {
    skin: r([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0]),
    // cute casual (base)
    topRed: r([0x2a0c14, 0x6a1c2c, 0xb03a48, 0xe0707a, 0xf8b8b0]),
    legsNavy: r([0x0c1020, 0x1c2848, 0x34487a, 0x5a74a8, 0x9ab0d4]),
    hairBrown: r([0x1a0c08, 0x4a2414, 0x86482a, 0xc07a48], 4),
    // palette variant
    topGreen: r([0x0c1e10, 0x1e4a24, 0x3a7a3a, 0x6cae5c, 0xb4e09a]),
    legsBrown: r([0x1a120a, 0x3e2c1a, 0x6a4c2c, 0x9a7448, 0xcca878]),
    // fantasy
    steel: r([0x14161a, 0x3a3e46, 0x646a74, 0x9aa0a8, 0xd0d4d8]),
    tabard: r([0x10142a, 0x22306a, 0x3a52a0, 0x6a86cc, 0xaec4ec]),
    leather: r([0x16100a, 0x3a2614, 0x664428, 0x946a40, 0xc49c6c]),
    hairBlack: r([0x0e0a0a, 0x2a1c18, 0x4c3428, 0x74523a], 4),
    wolf: r([0x16161c, 0x34343e, 0x5a5a66, 0x8a8a96, 0xc4c4cc]),
    wolfBelly: r([0x2a2620, 0x5a5448, 0x8a8270, 0xbab09a, 0xe4dcc8]),
    hide: r([0x101a0c, 0x22381a, 0x3c5a2a, 0x648a44, 0x9ec070]),
    pad: r([0x1a1008, 0x3a2410, 0x5c3c1c, 0x86603a], 4),
    gold: r([0x2a1a04, 0x6a4810, 0xa87a20, 0xe0b440, 0xfce890]),
  };
}

/** a short blade along the near forearm, past the hand (characters.md §0.1 pattern); drawn only while st.on */
function sword(len, st) {
  return (fig, J, layer) => {
    if (layer !== 'front' || !st.on) return;
    const du = J.handU[0] - J.elU[0], dv = J.handV[0] - J.elV[0], k = len / (Math.hypot(du, dv) || 1);
    fig.capsule(J.handU[0] - du * 0.15, J.handV[0] - dv * 0.15, J.handU[0] + du * k, J.handV[0] + dv * k, 1.3, 0.9, fig.part.blade);
    fig.capsule(J.handU[0] - du * 0.05, J.handV[0] - dv * 0.05, J.handU[0] - du * 0.05, J.handV[0] - dv * 0.05, 1.2, 1.2, fig.part.hilt);
  };
}

/**
 * Cute casual biped. shape: { H, head, build } (shape variant), pal: 'base' | 'green' (palette variant).
 * @param {any} E @param {{ pal?: string, H?: number, head?: number, build?: number }} [o]
 */
export function makeCute(E, o = {}) {
  const R = ramps(E);
  const H = o.H ?? 30, weapon = { on: false };
  // hairLen must stay 0: any hair below the jaw is drawn over the face in the front view (S0 finding)
  const B = E.createBiped({
    H, head: o.head ?? 0.36, build: o.build ?? 1.0, face: true, sleeve: 'short', hairLen: 0, folds: 1,
    skin: R.skin, top: o.pal === 'green' ? R.topGreen : R.topRed, legs: o.pal === 'green' ? R.legsBrown : R.legsNavy,
    hair: R.hairBrown, outline: OUTLINE, light: KEY, shadow: true,
    parts: { blade: { ramp: R.steel, layer: 'front' }, hilt: { ramp: R.gold, layer: 'front' } }, add: sword(Math.round(H * 0.3), weapon),
  });
  B.weapon = weapon;   // the sword is drawn only in the attack animations (it would cut through the floor in a walk)
  return B;
}

/** Fantasy RPG humanoid (adult proportions) for 4-direction top-down use. @param {any} E */
export function makeKnight(E) {
  const R = ramps(E);
  return E.createBiped({
    // 'over' (tabard) was tried first: from the front it reads as a flat board, so the tunic carries the colour instead
    H: 40, head: 0.26, build: 1.1, hem: 0.3, belt: true, sleeve: 'long', hairLen: 0, face: true,
    skin: R.skin, top: R.tabard, legs: R.leather, hair: R.hairBlack, outline: OUTLINE, light: KEY,
  });
}

/** Quadruped monster (wolf). @param {any} E */
export function makeWolf(E) {
  const R = ramps(E);
  return E.createQuadruped({ L: 30, coat: R.wolf, belly: R.wolfBelly, outline: OUTLINE, light: KEY, snout: 1.3, ears: 'up', tailLen: 0.5, tailW: 0.08 });
}

/** createPlan monster: the four-legged walker of references/characters.md, scaled to half size. @param {any} E */
export function makeWalker(E) {
  const R = ramps(E);
  return E.createPlan({
    outline: OUTLINE, scale: 0.5, light: KEY,
    body: { ramp: R.hide, v: 30, ru: 28, rv: 21, across: 1.3, tilt: 0.12, pattern: (u, v) => (v < 17 ? 2 : v < 22 ? 1 : 0) },
    head: { ramp: R.hide, u: 22, v: 12, ru: 17, rv: 14, across: 1.45 },
    eyes: { u: 9, v: 12, spread: 12, w: 3, h: 3, glint: 0xf4f0d8 },
    limbs: [
      { kind: 'leg', ramp: R.hide, at: [-18, -10, 22], len: [16, 16], bend: 1, r: [10, 6, 4], foot: [14, 4], footRamp: R.pad, home: 6 },
      { kind: 'leg', ramp: R.hide, at: [18, -12, 18], len: [11, 11], bend: -1, r: [6, 4.4, 3.6], foot: [8, 3.2], footRamp: R.pad, home: 4 },
    ],
    gait: { table: E.GAITS.walk, stance: 0.7, halfStride: 10, lift: 5, bob: 1 },
  });
}
