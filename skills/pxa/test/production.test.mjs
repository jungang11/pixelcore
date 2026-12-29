import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { EventEmitter, once } from 'node:events';
import { tmpDir } from './helpers.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { separate } from '../scripts/lib/separate.mjs';
import { despill } from '../scripts/lib/despill.mjs';
import { frameStats } from '../scripts/lib/frame-stats.mjs';
import { guide } from '../guide/index.mjs';
import { checkGpu, comfy } from '../extras/comfy.mjs';
import * as png from '../../pixelcore/scripts/lib/png.mjs';
import { trace, toRamps, sheetIssues } from '../scripts/lib/trace.mjs';

test('배경이 묻은 테두리만 안쪽 색을 되찾고 보라색 면은 보존한다',()=>{
  const width=32,height=32,ground=[255,0,255],data=Buffer.alloc(width*height*4,Buffer.from([...ground,255]));
  for(let y=4;y<28;y++)for(let x=4;x<28;x++)
    data.set(x===4?[138,10,138]:x<15?[20,20,20]:[99,41,122],4*(y*width+x));
  const cut=separate({width,height,data},ground,.05);
  const at=x=>Array.from(cut.L.slice(3*(width*12+x),3*(width*12+x+1)));
  const purple=at(27), mixed=at(4);
  assert.match(despill(cut,data,ground,false),/corrected 0/);
  assert.deepEqual(at(4),mixed);
  assert.match(despill(cut,data,ground),/corrected [1-9]/);
  assert.deepEqual(at(4),at(6));
  assert.deepEqual(at(27),purple);
});

test('바깥 한 줄의 배경색은 별도 경사가 되지 않고 같은 색의 내부 면은 남는다',()=>{
  const dir=tmpDir('rim'),width=64,height=64,data=Buffer.alloc(width*height*4,Buffer.from([255,0,255,255]));
  const conf={height:32,kind:'object',background:'flood',pixelArt:true,colours:4,despill:true,
    sheets:[{file:'rim.png',standing:54,grid:'1x1',poses:[{name:'item',count:1,from:0}]}]};
  function palette(interior){
    for(let y=5;y<59;y++)for(let x=10;x<54;x++)
      data.set(x===10 || (interior && x>30)?[140,30,140,255]:[30,70,30,255],4*(y*width+x));
    fs.writeFileSync(path.join(dir,'rim.png'),png.encodePNG({width,height,data}));
    return trace(png,dir,conf).colours.length;
  }
  assert.equal(palette(false),1);
  assert.equal(palette(true),2);
});

test('단색 계열 13단계도 경사 규격을 넘지 않는다',()=>{
  const {ramps,keys}=toRamps(Array.from({length:13},(_,i)=>({c:[.2+i*.05,0,0],n:1})));
  assert.equal(Object.keys(keys).length,13);
  assert.equal(ramps.grey.keys.length,12);
  assert.equal(ramps.grey_2.steps,2);
});

test('원색 보정은 새 설정에 한정한다',()=>{
  const dir=tmpDir('red'), width=64,height=64,data=Buffer.alloc(width*height*4);
  for(let y=5;y<59;y++)for(let x=10;x<54;x++)data.set([255,0,0,255],4*(y*width+x));
  fs.writeFileSync(path.join(dir,'red.png'),png.encodePNG({width,height,data}));
  const conf={height:32,kind:'object',background:'flood',pixelArt:true,colours:1,
    sheets:[{file:'red.png',standing:54,grid:'1x1',poses:[{name:'item',count:1,from:0}]}]};
  const red=natural=>Object.values(trace(png,dir,{...conf,natural}).ramps)[0].keys[0];
  assert.notEqual(red(true),red(false));
  assert.notEqual(red(true),'#ff0000');
});

