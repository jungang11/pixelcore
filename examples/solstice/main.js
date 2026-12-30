// SPDX-License-Identifier: MIT
// 동지 관측소. 배경은 먼 산부터, 반사광은 호수의 빈 공간에만 그린다.
import { createLobes } from './engine/lobes.js';
import { rise } from './engine/lobes/rise.js';
import { setFrame, createLife, createWind, hexToLinear, paintSurface, shapeRect, formFlat, Z, createApp, bakeScene, layerStack, buildPalette, registerPalette,
  withUrlEnv, hash2, makeStyle, createMasonry, rampFrom } from './engine/pixelcore.js';

const Q = new URLSearchParams(location.search), hide = new Set((Q.get('hide') || '').split(','));
const W = Number(Q.get('width')) || 480, H = 270, dx = (W - 480) / 2;
setFrame(W, H);
const stack = layerStack({ planes: [{name:'ridge',z:.69},{name:'lake',z:.79},{name:'peaks',z:.9}],
  sky:true, near:1, quiet:true, haze:{color:0xf59a76,from:0,to:0} });
const sky = rampFrom([0x253465,0x81557c,0xea8179,0xffc477,0xfff1ac], 24);
const rock = rampFrom([0x131633,0x443051,0x885276,0xcf7b75,0xffbd83], 16);
const pine = rampFrom([0x0a1229,0x152640,0x31405a,0x80516a], 10);
const gold = rampFrom([0x2e192e,0x78343a,0xe56331,0xffb841,0xfff6bb], 14);
const brass = rampFrom([0x141d37,0x225064,0x48898b,0xe8ad66,0xfffdd6], 16);
const water = rampFrom([0x1a2649,0x554269,0xc96b71,0xffab6a,0xfff8bb], 18);
registerPalette('solstice',buildPalette({ramps:[sky,rock,pine,gold,brass,water]}));
const {round:R,sin,cos,sqrt,abs,min,max,floor:F,PI} = Math;
const h = (x,y) => hash2(x,y,43);
const clamp = (v,n) => max(0,min(n,R(v)));
function vault(L) {
  for(let y=0;y<H;y++) for(let x=0;x<W;x++){
    const r=Math.hypot(x-dx-144,y-107);
    L.put(x,y,sky[r<17?23:clamp(y/8+1500/(r+97)+(h(x,y)-.5)*.24-3,21)]);
  }
  for(let i=0;i<58;i++) {
    const x=F(W*h(i,7)),y=F(69*h(i,8));
    if(x<dx+210 || y<37) L.put(x,y,sky[9+F(11*h(i,3))]);
  }
  for(let i=0;i<19;i++){
    const x=R(W*h(i,1)), y=R(32+87*h(i,2));
    for(let j=0;j<12;j++) {
      const a=R(x+62*h(i,j)), b=y-F(6*h(j,i)), w=R(5+34*h(i,j+11));
      L.rect(a,b,w,2,sky[clamp(y/7+3,19)]); L.rect(a,b+2,w>>1,1,sky[clamp(y/7+6,20)]);
    }
  }
}
function peaks(L) {
  for(let i=0;i<3;i++){
    let y=0;
    for(let x=0;x<W;x++){
      const u=x-dx, v=u+i*69;
      y=y*.83+4*(h(x,i)-.5);
      const top=R(124+i*14-29*abs(sin((u-144)/72)) + 9*sin(v/19)+3*cos(v/6)+y);
      for(let j=top;j<196;j++){
        const sun=sin((v+j*.48)/13)+.35*cos((v+j*.41)/3)+.35*h(x,j);
        const snow=j-top<max(0,108-top)*.42+2*h(x,j);
        L.put(x,j,rock[clamp(9-i*2+(sun>.4?2:0)+(snow?3:0)+(j-top)/32,15)]);
        L.setNormal(x,j,sun*.45,-.32);
      }
    }
  }
}
function fir(L,x,y,n,c) {
  L.rect(x,y-n,1,n,c);
  for(let j=1;j<n*.95;j++){
    const w=j*.21*(.55+.5*h(x,j));
    L.rect(x-F(w),y-n+j,1+F(w)+F(w*h(j,x)*1.4),1,c);
  }
}
function lake(L) {
  for(let y=163;y<H;y++)for(let x=0;x<W;x++) {
    const k=R(2+h(y,2)*11), u=F((x+y*33)/k), r=h(u,y);
    const d=abs(x-dx-144+(r-.5)*(y-132));
    L.put(x,y,water[clamp(10-(y-163)/9+3*r+(d<17?5:d<65?2:0),17)]);
    L.setNormal(x,y,0,-.55-r*.43);
  }
  for(let x=0;x<W;x++){
    const t=R(153+7*sin(x/33)+3*cos(x/11));
    fir(L,x,166,166-t+R(8*h(x,1)),rock[5]);
    L.rect(x,165,1,1+F(6*h(x,2)),rock[6]);
  }
  for(let i=0;i<64;i++){
    const x=dx+R(196+h(i,0)*96),y=R(147+h(i,3)*15),n=R(h(i,7)*7)+4;
    L.rect(x,y,n,166-y,rock[4]);L.poly([[x-2,y],[x+n/2,y-4],[x+n+2,y]],rock[3]);
    L.rect(x+2,y+1,2,2,gold[11]);L.rect(x+2,168,1,2+i%4,water[12]);
  }
}
function leaves(L,x,y,n) {
  for(let j=0;j<56;j++){
    const a=h(j,x)*6.28,d=sqrt(h(j,y))*n, u=R(x+cos(a)*d), v=R(y+sin(a)*d*.76);
    const tone=clamp(5-(u-x+v-y)*4/n+h(j,2)*3,12);
    L.ellipse(u,v,3+j%4,2+j%3,gold[tone]);
    for(let k=0;k<5;k++) L.rect(u-6+F(h(j,k)*10),v-5+F(h(k,j)*7),2,1,gold[tone+1]);
  }
}
function ridge(L) {
  for(let x=0;x<W;x++){
    const u=x-dx, top=R(227+15*sin(u/52)-max(0,70-u)*.61+2*h(x,7));
    L.rect(x,top,1,H,pine[5]);
    if(x%4===0) fir(L,x,top+3,R(7+h(x,3)*27),pine[4+F(h(x,9)*4)]);
  }
  for(let i=0;i<26;i++) {
    const x=dx-39+F(130*h(i,1));
    leaves(L,x,183+R(x*.42-dx*.42+14*h(i,2)),9+i%7);
  }
}
const X=dx+354;
const lamps = [0,1,2].map(i=>({name:'lamp'+(i+1), x:X-58-i*32, y:176+i*16, radius:62, intensity:.54}));
const windows = [-38,-19,0,19,38].map((u,i)=>({name:'window'+(i+1), x:X+u, y:153, radius:36, intensity:.24}));
const sources = [...lamps, ...windows].map(q=>({...q,kind:'point',important:true,color:hexToLinear(0xffb25b)}));
const fixed = {unlit:true};
function observatory(L) {
  L.brush({occ:0,mat:{ramp:rock,contrast:.95}});
  const wall=createMasonry({bond:'ashlar',tones:'repaired',courses:[7,9,8],joint:17,seed:36});
  function stones(l,r,t,b) {
    for(let y=t;y<b;y++)for(let x=l;x<r;x++){
      const a=wall.at(x,y),u=(x-l)/(r-l), bevel=a.ly===1||a.lx===1;
      const tone=clamp(9-u*7+a.tone+(bevel?2:0)-(a.joint?3:0)-max(0,5-y+t),13);
      L.put(x,y,rock[tone]);L.setNormal(x,y,1.7*u-.85,bevel?-.52:0);
    }
  }
  stones(X-69,X+109,205,H);
  stones(X-47,X+47,109,208);
  L.brush({mat:fixed});
  for(const y of [110,123,174,201]) {
    L.rect(X-52,y,104,6,pine[1]);L.rect(X-52,y,104,2,brass[5]);L.rect(X-52,y,53,1,gold[10]);
    for(let x=-46;x<47;x+=12)L.rect(X+x,y+5,4,4,pine[2]);
  }
  for(const {x:u} of windows){
    L.disc(u,144,7,pine[1]);L.rect(u-7,144,15,24,pine[1]);
    L.brush({occ:0,emis:78,mat:{ramp:gold}});
    L.disc(u,144,5,gold[12]);L.rect(u-5,144,11,21,gold[10]);
    L.brush({emis:0,mat:fixed});
    L.rect(u,138,1,28,pine[2]);L.rect(u-5,146,11,2,pine[2]);L.rect(u-5,156,11,1,pine[2]);
    L.rect(u-8,167,17,2,brass[7]);
  }
  L.rect(X+38,64,13,40,pine[1]);L.rect(X+39,64,4,37,rock[8]);
  L.rect(X+36,60,17,6,pine[2]);L.rect(X+36,60,17,1,gold[9]);
  // 구면의 두 자오선이 만나는 개폐구. 경통의 길이축 u와 단면축 v를 같은 투영으로 쓴다.
  const c=cos(.52), s=sin(.52);
  const slot=y=>sqrt(max(0,56*56-(y-108)**2));
  for(let y=52;y<=108;y++){
    const w=slot(y), left=R(-.66*w), right=R(-.15*w);
    for(let x=-F(w);x<=F(w);x++){
      const z=sqrt(max(0,w*w-x*x))/56;
      const seam=abs(sin(Math.atan2(x,56*z)*5))<.12;
      const u=-(x+9)*c-(y-87)*s,v=-(x+9)*s+(y-87)*c;
      const shadow=u>0 && v>3 && v<9+z*10 && z>.29;
      const tone=clamp(4-x*.085+(108-y)*.058+3*z-(seam?3:0)-(y%9===0?1:0)+h(x,y),14);
      let color=shadow?rock[clamp(2+(v-8)*.43+z-(seam?2:0),8)]:brass[tone];
      if(x<left && (x===-F(w) || z<.17))color=brass[6];
      if(x>=left && x<=right && y<102){
        const edge=min(x-left,right-x);
        color=edge===0?brass[shadow?4:11]:edge<4?brass[shadow?1:4]:pine[0];
        if(x===right-3 && y%7===0)color=rock[8];
        if(x===left+2 && v<0)color=brass[7];
      }
      L.put(X+x,y,color);L.setNormal(X+x,y,x/56,(y-108)/56);
    }
  }
  // 마디는 원통을 따라 휘고, 렌즈의 유리와 테도 같은 각도로 보인다.
  for(let y=39;y<101;y++)for(let x=-85;x<0;x++){
    const u=-(x+9)*c-(y-87)*s, v=-(x+9)*s+(y-87)*c;
    if(u< -6 || (u<17 && x>=R(-.15*slot(y))-3))continue;
    const ring=u-4*sqrt(max(0,1-v*v/100));
    const lip=ring>=59, joint=(ring>22 && ring<27)||(ring>45 && ring<48);
    const radius=lip?10:joint?10:9;
    if(abs(v)>radius)continue;
    const q=v/radius,face=((u-64)/4.6)**2+q*q;
    if(u>=64 && face>1.14)continue;
    const collar=joint||lip;
    let color=brass[q<-.89?12:q<-.63?10:q<-.32?9:q<.1?7:5];
    if(q>.28)color=rock[q>.91?3:q>.76?6:4];
    if(collar)color=brass[q<-.83?13:q<-.35?11:q<.15?9:q<.65?6:4];
    if(ring<12)color=brass[q<-.4?6:q<.1?4:2];
    if(face<=1.14)color=face>.58?brass[q<0?13:8]:face>.4?pine[0]:q<-.23?brass[7]:q>.39?rock[6]:pine[2];
    L.put(X+x,y,color);L.setNormal(X+x,y,-s*q,c*q);
  }
  L.rect(X-58,105,116,5,pine[1]);L.rect(X-58,105,116,2,brass[9]);
  L.rect(X-1,33,2,20,brass[4]);L.rect(X-1,34,1,18,brass[10]);
  L.disc(X,36,3,brass[8]);L.disc(X-1,35,1,brass[12]);L.line(X-12,42,X+12,42,brass[9]);
  L.poly([[X-14,42],[X-7,39],[X-7,45]],brass[12]);
  L.poly([[X+7,42],[X+13,39],[X+13,45]],brass[6]);
  for(const y of [105,121]){
    L.rect(X-55,y,110,1,brass[10]);L.rect(X-55,y+1,110,1,pine[1]);
    for(let x=-54;x<=54;x+=6) L.rect(X+x,y-7,1,7,pine[2]);
    L.rect(X-55,y-8,110,1,pine[1]);
  }
  for(let i=0;i<34;i++){
    const x=X-62-i*4,y=201+i*2;
    L.rect(x,y,5,46,pine[1]);
    paintSurface(L,shapeRect(x,y,5,2),formFlat(),{ramp:gold,body:5,occ:0,light:{ramp:true,contrast:1.45}},{z:Z.SURFACE,ztest:false});
    L.brush({mat:fixed});
    if(i%4===0)L.rect(x,y-10,2,11,pine[0]);
    L.rect(x,y-11,5,1,pine[1]);
  }
  L.brush({mat:{ramp:rock,contrast:1.2}});
  for(let i=0;i<3;i++){
    const x=X-55-i*32,y=200+i*16;
    for(let j=0;j<26;j++)L.rect(x-3-j,y+F(j/2),1,1+F((26-j)/3),rock[3+F((26-j)/8)]);
  }
  L.brush({mat:fixed});
  for(const lamp of lamps){
    const x=lamp.x,y=lamp.y+22;
    L.rect(x-1,y-23,3,27,pine[0]);L.rect(x-4,y-27,9,11,pine[0]);
    L.brush({occ:0,emis:100,mat:{ramp:gold}});
    L.rect(x-3,y-26,7,8,gold[9]);L.rect(x-2,y-25,5,6,gold[13]);
    L.brush({emis:0,mat:fixed});
    L.poly([[x-7,y-27],[x,y-33],[x+7,y-27]],pine[1]);
    L.line(x-6,y-28,x,y-33,brass[10]);L.rect(x-4,y-18,8,1,brass[7]);
  }
  for(let i=0;i<32;i++) {
    const x=X+55+R(h(i,9)*148);
    fir(L,x,218,40+R(h(i,1)*107),pine[1+i%4]);
  }
  for(let i=0;i<9;i++) {
    const x=X-44+i*11;
    L.rect(x,180,2,21,pine[2]);L.rect(x,180,1,21,rock[8]);
    L.disc(x,188,2,brass[7]);
  }
  L.brush({mat:{ramp:gold,contrast:.55,receive:.45}});
  leaves(L,X-39,208,14);
  for(let i=0;i<23;i++)leaves(L,X-46+R(190*h(i,9)),222+R(32*h(i,5)),10+i%9);
}
function frame(L) {
  for(let x=0;x<W;x++){
    const u=x-dx;
    const mass=max(0,1-u/87,1-abs(u-194)/48,1-abs(u-469)/55);
    const y=min(H-1,R(269-22*mass+4*sin(u/34)+2*h(x,4)));
    L.rect(x,y,1,H,pine[1]);
    if(mass>.14 && x%4===0)fir(L,x,y+8,12+F(mass*(21+h(x,1)*26)),pine[1+F(h(x,9)*3)]);
  }
}
const stages=Object.entries({sky:vault,peaks,lake,ridge,surface:observatory,fore:frame})
  .map(([layer,paint])=>({name:layer,layer,paint:({layers})=>{
    const L=layers[layer];L.brush({mat:{unlit:true},ztest:false});paint(L);
  }}));
