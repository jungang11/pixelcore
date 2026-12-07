// S0 spike page (2026-12-07): GPU captures for the CPU/GPU comparison of non-biped plans (case B) and the lit-prop /
// semi-transparent classification (case C). Use: new-project.mjs <dir> --size 96x64, copy this file over <dir>/main.js
// and rigs.mjs next to it, then (from <dir>):
//   shot.mjs index.html --out shots/quad.png  --view final,depth,albedo --t 0 --strict --params who=quad
//   shot.mjs index.html --out shots/plan.png  --view final,depth,albedo --t 0 --strict --params who=plan
//   shot.mjs index.html --out shots/prop.png  --view final,depth,albedo --t 0 --strict --params who=prop
//   shot.mjs index.html --out shots/propw.png --view final,depth --t 0 --strict --params who=prop&bg=wall
//   shot.mjs index.html --out shots/propnb.png --view final,depth --t 0 --strict --params who=prop&bloom=0
// Params: who = quad | plan | prop, bg = sky | wall, bloom = 1 | 0.
import * as E from './engine/pixelcore.js';
import * as RIGS from './rigs.mjs';

const W = 96, H = 64; E.setFrame(W, H, 1);
const q = new URLSearchParams(location.search);
const who = q.get('who') || 'prop', bg = q.get('bg') || 'sky', bloomOn = q.get('bloom') !== '0';
const RA = RIGS.ramps(E);
E.registerPalette('s0', E.buildPalette({ ramps: Object.values(RA).concat([E.rampFrom([0x404040, 0x909090], 3), E.rampFrom([0x3a1a04, 0xf0a030, 0xfff0b0], 4)]) }));
const env = E.sheetEnv({ key: /** @type {[number, number]} */ (RIGS.KEY) });
if (!bloomOn) env.bloom = { ...env.bloom, intensity: 0 };
const ENV = E.withUrlEnv({ palette: 's0', ...env });
export const PIVOT = { x: 48, y: 58 };   // edge pivot: rigs draw at y − 1

const rig = who === 'quad' ? RIGS.makeWolf(E) : who === 'plan' ? RIGS.makeWalker(E) : RIGS.makeCute(E);
const WOOD = E.rampFrom([0x1c120c, 0x4a3020, 0x7a5434, 0xa87c4c, 0xd8b07a], 8);

const scene = (app) => ({
  camera: { x: 0, y: 0 },
  enter() {
    const baked = E.bakeScene({ seed: 1, view: [W, H], size: [W, H], layers: [{ name: 'surface', z: E.Z.SURFACE, parallax: 1 }],
      stages: [{ name: 'prop', paint(ctx) {
        const P = ctx.layers.surface;
        if (bg === 'wall') { P.brush({ z: E.Z.WALL, occ: 0 }); P.rect(0, 0, W, H, 0x909090); }
        if (who !== 'prop') return;
        // a lit barrel (cylinder form) and a lamp: an emissive disc that should bloom
        E.paintSurface(P, E.shapeBlob(22, 44, 13, 14), E.formRound({ of: 'cylinder', box: [9, 30, 26, 28], light: RIGS.KEY }),
          E.materialOf({ ramp: WOOD, pattern: { kind: 'boards', cell: 0.08 } }), { z: E.Z.ACTOR });
        P.brush({ z: E.Z.ACTOR, occ: 0, emis: 255 }); P.disc(22, 22, 3, 0xfff0b0);
        P.brush({ z: E.Z.ACTOR, occ: 0, emis: 0 }); P.rect(21, 26, 3, 4, 0x3a3e46);
      } }] });
    app.renderer.setEnvironment(ENV); app.renderer.preloadPalette('s0'); app.setLayers(baked);
  },
  /** @param {any} r */
  render(r) {
    const p = rig.pose;
    if (who === 'prop') { p.legs = 'stand'; p.yaw = NaN; p.turn = -1; rig.build(); rig.draw(r, 70, PIVOT.y - 1); return; }   // contact shadow via r.fx
    p.mode = 'walk'; p.yaw = NaN; p.turn = 1; p.stride = 0.25;
    rig.build(); rig.draw(r, PIVOT.x, PIVOT.y - 1);
  },
  time() {}, inspect: () => ({ warnings: [] }), boxes: () => [],
});
const app = await E.createApp({ canvas: /** @type {HTMLCanvasElement} */ (document.getElementById('view')), width: W, height: H, seed: 1,
  scenes: { main: scene }, initial: 'main' });
app.start();
