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
import { comfy } from '../extras/comfy.mjs';
import * as png from '../../pixelcore/scripts/lib/png.mjs';
import { trace, toRamps } from '../scripts/lib/trace.mjs';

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
});

test('밑그림의 아랫줄 모든 칸에 노란 도구와 양손을 넣고 체형을 따로 선택한다',()=>{
  const dir=tmpDir('grip'), options={actions:'walk:4,tool:4'};
  const draw=body=>guide(dir,'pose',png,{...options,body});
  const {image,prompt}=draw('regular');
  const read=()=>png.decodePNG(fs.readFileSync(path.join(dir,image)));
  const {width,data}=read();
  assert.match(fs.readFileSync(path.join(dir,prompt),'utf8'),/아랫줄 모든 인물/);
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
  let graph, upload;
  const api=http.createServer(async(req,res)=>{
    const parts=[];
    for await(const part of req)parts.push(part);
    const raw=Buffer.concat(parts), send=o=>res.end(JSON.stringify(o));
    if(req.url==='/upload/image'){upload=raw;return send({name:'test.png'});}
    if(req.url==='/prompt'){graph=JSON.parse(raw).prompt;return send({prompt_id:'job'});}
    if(req.url==='/history/job')return send({job:{outputs:{13:{images:[{filename:'done.png'}]}}}});
    if(req.url.startsWith('/view?'))return res.end(bytes);
    send({});
  }).listen(0,'127.0.0.1');
  await once(api,'listening');
  t.after(()=>api.close());
  const url='http://127.0.0.1:'+api.address().port, opts={C,prompt,out:'done.png',url};
  await comfy([image],opts);
  assert.ok(upload.includes(bytes));
  assert.equal(graph[20].inputs.image,'test.png');
  assert.equal(graph[8].inputs.width,1408);
  assert.equal(graph[22].class_type,'ReferenceLatent');
  assert.equal(graph[4].inputs.text,fs.readFileSync(path.join(C,prompt),'utf8').trim());
  assert.deepEqual(fs.readFileSync(path.join(C,opts.out)),bytes);
  await assert.rejects(comfy([image],opts),/exists/);
  const local={C,prompt,folder:'fake',out:'local.png'};
  const child=Object.assign(new EventEmitter(),{exitCode:null,signalCode:null,kill(){this.emit('exit');this.stopped=true;}});
  const start=async()=>({child,url});
  await assert.rejects(comfy([image],local,{free:()=>0,start}),/14 GiB/);
  await comfy([image],local,{free:()=>16*2**30,start});
  assert.ok(child.stopped);
  child.stopped=false;
  let first=true;
  await assert.rejects(comfy([image],{...local,out:'low.png'},{start,free:()=>first?(first=false,16*2**30):0}),/5 GiB/);
  assert.ok(child.stopped);
});
