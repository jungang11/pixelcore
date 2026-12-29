import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli, tmpDir, readJSON } from './helpers.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { separate } from '../scripts/lib/separate.mjs';
import { cells } from '../scripts/lib/cells.mjs';
import { frameStats } from '../scripts/lib/frame-stats.mjs';
import { encodePNG, decodePNG } from '../../pixelcore/scripts/lib/png.mjs';

const black=[0,0,0], white=[255,255,255], green=[0,180,64], clear=[0,0,0,0];
function canvas(bg, width=48, height=48) {
  const data=new Uint8Array(width*height*4);
  const box=(x,y,w,h,colour)=>{
    for(let j=y;j<y+h;j++)for(let i=x;i<x+w;i++)data.set([...colour.slice(0,3),colour[3]??255],4*(j*width+i));
  };
  box(0,0,width,height,bg);
  return {data,width,height,box};
}
test('투명 배경의 검정, 흰 옷과 눈, 녹색 옷과 외부 마스크',()=>{
  for(const bg of [white,green,clear]){
    const img=canvas(bg);
    img.box(10,10,26,26,black);
    if(bg!==clear){img.box(12,12,21,21,bg);img.box(11,11,1,1,bg);}
    const {mask}=separate(img,bg,0.075);
    assert.equal(mask.reduce((a,b)=>a+b),26*26);
    const override=canvas(black);
    override.box(1,1,4,4,white);
    assert.equal(separate(img,bg,0.075,override).mask.reduce((a,b)=>a+b),16);
    assert.throws(()=>separate(img,bg,.1,canvas(black,8)),/dimensions/);
  }
});
test('경사 배경, 갇힌 틈, 바닥 그림자와 애매한 그림자',()=>{
  const img=canvas(white), notes=[];
  for(let x=0;x<48;x++)img.box(x,0,1,48,white.map(v=>v-x*3));
  img.box(15,5,18,37,black);img.box(18,12,4,12,white);
  img.box(5,42,39,3,[100,100,100]);
  const {mask}=separate(img,white,.04,null,notes);
  assert.equal(mask[47],0);assert.equal(mask[20*48+19],0);assert.equal(mask[42*48+15],0);
  assert.match(notes.join(' '),/enclosed background/);assert.match(notes.join(' '),/floor shadow/);
  const small=canvas(white);small.box(16,30,12,4,[177,177,177]);
  assert.equal(separate(small,white,.04,null,notes).mask[30*48+17],1);
  assert.match(notes.join(' '),/ambiguous/);
});
test('붙은 두 명은 격자로 나누고 떨어진 도구와 작은 씨앗은 상자로 묶는다',()=>{
  const img=canvas(clear);
  img.box(12,10,24,20,black);img.box(2,10,2,2,black);img.box(44,3,1,1,black);
  const cut=separate(img,black,.1);
  const grid=cells(cut,{grid:'1x2'});
  assert.equal(grid.id[11*48+23],1);assert.equal(grid.id[11*48+24],2);
  const f=cells(cut,{boxes:[[0,0,24,48],[24,0,14,48],[42,0,6,5]]});
  assert.equal(f.id[10*48+2],1); assert.equal(f.list[2].x0,44);
  assert.throws(()=>cells(cut,{grid:'1x0'}),/grid/);
});

