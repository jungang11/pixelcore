#!/usr/bin/env node
// pxa — Pixelcore for Unity asset pipeline CLI (Node >= 22, no dependencies). Contract: Docs/Project/05_DATA_CONTRACTS.md §7.
//
//   pxa doctor [--cpu] [--json]                    environment (Node, pixelcore, Chrome/Edge, GPU backend, ffmpeg)
//   pxa init [dir] [--unity <folder in Assets>] [--update-engine] [--engine 0.3|0.4]   create a workspace, pin (or re-pin) the engine
//   pxa status · examples · watch [--no-gpu] · agents                what there is, what can be copied, build at every save, the guide for AI agents
//   pxa new character <id> [--style <id>]          spec template assets/<id>/asset.json
//   pxa new --from <example> <id>                  a copy of an example (character, vfx, prop, scene)
//   pxa build [<id>…] [--all] [--rebuild] [--force] [--adopt] [--no-write] [--json]   (unchanged inputs: "up to date")
//   pxa check [<id>…] [--all] [--json]             gates only, writes nothing
//   pxa preview <id> [--scale <n>] [--no-gif] [--json]
//   pxa look <id>… [--frames idle.side.0,attack.side.*] [--scale <n>] [--out <png>]   chosen frames, big, on one line
//   pxa rig <id> [--view side|front|back] [--anchor neck|head|chest|hip|hand]         the bare figure as text with a ruler
//   pxa engine status | update [<id>…] [--accept] [--json]   pinned engine vs the pixelcore skill, golden compare
// Global: -C <workspace dir> (default: the folder with pxa.project.json at or above the current one).
// Exit codes: 0 ok · 1 gate or render failure · 2 usage or schema error · 3 environment · 4 output conflict.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PxaError, EXIT, PXA_VERSION, isId, scrub, scrubDeep } from './lib/util.mjs';
import { scrubRoots } from './lib/engine.mjs';

/** Node major >= 22 (kept here, not in env.mjs, so the check runs before any heavier import) */
export const nodeOk = (v) => Number(String(v).split('.')[0]) >= 22;

const HELP = `pxa ${PXA_VERSION} — procedural 2D game assets on the pixelcore engine (independent project, not affiliated with pixelcore)

  --verbose on build / trace shows timing, quality and per-frame details. --json always includes full data.
  pxa doctor [--cpu] [--json]                     check Node, pixelcore, Chrome/Edge + GPU backend, ffmpeg
  pxa init [dir] [--unity <folder in Assets>] [--update-engine] [--engine 0.3|0.4]
                                                  pin pixelcore (new workspaces use 0.4 with PXA patches);
                                                  --update-engine re-pins it from the current pixelcore skill
  pxa status [--json]                             every asset: type, up to date / changed / not built / failed
  pxa extras comfy guide.png --prompt prompt.txt --out result.png (--url http://127.0.0.1:8188 | --folder ComfyUI [--python python]) [--seed 1] [--tries 3] [--ignore-gpu-busy]
  pxa extras list | status | install matte [--yes] | remove matte [--yes] | run matte input.png mask.png
  pxa examples [--json]                           what comes with pxa and can be copied
  pxa new --from <example> <id> [--style <id>]    a new asset as a copy of an example
  pxa new character <id> [--style <id>]           write assets/<id>/asset.json from the template
  pxa watch [--no-gpu]                            build each asset when its spec, module or style is saved
  pxa agents                                      write the guide for AI agents into the Unity project's AGENTS.md
  pxa build [<id>…] | --all [--rebuild] [--force] [--adopt] [--no-write] [--json]
                                                  assets whose inputs and outputs did not change since
                                                  their last build are skipped ("up to date");
                                                  --rebuild renders them again
  pxa check [<id>…] | --all [--json]              render and run the gates, write nothing
  pxa preview <id> [--scale <n>] [--no-gif]       build/<id>.preview.png (1x + 4x), .preview.gif with ffmpeg
  pxa ask "request" --url http://127.0.0.1:11434 [--model qwen3.5:4b] [-C work]
  pxa guide <id> [--actions walk:4,tool:4] [--view side|front|back] [--proportion big|normal|small] [--body regular|stout] [--character "a baker"] [--tool "a paddle"] [--tool-shape rod|blade|head|long] [--ground "#ff00ff"]
  pxa trace <id> --sheet result.png --guide build/<id>.guide.json
  pxa trace <id> --sheet poses.png --actions idle:2,walk:6,tool:4 [--height 48] [--skin "#ffc398"]
                 [--view side,front,back] [--grid 2x4 | --boxes "x,y,w,h;..."] [--mask mask.png]
                 [--kind human|object] [--exact] [--ppu 16] [--tier lo|hi|hd]
  pxa trace <id> [--only <name.view,…>] [--force] [--palette] [--no-write] [--accept]
                                                  a pose picture → true pixels as text frames (assets/<id>/trace.json)
                                                  --palette replaces the style even when shared
  pxa look <id>… [--frames <list>] [--scale <n>] [--out <png>]
                                                  chosen frames side by side, feet on one line (idle.side.0,
                                                  attack.side.2-6, walk); default: a short overview
  pxa rig <id> [--view <v>] [--anchor <joint>]    the bare figure as text with a ruler from a joint: where a
                                                  hand-placed drawing (body.patches) goes
  pxa engine status [--json]                      pinned engine vs the current pixelcore skill, stale outputs
  pxa engine update [<id>…] [--accept] [--json]   build with the current skill in a temp copy and compare the
                                                  pixels with the outputs; --accept re-pins the engine

  -C <dir>   workspace folder (default: nearest pxa.project.json upwards)
  exit: 0 ok, 1 gate/render failure, 2 usage/schema, 3 environment, 4 output conflict (hand-edited files)`;