test('도구의 폭 또는 대표 색이 줄면 해당 프레임을 알린다',()=>{
  const frames=['aaaabbbb','aa','aaaaaaaa'].map(row=>({rows:[row],at:[0,0]}));
  const stats=name=>frameStats({name,frames,view:'side'},{a:'r:0',b:'r:1'},{r:{keys:['#ffffff','#888888']}},'human');
  assert.match(stats('tool')[1].line,/missing tool/);
  assert.match(stats('tool')[2].line,/colour lost/);
  assert.doesNotMatch(stats('walk')[1].line,/missing tool/);
  assert.match(stats('walk')[1].line,/stride/);
  frames[1]={rows:['aabb','aabb'],at:[0,-2]};
  const raised=stats('tool')[1].line;
  assert.doesNotMatch(raised,/missing tool/);
  assert.match(raised,/pose or raised foot/);
});

test('밑그림의 아랫줄 모든 칸에 노란 도구와 양손을 넣고 체형을 따로 선택한다',()=>{
  const dir=tmpDir('grip'), options={actions:'walk:4,tool:4'};
  const draw=body=>guide(dir,'pose',png,{...options,body});
  const bytesFor=body=>fs.readFileSync(path.join(dir,draw(body).image));
  assert.deepEqual(bytesFor('normal'),bytesFor('regular'));
  const {image,prompt}=draw('regular');
  const read=()=>png.decodePNG(fs.readFileSync(path.join(dir,image)));
  const {width,data}=read();
  assert.match(fs.readFileSync(path.join(dir,prompt),'utf8'),/All four figures in the lower row/);
  for(let c=0;c<4;c++){
    let yellow=0,hands=0;
    for(let y=320;y<640;y++)for(let x=c*352;x<(c+1)*352;x++){
      const i=(y*width+x)*4;
      if(data[i]===255 && data[i+1]===223)yellow++;
      if(data[i]===255 && data[i+1]===244)hands++;
    }
    assert.ok(yellow>1000 && hands>500);
  }
  draw('stout');
  assert.notDeepEqual(data,read().data);
  assert.throws(()=>draw('invalid'),/body/);
});

test('가짜 ComfyUI에 밑그림 한 장을 보내고 직접 시작한 서버만 종료한다',async t=>{
  const C=tmpDir('comfy');
  initWorkspace(C);
  const {image,prompt}=guide(C,'hero',png,{actions:'walk:4,tool:4'});
  const bytes=fs.readFileSync(path.join(C,image));
  const clean=png.decodePNG(bytes);
  for(let i=0;i<clean.data.length;i+=4)if(clean.data[i]===255 && clean.data[i+1]===223)clean.data[i]=60;
  const accepted=png.encodePNG(clean);
  let graph, upload, uploads=0;
  const api=http.createServer(async(req,res)=>{
    const parts=[];
    for await(const part of req)parts.push(part);
    const raw=Buffer.concat(parts), send=o=>res.end(JSON.stringify(o));
    if(req.url==='/upload/image'){uploads++;upload=raw;return send({name:'test.png'});}
    if(req.url==='/prompt'){graph=JSON.parse(raw).prompt;return send({prompt_id:'job'});}
    if(req.url==='/history/job')return send({job:{outputs:{13:{images:[{filename:'done.png'}]}}}});
    if(req.url.startsWith('/view?'))return res.end(graph[9].inputs.noise_seed===1?bytes:accepted);
    send({});
  }).listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(()=>api.close());
  const url='http://127.0.0.1:'+api.address().port, opts={C,prompt,out:'done.png',url};
  const idle={gpu:async()=>{}};
  const result=await comfy([image],{...opts,tries:2},idle);
  assert.equal(result.attempts,2);
  assert.equal(result.seed,2);
  assert.equal(uploads,1);
  assert.match(result.lines[0],/yellow stick/);
  await assert.rejects(comfy([image],{...opts,out:'bad.png'},idle),/another --seed/);
  assert.ok(!fs.existsSync(path.join(C,'bad.png')));
  await assert.rejects(comfy([image],{...opts,tries:0}),/tries/);
  let checks=0;
  await assert.rejects(comfy([image],{...opts,out:'busy.png',tries:2},{gpu:async()=>{
    if(++checks===2)throw new Error('busy');
  }}),/busy/);
  assert.equal(checks,2);
  await assert.rejects(comfy(['missing.png'],{...opts,out:'missing.png'},idle),/pxa guide/);
  assert.ok(upload.includes(bytes));
  assert.equal(graph[20].inputs.image,'test.png');
  assert.equal(graph[8].inputs.width,1408);
  assert.equal(graph[22].class_type,'ReferenceLatent');
  assert.equal(graph[4].inputs.text,fs.readFileSync(path.join(C,prompt),'utf8').trim());
  assert.deepEqual(fs.readFileSync(path.join(C,opts.out)),accepted);
  await assert.rejects(comfy([image],opts),/exists/);
  const local={C,prompt,seed:2,folder:'fake',out:'local.png'};
  const child=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null,kill(){this.emit('exit');this.stopped=true;}});
  const start=async()=>({child,url});
  await assert.rejects(comfy([image],local,{free:()=>0,start}),/14 GiB/);
  await comfy([image],local,{...idle,free:()=>16*2**30,start});
  assert.ok(child.stopped);
  child.stopped=false;
  let first=true;
  await assert.rejects(comfy([image],{...local,out:'low.png'},{...idle,start,free:()=>first?(first=false,16*2**30):0}),/5 GiB/);
  assert.ok(child.stopped);
});

