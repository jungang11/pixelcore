// 원작 0.4의 CPU 조명 모델로 법선과 깊이, 직사광 가림을 색으로 변환한다.
import {lightModel,shownHex} from '../../../skills/pixelcore/assets/engine/gfx/shade.js';
import {encodePNG} from '../../../skills/pxa/engine-0.3/scripts/lib/png.mjs';
import {canvas,random,tau,mix,clamp} from './paint.mjs';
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

// 큰 덩어리와 가장자리의 작은 솜털은 서로 다른 반지름으로 쌓는다.
function bank(seed,groups,z,haze){
  const img=canvas(560,270), R=random(seed);
  const colors=Array.from({length:9},(_,i)=>{
    const f=i/8, n=.67-f*1.45;
    const c=light(0xffeee2,z,[n,n*.66],clamp(f*1.35-.13));
    const tint=[0x626cd0,0x939ddb,0xb1b8e4,0xc7c3e9,0xecd1cf,0xffdaa8,0xffdf9d,0xffedb3,0xfffee3][i];
    return mix(mix(c,tint,.74),0xb5e4fc,haze);
  });
  // 타원체 높이를 합친 뒤 밝은 쪽을 향하는 경사와 이웃 구름의 차폐를 구한다.
  const surface=new Float32Array(img.buf.length);
  function puff(x,y,r,s,base){
    for(let j=-Math.ceil(s);j<=s;j++)for(let i=-Math.ceil(r);i<=r;i++){
      const q=1-(i/r)**2-(j/s)**2;
      if(q<0)continue;
      const u=Math.round(x+i)+40,v=Math.round(y+j);
      if(u<0||u>=560||v<0||v>=270)continue;
      const n=u+560*v;
      surface[n]=Math.max(surface[n],base+s*Math.sqrt(q));
    }
  }
  for(const [x,y,r] of groups){
    puff(x,y,r*1.46,r*.85,4);
    for(let j=0;j<17;j++){
      const t=R()*tau,size=r*(.21+.36*R());
      const u=x+Math.cos(t)*r*1.01,v=y+Math.sin(t)*r*.74;
      puff(u,v,size*1.06,size,4+r*(.21+R()*.56));
      for(let i=0;i<9;i++){
        const b=R()*tau,n=size*(.16+R()*.29);
        puff(u+Math.cos(b)*size,v+Math.sin(b)*size*.82,n*1.14,n,3+R()*size*1.38);
      }
    }
  }
  for(let y=2;y<270;y++)for(let x=2;x<558;x++){
    const i=x+y*560,j=i+Math.round((R()-.5)*1.13)+560*Math.round((R()-.5)*1.11);
    if(!surface[j])continue;
    const dx=surface[j+1]-surface[j-1],dy=(surface[j+560]||0)-surface[j-560];
    const l=(.63*dx+.97*dy+.54)/Math.sqrt(5+dx*dx+dy*dy);
    const occluded=surface[j-560*5-7]>surface[j]+4;
    const t=.49+.55*l-(occluded ? .16 : 0)+.05*Math.cos(.44*x-.24*y)+.055*(R()-.5);
    const air=clamp((y-110)/60)*clamp((215-Math.abs(x-260))/100)*.37;
    img.buf[i]=mix(colors[[1,1,2,2,3,4,4,5,5,6,6,7,8,8,8][Math.floor(clamp(t)*14+.5)]],0xfff1d3,Math.round(air*6)/6);
  }
  return img;
}
const row=(x,y,n,r,dx)=>Array.from({length:n},(_,i)=>[x+i*dx,y+Math.sin(i*2.7)*r*.30,r*(.76+.23*Math.cos(i*4))]);
const trail=canvas(160,48);
{
  const R=random(661);
  for(let i=0;i<31;i++){
    const y=R()*46,x=R()*158,w=6+R()*26;
    for(let j=0;j<w;j++)trail.dot((x+j)%159,y-j*.1,R()<.2?0xfff6cb:0xaeebee);
  }
}
const high=bank(711,[[190,68,7],[214,63,6],[237,57,9],[366,30,6],[390,24,10],[414,18,6],[446,10,7],[477,8,11],...row(0,126,15,11,34)],.94,.22);
const tower=bank(719,[[274,42,24],[308,33,19],[272,64,25],[264,91,29],[302,86,32],[331,96,16],[367,86,12],[359,115,23],[316,128,38],[257,122,28],[228,129,20],[397,139,13],[326,160,45],[388,167,34],[467,162,22]],.72,.02);
const middle=bank(713,[...row(-5,182,12,21,46),[52,164,18],[196,172,12],[220,165,23],[267,164,18],[295,141,22],[326,132,26],[368,168,26],[467,166,24]],.62,.13);
const wisps=bank(93,[[223,89,11],[240,87,14],[159,113,10],[184,109,6],[419,46,4],[450,40,7],[478,36,11],[8,97,10],[122,147,7],[144,149,4],[384,14,5]],.81,.12);
const low=bank(717,[...row(0,240,10,40,60),...row(-8,213,15,18,36),...row(-9,251,13,26,44)],.47,.03);