/** minimal flag parser: --flag, --key value, -C value; everything else positional */
export function parseArgs(argv) {
  const VALUE = new Set(['--engine', '--model','--character','--tool','--tool-shape','--tries','--body', '--url', '--folder', '--python', '--prompt', '--seed', '--guide', '--ground', '--proportion', '--grid', '--boxes', '--kind', '--ppu', '--tier', '--mask', '--sheet', '--actions', '--height', '--skin', '--only', '--unity', '--style', '--from', '--scale', '--frames', '--out', '--cols', '--view', '--anchor', '-C']);
  const BOOL = new Set(['--ignore-gpu-busy', '--verbose', '--yes', '--exact', '--json', '--all', '--force', '--adopt', '--no-write', '--cpu', '--no-gif', '--no-gpu', '--update-engine', '--rebuild', '--accept', '--palette', '--help', '-h', '--version']);
  const pos = [], flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (VALUE.has(a)) {
      if (i + 1 >= argv.length) throw new PxaError(`${a} needs a value`, EXIT.USAGE);
      flags[a.replace(/^-+/, '')] = argv[++i];
    } else if (a.startsWith('--') && a.includes('=') && VALUE.has(a.slice(0, a.indexOf('=')))) {
      flags[a.slice(2, a.indexOf('='))] = a.slice(a.indexOf('=') + 1);
    } else if (BOOL.has(a)) flags[a.replace(/^-+/, '')] = true;
    else if (a.startsWith('-')) throw new PxaError(`unknown option ${a}`, EXIT.USAGE, { hint: 'pxa --help' });
    else pos.push(a);
  }
  return { cmd: pos.shift(), pos, flags };
}

const fmtMs = (m) => `engine ${m.engine}ms · spec ${m.spec}ms · render ${m.render}ms (+verify ${m.verify}) · gates ${m.gates}ms · encode ${m.encode}ms · write ${m.write}ms`;

