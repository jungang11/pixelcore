// Scene captures on the GPU (M3, 05 §13): one headless Chrome per build, a local server that serves the scene folder
// (assets/<id>/) at / and the PINNED engine (.pxa/engine) at /engine/, and the runs the decomposition needs.
// The browser driver is the upstream harness (scripts/harness.mjs of the pixelcore skill, as `pxa doctor` uses it): it
// moves no pixels; every pixel comes from the pinned engine.
//
// Page contract of a scene module (main.js; 05 §13.1): it renders with createApp into canvas#view, and leaves out the
// items named in the URL parameter `hide=<id,id,…>` (every mover and fx id of asset.json). Nothing else: layers,
// parallax, palette, the render mask and the layer-id view come from the engine (renderer patches P18, P19).
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { upstream } from './engine.mjs';
import { findChrome, gpuOrder } from './env.mjs';
import { PxaError, EXIT } from './util.mjs';

const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.html': 'text/html', '.png': 'image/png', '.css': 'text/css' };
/** the page pxa serves at / (the scene module, spec field `module`, draws into canvas#view) @param {string} module */
export const indexHtml = (module = 'main.js') => '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>pxa scene</title>' +
  '<style>html,body{margin:0;height:100%;background:#000;overflow:hidden}canvas{display:block;width:100vw;height:100vh;image-rendering:pixelated}</style>' +
  `</head><body><canvas id="view" tabindex="0"></canvas><script type="module" src="${encodeURI(module)}"></script></body></html>`;
export const INDEX_HTML = indexHtml();
/**
 * Time-dependent lighting that a static bake must not have (D-25): set on every run with __px.set({ env }), so the
 * static layers, the movers and the full render agree. Other time-driven fields are caught by the static-stable gate.
 */
export const STATIC_ENV = Object.freeze({ lights: { breath: 0 } });
/** a scene whose lights are exported with halo "runtime" (D-28): no engine bloom, so the runtime's glow replaces it */
export const RUNTIME_HALO_ENV = Object.freeze({ lights: { breath: 0 }, bloom: { enabled: false } });

/** files a scene page may load: plain names below the folder, no dot-entries, no `..`, no `\` / `:` / NUL (a decoded
 * `%5C` would be a separator to path.join on Windows) */
const safeRel = (u) => {
  const segs = u.split('/').filter(Boolean);
  return segs.length && segs.every((s) => !s.startsWith('.') && !/[\\:\0]/.test(s)) ? segs : null;
};
/** root/…segs, or null when the joined path is not inside root */
const inside = (root, segs) => {
  const r = path.resolve(root), f = path.resolve(r, ...segs);
  return f.startsWith(r + path.sep) ? f : null;
};

/**
 * Static server for one scene: `/` and `/index.html` = INDEX_HTML, `/engine/…` = the pinned engine, everything else =
 * the scene folder. Listens on 127.0.0.1, a free port.
 * @param {string} sceneDir @param {string} engineDir
 * @returns {Promise<{ port: number, close: () => Promise<void> }>}
 */
export function serveScene(sceneDir, engineDir, module = 'main.js', extra = {}) {
  const index = indexHtml(module);
  const server = http.createServer((req, res) => {
    let body = null, type = 'text/plain';
    try {
      const u = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      if (u === '/' || u === '/index.html') { body = index; type = TYPES['.html']; }
      else if (Object.hasOwn(extra, u)) { body = extra[u]; type = TYPES[path.extname(u).toLowerCase()] ?? 'text/plain'; }   // pxa's own page files (props)
      else {
        const segs = safeRel(u);
        if (segs) {
          const file = segs[0] === 'engine' ? inside(engineDir, segs.slice(1)) : inside(sceneDir, segs);
          if (file) {
            body = fs.readFileSync(file);
            type = TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
          }
        }
      }
    } catch { body = null; }
    if (body === null) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve({
      port: /** @type {any} */ (server.address()).port,
      close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); }),
    }));
  });
}

/**
 * Open a browser on a scene. Returns a session with load / seek / capture / info / close.
 * `params` go into every page URL (a scrolling scene's `width`); `resize` changes the size the captures must have.
 * `env` replaces STATIC_ENV as the LightEnv patch of every load (scene lights with halo "runtime").
 * @param {{ sceneDir: string, engineDir: string, size: [number, number], decodePNG: (b: Buffer) => any, gpu?: string, module?: string, extra?: Record<string, string>, viewport?: [number, number], params?: Record<string, string>, env?: Record<string, any> }} o
 */
