// 저장소 루트에서 실행. 입력 순서와 GIF 변환 명령은 README.md 참고.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {decodePNG,encodePNG} from '../../../skills/pxa/engine-0.3/scripts/lib/png.mjs';
import {canvas,clamp,tau} from './paint.mjs';

const [sheets,layers,out]=process.argv.slice(2);
if(!out)throw Error('compose.mjs <build/out> <layers> <새 출력 폴더>');
const W=480,H=270,step=30,count=200;
const read=file=>decodePNG(fs.readFileSync(file+'.png'));
const rgb=(data,k)=>(data[k]<<16)|(data[k+1]<<8)|data[k+2];
const front=read(path.join(layers,'front'));

function load(id){
  const file=path.join(sheets,id,id),image=read(file);
  const {sprites,animations}=JSON.parse(fs.readFileSync(file+'.pxa.json'));
  const cells=new Map();
  for(const {name,rect:[x,y,w,h],pivot:[px,py]} of sprites){
    const pixels=[];
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const k=((y+j)*image.width+x+i)*4;
      if(!image.data[k+3])continue;
      assert.equal(image.data[k+3],255);
      pixels.push([i-px,j-py,rgb(image.data,k)]);
    }
    cells.set(name,{pixels,top:pixels[0]?.[1]});
  }
  const clips={};
  for(const {name,frames,fps} of animations){
    const poses=frames.map(f=>cells.get(f.sprite));
    const timed=frames.flatMap((f,i)=>Array(f.dur).fill(poses[i]));
    clips[name]={poses,timed,fps};
  }
  return clips;
}
const m=load('mechanic'),b=load('beetle'),p=load('pilot');
const fx=Object.assign({},...['wrench','metal','slam','dust','steam'].map(key=>load('fx_'+key)));

// 인물은 30ms를 한 틱으로 세고 효과와 배경은 경과 시간에 맞춘다.
function take({timed},t){
  return timed[(t%timed.length+timed.length)%timed.length];
}
const round=Math.round, sin=Math.sin, pi=tau/2;
const ease=x=>.5-.5*Math.cos(pi*clamp(x));
const strikes=[
  [49,'sweep',[235,179],[[214,179],[204,199],[190,197],[174,203]]],
  [67,'lift', [201,146],[[186,159],[186,158],[177,155],[167,159]]],
  [91,'slam', [235,218],[[205,202],[193,199],[177,200],[168,208]]]
];

function mechanic(t){
  if(t<16)return take(m.idle,t);
  if(t<24)return take(m.start,t-16);
  if(t<40)return take(t%2?m.stride:m.run,t-24);
  if(t<59)return take(m.swing,t-40);
  if(t<78)return take(m.lift,t-59);
  if(t<103)return take(m.slam,t-78);
  if(t<110)return take(m.recover,t-103);
  if(t<141)return take(m.dodge,t-110);
  return take(m.idle,t-count);
}

function beetle(t,age){
  if(t<8)return take(b.idle,t);
  if(t<24)return take(b.walk,t-8);
  // 피격 시 뒤로 젖히는 중간 각도는 일어서는 자세에서 가져온다.
  const [flinch,recoil,settle]=b.hurt.poses;
  const [crouch,down,low,high,peak]=b.charge.poses;
  if(age>=2&&age<11){
    if(t<67)return [flinch,low,low,high,high,low,low,settle,settle][age-2];
    if(t<91)return [flinch,low,high,peak,recoil,peak,high,low,settle][age-2];
    return [flinch,crouch,down,down,down,crouch,flinch,settle,settle][age-2];
  }
  if(t===102)return settle;
  if(t<103)return take(b.idle,t-24);
  if(t<135)return take(b.charge,t-103);
  if(t<151)return take(b.walk,150-t);
  return take(b.idle,t-count);
}

function pilot(t){
  if(t<6)return take(p.idle,t);
  if(t<18)return take(p.takeoff,t-6);
  if(t<130)return take(p.fly,t-18);
  if(t<144)return take(p.land,t-130);
  return take(p.idle,t-count);
}

function frame(t){
  const k=Math.floor(t*step/50)%120;
  const back=read(path.join(layers,'back-'+String(k).padStart(3,'0')));
  const im=canvas(W,H);
  for(let i=0;i<W*H;i++)im.buf[i]=rgb(back.data,i*4);
  function draw(pose,x,y,flip=false,flash=false){
    for(const [u,v,c] of pose.pixels)im.dot(x+(flip?-u:u),y+v,flash?0xfff2b4:c);
  }
  function effect(name,elapsed,x,y){
    const {timed,fps}=fx[name],pose=timed[Math.floor(elapsed*step*fps/1000)];
    if(pose)draw(pose,x,y);
  }

  const age=t-(strikes.findLast(([start])=>start<=t)?.[0]??-100);
  const bug=beetle(t,age);
  const x=78+Math.min(80,Math.max(0,t-24)*5)-round(80*ease((t-116)/13));
  const y=218-round(36*sin(pi*clamp((t-116)/13)));
  let z=365-round(22*clamp((t-8)/16))+round(22*clamp((t-135)/16));
  if(t>=124&&t<=132)z-=round(28*sin(pi*(t-124)/8));
  const px=35+round(40*ease((t-25)/16))-round(40*ease((t-92)/17));
  const py=217-round((54+3*sin((t-18)*pi/8))*(ease((t-10)/14)-ease((t-132)/13)));

  im.oval(z+14,217,97,4,0x934335);
  im.oval(z+20,217,78,3,0x542d37);
  im.oval(x+6,218,y<213?16:26,2,0x8c4334);
  im.oval(32,216,16,2,0x974535);
  draw(pilot(t),px,py);
  draw(bug,z,218,true,age===0);
  for(const n of [24,32,40])effect('run',t-n,67+(n-24)*5,218);
  effect('run',t-129,83,218);
  for(const n of [1,78,132,172])effect('vent',t-n,z+48,218+bug.top+32);
  draw(mechanic(t),x,y);
  for(const [start,name,contact,wrist] of strikes){
    const dt=t-start;
    if(dt<0||dt>=17)continue;
    effect(name,dt,...wrist[dt<5?0:dt<8?1:dt<12?2:3]);
    effect('hit',dt,...contact);
    if(name==='slam')effect('impact',dt,...contact);
  }
  effect('impact',t-127,155,218);
  for(let i=0;i<W*H;i++)if(front.data[i*4+3])im.buf[i]=rgb(front.data,i*4);

  // 피격과 착지 직후 네 틱만 흔든다. 화면 끝은 가장 가까운 픽셀을 연장한다.
  if((age>=1&&age<5)||(t>=127&&t<131)){
    const j=t>=127?t-126:age,dx=[0,2,-1,1,0][j],dy=[0,-1,2,-1,1][j];
    const src=im.buf.slice();
    for(let y=0;y<H;y++)for(let x=0;x<W;x++){
      im.buf[y*W+x]=src[Math.max(0,Math.min(H-1,y-dy))*W+Math.max(0,Math.min(W-1,x-dx))];
    }
  }
  return im;
}

assert.deepEqual(frame(0).buf,frame(count).buf);
fs.mkdirSync(out);
for(let t=0;t<count;t++)fs.writeFileSync(path.join(out,t+'.png'),encodePNG(frame(t).rgba()));