async function main(argv) {
  const { cmd, pos, flags } = parseArgs(argv);
  const json = !!flags.json;
  const out = (obj, lines) => { if (json) process.stdout.write(JSON.stringify(obj, null, 2) + '\n'); else for (const l of lines) console.log(l); };
  const wsDir = async () => {
    const { findWorkspace } = await import('./lib/spec.mjs');
    return flags.C ? path.resolve(flags.C) : findWorkspace(process.cwd());
  };

  if (flags.version) { out({ ok: true, version: PXA_VERSION }, [PXA_VERSION]); return EXIT.OK; }
  if (!cmd || flags.help || flags.h || cmd === 'help') {
    const code = cmd || flags.help || flags.h ? EXIT.OK : EXIT.USAGE;
    out({ ok: code === EXIT.OK, exit: code, help: HELP }, [HELP]);
    return code;
  }
  // every command needs Node 22+ (built-ins only: node:test, fs.cpSync, …); help and version work anywhere
  if (!nodeOk(process.versions.node)) throw new PxaError(`Node ${process.versions.node} is too old: pxa needs Node 22 or newer`, EXIT.ENV, { hint: 'install Node 22 LTS or newer' });

  const ids = cmd === 'new' ? pos.slice(-1) : ['trace','guide','build','check','look'].includes(cmd) ? pos : [];
  for (const id of ids) {
    const fixed = id.replaceAll('-', '_');
    if (fixed !== id && isId(fixed)) throw new PxaError(`Invalid asset id "${id}": use underscores instead of hyphens. Try "${fixed}".`, EXIT.USAGE);
  }
  if (cmd === 'extras') {
    if (pos[0] === 'comfy') {
      const { comfy } = await import('../extras/comfy.mjs');
      const result = await comfy(pos.slice(1), flags);
      out({ok:true,...result},result.lines);
      return EXIT.OK;
    }
    const { extras } = await import('../extras/index.mjs');
    const r = await extras(pos, flags);
    out({ ok: true, ...r }, r.lines);
    return EXIT.OK;
  }

  if (cmd === 'doctor') {
    const { doctor } = await import('./lib/env.mjs');
    const r = await doctor({ cpuOnly: !!flags.cpu });
    out(r, [
      ...r.checks.map((c) => `${c.ok ? 'ok  ' : c.required ? 'FAIL' : 'warn'}  ${c.id.padEnd(9)} ${c.detail}${c.hint ? `  → ${c.hint}` : ''}`),
      `doctor: ${r.ok ? 'PASS' : 'FAIL'}${flags.cpu ? ' (CPU path only)' : ''}`,
    ]);
    return r.ok ? EXIT.OK : EXIT.ENV;
  }

  if (cmd === 'init') {
    const { initWorkspace } = await import('./lib/workspace.mjs');
    const r = initWorkspace(pos[0] ?? '.', { unity: flags.unity, engine: flags.engine, updateEngine: !!flags['update-engine'] });
    out({ ok: true, done: r.done, notes: r.notes }, [...r.done, ...r.notes.map((n) => `note: ${n}`), 'init: done']);
    return EXIT.OK;
  }

  if (cmd === 'status') {
    const { status } = await import('./lib/studio.mjs');
    const r = status(await wsDir()), n = (s) => r.assets.filter((a) => a.state === s).length;
    out({ ok: true, ...r }, [...r.assets.map((a) => `${a.state.padEnd(11)} ${a.type.padEnd(10)} ${a.id}${a.error ? `  ${a.error}` : ''}`),
      `${r.assets.length} asset(s): ${['up to date', 'changed', 'not built', 'failed', 'broken'].filter(n).map((s) => `${n(s)} ${s}`).join(', ') || 'none yet (pxa examples, pxa new --from)'}`]);
    return EXIT.OK;
  }

  if (cmd === 'examples') {
    const { examples } = await import('./lib/studio.mjs');
    const list = examples().map(({ id, type, style }) => ({ id, type, style }));
    out({ ok: true, examples: list }, list.map((e) => `${e.type.padEnd(10)} ${e.id.padEnd(18)} style ${e.style}`));
    return EXIT.OK;
  }

  if (cmd === 'watch') {
    const { watch } = await import('./lib/studio.mjs');
    await watch(await wsDir(), { log: (l) => console.log(l), gpu: !flags['no-gpu'] });
    return EXIT.OK;
  }

  if (cmd === 'agents') {
    const { writeAgents } = await import('./lib/studio.mjs');
    const r = writeAgents(await wsDir());
    out({ ok: true, done: r.done }, r.done);
    return EXIT.OK;
  }

  if (cmd === 'new' && flags.from) {
    if (!pos.length || pos.length > 2) throw new PxaError('usage: pxa new --from <example> <id> [--style <id>]', EXIT.USAGE);
    const { newFrom } = await import('./lib/studio.mjs');
    const id = pos.at(-1), r = newFrom(await wsDir(), pos.length === 2 ? pos[0] : null, id, flags.from, { style: flags.style });
    out({ ok: true, ...r }, [...r.files.map((f) => `created ${f}`), `next: edit it, then pxa build ${id}`]);
    return EXIT.OK;
  }

  if (cmd === 'new') {
    if (pos.length !== 2) throw new PxaError('usage: pxa new character <id> [--style <id>], or pxa new --from <example> <id>', EXIT.USAGE);
    const { newAsset } = await import('./lib/workspace.mjs');
    const r = newAsset(await wsDir(), pos[0], pos[1], { style: flags.style });
    out({ ok: true, file: r.file }, [`created ${r.file}`, `next: edit it, then pxa build ${pos[1]}`]);
    return EXIT.OK;
  }

  if (cmd === 'build' || cmd === 'check') {
    const { build } = await import('./lib/build.mjs');
    const check = cmd === 'check';
    const r = await build(await wsDir(), pos, { all: !!flags.all, force: !!flags.force, adopt: !!flags.adopt, rebuild: !!flags.rebuild, write: check || flags['no-write'] ? false : true, report: true });
    const lines = [];
    for (const x of r.results) {
      if (!check && !flags['no-write'] && x.ok && x.type !== 'scene') {
        try {
          x.sample = await (await import('./lib/preview.mjs')).quickView(r.ws, x);
          if (x.sample) lines.push(`     ${x.id}  1× + 4× → ${x.sample}`);
        } catch (e) { lines.push(`     warn: ${x.id} sample unavailable (${e.code ?? 'png'}). pxa preview ${x.id} --no-gif`); }
      }
      if (x.status === 'up to date') { lines.push(`ok   ${x.id}  up to date`); continue; }
      if (x.size) {
        const passed = x.gates.filter((g) => g.ok).length;
        lines.push(`${x.ok ? 'ok  ' : 'FAIL'} ${x.id}  ${x.size[0]}x${x.size[1]}  ${x.rows} rows ${x.frames} frames  gates ${passed}/${x.gates.length}  ${x.status ?? ''}`);
        if (flags.verbose) lines.push(`     ${fmtMs(x.ms)} · total ${x.ms.total}ms`);
        if (x.quality) {
          const q = Object.entries(x.quality.q).sort(([a], [b]) => a.slice(1) - b.slice(1));
          if (flags.verbose) lines.push(`     quality (advisory, non-blocking · ${x.quality.tier}/${x.quality.proportion}): ${q.map(([k, v]) => `${k} ${v.ok ? 'ok' : 'MISS'}`).join(' · ')}`);
          const misses = x.warnings.filter(w => w.startsWith('quality '));
          for (const w of misses) lines.push('     advisory: ' + w);
          const eyes = x.quality.q.S11;
          if (eyes?.firstMissed) lines.push(`     S11 eye candidates ${eyes.found}/${eyes.tested}, first missed ${eyes.firstMissed}`);
          if (flags.verbose) for (const [key, m] of q.filter(([, v]) => v.frame && (!v.ok || v.peak > 1.5)).slice(0, 3)) {
            lines.push(`     ${key} ${m.frame} (${m.at.join(',')}) ${m.peak ?? m.value}  want ${m.want}`);
          }
        }
        if (x.scene) {   // M3 scenes: elements, recompose error vs the full render, texture memory
          const R = x.scene.recompose, M = x.scene.memory;
          lines.push(`     scene: ${x.scene.elements.length} elements · recompose ${R.pctDifferMean.toFixed(3)} % px differ (max ${R.pctDifferMax.toFixed(3)} %, >8: ${R.pctOver8Mean.toFixed(3)} %) · ${M.mb} MB (full sequence ${M.fullSequenceMB} MB)`);
        }
      } else lines.push(`FAIL ${x.id}`);
      if (x.error) lines.push(`     ${x.error}`);
      for (const d of (x.details ?? []).slice(0, 6)) lines.push(`     ${d}`);
      if (x.hint) lines.push(`     → ${x.hint}`);
      const ws = x.warnings.filter((w) => !w.startsWith('quality '));
      for (const w of ws.slice(0, 3)) lines.push(`     warn: ${w}`);
    }
    const skipped = r.results.filter((x) => x.status === 'up to date').length;
    if (r.results.length > 1) lines.push(`${cmd}: ${r.results.filter((x) => x.ok).length}/${r.results.length} ok${skipped ? ` (${skipped} up to date)` : ''}`);
    out({ ok: r.exit === EXIT.OK, exit: r.exit, results: r.results }, lines);
    return r.exit;
  }

  if (cmd === 'preview') {
    if (pos.length !== 1) throw new PxaError('usage: pxa preview <id> [--scale <n>] [--no-gif]', EXIT.USAGE);
    const scale = flags.scale === undefined ? 4 : Number(flags.scale);
    if (!Number.isInteger(scale) || scale < 1 || scale > 16) throw new PxaError('--scale wants an integer 1..16', EXIT.USAGE);
    const { preview } = await import('./lib/build.mjs');
    const r = await preview(await wsDir(), pos[0], { scale, gif: !flags['no-gif'] });
    out({ ok: true, ...r }, [
      ...r.files.map((f) => `wrote ${f}`),
      ...(r.gif || r.still || flags['no-gif'] ? [] : [`gif skipped (${r.ffmpeg ? 'ffmpeg failed' : 'ffmpeg not found'})`]),
      ...(r.failed.length ? [`gates failing: ${r.failed.join(', ')} (preview written anyway)`] : []),
    ]);
    return EXIT.OK;
  }

  if (cmd === 'ask') {
    const { ask } = await import('../guide/ask.mjs');
    const result = await ask(await wsDir(), pos, flags);
    out({ ok: true, ...result }, [result.id+' '+result.actions, result.image, result.prompt, result.layout]);
    return EXIT.OK;
  }

  if (cmd === 'guide') {
    if (pos.length !== 1) throw new PxaError('pxa guide <id> --actions idle:2,walk:6');
    const { guide } = await import('../guide/index.mjs');
    const dir = await wsDir(), { png } = await (await import('./lib/engine.mjs')).loadEngine(dir);
    const result = guide(dir, pos[0], png, flags);
    out({ ok: true, ...result }, [result.image, result.prompt, result.layout, result.hint].filter(Boolean));
    return EXIT.OK;
  }
  if (cmd === 'trace') {
    if (pos.length !== 1) throw new PxaError('usage: pxa trace <id> [--only <name,…>] [--force] [--palette]', EXIT.USAGE);
    const dir = await wsDir(), { traceAsset, startSheet } = await import('./lib/trace.mjs'), { loadWorkspace } = await import('./lib/spec.mjs');
    const { png } = await (await import('./lib/engine.mjs')).loadEngine(dir);
    if (flags.guide !== undefined) {
      const { readGuide } = await import('../guide/index.mjs');
      Object.assign(flags, readGuide(dir, flags));
    }
    if (flags.sheet !== undefined && (flags.force || flags.only || flags.palette || flags['no-write'])) throw new PxaError('--sheet creates a new asset. Use --only, --palette, --no-write or --force only on an existing trace.', EXIT.USAGE);
    if (flags.sheet === undefined && [flags.actions, flags.height, flags.skin, flags.mask, flags.grid, flags.boxes, flags.view, flags.kind, flags.ppu, flags.tier, flags.exact].some(v => v !== undefined)) throw new PxaError('This option requires --sheet.', EXIT.USAGE);
    const r = flags.sheet !== undefined ? await startSheet(loadWorkspace(dir), pos[0], png, flags)
      : await traceAsset(loadWorkspace(dir), pos[0], png, { noWrite: !!flags['no-write'], accept: !!flags.accept, only: flags.only?.split(','), force: !!flags.force, palette: !!flags.palette });
    const stats = (r.stats ?? []).map(f => f.line);
    const detail = flags.verbose ? stats : stats.filter(line => line.includes(' → '));
    if (detail.length < stats.length) detail.push(`${stats.length} frames checked. Use --verbose for all frame metrics.`);
    out({ ok: true, ...r }, [...r.said, ...detail, `cell ${r.cell.join('x')}, pivot ${r.pivot.join(',')}: pxa build ${pos[0]}`]);
    return EXIT.OK;
  }

  if (cmd === 'look') {
    if (!pos.length) throw new PxaError('usage: pxa look <id>… [--frames <list>] [--scale <n>] [--out <png>]', EXIT.USAGE);
    const num = (n, d, hi) => { const v = flags[n] === undefined ? d : Number(flags[n]); if (v !== undefined && (!Number.isInteger(v) || v < 1 || v > hi)) throw new PxaError(`--${n} wants an integer 1..${hi}`, EXIT.USAGE); return v; };
    const { look } = await import('./lib/look.mjs');
    const r = await look(await wsDir(), pos, { frames: flags.frames, scale: num('scale', 3, 16), cols: num('cols', undefined, 64), out: flags.out });
    const rows = Array.from({ length: Math.ceil(r.frames.length / r.cols) }, (_, i) => `row ${i}: ${r.frames.slice(i * r.cols, (i + 1) * r.cols).join('  ')}`);
    out({ ok: true, ...r }, [`wrote ${r.file} (${r.width}x${r.height})`, ...rows]);
    return EXIT.OK;
  }

  if (cmd === 'rig') {
    if (pos.length !== 1) throw new PxaError('usage: pxa rig <id> [--view <v>] [--anchor <joint>]', EXIT.USAGE);
    const { rig } = await import('./lib/look.mjs');
    const r = await rig(await wsDir(), pos[0], { view: flags.view, anchor: flags.anchor });
    out({ ok: true, ...r }, [
      `${r.id} ${r.view}, ${r.height} px tall; columns and rows count from the ${r.anchor} joint, facing right`,
      `joints: ${Object.entries(r.joints).map(([n, [x, y]]) => `${n} ${x},${y}`).join('  ')}`,
      `parts: ${Object.entries(r.legend).map(([a, b]) => `${a} ${b}`).join('  ')}  # outline`, ...r.lines]);
    return EXIT.OK;
  }

  if (cmd === 'engine') {
    const sub = pos.shift();
    const short = (h) => (h ? h.replace(/^sha256:/, '').slice(0, 12) : 'none');
    const fileLine = (f) => {
      const all = [...f.changed, ...f.added.map((x) => `+${x}`), ...f.removed.map((x) => `-${x}`)];
      return `${all.length} engine file(s) differ: ${all.slice(0, 6).join(', ')}${all.length > 6 ? ', …' : ''}`;
    };
    if (sub === 'status') {
      if (pos.length) throw new PxaError('usage: pxa engine status [--json]', EXIT.USAGE);
      const { engineStatus } = await import('./lib/engine-cmd.mjs');
      const r = engineStatus(await wsDir());
      const O = r.outputs;
      out({ ok: true, ...r }, [
        `pinned  pixelcore ${r.pinned.version}  ${short(r.pinned.hash)}${r.pinned.edited ? `  (EDITED: pxa.project.json records ${short(r.pinned.recorded)})` : ''}`,
        `skill   pixelcore ${r.skill.version}  ${short(r.skill.hash)}`,
        r.current ? 'engine: current (the pinned engine is the skill\'s)'
          : r.pinned.edited && r.skill.hash === r.pinned.recorded
            ? `engine: the pinned copy was edited (the skill is the recorded engine), ${fileLine(r.files)}  → pxa init --update-engine restores it`
            : `engine: update available, ${fileLine(r.files)}  → pxa engine update`,
        `outputs: ${O.built}/${O.assets} built${O.otherEngine.length ? `, ${O.otherEngine.length} with another engine (${O.otherEngine.slice(0, 6).join(', ')})  → pxa build --all` : ', all with the pinned engine'}${O.notBuilt.length ? `, not built: ${O.notBuilt.slice(0, 6).join(', ')}` : ''}`,
      ]);
      return EXIT.OK;
    }
    if (sub === 'update') {
      const { engineUpdate } = await import('./lib/engine-cmd.mjs');
      const r = await engineUpdate(await wsDir(), pos, { accept: !!flags.accept });
      if (r.current) { out({ ok: true, ...r }, [`engine: current (pixelcore ${r.pinned.version}); nothing to compare`]); return EXIT.OK; }
      const lines = [`pinned pixelcore ${r.pinned.version} ${short(r.pinned.hash)} → skill pixelcore ${r.skill.version} ${short(r.skill.hash)}; ${fileLine(r.files)}`];
      for (const a of r.assets) {
        const list = (xs) => xs.slice(0, 4).join(', ') + (xs.length > 4 ? ', …' : '');
        const what = a.status === 'same' ? 'same pixels'
          : a.status === 'differs' ? (a.sprites !== undefined
            ? `${a.differ.length}/${a.sprites} sprites differ${a.differ.length ? ` (${list(a.differ)})` : ''}${a.added?.length ? `, ${a.added.length} new` : ''}${a.removed?.length ? `, ${a.removed.length} gone` : ''}`
            : `${a.differ.length}/${a.textures} textures differ${a.differ.length ? ` (${list(a.differ)})` : ''}${a.removed?.length ? `, ${a.removed.length} gone` : ''}`)
          : `${a.status}: ${a.detail}`;
        lines.push(`${a.status === 'failed' ? 'FAIL' : a.status === 'same' ? 'same' : a.status === 'differs' ? 'diff' : 'skip'} ${a.id.padEnd(12)} ${what}${a.note ? ` (${a.note})` : ''}`);
      }
      const n = r.assets.filter((a) => a.status === 'differs').length;
      lines.push(r.accepted ? `engine update: re-pinned pixelcore ${r.skill.version}; ${n} asset(s) change on the next pxa build --all`
        : r.refused ? 'engine update: NOT re-pinned (an asset fails with the new engine; fix it or stay on the pinned engine)'
          : `engine update: ${n} of ${r.assets.length} asset(s) would change; nothing changed (--accept re-pins .pxa/engine)`);
      out({ ok: r.exit === EXIT.OK, ...r }, lines);
      return r.exit;
    }
    throw new PxaError('usage: pxa engine status | update [<id>…] [--accept]', EXIT.USAGE);
  }

  throw new PxaError(`unknown command "${cmd}"`, EXIT.USAGE, { hint: 'pxa --help' });
}

