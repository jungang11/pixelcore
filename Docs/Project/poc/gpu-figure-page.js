// PoC page (2026-12-07): one biped walking in place on a sky-only backdrop (1 s loop), for depth-key alpha,
// seam and cross-backend determinism checks. Use as gpu-prop-page.js (new-project.mjs <dir> --size 64x64):
//   shot.mjs index.html --out shots/sky.png --view final,depth,albedo --t 0.25 --strict
//   shot.mjs index.html --out shots/wall.png --view final,depth --t 0.25 --params bg=wall
//   record.mjs index.html --out out/walk --seconds 1 --fps 12            (record.json: sha1 per frame)
import { createApp, setFrame, withUrlEnv, bakeScene, Z, rampFrom, buildPalette, registerPalette, cycle,
  createBiped, sheetEnv, actorBoxFrom, actorBoxes } from './engine/pixelcore.js';

const W = 64, H = 64, T = 1; setFrame(W, H);
const KEY = /** @type {[number, number]} */ ([-0.55, -0.83]);
const SKIN = rampFrom([0x2c1810, 0x6e4030, 0xb07858, 0xdcaa84, 0xf6dcc0], 6);
const COAT = rampFrom([0x0e1420, 0x223448, 0x3c5a74, 0x6688a0, 0xa4c0cc], 6);
const CLOTH = rampFrom([0x16130f, 0x34302a, 0x5a544a, 0x8a8474, 0xc8c2ae], 6);
const HAIR = rampFrom([0x0e0a0a, 0x2a1c18, 0x4c3428, 0x74523a], 4);
registerPalette('sheet', buildPalette({ ramps: [SKIN, COAT, CLOTH, HAIR] }));
const ENV = withUrlEnv({ palette: 'sheet', ...sheetEnv({ key: KEY }) });
const R = createBiped({ H: 44, skin: SKIN, top: COAT, legs: CLOTH, hair: HAIR, outline: 0x0b0a0e, belt: true, light: KEY, z: Z.ACTOR });
const PIVOT = { x: 32, y: 58 };

const scene = (app) => ({
  camera: { x: 0, y: 0 },
  enter() {
    const mode = new URLSearchParams(location.search).get('bg') || 'sky';
    const baked = bakeScene({ seed: 1, view: [W, H], size: [W, H], layers: [{ name: 'surface', z: Z.SURFACE, parallax: 1 }],
      stages: [{ name: 'bg', paint(ctx) {
        if (mode === 'wall') { const P = ctx.layers.surface; P.brush({ z: Z.WALL, occ: 0 }); P.rect(0, 0, W, H, 0x808080); }
      } }] });
    app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('sheet'); app.setLayers(baked);
  },
  /** @param {any} r */
  render(r) {
    const p = R.pose; p.yaw = NaN; p.turn = 1; p.legs = 'walk'; p.stride = cycle(r.time, T, 1);
    R.build(); R.draw(r, PIVOT.x, PIVOT.y); actorBoxFrom('hero', R.fig, PIVOT.x, PIVOT.y, r.time);
  },
  time() {}, inspect: () => ({ warnings: [], loop: T }), boxes: () => actorBoxes(),
});
const app = await createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 1,
  scenes: { main: scene }, initial: 'main' });
app.start();
