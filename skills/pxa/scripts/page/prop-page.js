// @ts-nocheck
// The prop page (M3, 05 §14). `pxa build <prop>` serves it at /__pxa/prop-page.js with the prop's config at
// /__pxa/prop.json; the asset's own module (prop.js next to asset.json) only draws:
//
//   export const ramps = [ [0x…, …], … ];                       colour ramps, dark → light (the page palette)
//   export function paint(L, api) { … }                          the still art into the baked layer L (z, occ, emis)
//   export function frame(r, t, api) { … }                        optional, per frame: r.batch / r.fx / r.addLight
//   export const env = { … };                                     optional LightEnv patch (on top of the style light)
//
// api = { PX (the engine module), W, H, anim (animation name), frames, T (its loop seconds, 0 for one frame), key (the
// style's light direction [x, y], toward the light), z (Z.ACTOR), cycle(t, n, ph) (0..1, n times per loop),
// step(t) (the frame index 0..frames-1, from whole frames: no float drift at the loop seam) }.
// The backdrop is sky only: pxa keys the alpha on the depth view (sky = transparent), so bloom stays off.
import * as PX from '/engine/pixelcore.js';

const cfg = await (await fetch('/__pxa/prop.json')).json();
const mod = await import('/' + cfg.module);
const [W, H] = cfg.size;
PX.setFrame(W, H);
const Q = new URLSearchParams(location.search);
const A = cfg.anims.find((a) => a.name === Q.get('anim')) ?? cfg.anims[0];
const T = A.frames > 1 ? A.frames / A.fps : 0;
const ramps = mod.ramps ?? [];
PX.registerPalette('prop', PX.buildPalette({ ramps }));
const L = cfg.light;
const BASE = PX.sheetEnv({ key: cfg.key, ambient: L.ambient, warm: L.warm, intensity: L.intensity });
let ENV = PX.mergeEnv(PX.mergeEnv(BASE, { palette: 'prop', bloom: { intensity: 0 }, lights: { breath: 0, dither: 0 }, grade: { dither: 0, ditherFar: 0 } }), mod.env ?? {});
ENV = PX.mergeEnv(ENV, { sun: { dir: BASE.sun.dir } });   // the key direction is the style's, whatever the module's env says
if (T > 0) ENV = PX.periodicEnv(ENV, T);
const api = { PX, W, H, anim: A.name, frames: A.frames, T, key: cfg.key, z: PX.Z.ACTOR,
  cycle: (t, n = 1, ph = 0) => (T > 0 ? PX.cycle(t, T, n, ph) : 0),
  step: (t) => (A.frames > 1 ? ((Math.round(t * A.fps) % A.frames) + A.frames) % A.frames : 0) };

const app = await PX.createApp({ canvas: document.getElementById('view'), width: W, height: H, seed: cfg.seed,
  scenes: { main: (app) => ({
    camera: { x: 0, y: 0 },
    enter() {
      const baked = PX.bakeScene({ seed: cfg.seed, view: [W, H], size: [W, H], layers: [{ name: 'surface', z: PX.Z.SURFACE, parallax: 1 }],
        stages: [{ name: 'prop', paint(ctx) { mod.paint(ctx.layers.surface, api); } }] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('prop'); app.setLayers(baked);
    },
    update() {},
    time() {},
    render(r) { if (mod.frame) mod.frame(r, r.time, api); },
    inspect: () => ({ anim: A.name, loop: T }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = globalThis.__px;
if (PXH) PXH.palette = () => PX.buildPalette({ ramps });
app.start();