function island(im,x,y,r,t,far=false){
  const R=random(427+r), shade=c=>mix(c,0x8bdafb,far ? .55 : .12);
  const {line,rect,oval,poly}=im;
  const cliff=[0x333869,0x51518a,0x79649c,0xb17874,0xe7ad6a].map(shade);
  const green=[0x184a62,0x157a74,0x43ac68,0xb3d957,0xffea85].map(shade);
  for(let u=-r;u<=r;u++){
    const h=Math.floor((r-Math.abs(u))*.66+Math.sin(u*.31)*5+R()*4+18*Math.max(0,Math.cos(u*.44)));
    const v=Math.floor(Math.sin(u*1.4)+Math.cos(u*.45)*2);
    for(let j=0;j<h;j++){
      const a=Math.floor(clamp(.57-.24*u/r-.51*j/h+.21*Math.sin(u*.63)+R()*.13)*4.99);
      im.dot(x+u,y+j+v,cliff[a]);
    }
    line(x+u,y-2,x+u,y+v+2+R()*5,green[1]);
    line(x+u,y-4,x+u,y+v,green[2+Math.floor(R()*2)]);
  }
  for(let i=0;i<r*.6;i++){
    const u=x-r+4+R()*(2*r-8), v=y-3-R()*4, a=2+R()*4;
    oval(u,v,a,a,green[0]); oval(u-1,v-2,a-1,a-1,green[2]); oval(u-2,v-3,a*.57,a*.6,green[3]);
  }
  for(const [u,w,h] of [[-r*.42,5,57],[-r*.59,2,36],[r*.33,3,43]]){
    for(let j=0;j<h;j++){
      const f=(j-Math.round(t*36)+108)%12;
      for(let k=0;k<w;k++)if(j<h*(.7+R()*.3)) im.dot(x+u+k,y+j,mix(k===0||f===k||f===k+1?0xfff9ce:k<w-1?0x69e1fb:0x3c8ad7,0xd3e1ff,j/h));
    }
  }
  if(far)return;
  for(const u of [-30,-26,-21,10,27,30]){
    const h=6+Math.floor(R()*11);
    rect(x+u,y-h,2,h,wood);
    poly([[x+u-4,y-7],[x+u,y-h-4],[x+u+4,y-7]],green[0]);
    poly([[x+u-4,y-9],[x+u,y-h-4],[x+u,y-8]],green[2]);
  }
  // 섬허리의 풍차
  const cx=x+27,cy=y-20;
  rect(cx-3,cy,7,16,0xffd887);rect(cx+1,cy,3,16,cliff[3]);
  for(let i=0;i<4;i++){
    const a=(t+i/4+.09)*tau;
    const p=(s,q)=>[cx+s*Math.cos(a)-q*Math.sin(a),cy+s*Math.sin(a)+q*Math.cos(a)];
    line(cx,cy,...p(11,0),cliff[0]);poly([p(3,1),p(10,1),p(10,3),p(3,2)],0xffdc91);
  }
  oval(cx,cy,2,2,0x894838);
  x-=2; y-=6;
  const wall=shade(0xffe8a0),edge=shade(0x423058),red=shade(0xe14b27);
  poly([[x-7,y],[x-4,y-29],[x+4,y-29],[x+7,y]],edge);
  for(let j=1;j<29;j++){
    const w=6-Math.floor(j/10), stripe=j>9&&j<16;
    line(x-w,y-j,x+w,y-j,stripe?red:wall);
    line(x+1,y-j,x+w,y-j,stripe?shade(0x992843):shade(0xc18669));
    if(j%10<3)rect(x-2,y-j,2,1,edge);
  }
  rect(x-7,y-30,15,3,edge);rect(x-4,y-37,9,7,edge);rect(x-3,y-36,7,5,0xffbf48);
  rect(x-2,y-35,3,3,0xfffee4);line(x+2,y-36,x+2,y-31,edge);
  poly([[x-6,y-37],[x,y-44],[x+6,y-37]],red);line(x-6,y-37,x+6,y-37,edge);
  line(x,y-44,x,y-49,edge);flag(im,x+1,y-49,12,4,t*3,red,0xffb03b);
  for(const [a,b] of [[-15,0],[14,-2],[22,1]]){
    rect(x+a-4,y+b-6,9,7,wall);rect(x+a,y+b-4,3,5,edge);
    poly([[x+a-6,y+b-5],[x+a-2,y+b-11],[x+a+3,y+b-11],[x+a+6,y+b-5]],red);
    line(x+a-6,y+b-5,x+a-2,y+b-11,0xffbb57);
  }
}
function flag(im,x,y,w,h,t,c,d){
  for(let i=0;i<w;i++){
    const j=Math.round(Math.sin(tau*(i/w-t))*i/w*h*.49);
    im.rect(x+i,y+j,1,h-Math.floor(i*.45*h/w),i<4||i===w-2?d:c);im.dot(x+i,y+j,d);
  }
}


