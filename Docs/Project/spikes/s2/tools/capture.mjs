// capture.mjs — every render the S2 decomposition needs, from ONE headless Chrome (GPU from PX_GPU, default vulkan).
//   node capture.mjs <work dir with index.html> <out dir> [--size 480x270] [--fps 30] [--only run1,run2]
// Runs (each: URL params of the scene page, times, views):
//   full        everything on                         final + depth, every frame
//   base / base_nb   no dynamic item (bloom on / off)    final + depth, t 0 (+ t 3: is the static scene static?)
//   iso_<L>     only layer L, no dynamic item, no bloom  final + depth, t 0
//   wheel       the wheel alone over the static scene  final + depth, one frame per held step
//   sprites     smoke + gulls over the static scene    final + depth, every frame
//   fx_<X>      one fx item (rays, haze, beacon, glints) over the static scene: final, every frame
//   lamp_*      lamp off / at 1.1 / at 1.9 (static scene): final, t 0
// Writes <out>/<run>/<view>_<frame>.png and <out>/capture.json (timings, gpu, params).
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const SKILL = path.resolve(process.env.PIXELCORE || fileURLToPath(new URL('../../../../../skills/pixelcore', import.meta.url)));
const { launch, HOLD_FRAMES } = await import(pathToFileURL(path.join(SKILL, 'scripts/harness.mjs')).href);
const { startServer } = await import(pathToFileURL(path.join(SKILL, 'scripts/serve.mjs')).href);

const argv = process.argv.slice(2), work = path.resolve(argv[0]), out = path.resolve(argv[1]);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const FPS = +opt('--fps', 30), T = 6, N = Math.round(FPS * T), ONLY = opt('--only', '') ? new Set(opt('--only').split(',')) : null;
const ALL = ['wheel', 'smoke', 'gulls', 'glints', 'rays', 'haze', 'beacon'];
const hideBut = (...keep) => ALL.filter((x) => !keep.includes(x)).join(',');
const NOBLOOM = JSON.stringify({ bloom: { intensity: 0 } });
const frames = (n = N) => Array.from({ length: n }, (_, i) => i);

/** @type {{ name: string, params: Record<string, string>, frames: number[], views: string[] }[]} */
const RUNS = [
  { name: 'full', params: {}, frames: frames(), views: ['final', 'depth'] },
  { name: 'base', params: { hide: ALL.join(',') }, frames: [0, N / 2], views: ['final', 'depth'] },
  { name: 'base_nb', params: { hide: ALL.join(','), env: NOBLOOM }, frames: [0], views: ['final', 'depth'] },
  ...['sky', 'far', 'sea', 'mid', 'surface', 'fore'].map((L) => ({ name: `iso_${L}`, params: { only: L, hide: ALL.join(','), env: NOBLOOM }, frames: [0], views: ['final', 'depth'] })),
  { name: 'wheel', params: { hide: hideBut('wheel') }, frames: frames(30).map((k) => k * (N / 30)), views: ['final', 'depth'] },
  { name: 'sprites', params: { hide: hideBut('smoke', 'gulls') }, frames: frames(), views: ['final', 'depth'] },
  ...['rays', 'haze', 'beacon', 'glints'].map((X) => ({ name: `fx_${X}`, params: { hide: hideBut(X) }, frames: frames(), views: ['final'] })),
  { name: 'lamp_off', params: { hide: [...ALL, 'lamp'].join(',') }, frames: [0], views: ['final'] },
  { name: 'lamp_11', params: { hide: ALL.join(','), lampI: '1.1' }, frames: [0], views: ['final'] },
  { name: 'lamp_19', params: { hide: ALL.join(','), lampI: '1.9' }, frames: [0], views: ['final'] },
].filter((r) => !ONLY || ONLY.has(r.name));

const srv = await startServer({ root: work, port: 0, log: () => {} });
const base = `http://localhost:${srv.port}`;
const [VW, VH] = opt('--size', '480x270').split('x').map(Number);   // the scene's native size; the window is 2x
const page = await launch({ width: VW * 2, height: VH * 2, gpu: process.env.PX_GPU || 'vulkan', base, rafCheck: false, quiet: true });
await page.addInitScript(HOLD_FRAMES);
const report = { gpu: page.gpu, fps: FPS, T, runs: /** @type {any[]} */ ([]) };
try {
  for (const run of RUNS) {
    const qs = new URLSearchParams({ paused: '1', nohud: '1', mute: '1', ...run.params }).toString();
    const t0 = Date.now();
    await page.goto(`${base}/index.html?${qs}`, { timeout: 60000 });
    await page.waitFor('window.__px && window.__px.ready === true', { timeout: 60000 });
    const load = Date.now() - t0;
    if (page.errors.length) throw new Error(`${run.name}: page error ${page.errors[0]}`);
    const dir = path.join(out, run.name); fs.mkdirSync(dir, { recursive: true });
    const ms = { seek: 0, capture: 0 }, per = [];
    for (const f of run.frames) {
      const a = performance.now();
      await page.eval(`window.__px.time(${f / FPS})`);
      const b = performance.now(); ms.seek += b - a;
      for (const v of run.views) await page.capture(v, path.join(dir, `${v}_${String(f).padStart(3, '0')}.png`));
      const c = performance.now(); ms.capture += c - b; per.push(c - a);
    }
    per.sort((x, y) => x - y);
    const row = { name: run.name, params: run.params, frames: run.frames.length, views: run.views, loadMs: load,
      msPerFrame: +(per.reduce((s, v) => s + v, 0) / per.length).toFixed(1), p95: +per[Math.floor(per.length * 0.95)].toFixed(1),
      seekMs: +(ms.seek / run.frames.length).toFixed(1), captureMsPerView: +(ms.capture / run.frames.length / run.views.length).toFixed(1) };
    report.runs.push(row);
    console.log(`${run.name}: ${row.frames} frame(s) x ${run.views.join('+')}  load ${load} ms, ${row.msPerFrame} ms/frame (p95 ${row.p95})`);
  }
  // GPU cost of one frame of the full scene, per pass
  await page.goto(`${base}/index.html?paused=1&nohud=1&mute=1`, { timeout: 60000 });
  await page.waitFor('window.__px && window.__px.ready === true', { timeout: 60000 });
  report.bench = await page.eval(`(async () => { try { return await window.__px.renderer.bench({ frames: 60, rounds: 3 }); } catch (e) { return String(e); } })()`);
  report.stats = await page.eval('window.__px.stats()');
  report.palette = await page.eval('window.__px.state().palette');
} finally {
  await page.close().catch(() => {});
  await srv.close();
}
fs.writeFileSync(path.join(out, 'capture.json'), JSON.stringify(report, null, 2));
console.log(`wrote ${path.join(out, 'capture.json')}`);