test('밑그림 시점, 배경, 도구 없는 행과 섞인 행에 맞춘 자연어',()=>{
  const dir=tmpDir('words');
  const prompt=opts=>fs.readFileSync(path.join(dir,guide(dir,'pose',png,opts).prompt),'utf8');
  assert.match(prompt({}),/The four figures in the upper row have empty hands/);
  assert.ok(guide(dir,'hint',png,{character:'요리사'}).hint);
  const s=prompt({actions:'idle:2,run:2',view:'back',ground:'#00cc11',character:'a ranger'});
  assert.match(s,/a ranger.*facing away.*stand still.*run.*#00cc11/s);
  assert.doesNotMatch(s,/stick|tool|yellow|idle:/);
  assert.match(prompt({view:'front',tool:'an axe',actions:'walk:4,tool:4'}),/facing the viewer.*an axe/);
});

test('인물이 더 있거나 줄지은 글자가 보이면 다시 뽑도록 표시한다',()=>{
  const width=200,height=100,data=Buffer.alloc(width*height*4,Buffer.from([255,0,255,255]));
  const box=(x,y,w,h)=>{for(let v=y;v<y+h;v++)for(let u=x;u<x+w;u++)data.set([25,25,25,255],(v*width+u)*4);};
  const inspect=()=>sheetIssues({width,height,data},'1x2','walk:2').join(' ');
  box(12,19,22,65);box(125,19,28,65);
  assert.equal(inspect(),'');
  box(60,19,20,65);
  assert.match(inspect(),/found 3/);
  for(let i=0;i<3;i++)box(25+i*10,4,6,9);
  assert.match(inspect(),/text/);
});

test('GPU 세 표본 평균, 건너뛰기와 메모리 하한',async()=>{
  const samples=[10,30,50], sleep=async()=>{};
  const run=()=>({status:0,stdout:samples.shift()+', 4000\n'});
  await assert.rejects(checkGpu({run,sleep}),/30.0%.*ignore-gpu-busy/);
  assert.equal(samples.length,0);
  await checkGpu({run:()=>({error:{code:'ENOENT'}}),memory:true});
  await checkGpu({run:()=>assert.fail(),ignore:true});
  await checkGpu({run:()=>({status:0,stdout:'29, 4000'}),sleep,memory:true});
  await assert.rejects(checkGpu({run:()=>({status:0,stdout:'88, 1200'}),ignore:true,memory:true}),/3500/);
});