const ws=tmpDir('sheets'), at=p=>path.join(ws,p);
initWorkspace(ws);
const run=(...args)=>cli([...args,'-C',ws,'--json']);
const sheet=canvas(clear);
for(const x of [4,28])for(const y of [2,26]){
  sheet.box(x,y,14,19,[32,37,45]);sheet.box(x+2,y+2,8,7,[254,192,132]);
}
for(const name of ['s','f','b']) fs.writeFileSync(at(name+'.png'),encodePNG(sheet));
test('세 시점에 두 동작씩, 재추출 전 수동 수정과 색 변화 확인',()=>{
  const r=run('trace','friend','--sheet','s.png,f.png,b.png','--view','side,front,back','--actions','idle,walk','--ppu','16','--tier','lo');
  assert.equal(r.code,0,r.out);
  assert.equal(r.json().stats.length,12);
  const a=readJSON(at('assets/friend/asset.json')),style=readJSON(at('styles/friend.json'));
  assert.deepEqual([style.ppu,style.tier],[16,'lo']);
  assert.equal(new Set(a.animations.map(x=>x.file)).size,6);
  assert.equal(run('build','friend').code,0);
  assert.deepEqual(readJSON(at('build/out/friend/friend.pxa.json')).animations.map(a=>a.clip),
    ['idle__side','walk__side','idle__front','walk__front','idle__back','walk__back']);
  const f=at('assets/friend/frames/idle.front.txt');
  fs.appendFileSync(f,'\n');
  const before=fs.readFileSync(f,'utf8');
  assert.equal(run('trace','friend','--only','idle.front').code,4);
  assert.equal(fs.readFileSync(f,'utf8'),before);
  style.ramps[Object.keys(style.ramps)[0]].keys[0]='#aabbcc';
  fs.writeFileSync(at('styles/friend.json'),JSON.stringify(style));
  const plan=run('trace','friend','--no-write','--palette');
  assert.match(plan.out,/Edited.*idle.front/);assert.match(plan.out,/Palette changes.*aabbcc/);
  assert.equal(fs.readFileSync(f,'utf8'),before);
});
test('인물 수 불일치 확인판과 격자 지정, 사물에는 인체 보정 없음',()=>{
  const start=(...flags)=>run('trace','crop','--kind','object','--sheet','s.png','--actions','sprout:2',...flags);
  assert.equal(start().code,2);
  assert.ok(fs.existsSync(at('build/crop.side.boxes.png')));
  const r=start('--grid','1x2');
  assert.equal(r.code,0,r.out);
  const c=readJSON(at('assets/crop/trace.json')),p=c.sheets[0].poses[0];
  assert.ok(!c.skin&&!p.steadyHead&&!p.alignLegs);
  assert.ok(!('dx' in r.json().stats[0]));
});
test('exact 사물 4단계는 빌드한 시트에서 입력 픽셀을 그대로 읽는다',()=>{
  const img=canvas(clear,64,16);
  for(let i=0;i<4;i++){
    img.box(16*i+7,12-i*3,2,2+i*3,[10,111,66]);
    img.box(16*i+7,12,1,1,[3+i,0,17]);
    img.box(16*i+8,13,1,1,black);
  }
  fs.writeFileSync(at('seed.png'),encodePNG(img));
  const r=run('trace','seed','--sheet','seed.png','--kind','object','--exact','--grid','1x4','--actions','grow:4');
  assert.equal(r.code,0,r.out);
  const b=run('build','seed');assert.equal(b.code,0,b.out);
  const out=decodePNG(fs.readFileSync(at('build/out/seed/seed.png')));
  for(const [i,s] of readJSON(at('build/out/seed/seed.pxa.json')).sprites.entries()){
    const [x,y]=s.rect;
    for(let j=0;j<16;j++){
      const a=4*(j*64+i*16),d=4*((y+2+j)*out.width+x+2);
      assert.deepEqual([...out.data.slice(d,d+64)],[...img.data.slice(a,a+64)]);
    }
  }
});
test('높이·발·몸통과 한 장 전용 색의 비율을 보고한다',()=>{
  const f=frameStats({name:'tool',view:'side',frames:[{at:[0,-2],rows:['aa','aa']},{at:[2,-3],rows:['bb','bb','aa']}]},
    {a:'ink:0',b:'ink:1'},{ink:{keys:['#110000','#ffffff']}},'human')[1];
  assert.deepEqual([f.delta,f.dx,f.rare,f.cloth],[1,2,66.7,100]);assert.match(f.line,/shift/);
});
