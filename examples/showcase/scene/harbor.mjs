// PXA로 빌드한 물체 여덟 개를 원본 픽셀 크기로 합성한다.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {lightModel,shownHex} from '../../../skills/pixelcore/assets/engine/gfx/shade.js';
import {encodePNG,decodePNG} from '../../../skills/pxa/engine-0.3/scripts/lib/png.mjs';
import {canvas,tau,mix} from './paint.mjs';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const W=480,H=270, N=120;
const env=lightModel({
  ambient:{near:[.29,.34,.67],far:[.49,.62,.91]},
  sun:{dir:[.88,.47],color:[1,.68,.29],intensity:1.58,face:.23},
  grade:{exposure:1.38,contrast:1.12}
},{width:W,height:H});
const light=(c,z,facing,sun=1)=>shownHex(c,env,{z,facing,sun});
const sky=canvas(W,H);
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const d=Math.hypot(x-36,y-24);
  let c=y<103?mix(0x43aeeb,0x54d4d8,y/103):mix(0x54d4d8,0xffeebb,(y-103)/76);
  c=mix(c,0xffefb2,Math.floor(10*Math.max(0,1-d/119)**2)/10);
  if(d<59)c=mix(c,0xffd87e,(59-d)/45);
  if(d<23)c=0xffe49c;
  if(d<16)c=0xfffbcf;
  sky.dot(x,y,c);
}
for(let i=0;i<16;i++){
  const a=i*tau/16+.11;
  sky.line(36+17*Math.cos(a),24+17*Math.sin(a),36+44*Math.cos(a),24+44*Math.sin(a),0xffefae);
}

function flag(im,x,y,w,h,t,c,d){
  for(let i=0;i<w;i++){
    const j=Math.round(Math.sin(tau*(i/w-t))*i/w*h*.49);
    im.rect(x+i,y+j,1,h-Math.floor(i*.45*h/w),i<4||i===w-2?d:c);im.dot(x+i,y+j,d);
  }
}