/** messages never hold absolute paths: workspace, engine, pxa and home folders become placeholders (05 §7) */
function rootsFor(argv) {
  const i = argv.indexOf('-C');
  const ws = i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : undefined;
  return [...scrubRoots(ws), [process.cwd(), '.']];
}

/** true when this file is the script node was started with (symlinks and junctions resolved) */
function invokedAsScript() {
  if (!process.argv[1]) return false;
  const real = (p) => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };
  const a = real(process.argv[1]), b = real(fileURLToPath(import.meta.url));
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (invokedAsScript()) {
  const argv = process.argv.slice(2);
  const json = argv.includes('--json');
  const roots = rootsFor(argv);
  const write = process.stdout.write.bind(process.stdout);
  // scrub everything the CLI prints (results, errors, hints, doctor details)
  process.stdout.write = (chunk, ...rest) => write(typeof chunk === 'string' ? scrub(chunk, roots) : chunk, ...rest);
  main(argv).then((code) => {
    process.exitCode = code;
    // doctor: a browser killed after a failed GPU backend can leave its DevTools socket closing for ~30 s; do not wait
    if (argv[0] === 'doctor') process.stdout.write('', () => process.exit(code));
  }, (e) => {
    const code = e instanceof PxaError ? e.code : 1;
    const err = scrubDeep({ ok: false, exit: code, error: e.message, details: e.details, hint: e.hint }, roots);
    if (json) process.stdout.write(JSON.stringify(err, null, 2) + '\n');
    else {
      console.error(`pxa: ${err.error}`);
      for (const d of (err.details ?? []).slice(0, 12)) console.error(`  ${d}`);
      if (err.hint) console.error(`  → ${err.hint}`);
      if (!(e instanceof PxaError)) console.error(scrub(String(e.stack), roots));
    }
    process.exitCode = code;
  });
}
