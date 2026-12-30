// SPDX-License-Identifier: MIT
import {
  createApp, setFrame, layerStack, Z, bakeScene, withUrlEnv,
  rampFrom, registerPalette, buildPalette, shapeRect, shapeEllipse, shapePoly,
  paintSurface, formBevel, formFlat, formRound,
} from './engine/pixelcore.js';

const width = 112, height = 72;
setFrame(width, height);
const stack = layerStack({ planes: [{ name: 'bricks', z: 0.8, haze: 0 }], sky: false, near: 0, quiet: true });
const brick = rampFrom([0x100f21, 0x33304e, 0x655472, 0xa7808d], 9);
const wood = rampFrom([0x251024, 0x6f3233, 0xda7b42, 0xffda88], 9);
const glass = rampFrom([0x082338, 0x116078, 0x38d5be, 0xfff8cc], 9);
registerPalette('shelf', buildPalette({ ramps: [brick, wood, glass] }));

function bricks({ layers }) {
  paintSurface(layers.bricks, shapeRect(0, 0, width, height), formFlat(), { ramp: brick, body: 0 }, { z: 0.81 });
  for (let row = 0; row < 6; row++) {
    for (let x = row % 2 ? -14 : 0; x < width; x += 28) {
      const block = shapeRect(x, row * 12, 27, 11);
      paintSurface(layers.bricks, block, formBevel(block), { ramp: brick, body: 3 + (row + x / 14) % 3 }, { z: 0.8 });
    }
  }
}

function shelf({ layers }) {
  const draw = (shape, ramp, body, form = formBevel(shape)) =>
    paintSurface(layers.surface, shape, form, { ramp, body }, { z: Z.SURFACE, ztest: false });
  for (const x of [20, 84]) draw(shapeRect(x, 53, 8, 13), wood, 3);
  draw(shapeRect(10, 49, 92, 8), wood, 5);
  for (const x of [24, 88]) draw(shapeEllipse(x, 52, 2, 2), wood, 7);
  for (const [x, r, color] of [[31, 8, glass], [56, 13, wood], [81, 9, glass]]) {
    draw(shapeRect(x - 3, 41 - 2 * r, 7, 6), wood, 6);
    draw(shapeRect(x - 5, 45 - 2 * r, 11, 5), color, 6);
    draw(shapeEllipse(x, 49 - r, r, r), color, 5,
      formRound({ of: 'sphere', box: [x - r, 49 - 2 * r, 2 * r, 2 * r] }));
    const y = 49 - r;
    draw(shapePoly([x, y - 5, x + 4, y, x, y + 5, x - 4, y]), wood, 8);
    draw(shapeRect(x - 1, y - 1, 3, 3), brick, 1);
  }
}

const app = await createApp({
  canvas: document.getElementById('view'), width, height, seed: 1,
  rendererOptions: { depth: stack.depth },
  scenes: { main: app => ({
    camera: { x: 0, y: 0 },
    enter() {
      app.renderer.setEnvironment(withUrlEnv(stack.apply({
        palette: 'shelf', sun: { intensity: 0 }, bloom: { intensity: 0 },
        ambient: { near: [1, 1, 1], far: [1, 1, 1] },
      })));
      app.renderer.preloadPalette('shelf');
      app.setLayers(bakeScene({ seed: 1, view: [width, height], size: [width, height], layers: stack.layers,
        stages: [{ name: 'bricks', layer: 'bricks', paint: bricks }, { name: 'shelf', layer: 'surface', paint: shelf }] }));
    },
    update() {}, time() {}, render() {}, inspect: () => ({ still: true }), boxes: () => [],
  }) }, initial: 'main',
});
app.start();
