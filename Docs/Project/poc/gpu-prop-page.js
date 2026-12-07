// PoC page (2026-12-07): a lit prop (cylinder + sphere forms) on a sky-only backdrop, for depth-key alpha.
// Use: new-project.mjs <dir> --size 64x64, copy this file over <dir>/main.js, then
//   shot.mjs index.html --out shots/sky.png --view final,depth,albedo,normal --t 0 --strict
//   shot.mjs index.html --out shots/wall.png --view final,depth --t 0 --params bg=wall
// ?bg=wall paints a grey backdrop so the bleed test can compare subject px (02_VERIFICATION_LOG.md V-08).
import { createApp, setFrame, withUrlEnv, bakeScene, Z, rampFrom, buildPalette, registerPalette, sheetEnv,
  paintSurface, shapeBlob, formRound, materialOf } from './engine/pixelcore.js';

const W = 64, H = 64; setFrame(W, H);
const WOOD = rampFrom([0x1c120c, 0x4a3020, 0x7a5434, 0xa87c4c, 0xd8b07a], 8);
const STONE = rampFrom([0x14161a, 0x3a3e46, 0x646a74, 0x9aa0a8, 0xd0d4d8], 8);
registerPalette('p', buildPalette({ ramps: [WOOD, STONE, rampFrom([0x404040, 0x909090], 3)] }));
const mode = new URLSearchParams(location.search).get('bg') || 'sky';
const ENV = withUrlEnv({ palette: 'p', ...sheetEnv({ key: [-0.6, -0.8] }) });

const scene = (app) => ({
  camera: { x: 0, y: 0 },
  enter() {
    const baked = bakeScene({ seed: 1, view: [W, H], size: [W, H], layers: [{ name: 'surface', z: Z.SURFACE, parallax: 1 }],
      stages: [{ name: 'prop', paint(ctx) {
        const P = ctx.layers.surface;
        if (mode === 'wall') { P.brush({ z: Z.WALL, occ: 0 }); P.rect(0, 0, W, H, 0x909090); }
        paintSurface(P, shapeBlob(22, 40, 14, 16), formRound({ of: 'cylinder', box: [8, 24, 28, 32], light: [-0.6, -0.8] }),
          materialOf({ ramp: WOOD, pattern: { kind: 'boards', cell: 0.08 } }), { z: Z.ACTOR });
        paintSurface(P, shapeBlob(46, 48, 12, 9), formRound({ of: 'sphere', box: [34, 39, 24, 18], light: [-0.6, -0.8] }),
          materialOf({ ramp: STONE }), { z: Z.ACTOR });
      } }] });
    app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('p'); app.setLayers(baked);
  },
  render() {}, time() {}, inspect: () => ({ warnings: [] }), boxes: () => [],
});
const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 1,
  scenes: { main: scene }, initial: 'main' });
app.start();