let t=0;
// 시간 이동에서는 이전 프레임의 연기 모양을 이어받지 않는다.
function smokeAt(seconds) {
  if(hide.has('smoke'))return null;
  const life=createLife({wind:createWind({x:2,gust:2,seed:9,loop:4}),view:[W,H],loop:4,seed:9});
  life.add(createLobes({
    moves:rise({from:[X+44,60],to:[[X+46,47],[X+64,35],[X+97,26]],speed:19,size:[3,5,9,11],spread:.12,sway:4,beats:2}),
    colors:[sky[15],rock[11],rock[8]],edge:'round',inside:'calm',z:.57,seed:12,
  }));
  life.update(seconds,{x:0,y:0});
  return life;
}
let life=smokeAt(0);
const style=makeStyle({z:.6,occ:0,shade:'flat',mat:{unlit:true}});
function move(b) {
  const a=t*PI/2;
  b.style(style);
  if(!hide.has('balloon')){
    const x=dx+72+R(7*sin(a)),y=65+R(5*cos(a));
    for(let j=-20;j<22;j++){
      const w=R(16*sqrt(max(0,1-(j/20)**2))*(j>5?1-(j-5)*.035:1));
      for(let i=-w;i<=w;i++)b.rect(x+i,y+j,1,1,i>w*.75?rock[5]:gold[abs(i)===w?6:clamp(7-i*.22-j*.065+(abs(i)<w*.34||abs(j-9)<2||j===-13?3:0),12)]);
    }
    for(let j=-15;j<13;j++){
      const u=R(10*sqrt(1-(j/19)**2));
      b.rect(x-u,y+j,1,1,gold[12]);b.rect(x+u,y+j,1,1,gold[4]);
    }
    for(let j=17;j<25;j++)for(const side of [-1,1])b.rect(x+side*(j<20?4:3),y+j,1,1,pine[1]);
    b.rect(x-2,y-21,5,2,pine[2]);b.rect(x-4,y+24,9,5,pine[1]);b.rect(x-3,y+25,6,3,gold[7]);b.rect(x-1,y+25,1,3,gold[4]);b.rect(x-4,y+24,9,1,gold[11]);
  }
  if(!hide.has('birds'))for(let i=0;i<5;i++){
    const x=dx+201+R(26*sin(a+i*.15))+i*7,y=89+R(6*cos(a+i*.34))+i*3;
    b.rect(x-2,y,5,1,pine[0]);b.rect(x-1,y+1,2,1,pine[1]);
    for(const side of [-1,1])for(let j=1;j<=5;j++){
      const wing=R(sin(j*.49)*cos(4*a+i)*3);
      b.rect(x+side*j,y-wing,1,j<4?2:1,pine[1]);
    }
  }
  if(!hide.has('glitter'))for(let i=0;i<29;i++){
    const x=dx+144+R(62*(h(i,4)-.5)+6*sin(2*a+i)),y=171+F(28*h(i,7));
    b.rect(x,y,4+R(3*sin(3*a+i)),1,water[16+R(.5+.5*cos(a+i))]);
    if(sin(3*a+i)>.92)b.rect(x+3,y-2,1,5,water[17]);
  }
}
const app=await createApp({canvas:document.getElementById('view'),width:W,height:H,seed:43,
  rendererOptions:{depth:stack.depth}, scenes:{main:app=>({
    camera:{x:0,y:0},
    enter(){
      app.renderer.setEnvironment(withUrlEnv(stack.apply({palette:'solstice',sun:{intensity:0},bloom:{intensity:0},
        lights:{breath:0,dither:0,normal:.45},ambient:{near:[.68,.61,.68],far:[1,1,1]},grade:{dither:0,ditherFar:0}})));
      app.renderer.preloadPalette('solstice');
      app.setLayers(bakeScene({seed:43,view:[W,H],size:[W,H],layers:stack.layers,stages}));
    },
    time(s){ t=s%4; life=smokeAt(t); },
    update(){},
    render(r){
      life?.draw(r.batch,0,r.camera);
      move(r.batch);
      if(!Q.has('dark'))for(const light of sources)r.addLight(light);
    },
    inspect:()=>({loop:4}),boxes:()=>[],
  })},initial:'main'});
app.start();
