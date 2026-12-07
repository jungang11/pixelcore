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
// light direction [x, y], toward the light: the style's, or the scene's sun with light.from), z (Z.ACTOR),
// cycle(t, n, ph) (0..1, n times per loop), step(t) (the frame index 0..frames-1, from whole frames: no float drift at
// the loop seam), outline(L, color?) (the 1 px outline on the shadow side in the style's colour; does nothing when the
// prop has no outline, e.g. in a scene's light), scene (the scene id with light.from, else null), occ (255 in a scene's
// light, else undefined: pass it as the surfaces' occ so the scene's lamps light a solid as they light the scene's own) }.
// The backdrop is sky only: pxa keys the alpha on the depth view (sky = transparent), so bloom stays off.
// With light.from (05 §14.4) the env is the scene's (its sun, ambient, fog, tone curve), the palette the scene's (plus
// the module's ramps with light.palette "both"), the module's own env patch is not applied, and the scene's lamps
// that reach the cell are added every frame where `light.at` puts them. The page then renders the scene's whole frame
// with the cell at `light.at` − pivot (so the engine's unit, the fog and the lamps' falloff are the scene's).
import * as PX from '/engine/pixelcore.js';

const cfg = await (await fetch('/__pxa/prop.json')).json();
const mod = await import('/' + cfg.module);
const [W, H] = cfg.size;
// in a scene's light the page is the scene's frame (its unit, fog and lamps as in the scene) with the cell placed at
// `origin` (the camera moves, the module draws in cell px); pxa crops the cell out
const FR = cfg.scene ? cfg.scene.frame : { size: [W, H], origin: [0, 0] };
PX.setFrame(FR.size[0], FR.size[1]);
const Q = new URLSearchParams(location.search);
const A = cfg.anims.find((a) => a.name === Q.get('anim')) ?? cfg.anims[0];
const T = A.frames > 1 ? A.frames / A.fps : 0;
const SC = cfg.scene ?? null;
const ramps = mod.ramps ?? [];
const PAL = SC ? (SC.palette === 'both' ? { ramps, colors: SC.colors } : { colors: SC.colors }) : { ramps };
PX.registerPalette('prop', PX.buildPalette(PAL));
const L = cfg.light, STILL = { palette: 'prop', bloom: { intensity: 0 }, lights: { breath: 0, dither: 0 }, grade: { dither: 0, ditherFar: 0 } };
let ENV, key = cfg.key;
if (SC) {
  // the scene's light; its lamps' wobble follows the scene's loop, not the prop's: held
  ENV = PX.mergeEnv(PX.mergeEnv(SC.env, STILL), { lights: { wobble: 0 } });
  const d = ENV.sun?.dir ?? [0.35, 0.94], l = Math.hypot(d[0], d[1]) || 1;   // (the engine's default sun direction)
  key = [-d[0] / l, -d[1] / l];
} else {
  const BASE = PX.sheetEnv({ key: cfg.key, ambient: L.ambient, warm: L.warm, intensity: L.intensity });
  ENV = PX.mergeEnv(PX.mergeEnv(BASE, STILL), mod.env ?? {});
  ENV = PX.mergeEnv(ENV, { sun: { dir: BASE.sun.dir } });   // the key direction is the style's, whatever the module's env says
}
if (T > 0) ENV = PX.periodicEnv(ENV, T);
const OUT = cfg.outline;
const api = { PX, W, H, anim: A.name, frames: A.frames, T, key, z: PX.Z.ACTOR, scene: SC ? SC.id : null, occ: SC ? 255 : undefined,
  cycle: (t, n = 1, ph = 0) => (T > 0 ? PX.cycle(t, T, n, ph) : 0),
  step: (t) => (A.frames > 1 ? ((Math.round(t * A.fps) % A.frames) + A.frames) % A.frames : 0),
  outline: (Lr, color) => { if (OUT) PX.propOutline(Lr, OUT.color ?? color ?? 0x110d14, { sides: 'shadow', lightX: Math.sign(key[0]), lightY: Math.sign(key[1]) }); } };

const app = await PX.createApp({ canvas: document.getElementById('view'), width: FR.size[0], height: FR.size[1], seed: cfg.seed,
  scenes: { main: (app) => ({
    camera: { x: -FR.origin[0], y: -FR.origin[1] },
    enter() {
      const baked = PX.bakeScene({ seed: cfg.seed, view: [W, H], size: [W, H], layers: [{ name: 'surface', z: PX.Z.SURFACE, parallax: 1 }],
        stages: [{ name: 'prop', paint(ctx) { mod.paint(ctx.layers.surface, api); } }] });
      app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('prop'); app.setLayers(baked);
    },
    update() {},
    time() {},
    render(r) {
      if (SC) for (const l of SC.lights) r.addLight(l);
      if (mod.frame) mod.frame(r, r.time, api);
    },
    inspect: () => ({ anim: A.name, loop: T }),
    boxes: () => [],
  }) }, initial: 'main' });
const PXH = globalThis.__px;
if (PXH) PXH.palette = () => PX.buildPalette(PAL);
app.start();
