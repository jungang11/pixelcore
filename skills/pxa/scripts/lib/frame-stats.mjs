// 진단은 도트 좌표다. 옷은 몸통 높이의 색 분포로 가늠하므로 팔과 도구도 포함된다.
export function frameStats(anim, keys, ramps, kind) {
  const rgb = Object.fromEntries(Object.entries(keys).map(([key, ref]) => {
    const [r,i] = ref.split(':');
    return [key,ramps[r].keys[i]];
  }));
  const uses = new Map();
  const frames = anim.frames.map(({rows,at}) => {
    const pixels = new Map(), chest = new Map(), soles = [];
    const top = rows.findIndex(row => /[^.]/.test(row));
    const bottom = rows.findLastIndex(row => /[^.]/.test(row));
    const height = bottom < 0 ? 0 : bottom-top+1;
    let area=0, total=0;
    rows.forEach((row,y) => {
      for (let x=0;x<row.length;x++) {
        if(row[x]==='.')continue;
        const c=rgb[row[x]];
        pixels.set(c,(pixels.get(c)??0)+1); area++;
        if (y===bottom) soles.push(x+at[0]+0.5);
        if (y>=top+height*0.32 && y<top+height*0.62) {
          chest.set(c,(chest.get(c)??0)+1); total++;
        }
      }
    });
    for(const c of pixels.keys())uses.set(c,(uses.get(c)??0)+1);
    for(const [c,n] of chest)chest.set(c,n/total);
    const width=Math.max(...rows.map(s=>s.replace(/^\.+|\.+$/g,'').length));
    return {width,height,foot:soles.length ? soles.reduce((a,b)=>a+b,0)/soles.length : 0,pixels,chest,area};
  });
  const first=frames[0], widest=frames.reduce((a,b)=>a.width>=b.width?a:b);
  const tool=/^(tool|hoe|slash|attack)$/.test(anim.name);
  return frames.map(({width,height,foot,pixels,chest,area},i)=>{
    const delta=height-first.height, dx=Math.round((foot-first.foot)*10)/10;
    const rare=frames.length===1 ? 0 : Math.round(1000*[...pixels].reduce((s,[c,n])=>s+(uses.get(c)===1?n:0),0)/Math.max(1,area))/10;
    const cloth=100-Math.round(100*[...chest].reduce((s,[c,n])=>s+Math.min(n,first.chest.get(c)??0),0));
    const fixes=[];
    if (kind!=='object') {
      if (Math.abs(delta)>2) fixes.push('check crop/scale (--grid or --boxes)');
      if (Math.abs(dx)>1 && !['walk','run'].includes(anim.name)) fixes.push('if planted, set poses.shift['+i+']=['+Math.round(-dx)+',0]');
      if (cloth>35) fixes.push('match torso keys to frame 0 in frames/'+anim.name+'.'+anim.view+'.txt');
    }
    if(tool && kind!=='object'){
      const lost=[...widest.pixels].some(([c,n])=>n>=widest.area*.025 && !pixels.has(c));
      if(width<widest.width*.85 || lost)fixes.push('possible missing tool (width '+width+'/'+widest.width+(lost?', colour lost':'')+'). Check grip and repeat the tool in every pose');
    }
    if(rare>2) fixes.push('merge unique colours in frames or lower trace.json colours');
    const line = anim.name+'.'+anim.view+'.'+i+' height '+height+' ('+delta+')'+
      (kind==='object'?'':' foot dx '+dx+' torso '+cloth+'%')+' unique '+rare+'%'+(fixes.length?' → '+fixes.join(', '):'');
    return {height,delta,rare,...(kind==='object'?{}:{dx,cloth}),line};
  });
}
