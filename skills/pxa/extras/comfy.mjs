import {readGuide} from '../guide/index.mjs';
import {sheetIssues} from '../scripts/lib/trace.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {PxaError, EXIT} from '../scripts/lib/util.mjs';
import {loadEngine} from '../scripts/lib/engine.mjs';

const model='flux-2-klein-4b-fp8.safetensors', encoder='qwen_3_4b_fp4_flux2.safetensors', vae='flux2-vae.safetensors';
const fail=msg=>{throw new PxaError(msg,EXIT.ENV);};

function graph(image,text,width,height,seed) {
  const n=(class_type,inputs)=>({class_type,inputs});
  const ref=id=>n('ReferenceLatent',{conditioning:[id,0],latent:['21',0]});
  return {
    1:n('UNETLoader',{unet_name:model,weight_dtype:'default'}),
    2:n('CLIPLoader',{clip_name:encoder,type:'flux2',device:'default'}),
    3:n('VAELoader',{vae_name:vae}),
    4:n('CLIPTextEncode',{clip:['2',0],text}),
    5:n('ConditioningZeroOut',{conditioning:['4',0]}),
    6:n('CFGGuider',{model:['1',0],positive:['22',0],negative:['23',0],cfg:1}),
    7:n('KSamplerSelect',{sampler_name:'euler'}),
    8:n('Flux2Scheduler',{steps:4,width,height}),
    9:n('RandomNoise',{noise_seed:seed}),
    10:n('EmptyFlux2LatentImage',{width,height,batch_size:1}),
    11:n('SamplerCustomAdvanced',{noise:['9',0],guider:['6',0],sampler:['7',0],sigmas:['8',0],latent_image:['10',0]}),
    12:n('VAEDecode',{samples:['11',0],vae:['3',0]}),
    13:n('SaveImage',{images:['12',0],filename_prefix:'pxa'}),
    20:n('LoadImage',{image}),
    21:n('VAEEncode',{pixels:['20',0],vae:['3',0]}),
    22:ref('4'),23:ref('5')
  };
}

// Recent activity matters more than a single idle sample between kernels.
export async function checkGpu({memory=false,ignore=false,run=spawnSync,sleep=wait}={}) {
  if(ignore && !memory)return;
  const samples=[];
  for(let i=0;i<3;i++){
    if(i)await sleep(1000);
    const r=run('nvidia-smi',['--query-gpu=utilization.gpu,memory.free','--format=csv,noheader,nounits'],
      {windowsHide:true,encoding:'utf8',timeout:5000});
    if(r.error?.code==='ENOENT')return;
    if(r.status!==0)fail('Cannot query nvidia-smi. Check the driver before starting ComfyUI.');
    const [load,free]=r.stdout.split('\n')[0].split(',').map(Number);
    if(memory && !(free>=3500))fail('Need 3500 MiB free NVIDIA VRAM before starting ComfyUI.');
    if(ignore)return;
    if(!Number.isFinite(load))fail('GPU utilization unavailable. Check other jobs or pass --ignore-gpu-busy.');
    samples.push(load);
  }
  const avg=samples.reduce((a,b)=>a+b,0)/samples.length;
  if(avg>=30)fail(`GPU busy (${avg.toFixed(1)}% average, threshold 30%). Retry when idle or pass --ignore-gpu-busy.`);
}

async function launch(folder,python) {
  const exe=process.platform==='win32'?'Scripts/python.exe':'bin/python';
  const bin=python || ['venv','.venv','../venv'].map(d=>path.resolve(folder,d,exe)).find(f=>fs.existsSync(f));
  if(!bin || !fs.existsSync(path.join(folder,'main.py')))fail('Expected ComfyUI main.py and a venv. Specify --python if needed.');
  for(const file of ['diffusion_models/'+model,'text_encoders/'+encoder,'vae/'+vae]){
    if(!fs.existsSync(path.join(folder,'models',file)))fail('Missing models/'+file+'. See references/generators/comfyui.md.');
  }
  const probe=net.createServer().listen(0,'127.0.0.1');
  await once(probe,'listening');
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const child=spawn(bin,['main.py','--listen','127.0.0.1','--port',String(port),'--disable-auto-launch',
    '--disable-all-custom-nodes','--reserve-vram','1.5'],{cwd:folder,windowsHide:true,stdio:'ignore'});
  await once(child,'spawn');
  return {child,url:'http://127.0.0.1:'+port};
}

async function stop(child) {
  if(!child || child.exitCode!==null || child.signalCode!==null)return;
  const timer=setTimeout(()=>child.kill('SIGKILL'),20000);
  try {
    const done=once(child,'exit');
    child.kill();
    await done;
  } finally {clearTimeout(timer);}
}

