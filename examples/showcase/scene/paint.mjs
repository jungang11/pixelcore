// 정수 좌표, 투명색 -1. 이펙트에서는 색 대신 램프 번호를 쓴다.
export const tau = Math.PI * 2;
export const clamp = x => Math.max(0, Math.min(1, x));
export function mix(a,b,t) {
  t=clamp(t);
  let v=0;
  for(const s of [0,8,16]) v |= Math.round(((a>>s)&255)*(1-t)+((b>>s)&255)*t)<<s;
  return v;
}
export function random(seed) {
  return () => ((seed = (Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}
export function canvas(w,h) {
  const buf=new Int32Array(w*h).fill(-1);
  function dot(x,y,c) {
    x=Math.round(x); y=Math.round(y);
    if(x>=0&&y>=0&&x<w&&y<h) buf[x+y*w]=c;
  }
  function rect(x,y,a,b,c) {
    for(let i=0;i<b;i++) for(let j=0;j<a;j++) dot(x+j,y+i,c);
  }
  function line(x,y,u,v,c,r=1) {
    const n=Math.ceil(Math.max(1,Math.abs(u-x),Math.abs(v-y)));
    for(let i=0;i<=n;i++) rect(x+(u-x)*i/n,y+(v-y)*i/n,r,r,c);
  }
  function oval(x,y,a,b,c) {
    for(let j=-Math.floor(b);j<=b;j++) {
      const k=Math.floor(a*Math.sqrt(1-j*j/(b*b)));
      rect(x-k,y+j,2*k+1,1,c);
    }
  }
  function poly(points,c) {
    const Y=points.map(p=>p[1]);
    for(let y=Math.ceil(Math.min(...Y)); y<Math.max(...Y);y++){
      const xs=[];
      for(let i=0;i<points.length;i++){
        const [x1,y1]=points[i], [x2,y2]=points[(i+1)%points.length];
        if((y1<=y)!==(y2<=y)) xs.push(x1+(x2-x1)*(y-y1)/(y2-y1));
      }
      xs.sort((a,b)=>a-b);
      for(let i=0;i<xs.length;i+=2) line(Math.round(xs[i]),y,Math.round(xs[i+1]),y,c);
    }
  }
  function stamp(src,x,y){
    for(let j=0;j<src.h;j++) for(let i=0;i<src.w;i++){
      const c=src.buf[j*src.w+i]; if(c>=0)dot(x+i,y+j,c);
    }
  }
  function rgba(){
    const data=Buffer.alloc(w*h*4);
    buf.forEach((c,i)=>{if(c>=0)data.writeUInt32BE((c*256+255)>>>0,i*4)});
    return {width:w,height:h,data};
  }
  return {buf,w,h,dot,rect,line,oval,poly,stamp,rgba};
}
