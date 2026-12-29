import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli, tmpDir, readJSON } from './helpers.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { figures } from '../scripts/lib/trace.mjs';
import { guide, readGuide } from '../guide/index.mjs';
import * as png from '../../pixelcore/scripts/lib/png.mjs';

test('시점과 머리 크기별 밑그림의 순서, 동작과 여백',()=>{
  const dir=tmpDir('guide');
  for (const [i,view] of ['side','front','back'].entries()) {
    const r=guide(dir,view,png,{view,proportion:['big','normal','small'][i],ground:'#001122',
      actions:'idle:2,walk:4,run:4,tool:4,slash:4,hurt:2,talk:4'});
    const {width,height,data}=png.decodePNG(fs.readFileSync(path.join(dir,r.image)));
    const meta=readJSON(path.join(dir,r.layout));
    assert.equal(meta.cells.length,24);
    assert.equal(meta.view,view);
    const poses=new Set();
    for(let j=0;j<24;j++) {
      const left=j%meta.columns*width/meta.columns,top=Math.floor(j/meta.columns)*height/meta.rows;
      const pixels=[];
      for(let y=0;y<height/meta.rows;y++)for(let x=0;x<width/meta.columns;x++){
        const at=4*((top+y)*width+left+x);
        if (data[at]===0)continue;
        assert.ok(x>5&&x<width/meta.columns-5&&y>5&&y<height/meta.rows-5);
        if(x%5===0&&y%5===0)pixels.push(x,y,data[at]);
      }
      assert.ok(pixels.length);
      if(meta.cells[j].name==='walk')poses.add(JSON.stringify(pixels));
    }
    assert.equal(poses.size,4);
  }
  for(const bad of [{actions:'jump:2'},{view:'left'},{cols:3},{ground:'blue'},{proportion:'x'}])
    assert.throws(()=>guide(dir,'bad',png,bad));
  assert.throws(()=>readGuide(dir,{sheet:'a.png',guide:'build/side.guide.json',grid:'2x4'}));
});

test('결과 배경이 달라지고 막대가 옆 칸을 넘어도 원래 칸에 남는다',()=>{
  const dir=tmpDir('return'), run=(...args)=>cli([...args,'-C',dir,'--json']);
  initWorkspace(dir);
  const g=run('guide','model','--actions','idle:1,tool:1');
  assert.equal(g.code,0,g.err);
  const {layout,prompt}=g.json();
  assert.match(fs.readFileSync(path.join(dir,prompt),'utf8'),/stands still.*empty hands.*holds the tool/);
  const width=160,height=80,data=Buffer.alloc(width*height*4,Buffer.from([250,12,240,255]));
  const dot=(x,y)=>data.set([30,50,75,255],4*(y*width+x));
  for(let y=9;y<69;y++)for(let x=30;x<50;x++){dot(x,y);dot(x+83,y);}
  for(let x=45;x<88;x++)for(let y=41;y<48;y++)dot(x,y);
  dot(95,1);
  fs.writeFileSync(path.join(dir,'result.png'),png.encodePNG({width,height,data}));
  const r=run('trace','model','--sheet','result.png','--guide',layout);
  assert.equal(r.code,0,r.err+r.out);
  const meta=readJSON(path.join(dir,'assets/model/trace.json'));
  assert.equal(meta.sheets[0].standing,60);
  assert.equal(meta.sheets[0].grid,'1x2');
  const frame=name=>fs.readFileSync(path.join(dir,'assets/model/frames/'+name+'.side.txt'),'utf8');
  const span=name=>Math.max(...frame(name).split('\n').slice(2).map(s=>s.replaceAll('.','').length));
  assert.ok(span('idle')>span('tool')+10);
  assert.equal(run('build','model').code,0);
  const text=(...args)=>cli([...args,'-C',dir]);
  assert.match(text('trace','fisher-boy','--sheet','result.png').err,/underscores.*fisher_boy/);
  assert.match(text('trace','model','--no-write','--verbose').out,/foot dx/);
  assert.doesNotMatch(text('build','model').out,/engine .*ms/);
  assert.match(text('build','model','--verbose','--rebuild').out,/engine .*ms/);
});

test('밑그림의 두 자세가 이어지면 나누고 겹친 위치를 알린다',()=>{
  const mask=new Uint8Array(80*40), notes=[];
  for(let y=10;y<30;y++)for(let x=10;x<70;x++)if(x<28||x>=54||y===25)mask[y*80+x]=1;
  const {list}=figures({W:80,H:40,mask},{clean:true,grid:'1x2'},notes);
  assert.equal(list.length,2);
  assert.equal(list[0].x1,39);
  assert.match(notes[0],/Touching.*x=40/);
});

test('도구 끝의 자동 선택, 직접 지정과 여백',()=>{
  const dir=tmpDir('tool-shapes');
  for(const [tool,shape,override] of [['a sword','blade'],['검은 렌치','head'],['a fishing rod','long'],['hammer','rod','rod'],['a spoon','rod']]){
    const r=guide(dir,'item',png,{tool,actions:'tool:4,slash:4','tool-shape':override});
    const prompt=fs.readFileSync(path.join(dir,r.prompt),'utf8');
    const {data,width}=png.decodePNG(fs.readFileSync(path.join(dir,r.image)));
    const tips=new Set();
    for(let p=0;p<data.length;p+=4){
      const x=p/4%width,y=Math.floor(p/4/width);
      if(data[p+1]===0)continue;
      assert.ok(x%352>5 && x%352<347 && y%320>5 && y%320<315);
      if(data[p+1]===119)tips.add(Math.floor(x/352)+4*Math.floor(y/320));
    }
    assert.equal(tips.size,shape==='rod'?0:8);
    if(shape==='rod')assert.doesNotMatch(prompt,/orange/);
    else assert.ok(prompt.includes('orange '+(shape==='long'?'tip':shape)));
  }
  assert.throws(()=>guide(dir,'bad',png,{'tool-shape':'none'}),/tool-shape/);
});