export async function openScene(o) {
  const chrome = findChrome();
  if (!chrome) throw new PxaError('a scene renders on the GPU and needs Chrome or Edge', EXIT.ENV, { hint: 'install Chrome or Edge, or set CHROME=<path to the browser executable>' });
  let harness;
  try { harness = await import(pathToFileURL(path.join(upstream().root, 'scripts/harness.mjs')).href); } catch (e) {
    throw new PxaError(`the pixelcore browser harness failed to load: ${e.message}`, EXIT.ENV);
  }
  const srv = await serveScene(o.sceneDir, o.engineDir, o.module, o.extra);
  const base = `http://127.0.0.1:${srv.port}`;
  const gpu = o.gpu ?? gpuOrder()[0];
  let page;
  try {
    const vp = o.viewport ?? o.size;
    page = await harness.launch({ gpu, chromePath: chrome, width: vp[0] * 2, height: vp[1] * 2, base, rafCheck: false, quiet: true, autoServe: false });
    if (!page.gpu?.webgl2) throw new Error(`no WebGL2 context with the ${gpu} backend`);
    await page.addInitScript(harness.HOLD_FRAMES);
  } catch (e) {
    if (page) await page.close().catch(() => {});
    await srv.close();
    throw new PxaError(`the browser could not start a WebGL2 page (${String(e.message ?? e).split('\n')[0]})`, EXIT.ENV,
      { hint: 'run `pxa doctor`; on Windows set PX_GPU=vulkan (the default D3D11 backend is far slower and can time out)' });
  }
  let captures = 0, loads = 0, size = o.size, fixed = { ...(o.params ?? {}) };
  const session = {
    gpu,
    get captures() { return captures; },
    get loads() { return loads; },
    /** the size every capture must have from now on, and URL parameters for every later load */
    resize(next, params = {}) { size = next; fixed = { ...fixed, ...params }; },
    /** load the page with the given hidden items; the static env is applied before the first seek */
    async load(hide = [], params = {}) {
      const qs = new URLSearchParams({ paused: '1', nohud: '1', mute: '1', ...(hide.length ? { hide: hide.join(',') } : {}), ...fixed, ...params }).toString();
      page.errors.length = 0;
      await page.goto(`${base}/index.html?${qs}`, { timeout: 120000 });
      try { await page.waitFor('window.__px && window.__px.ready === true', { timeout: 120000 }); } catch (e) {
        const err = page.errors[0] ?? page.console.find((c) => c.type === 'error')?.text;
        throw new PxaError(`the scene page did not start: ${err ?? e.message}`, EXIT.GATE);
      }
      if (page.errors.length) throw new PxaError(`the scene page threw: ${page.errors[0]}`, EXIT.GATE);
      await page.eval(`window.__px.set({ env: ${JSON.stringify(o.env ?? STATIC_ENV)} })`);
      loads++;
    },
    /** what the engine says about the scene: layers (far → near, parallax), layer id names, palette, patches */
    async info() {
      return page.eval(`(async () => {
        const px = window.__px, r = px.renderer;
        const E = await import('/engine/pixelcore.js');
        const env = px.env ? px.env() : null, name = env && env.palette;
        const pal = name && E.getPalette ? E.getPalette(name) : null;
        return {
          classes: r.scrollClasses || [],
          ids: r.layerIdNames ? r.layerIdNames() : null,
          mask: typeof r.setRenderMask === 'function',
          palette: pal ? Array.from(pal, (c) => typeof c === 'number' ? c : parseInt(String(c).replace('#', ''), 16)) : null,
          paletteName: name || null,
        };
      })()`);
    },
    /**
     * The light a prop placed in this scene inherits (05 §14.4): the whole LightEnv in use (typed arrays as arrays)
     * and the lights of the frame on screen (world px), as the page passed them to addLight (soft, aspect, gi and
     * important included; frameLights() drops those). Renders one frame at the current time. Call after a seek.
     * @returns {Promise<{ env: Record<string, any>, lights: { name: string, x: number, y: number, radius: number, kind: string, intensity: number, color: number[] }[] }>}
     */
    async light() {
      const plain = '(k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)';
      await page.eval(`(() => {
        const r = window.__px.renderer, add = r.addLight;
        window.__pxaLights = [];
        r.__pxaAdd = add;
        r.addLight = function (l) { window.__pxaLights.push(JSON.parse(JSON.stringify(l, ${plain}))); return add.call(this, l); };
      })()`);
      try { await page.capture('final'); } finally {
        await page.eval(`(() => { const r = window.__px.renderer; if (r.__pxaAdd) { r.addLight = r.__pxaAdd; delete r.__pxaAdd; } })()`);
      }
      return page.eval(`(() => {
        const r = window.__px.renderer;
        const env = JSON.parse(JSON.stringify(r.environment, ${plain}));
        const seen = window.__pxaLights || [];
        return { env, lights: seen.length ? seen : (typeof r.frameLights === 'function' ? r.frameLights() : []) };
      })()`);
    },
    /**
     * Record the lights the page adds (scene lights, D-28): renderer.addLight is wrapped (the call goes through
     * unchanged) and the list restarts with every renderer.begin, so after a capture it holds the lights of the frame
     * on screen. Until the next load. Read them with frameLights().
     */
    async hookLights() {
      const plain = '(k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)';
      await page.eval(`(() => {
        const r = window.__px.renderer, add = r.addLight, begin = r.begin;
        window.__pxaFrameLights = [];
        r.addLight = function (l) { window.__pxaFrameLights.push(JSON.parse(JSON.stringify(l, ${plain}))); return add.call(this, l); };
        r.begin = function (...a) { window.__pxaFrameLights = []; return begin.apply(this, a); };
      })()`);
    },
    /** the lights of the frame on screen as the page passed them to addLight (after hookLights and a capture) */
    async frameLights() { return page.eval('window.__pxaFrameLights || []'); },
    /** null = off; otherwise { layers, sky, batch } (renderer patch P19) */
    async mask(m) { await page.eval(`window.__px.renderer.setRenderMask(${JSON.stringify(m)})`); },
    async seek(t) { await page.eval(`window.__px.time(${JSON.stringify(t)})`); },
    /** RGBA of one view of the held frame, { width, height, data } */
    async capture(view) {
      const png = await page.capture(view);
      captures++;
      const img = o.decodePNG(png);
      if (img.width !== size[0] || img.height !== size[1]) throw new PxaError(`the page renders ${img.width}x${img.height}, expected ${size.join('x')}` + (size !== o.size ? ' (a scrolling scene: the page must take its width from the URL parameter `width`)' : ' (asset.json size)'), EXIT.USAGE);
      return { width: img.width, height: img.height, data: img.data };
    },
    async close() {
      await page.close().catch(() => {});
      await srv.close();
    },
  };
  return session;
}
