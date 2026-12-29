import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { PxaError, EXIT } from '../scripts/lib/util.mjs';

const here = fileURLToPath(new URL('.', import.meta.url));
const version = '493cb60893f47441b26ec4fb9a306bce9e342982';
const digest = 'f15622d853e8260172812b657053460e20806f04b9e05147d49af7bed31a6e99';
const url = 'https://huggingface.co/skytnt/anime-seg/resolve/' + version + '/isnetis.onnx';
const summary = 'matte — illustration foreground mask, CPU only, no GPU. Python 3.11–3.13 + venv/pip. Download ~230 MB (176 MB model). SkyTNT anime-seg weights: Apache-2.0, commercial use allowed subject to license. Runtime licenses: references/extras.md';

function execute([cmd, ...args]) {
  const r = spawnSync(cmd, args, { windowsHide: true, encoding: 'utf8', timeout: 900000 });
  if (r.status !== 0) throw new PxaError('Extra failed: ' + (r.error?.message ?? r.stderr.slice(-1000)), EXIT.ENV);
}

// 테스트는 별도 홈과 가짜 실행기로 같은 경로 검사를 거친다.
export function extras(pos, flags = {}, { home = os.homedir(), run = execute } = {}) {
  const [action = 'list', name, input, output] = pos;
  if ((action !== 'list' && action !== 'status' && name !== 'matte') || (name && name !== 'matte') ||
      !['list','status','install','remove','run'].includes(action) || pos.length > (action === 'run' ? 4 : 2))
    throw new PxaError('pxa extras list | status | install matte | remove matte | run matte input.png mask.png');
  const root = path.resolve(home, '.pxa', 'extras'), dir = path.join(root,'matte');
  const marker = path.join(dir,'.pxa-matte'), model = path.join(dir,'isnetis.onnx');
  const win = process.platform === 'win32', py = path.join(dir,win?'Scripts/python.exe':'bin/python');
  const helper = path.join(here,'matte.py');
  const steps = [
    [win?'python':'python3','-I','-m','venv',dir],
    [py,'-I','-m','pip','--isolated','--disable-pip-version-check','--no-cache-dir','install','--only-binary=:all:','--require-hashes','-r',path.join(here,'matte-lock.txt')],
    [py,'-I',helper,'fetch',model,digest,url],
  ];
  for (const f of [path.dirname(root),root,dir,marker])
    if (fs.lstatSync(f,{throwIfNoEntry:false})?.isSymbolicLink()) throw new PxaError('Refusing linked extra path: '+f,EXIT.CONFLICT);
  const exists = fs.existsSync(dir), owned = fs.existsSync(marker) && fs.readFileSync(marker,'utf8') === version;
  const ready = owned && fs.existsSync(path.join(dir,'.ready')) && fs.existsSync(py) && fs.existsSync(model);
  const status = ready ? 'installed' : exists ? 'incomplete' : 'absent';
  const lines = [summary, 'matte '+status+' · '+dir];
  if (action === 'list' || action === 'status')
    lines.push('comfy — bring a ComfyUI URL or NVIDIA + installed Python environment. FLUX.2 Klein 4B (Apache-2.0), manual weights ~8.26 GB. See references/generators/comfyui.md.');
  if (action === 'run') {
    if (!ready) throw new PxaError('Run pxa extras install matte --yes first.',EXIT.ENV);
    if (!input || !output) throw new PxaError('pxa extras run matte input.png mask.png');
    const base = flags.C ?? '.', src = path.resolve(base,input), dest = path.resolve(base,output);
    if (fs.existsSync(dest)) throw new PxaError('Mask already exists: '+dest,EXIT.CONFLICT);
    run([py,'-I',helper,'mask',model,digest,src,dest]);
    lines.push('Mask written: '+dest+'. Use trace --mask '+JSON.stringify(output));
  } else if (action === 'install' && !ready) {
    if (exists) throw new PxaError('Extra directory exists. Check ownership before removing: '+dir,EXIT.CONFLICT);
    lines.push(...steps.map(args=>args.map(s=>JSON.stringify(s)).join(' ')));
    if (!flags.yes) lines.push('Plan only. Add --yes to install.');
    else {
      fs.mkdirSync(root,{recursive:true}); fs.mkdirSync(dir);
      fs.writeFileSync(marker,version,{flag:'wx'});
      for (const step of steps) run(step);
      fs.writeFileSync(path.join(dir,'.ready'),version,{flag:'wx'});
      lines.push('Installed matte.');
    }
  } else if (action === 'remove' && exists) {
    if (!owned) throw new PxaError('Refusing to remove an unowned directory: '+dir,EXIT.CONFLICT);
    if (!flags.yes) lines.push('Plan only. Add --yes to remove '+dir);
    else {
      fs.rmSync(dir,{recursive:true});
      lines.push('Removed matte.');
    }
  }
  return {lines};
}