const ink=0x583143, wood=0x98512e, gold=0xffae36, lit=0xffec91, tea=0x107f93, mint=0x5be6cc;
function ship(t){
  const im=canvas(185,129),{dot,rect,line,oval,poly}=im;
  const R=random(87);
  // 꼬리 안정판과 외피의 황동 골조
  poly([[53,37],[9,22],[20,45],[8,57],[47,52]],ink);
  poly([[50,39],[12,25],[22,45],[12,55],[46,50]],tea);
  line(16,30,37,40,mint,2);line(17,52,42,44,gold);
  for(const x of [42,64,112,140,158]){
    line(x,54,x<80?57:128,91,ink);line(x,53,x<80?93:92,84,wood);
  }
  for(let x=-69;x<=69;x++){
    const f=x/69,h=27*Math.sqrt(1-f*f)*(1-.1*f);
    for(let j=-Math.floor(h);j<=h;j++){
      const v=j/(h||1),a=Math.sqrt(Math.max(0,1-v*v)), u=94+x;
      const s=(x+f*(a-1)*12-v*3+90)/18, d=s-Math.floor(s);
      const cream=Math.floor(s)%2===0;
      const colors=cream?[0x733745,0xb45a36,0xe78c43,0xffcc70,0xffe8a5,0xfff7cd]:[0x843834,0xae4426,0xd16525,0xe78334,0xf9a642,0xffcf6a];
      let g=.54-v*.43-f*.17+.12*Math.sin(d*Math.PI)+.055*R();
      let c=colors[Math.floor(clamp(g)*5.99)];
      if(Math.abs(j)>h-1.13)c=v<0?lit:ink;
      else if(d<.05||Math.abs(v-.27)<.023||Math.abs(v+.47)<.022)c=mix(c,ink,.35);
      if(d>.05&&d<.105)c=mix(c,lit,.48);
      if(Math.abs(v+.74)<.06&&d>.22&&d<.68)c=mix(c,0xfff9c5,.6);
      if(Math.abs(v-.44)<.023&&x%3)c=0x9a4926;
      dot(u,42+j,c);
    }
  }
  for(let x=30;x<=158;x+=12){
    const y=55+Math.sin((x-30)*Math.PI/132)*13;
    line(x,y,x+6,y+3,wood);line(x+6,y+3,x+12,55+Math.sin((x-18)*Math.PI/132)*13,wood);
    poly([[x+2,y+2],[x+9,y+3],[x+6,y+9]],x%24===6?tea:0xed4f29);
  }
  for(const d of [-1,1]){
    for(let x=27;x<162;x++){
      const h=Math.sqrt(1-((x-94)/69)**2);
      const y=42+d*24*h;
      dot(x,y,d<0?0xffe792:wood);
      if(x%18===4)rect(x,y-1,3,3,gold);
    }
  }
  for(const x of [45,69,96,125,149]){
    const h=26*Math.sqrt(1-((x-94)/69)**2);
    for(let j=-h;j<=h;j++){
      const u=x+(94-x)*.003*j*j/h;
      dot(u,42+j,0xb1692e);if(j<0)dot(u+1,42+j,0xffe09b);
    }
  }
  for(const x of [25,163]){
    oval(x,42,5,9,ink);oval(x,41,4,8,wood);rect(x-1,35,2,12,gold);rect(x-2,37,2,4,lit);
  }
  line(163,42,174,42,ink,2);line(165,42,145,78,wood);line(173,42,151,76,wood);dot(173,42,lit);
  // 돛과 당김줄
  for(const [a,b] of [[3,57],[36,21]]){
    line(a,b,a+20,b+36,ink);line(a,b,a+32,b+31,wood);
    const len=a===36?40:18;
    for(let j=0;j<len;j++){
      const f=j/len,q=Math.sin(f*Math.PI);
      const left=a+f*5+q*5,right=a+3+f*26+q*7;
      line(left,b+j,right,b+j,ink);
      line(left+1,b+j,right-1,b+j,j>len-5?0xffb54c:0xfff4bf);
      line(right-1-j*.13,b+j,right-1,b+j,0xffd275);
    }
    for(let j=1;j<len;j++){
      const f=j/24,q=Math.sin(f*Math.PI),u=a+f*5+q*5;
      dot(u+1,b+j,0xffcd62);dot(u+3,b+j,0xffed9b);
      dot(a+3+f*13+q*3,b+j,0xd79850);
      if(j%7===0)line(u+1,b+j,a+2+f*26+q*6,b+j-1,0xffd271);
    }
    line(a-2,b-2,a+5,b+len,wood);line(a-3,b+len,a+30,b+len,wood);
    poly([[a-4,b+len+1],[a+30,b+len+1],[a+12,b+len+4]],0xb5552c);
  }
  // 배의 용골과 갑판
  poly([[32,81],[119,86],[151,77],[129,100],[109,106],[58,104],[40,97]],ink);
  for(let i=0;i<5;i++){
    const y=85+i*4;
    line(37+i*4,y,121-i*2,y+2,i%2?wood:0xb45429,3);
    line(120-i*2,y+2,145-i*5,81+i*4,wood,2);
    line(40+i*4,y,119-i*2,y+2,i===0?gold:0xe78b37);
  }
  line(119,87,151,77,gold,2);line(142,78,153,73,ink,2);rect(152,72,3,3,gold);
  for(let i=0;i<6;i++){
    const x=52+i*13;oval(x,94,4,4,ink);oval(x,93,3,3,gold);oval(x,93,2,2,tea);dot(x-1,92,lit);
  }
  rect(46,69,39,19,ink);rect(48,70,35,16,wood);
  for(let x=50;x<83;x+=7){
    rect(x,72,5,8,ink);rect(x+1,73,4,6,tea);line(x+1,77,x+4,74,mint);line(x,81,x+4,81,gold);
  }
  poly([[40,70],[49,63],[80,63],[90,70]],ink);
  poly([[43,69],[50,63],[79,63],[87,69]],tea);
  line(47,66,81,66,mint);line(41,70,89,70,gold);
  rect(55,55,9,9,ink);rect(56,56,5,7,0xb45227);rect(54,54,11,3,ink);rect(55,54,8,1,gold);
  line(72,10,119,21,wood);line(72,14,40,26,wood);line(72,14,72,7,ink,2);line(72,9,38,20,wood);line(72,47,72,62,wood);flag(im,74,6,57,9,t*2,tea,mint);
  rect(69,12,8,4,ink);rect(70,13,6,2,gold);
  for(let x=93;x<132;x+=8)line(x,80,x,86,ink);
  rect(110,72,11,10,ink);rect(111,73,9,8,wood);line(111,73,119,81,gold);line(119,73,111,81,gold);
  line(87,79,133,79,ink);line(87,78,133,78,gold);
  poly([[83,84],[104,84],[104,111],[94,106],[83,111]],ink);
  poly([[84,85],[103,85],[103,109],[94,104],[84,109]],gold);
  poly([[85,86],[102,86],[102,107],[94,103],[85,107]],tea);
  star(im,94,95,7,lit);
  for(const x of [67,112,132]){
    line(x,54,x===132?118:x+7,81,0x6a3c32);
    rect(x-1,52,3,3,wood);dot(x,52,gold);
  }
  line(98,57,121,78,ink);line(98,57,107,81,wood);
  for(let i=0;i<9;i++)line(100+i,59+i*2,100+i*2,59+i*2,wood);
  for(let x=46;x<127;x+=4)dot(x,88,gold);
  for(let x=50;x<121;x+=6)dot(x,100,0xffa939);
  line(59,104,66,111,ink);line(77,104,66,111,ink);oval(66,111,4,4,ink);
  oval(66,110,3,3,gold);oval(66,110,2,2,wood);dot(65,109,lit);
  // 비스듬히 투영한 네 날 프로펠러
  line(26,89,43,89,ink,3);
  for(let i=0;i<4;i++){
    const a=tau*(t*4+i/4+.09),x=25+7*Math.cos(a),y=89+15*Math.sin(a);
    line(24,88,x-1,y-1,ink,3);line(25,89,x,y,gold,2);dot(x,y,lit);
  }
  oval(26,90,4,4,ink);oval(25,89,3,3,gold);dot(24,88,lit);
  return im;
}
function star(im,x,y,r,c){
  im.poly([[x,y-r],[x+2,y-2],[x+r,y],[x+2,y+2],[x,y+r],[x-2,y+2],[x-r,y],[x-2,y-2]],c);
}
const deck=canvas(W,H), front=canvas(W,H);
function pier(){
  const R=random(763), {line,rect,poly,dot}=front;
  const dark=0x202345,iron=0x364573;
  for(let x=14;x<510;x+=112){
    for(const d of [-1,1]){
      line(x,253,x+d*26,230,dark,6);line(x,252,x+d*26,229,iron,3);
      line(x,249,x+d*26,226,0x517198);
    }
    rect(x-8,231,17,39,dark);rect(x-6,231,11,39,iron);rect(x-6,231,2,39,0x566593);
    for(let y=238;y<270;y+=23){rect(x-9,y,19,8,dark);rect(x-8,y+1,17,5,wood);rect(x-8,y+1,15,2,gold);dot(x-6,y+3,lit);dot(x+5,y+3,lit)}
    for(let i=0;i<100;i++){
      const y=234+Math.sin(i*Math.PI/100)*21;
      line(x+6+i,y,x+7+i,y,dark,2);dot(x+6+i,y,i%4<2?gold:wood);
    }
    const a=x+56;
    poly([[a-12,232],[a+12,232],[a+12,266],[a,258],[a-12,266]],dark);
    poly([[a-10,232],[a+10,232],[a+10,263],[a,256],[a-10,263]],gold);
    poly([[a-9,232],[a+9,232],[a+9,260],[a,254],[a-9,260]],tea);
    rect(a-8,235,17,4,0x135e80);rect(a+5,238,3,17,0x1aa4a9);
    star(front,a,246,8,lit);
  }
  rect(0,223,W,12,dark);rect(0,228,W,2,0x6a3631);rect(0,230,W,2,iron);
  for(let j=0;j<11;j++)for(let x=0;x<W;x++){
    const u=Math.floor(x-(x-240)*j*.004),v=(u+400)%20;
    const shadow=((x+112-Math.round(j*2))%112)<(14-j) && j<9;
    const c=light(v===0?0x905031:v===1?0xffda7d:j===0?0x9c4c24:(Math.floor(u/20)%3===0?0xed9039:0xf3ab51),.37,'top',shadow ? .04 : 1);
    deck.dot(x,213+j,c);
  }
  for(let i=0;i<48;i++){
    const x=R()*W,y=215+R()*7;
    deck.line(x,y,x+R()*6,y,R()<.5?0xe99444:0xffda76);
  }
  for(let x=2;x<W;x+=112){
    deck.rect(x,207,11,7,dark);deck.rect(x-2,205,15,4,dark);
    deck.rect(x-1,205,12,1,lit);deck.rect(x+1,209,5,4,iron);deck.rect(x,207,10,1,gold);
  }
  for(let x=0;x<W;x+=20){
    rect(x,223,19,6,wood);rect(x,223,19,1,lit);rect(x+1,224,17,3,0xba622b);
    line(x+2,227,x+7,227,0x9e4528);line(x+10,226,x+15,226,0xe49335);
    rect(x+2,224,2,2,gold);dot(x+16,225,ink);
  }
}
pier();
function frame(k){
  const t=(k%N)/N,a=tau*t, im=canvas(W,H);
  im.stamp(sky,0,0);
  for(let i=-1;i<3;i++)im.stamp(trail,i*160+Math.floor(160*t),111);
  im.stamp(high,-40+Math.round(8*Math.sin(a)),0);
  im.stamp(tower,-40+Math.round(4*Math.sin(a)),Math.round(1.4*Math.sin(a)));
  im.stamp(wisps,-40+Math.round(14*Math.sin(a*2+.7)),0);
  island(im,29,133,34,t,true);island(im,132,127,13,t,true);
  island(im,435,112,39,t);
  im.stamp(middle,-40+Math.round(12*Math.sin(a+.9)),0);
  im.stamp(low,-40+Math.round(19*Math.sin(a+1.8)),0);
  im.stamp(ship(t),5+Math.round(4*Math.sin(a)),2+Math.round(3*Math.cos(a)));
  for(const [x,y,b] of [[175,28,5],[192,24,4],[204,32,3],[384,62,4],[398,58,3],[104,125,3]]){
    const u=x+Math.round(Math.sin(a+y)*5),v=y+Math.round(Math.cos(a+x)*2);
    for(const d of [-1,1]){
      const k=v-b*.65+Math.round(Math.sin(a*3+x));
      im.line(u,v,u+b*d*.65,k,0xfffee2);im.line(u+b*d*.65,k,u+b*d,k,0xfffee2);
    }
  }
  im.stamp(deck,0,0);
  return im;
}
const out=process.argv[2];
if(!out)throw Error('출력 폴더를 지정하세요');
fs.mkdirSync(out,{recursive:true});
const save=(name,img)=>fs.writeFileSync(path.join(out,name+'.png'),encodePNG(img.rgba()));
save('front',front);
assert.deepEqual(frame(0).buf,frame(N).buf);
for(let k=0;k<(process.argv.includes('--still')?1:N);k++){
  const im=frame(k),id=String(k).padStart(3,'0');
  save('back-'+id,im); im.stamp(front,0,0);save('full-'+id,im);
}
