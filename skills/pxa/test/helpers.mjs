// Test helpers: temporary workspaces (OS temp folder, never the repository) and a CLI runner.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { initWorkspace } from '../scripts/lib/workspace.mjs';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, '../../..');
export const PXA = path.join(REPO, 'skills/pxa/scripts/pxa.mjs');

const made = [];
process.on('exit', () => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

export function tmpDir(tag) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), `pxa-test-${tag}-`));
  made.push(d);
  return d;
}

/** copy examples/<name> to a temp folder and pin the engine there */
export function exampleWorkspace(name = 'sd-hero', edit, engine) {
  const d = path.join(tmpDir(name), 'ws');
  fs.cpSync(path.join(REPO, 'examples', name), d, { recursive: true, filter: (s) => !/[\\/](\.pxa|build)([\\/]|$)/.test(s.slice(path.join(REPO, 'examples', name).length)) });
  if (edit) edit(d);
  initWorkspace(d, { engine });
  return d;
}

/**
 * the example workspace with the first hd roster (option-drawn characters without body.patches) in place of the
 * hand-drawn cast of today: they exercise the detail pass (armour, beard, hunch, skirt, mug, …) and keep its pixels fixed
 */
export const hdWorkspace = (edit) => exampleWorkspace('sd-hero', (d) => {
  const dir = path.join(HERE, 'fixtures/hd-roster');
  for (const f of fs.readdirSync(dir)) fs.copyFileSync(path.join(dir, f), path.join(d, 'assets', f.replace('.json', ''), 'asset.json'));
  if (edit) edit(d);
});

export const readJSON = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
export const writeJSON = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 2) + '\n');

export function cli(args, o = {}) {
  const r = spawnSync(process.execPath, [o.script ?? PXA, ...args], { cwd: o.cwd ?? REPO, encoding: 'utf8', env: { ...process.env, ...(o.env ?? {}) } });
  return { code: r.status, out: r.stdout, err: r.stderr, json: () => JSON.parse(r.stdout) };
}
