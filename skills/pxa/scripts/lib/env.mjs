// Environment detection for `pxa doctor` (06 M0): Node, the pixelcore skill, write access, Chrome/Edge on
// Windows / macOS / Linux, a GPU backend that really compiles the engine's shaders (Windows: the default ANGLE D3D11
// backend failed to link them before pixelcore 0.3.0 and takes minutes since, V-03 → vulkan, then swiftshader), and ffmpeg (optional, GIF previews only).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { pinEngine, upstream } from './engine.mjs';

/**
 * Chrome / Edge / Chromium candidates for a platform, most preferred first. Pure (testable): no file access.
 * @param {{ platform?: string, env?: Record<string, string | undefined>, home?: string }} [o]
 * @returns {{ paths: string[], names: string[] }}
 */
export function chromeCandidates(o = {}) {
  const platform = o.platform ?? process.platform, env = o.env ?? process.env, home = o.home ?? os.homedir();
  const paths = [env.CHROME, env.CHROME_PATH].filter(Boolean);
  if (platform === 'win32') {
    const win = path.win32;
    const roots = [env.PROGRAMFILES ?? env.ProgramFiles, env['PROGRAMFILES(X86)'] ?? env['ProgramFiles(x86)'], env.LOCALAPPDATA].filter(Boolean);
    for (const r of roots) paths.push(win.join(r, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    for (const r of roots) paths.push(win.join(r, 'Chromium', 'Application', 'chrome.exe'));
    for (const r of roots) paths.push(win.join(r, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    return { paths, names: ['chrome.exe', 'msedge.exe', 'chromium.exe'] };
  }
  if (platform === 'darwin') {
    for (const base of ['/Applications', path.posix.join(home, 'Applications')]) {
      paths.push(`${base}/Google Chrome.app/Contents/MacOS/Google Chrome`, `${base}/Chromium.app/Contents/MacOS/Chromium`,
        `${base}/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`, `${base}/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`);
    }
    return { paths, names: ['google-chrome', 'chromium', 'chrome'] };
  }
  paths.push('/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/snap/bin/chromium', '/opt/google/chrome/chrome', '/usr/bin/microsoft-edge', '/opt/microsoft/msedge/msedge');
  return { paths, names: ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'chrome', 'microsoft-edge'] };
}

/** first existing Chrome-family binary, or null */
export function findChrome(o = {}) {
  const { paths, names } = chromeCandidates(o);
  for (const p of paths) if (p && fs.existsSync(p)) return p;
  for (const dir of String((o.env ?? process.env).PATH ?? '').split(path.delimiter)) {
    for (const n of names) { const p = path.join(dir, n); try { fs.accessSync(p, fs.constants.X_OK); return p; } catch { /* next */ } }
  }
  return null;
}

/** GPU backends to try, in order (env PX_GPU first) */
export function gpuOrder(platform = process.platform, env = process.env) {
  const base = platform === 'win32' ? ['vulkan', 'swiftshader'] : platform === 'darwin' ? ['metal', 'swiftshader'] : ['hardware', 'swiftshader'];
  return env.PX_GPU && env.PX_GPU !== 'auto' ? [env.PX_GPU, ...base.filter((b) => b !== env.PX_GPU)] : base;
}

export function gpuHint(backend, platform = process.platform) {
  return platform === 'win32'
    ? `PowerShell: $env:PX_GPU="${backend}" / cmd: set PX_GPU=${backend}`
    : `sh: export PX_GPU=${backend}`;
}

export function nodeOk(version = process.versions.node) { return Number(version.split('.')[0]) >= 22; }

export function ffmpegVersion() {
  try {
    const r = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' });
    return r.status === 0 ? (/ffmpeg version (\S+)/.exec(r.stdout)?.[1] ?? 'unknown') : null;
  } catch { return null; }
}

/** can we create and delete a file in dir? */
export function writable(dir) {
  const f = path.join(dir, `.pxa-doctor-${process.pid}.tmp`);
  try { fs.writeFileSync(f, 'x'); fs.rmSync(f); return true; } catch { return false; }
}

// a page that boots the real engine (createApp: renderer, composite and layer shaders) and draws one biped
const PROBE_HTML = '<!doctype html><meta charset="utf-8"><canvas id="view" width="96" height="64"></canvas><script type="module" src="probe.js"></script>';
const PROBE_JS = `import * as E from './engine/pixelcore.js';
const fail = (e) => { window.__probe = { ok: false, error: String(e && (e.message || e)) }; };
addEventListener('error', (e) => fail(e.message)); addEventListener('unhandledrejection', (e) => fail(e.reason));
try {
  E.setFrame(96, 64, 1);
  const R = E.createBiped({ H: 28, skin: E.rampFrom([0x2c1810, 0xf6dcc0], 5), top: E.rampFrom([0x2a0c14, 0xf8b8b0], 5), outline: 0x0b0a0e });
  const scene = () => ({ camera: { x: 0, y: 0 }, enter() {}, render(r) { R.build(); R.draw(r, 48, 56); }, time() {},
    inspect: () => ({ warnings: [] }), boxes: () => [] });
  const app = await E.createApp({ canvas: document.getElementById('view'), width: 96, height: 64, seed: 1, scenes: { main: scene }, initial: 'main' });
  app.start();
  await window.__px.capture('final');
  window.__probe = window.__probe ?? { ok: true };
} catch (e) { fail(e); }`;

function serveProbe(engineDir) {
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let body = null, type = 'text/javascript';
    if (u === '/probe.html') { body = PROBE_HTML; type = 'text/html'; }
    else if (u === '/probe.js') body = PROBE_JS;
    else if (u.startsWith('/engine/')) {
      const f = path.join(engineDir, ...u.slice(8).split('/').filter((s) => s && s !== '..'));
      try { body = fs.readFileSync(f); } catch { body = null; }
    }
    if (body === null) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

/**
 * Launch headless Chrome per backend and boot the engine; the first backend without GL errors wins.
 * @param {string} chromePath @param {{ backends?: string[], timeout?: number }} [o]
 * @returns {Promise<{ ok: boolean, backend: string | null, tried: { backend: string, ok: boolean, error?: string, renderer?: string }[] }>}
 */
export async function probeGpu(chromePath, o = {}) {
  const up = upstream('0.3');
  const { launch } = await import(pathToFileURL(path.join(up.root, 'scripts/harness.mjs')).href);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pxa-probe-'));
  let server;
  const tried = [];
  try {
    // createBiped와 층 패치는 프로젝트에 고정할 때만 들어간다.
    pinEngine(tmp);
    server = await serveProbe(path.join(tmp, '.pxa/engine'));
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const backend of o.backends ?? gpuOrder()) {
      let page = null;
      const entry = { backend, ok: false };
      tried.push(entry);
      try {
        page = await launch({ gpu: backend, chromePath, width: 320, height: 200, quiet: true, rafCheck: false, autoServe: false });
        entry.renderer = page.gpu?.renderer;
        if (!page.gpu?.webgl2) throw new Error('no WebGL2 context');
        await page.goto(`${base}/probe.html`, { timeout: o.timeout ?? 20000 });
        await page.waitFor('window.__probe', { timeout: o.timeout ?? 20000 });
        const pr = await page.eval('window.__probe');
        const glErr = [...page.errors, ...page.console.filter((c) => c.type === 'error').map((c) => c.text)].find((t) => /\[gl\]|link failed|compile failed|WebGL/i.test(String(t)));
        if (!pr?.ok || glErr) throw new Error(glErr ?? pr?.error ?? 'engine page failed');
        entry.ok = true;
        return { ok: true, backend, tried };
      } catch (e) {
        entry.error = String(e.message ?? e).split('\n')[0].slice(0, 200);
      } finally {
        if (page) await page.close().catch(() => {});
      }
    }
    return { ok: false, backend: null, tried };
  } finally {
    server?.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/**
 * All doctor checks. `required` checks decide the exit code (3 on failure).
 * @param {{ cpuOnly?: boolean, cwd?: string }} [o]
 */
export async function doctor(o = {}) {
  const checks = [];
  const add = (id, ok, required, detail, hint) => checks.push({ id, ok, required, detail, ...(hint && !ok ? { hint } : {}) });
  add('node', nodeOk(), true, `v${process.versions.node}`, 'install Node.js 22 or newer');
  let up = null;
  try { upstream('0.3'); up = upstream(); add('pixelcore', true, true, `pixelcore ${up.version}`); } catch (e) { add('pixelcore', false, true, e.message, e.hint); }
  add('write', writable(o.cwd ?? process.cwd()) && writable(os.tmpdir()), true, 'current folder and temp folder', 'run from a folder you can write to');
  const ff = ffmpegVersion();
  add('ffmpeg', !!ff, false, ff ? `ffmpeg ${ff}` : 'not found (GIF previews are skipped)', 'optional: install ffmpeg for GIF previews');
  if (o.cpuOnly) {
    add('chrome', true, false, 'skipped (--cpu)');
    add('gpu', true, false, 'skipped (--cpu)');
  } else {
    const chrome = findChrome();
    add('chrome', !!chrome, true, chrome ? `found (${path.basename(chrome)})` : 'not found', 'install Chrome or Edge, or set CHROME=<path to the browser executable>');
    if (chrome && up) {
      const g = await probeGpu(chrome);
      const detail = g.ok ? `backend ${g.backend}${g.tried.length > 1 ? ` (after ${g.tried.filter((t) => !t.ok).map((t) => `${t.backend}: ${t.error}`).join('; ')})` : ''}`
        : g.tried.map((t) => `${t.backend}: ${t.error}`).join('; ');
      // 빌드는 첫 번째 백엔드만 쓴다. 대체값은 사용자가 설정해야 적용된다.
      add('gpu', g.tried[0].ok, true, detail, g.ok ? gpuHint(g.backend) : 'Check Chrome and your graphics driver.');
      checks[checks.length - 1].backend = g.backend;
      checks[checks.length - 1].tried = g.tried;
    } else add('gpu', false, true, 'not probed (no browser)', 'install Chrome or Edge first');
  }
  const ok = checks.every((c) => c.ok || !c.required);
  return { ok, platform: process.platform, checks };
}