export async function comfy(args,flags,{free=os.freemem,start=launch,gpu=checkGpu}={}) {
  const {folder,url,prompt,out,seed='1',C='.'}=flags;
  const tries=Number(flags.tries??1);
  if(!Number.isInteger(tries)||tries<1||tries>10||!Number.isSafeInteger(+seed+tries-1))throw new PxaError('--tries must be 1..10 with safe integer seeds.');
  if(args.length!==1 || !prompt || !out || !!url===!!folder || !Number.isSafeInteger(+seed) || +seed<0)
    throw new PxaError('extras comfy guide.png --prompt prompt.txt --out result.png (--folder ComfyUI | --url http://127.0.0.1:8188) [--seed 1]');
  if(url && !/^https?:$/.test(new URL(url).protocol))throw new PxaError('Expected HTTP or HTTPS.');
  const output=path.resolve(C,out);
  if(fs.existsSync(output))throw new PxaError('Output exists: '+out,EXIT.CONFLICT);
  if(folder && free()<14*2**30)fail('Need 14 GiB free RAM before starting ComfyUI.');
  for(const f of [args[0],prompt])if(!fs.existsSync(path.resolve(C,f)))
    throw new PxaError('Missing '+f+'. Run pxa guide successfully first and check the workspace (-C).');
  const {png}=await loadEngine(path.resolve(C));
  const bytes=fs.readFileSync(path.resolve(C,args[0])), {width,height}=png.decodePNG(bytes);
  const text=fs.readFileSync(path.resolve(C,prompt),'utf8').trim();
  if(!text || width%16 || height%16)throw new PxaError('Expected prompt text and guide dimensions divisible by 16.');
  const guide=flags.guide??args[0].replace(/\.png$/i,'.json');
  const layout=flags.guide || fs.existsSync(path.resolve(C,guide)) ? readGuide(C,{sheet:args[0],guide}) : null;
  if(!layout && tries>1)throw new PxaError('--tries requires matching guide JSON or --guide layout.json.');
  const local=folder || ['localhost','127.0.0.1','[::1]'].includes(new URL(url).hostname);
  const ignore=!!flags['ignore-gpu-busy'];
  if(local)await gpu({memory:!!folder,ignore});
  const server=folder?await start(path.resolve(folder),flags.python && path.resolve(flags.python)):{url};
  const check=()=>{
    if(server.child && (server.child.exitCode!==null || server.child.signalCode!==null))fail('ComfyUI exited. Check your installation.');
    if(folder && free()<5*2**30)fail('Stopping ComfyUI: less than 5 GiB free RAM.');
  };
  const request=async(route,body)=>{
    check();
    const resp=await fetch(server.url.replace(/\/$/,'')+route,{redirect:'error',signal:AbortSignal.timeout(20000),
      ...(body && {method:'POST',...(body instanceof FormData?{body}:{body:JSON.stringify(body),headers:{'content-type':'application/json'}})})});
    if(!resp.ok)fail('ComfyUI '+route+' HTTP '+resp.status+': '+(await resp.text()).slice(0,400));
    return resp;
  };
  try {
    if(folder){
      const end=Date.now()+180000;
      for(;;){
        check();
        try {await request('/system_stats');break;}
        catch(e){if(Date.now()>end)throw e;await wait(1000);}
      }
    }
    const form=new FormData();
    form.append('image',new Blob([bytes],{type:'image/png'}),'pxa-'+randomUUID()+'.png');
    const {name}=await (await request('/upload/image',form)).json();
    if(!name)fail('ComfyUI upload did not return an image name.');
    const lines=[];
    attempts: for(let i=0;i<tries;i++){
      if(i && local)await gpu({ignore});
      const current=+seed+i;
      const {prompt_id:id}=await (await request('/prompt',{prompt:graph(name,text,width,height,current)})).json();
      if(!id)fail('ComfyUI did not return a prompt id.');
      const deadline=Date.now()+900000;
      while(Date.now()<deadline){
        const job=(await (await request('/history/'+encodeURIComponent(id))).json())[id];
        if(!job){await wait(1000);continue;}
        const image=job.outputs?.['13']?.images?.[0];
        if(job.status?.status_str==='error' || !image?.filename)fail('ComfyUI job failed. Inspect its history: '+id);
        const query=new URLSearchParams({filename:image.filename,subfolder:image.subfolder??'',type:'output'});
        const result=Buffer.from(await (await request('/view?'+query)).arrayBuffer());
        const decoded=png.decodePNG(result);
        if(decoded.width!==width || decoded.height!==height)fail('Returned sheet dimensions differ from guide.');
        const issues=layout?sheetIssues(decoded,layout.grid,layout.actions):[];
        if(issues.length){
          lines.push('Seed '+current+': '+issues.join('. '));
          continue attempts;
        }
        fs.writeFileSync(output,result,{flag:'wx'});
        return {lines:[...lines,'Seed '+current+' passed on attempt '+(i+1)+'. Sheet written: '+out],file:out,seed:current,attempts:i+1};
      }
      fail('ComfyUI timed out after 15 minutes.');
    }
    fail(lines.join(' | ')+'. Retry with another --seed.');
  } finally {await stop(server.child);}
}
