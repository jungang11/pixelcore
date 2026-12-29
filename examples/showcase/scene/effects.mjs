// 정수 격자에 궤적, 불꽃, 입체 먼지를 그려 PXA draw 레이어 입력으로 저장한다.
// 자산이 이미 있는 폴더는 건드리지 않는다.
import fs from 'node:fs';
import path from 'node:path';
import {canvas,random,tau,clamp} from './paint.mjs';

const output=process.argv[2];
if(!output) throw Error('출력할 작업 공간 경로가 필요합니다.');
const steps=['red:3','brown:3','brown:6','yellow:0','yellow:1','violet:2','brown:5','brown:7','blue:6','blue:7','teal:2'];
const keys=Object.fromEntries(steps.map((v,i)=>[String.fromCharCode(i+97),v]));
function asset(id,cell,pivot,clips){
  const dir=path.join(output,'assets',id);
  fs.mkdirSync(dir,{recursive:true});
  const animations=clips.map(([name,count,draw])=>{
    const frames=[];
    for(let i=0;i<count;i++){
      const im=canvas(...cell);
      draw(im,i/(count-1),...pivot);
      const rows=[];
      for(let y=0;y<im.h;y++){
        let s='';
        for(const c of im.buf.subarray(y*im.w,(y+1)*im.w)) s+=c<0?'.':String.fromCharCode(c+97);
        rows.push(s.replace(/\.+$/,'')||'.');
      }
      while(rows.at(-1)==='.')rows.pop();
      if(!rows.length)throw Error(name+' 빈 프레임 '+i);
      frames.push(rows);
    }
    return {name,fps:20,frames:count,layers:[{kind:'draw',at:[-pivot[0],pivot[1]],keys,frames}]};
  });
  const spec={schema:1,id,type:'vfx',style:'parts',cell,pivot,animations};
  fs.writeFileSync(path.join(dir,'asset.json'),JSON.stringify(spec,null,2)+'\n',{flag:'wx'});
}

// 각도는 화면상 오른쪽 0, 아래 90도. 끝을 쫓아가는 세 줄의 이중 곡선.
function wrench(start,end,aspect) {
  return (im,t,x,y)=>{
    const head=.77+.23*Math.min(t*2,1),tail=t*.89;
    for(const [r,width,lag] of [[62,4,.18],[41,3,.08],[54,12,0]]){
      if(lag && t>.73)continue;
      for(let i=0;i<=480;i++){
        const u=i/480, a=(start+(end-start)*(tail+(head-tail)*u-lag))*tau/360;
        const thick=width*(1-t*.66)*Math.sin(Math.PI*u)**.64;
        const radius=r-7*(1-u)**2;
        for(let j=0;j<thick;j+=.45){
          const v=j/thick;
          im.dot(x+(radius-j)*Math.cos(a),y+aspect*(radius-j)*Math.sin(a),v<.11?1:v<.32?3:v<.66?4:v<.89?2:1);
        }
      }
    }
  };
}
asset('fx_wrench',[140,140],[70,70],[
  ['sweep',8,wrench(165,-22,.36)],['lift',8,wrench(63,-111,1)],['slam',8,wrench(-131,57,1)]
]);
function burst(im,t,x,y,ground=false){
  const R=random(113);
  const count=ground?11:15;
  for(let i=0;i<count;i++){
    const a=(ground?Math.PI*(1+(i+.36)/count):tau*i/count)+(R()-.5)*.16;
    const u=Math.cos(a),v=Math.sin(a),s=.62+R()*.38;
    if((t>.48&&i%2) || (t>.76&&i%4))continue;
    const d=(8+38*Math.sqrt(t))*s,len=(36-25*t)*s,b=(4.9-1.6*t)*s;
    const p=(z,k)=>[x+u*z-v*k,y+v*z+u*k+(ground?0:t*t*6)];
    for(const [q,c] of [[1,0],[.83,1],[.61,3],[.37,4]]){
      im.poly([p(d,0),p(d+len*.32,b*q),p(d+len*(.6+.4*q),0),p(d+len*.32,-b*q)],c);
    }
  }
  if(t<.5){
    const r=14*(1-1.8*t);
    im.oval(x,y,r,r*.65,2);im.oval(x,y,r*.8,r*.5,4);
  }
}
asset('fx_metal',[124,124],[62,62],[['hit',8,burst]]);

// 서로 맞닿은 둥근 덩어리들이 바깥 윤곽을 공유한다. 위·왼쪽 가장자리만 밝힌다.
function plume(im,t,cx,cy,mode){
  const steam=mode==='steam',run=mode==='run';
  const R=random(347), count=steam?7:run?5:10, blobs=[];
  for(let i=0;i<count;i++){
    const u=i/count,dir=i%2?1:-1;
    const dx=steam?Math.sin(u*9+t*3)*(2+u*9+t*11):run?-u*(30+27*t):dir*(10+u*40+21*t);
    const dy=steam?-7-u*51-t*36:-3-(run?9:16)*Math.sin(u*Math.PI)-t*(run?10:15);
    const r=(steam?7+u*10:run?7:11)*(.75+R()*.42)*(1-.66*t);
    if((t>.54 && i%2) || (t>.8 && i%(run?2:4))) continue;
    for(const [a,b,k] of [[-.65,0,.68],[.64,.04,.56],[.11,-.64,.63],[0,0,1]]){
      blobs.push([Math.round(cx+dx+a*r),Math.round(cy+dy+b*r),r*k]);
    }
  }
  const tones=steam?[5,8,9,10,4]:[5,6,7,3,4];
  const h=new Float32Array(im.buf.length);
  for(const [x,y,r] of blobs){
    for(let v=-Math.ceil(r);v<=r;v++)for(let u=-Math.ceil(r);u<=r;u++){
      const q=r*r-u*u-v*v*1.38;
      if(q>0){
        const k=(y+v)*im.w+x+u;
        h[k]=Math.max(h[k],Math.sqrt(q));
      }
    }
  }
  for(let i=0;i<h.length;i++){
    if(!h[i])continue;
    const l=h[i+1]-h[i-1]+1.2*(h[i+im.w]-h[i-im.w]);
    const band= !h[i+im.w]||!h[i+1]?0:l<-1?1:l<1?2:l<3?3:4;
    im.buf[i]=tones[band];
  }
}
asset('fx_slam',[168,80],[84,64],[['impact',10,(im,t,x,y)=>{
  plume(im,t,x,y,'impact');
  if(t<.78)burst(im,t*1.2,x,y,true);
}]]);
asset('fx_dust',[76,44],[61,34],[['run',8,(im,t,x,y)=>plume(im,t,x,y,'run')]]);
asset('fx_steam',[88,124],[44,108],[['vent',12,(im,t,x,y)=>plume(im,t,x,y,'steam')]]);
