// 가장자리 색이 배경과 바로 안쪽 색의 혼합일 때만 안쪽 색으로 되돌린다.
export function despill({W,H,L,mask}, data, ground, apply=true) {
  let edges=0, mixed=0, changed=0;
  const directions=[1,-1,W,-W];
  if (Math.max(...ground)-Math.min(...ground)<55) return;
  const rgb=i=>[data[4*i],data[4*i+1],data[4*i+2]];
  for(let i=W+1;i<W*(H-1)-1;i++){
    if(!mask[i] || i%W<3 || i%W>=W-3)continue;
    let edge=false, best=Infinity, source;
    for(const d of directions){
      if(!mask[i+d])continue;
      let depth=1;
      while(depth<=3 && mask[i-depth*d])depth++;
      if(depth>3 || !data[4*(i-depth*d)+3])continue;
      edge=true;
      const c=rgb(i), bg=rgb(i-depth*d);
      for(let step=1;step<=3 && mask[i+step*d];step++){
        const j=i+step*d, base=rgb(j);
        if(step===1 && c.every((v,k)=>Math.abs(v-base[k])<12))break;
        const v=bg.map((x,k)=>x-base[k]);
        const norm=v[0]**2+v[1]**2+v[2]**2;
        if(norm<10000)continue;
        const t=v.reduce((sum,x,k)=>sum+x*(c[k]-base[k]),0)/norm;
        if(t<.09 || t>.95)continue;
        const error=Math.hypot(...c.map((x,k)=>x-base[k]-v[k]*t));
        if(error<best && (depth===1 || error<18)){best=error;source=j;}
      }
    }
    if(edge)edges++;
    if(best<40)mixed++;
    if(apply && best<27){
      L.copyWithin(3*i,3*source,3*source+3);
      changed++;
    }
  }
  return 'Edge spill candidates '+mixed+'/'+edges+', corrected '+changed+', uncertain '+(mixed-changed)+'. Check the rim. Set despill:false to keep original edge colours.';
}