const ink=0x583143, wood=0x98512e, gold=0xffae36, lit=0xffec91, tea=0x107f93, mint=0x5be6cc;
const out=process.argv[2];
if(!out)throw Error('출력 폴더를 지정하세요');
fs.mkdirSync(out,{recursive:true});
const root=path.dirname(fileURLToPath(import.meta.url));
const ws=fs.mkdtempSync(path.resolve(out,'pxa-')),cli=path.resolve(root,'../../../skills/pxa/scripts/pxa.mjs');
fs.cpSync(path.join(root,'art'),ws,{recursive:true});
for(const args of [['init',ws],['build','harbor','-C',ws]])execFileSync(process.execPath,[cli,...args]);
const base=path.join(ws,'build/out/harbor/harbor');
const sprites=JSON.parse(fs.readFileSync(base+'.pxa.json')).sprites;
const {width,data}=decodePNG(fs.readFileSync(base+'.png'));
function layer(name,w,h){
  const {rect:[x,y],pivot:[px,py]}=sprites.find(s=>s.name==='harbor__'+name+'__side__0');
  const im=canvas(w,h);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const n=4*((y+py-h+j)*width+x+px-Math.floor(w/2)+i);
    if(!data[n+3])continue;
    assert.equal(data[n+3],255);
    im.dot(i,j,(data[n]<<16)|(data[n+1]<<8)|data[n+2]);
  }
  return im;
}
const tower=layer('tower',466,209),low=layer('low',240,78),middle=layer('middle',120,24);
const ship=layer('ship',174,115), rotor=layer('rotor',24,24);
const beacon=layer('beacon',79,79),isle=layer('isle',60,50),pier=layer('pier',480,55);
// 깃발 안의 투명한 점으로 뒤쪽 구름이 비치지 않아야 한다.
for(const x of [44,192,352])for(let y=21;y<=32;y++){
  assert.ok(pier.buf.subarray(y*W+x-7,y*W+x+8).every(c=>c>=0));
}
for(const island of [isle,beacon])island.buf.forEach((c,i)=>{if(c>=0)island.buf[i]=mix(c,0xabd4fa,island===isle ? .32 : .15)});
const front=canvas(W,H),deck=canvas(W,H);
for(let y=0;y<pier.h;y++)for(let x=0;x<W;x++){
  const c=pier.buf[y*W+x];
  if(c<0)continue;
  const shade=light(c,.37,'top',(x-y*2+144)%144<12 ? .2 : 1);
  (y<10?deck:front).dot(x,y+213,y<10?mix(c,shade,.16):c);
}
ship.buf.forEach((c,i)=>{
  if(c>=0)ship.buf[i]=mix(c,light(c,.48,i<174*43?'key':'away'),.08);
});
// 양 끝의 색과 높이를 맞추고 한 주기에 한 폭씩 이동한다.
for(const bank of [low,middle])for(let y=0;y<bank.h;y++){
  const l=y*bank.w,r=l+bank.w-1;
  for(let j=0;j<6;j++){
    const c=bank.buf[l+j],d=bank.buf[r-j];
    if(j<4-y%3)bank.buf[r-j]=c;
    else if(c>=0&&d>=0)bank.buf[r-j]=mix(c,d,j/6);
  }
  assert.equal(bank.buf[l],bank.buf[r]);
}
function frame(k){
  const t=k/N,a=t*tau,im=canvas(W,H);
  im.stamp(sky,0,0);
  function drift(bank,y,offset){
    const dx=(offset+k*(bank.w/N))%bank.w;
    for(let i=dx-bank.w;i<W;i+=bank.w)im.stamp(bank,i,y);

  }
  // 멀리 있는 띠와 작은 구름 조각을 주 구름 뒤에 놓는다.
  drift(low,117,50);
  drift(middle,138,12);drift(middle,152,71);drift(middle,166,37);
  for(const [sx,sy,w,h,x,y] of [[69,4,42,8,182,57],[37,7,55,7,377,12],[12,5,33,5,455,39],[9,9,69,6,87,132],[60,7,38,6,147,114]]){
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const c=middle.buf[(sy+j)*120+(sx+i)%120];
      if(c>=0&&j<=Math.min(i,w-i))im.dot(x+i+Math.round(7*Math.sin(a)),y+j-Math.floor(i*.22),c);
    }
  }
  im.stamp(tower,9+Math.round(5*Math.sin(a)),1);
  im.stamp(isle,4,118); im.stamp(beacon,397,69);
  for(const [x,y,h] of [[34,138,24],[42,138,22],[422,111,32],[424,110,34]]){
    for(let j=0;j<h;j++)if((j+120-Math.floor(t*36)+x)%12<4)im.dot(x,y+j,0xfdfad4);
  }
  drift(low,135,169);drift(low,163,124);drift(low,190,10);drift(low,216,160);
  const x=5+Math.round(4*Math.sin(a)),y=3+Math.round(2*Math.cos(a));
  im.stamp(ship,x,y);
  flag(im,x+72,y+2,53,8,t*2,0x158cad,0x77e5dd);
  im.line(x+20,y+95,x+34,y+95,0x664033,2);
  const spin=(4*k%N)*tau/N,c=Math.cos(spin),s=Math.sin(spin);
  for(let j=-13;j<=13;j++)for(let i=-8;i<=8;i++){
    const u=Math.round(11.5+i*1.55*c+j*s),v=Math.round(11.5-i*1.55*s+j*c);
    if(u>=0&&v>=0&&u<24&&v<24&&rotor.buf[v*24+u]>=0)im.dot(x+21+i,y+95+j,rotor.buf[v*24+u]);
  }
  for(const [u,v,b] of [[178,24,5],[193,22,4],[204,29,3],[394,64,4],[407,60,3]]){
    const dx=u+Math.round(Math.sin(a+v)*5),dy=v+Math.round(Math.cos(a+u)*2);
    for(const d of [-1,1]){
      const h=dy-b*.65+Math.round(Math.sin(a*3+u));
      im.line(dx,dy,dx+b*d*.65,h,0xfffee2);im.line(dx+b*d*.65,h,dx+b*d,h,0xfffee2);
    }
  }
  im.stamp(deck,0,0);
  return im;
}
const save=(name,img)=>fs.writeFileSync(path.join(out,name+'.png'),encodePNG(img.rgba()));
save('front',front);
assert.deepEqual(frame(0).buf,frame(N).buf);
for(let k=0;k<(process.argv.includes('--still')?1:N);k++){
  const im=frame(k),id=String(k).padStart(3,'0');
  save('back-'+id,im); im.stamp(front,0,0);save('full-'+id,im);
}
