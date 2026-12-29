import { EXIT, PxaError, hex6 } from './util.mjs';
import fs from 'node:fs';
import path from 'node:path';

const fail = msg => { throw new PxaError(msg, EXIT.USAGE); };
export function cells(cut, { grid, boxes }, exact) {
  const { W,H,mask } = cut;
  if (grid && boxes) fail('Use either --grid rowsxcols or --boxes x,y,w,h;... .');
  if (grid) {
    const [rows,cols] = grid.split('x').map(Number);
    if (!/^[1-9]\d*x[1-9]\d*$/.test(grid) || cols > W || rows > H || rows*cols > 4096) fail('Expected --grid rowsxcols, e.g. 2x4 (up to 4096 cells).');
    boxes = Array.from({length:rows*cols},(_,i) => {
      const x = i%cols, y = Math.floor(i/cols), X = Math.round(x*W/cols), Y = Math.round(y*H/rows);
      return [X,Y,Math.round((x+1)*W/cols)-X,Math.round((y+1)*H/rows)-Y];
    });
  }
  const id = new Int32Array(W*H);
  const list = boxes.map((box,i) => {
    const [x,y,w,h] = box;
    if (box.length!==4 || !box.every(Number.isInteger) || x<0 || y<0 || w<1 || h<1 || x+w>W || y+h>H) fail('Invalid box '+(i+1)+': '+box);
    let x0=W,y0=H,x1=-1,y1=-1;
    for(let v=y;v<y+h;v++) for(let u=x;u<x+w;u++) {
      const j=v*W+u;
      if(!mask[j]) continue;
      if(id[j]) fail('Overlapping boxes at '+[u,v]);
      id[j]=i+1;
      x0=Math.min(x0,u); y0=Math.min(y0,v); x1=Math.max(x1,u); y1=Math.max(y1,v);
    }
    if(x1<0) fail('Empty cell '+(i+1)+'. Check --grid, --boxes or --mask.');
    if(exact) {x0=x; y0=y; x1=x+w-1; y1=y+h-1;}
    return { x0,y0,x1,y1,ids:[i+1],floor:y1,row:y };
  });
  return {id,list};
}

// 수가 틀린 경우에만 원화 사본에 칸과 1부터 시작하는 읽기 순서를 표시한다.
export function markBoxes(ws, name, png, img, list) {
  const {width:w,height:h}=img, data = Uint8Array.from(img.data);
  const put = (x,y,ink=false) => {
    if(x>=0&&y>=0&&x<w&&y<h) data.set(ink?[0,0,0,255]:[255,225,0,255],4*(y*w+x));
  };
  const font=[0o75557,0o26227,0o71747,0o71717,0o55711,0o74717,0o74757,0o71111,0o75757,0o75717];
  const scale = Math.max(1,Math.floor(w/500));
  list.forEach(({x0,y0,x1,y1},i)=>{
    for(let x=x0;x<=x1;x++){put(x,y0);put(x,y1);}
    for(let y=y0;y<=y1;y++){put(x0,y);put(x1,y);}
    [...String(i+1)].forEach((n,k)=>{
      for(let v=-scale;v<6*scale;v++)for(let u=-scale;u<4*scale;u++){
        const x=Math.floor(u/scale),y=Math.floor(v/scale);
        put(x0+scale+4*k*scale+u,y0+scale+v,x>=0&&x<3&&y>=0&&y<5&&!!(font[n]&(1<<(14-y*3-x))));
      }
    });
  });
  const file='build/'+name+'.boxes.png';
  fs.mkdirSync(path.join(ws.dir,'build'),{recursive:true});
  fs.writeFileSync(path.join(ws.dir,file),png.encodePNG({width:w,height:h,data}));
  return file;
}

export function exactFrames(sheets, fixed, notes) {
  const ramps=fixed?.ramps??{}, keys=fixed?.keys??{}, chars=new Map(), anims=[];
  for (const [ch,key] of Object.entries(keys)) {
    const [r,i]=key.split(':'); chars.set(ramps[r].keys[i].toLowerCase(),ch);
  }
  function colour(data,i) {
    const hex=hex6(data[i]<<16|data[i+1]<<8|data[i+2]);
    if (!chars.has(hex)) {
      if(fixed) fail('New exact colour '+hex+'. Review --palette --no-write first.');
      const n=chars.size;
      if(n>=256) fail('Exact supports up to 256 colours.');
      const ch=String.fromCharCode(0x400+n), name='ink'+Math.floor(n/12);
      const ramp=ramps[name]??={keys:[],steps:2};
      keys[ch]=name+':'+ramp.keys.length;
      ramp.steps=Math.max(2,ramp.keys.push(hex));chars.set(hex,ch);
    }
    return chars.get(hex);
  }
  for (const {s,img,f} of sheets) for(const p of s.poses) {
    const frames=f.list.slice(p.from??0,(p.from??0)+p.count).map(b=>{
      const rows=[];
      for(let y=b.y0;y<=b.y1;y++){
        let row='';
        for(let x=b.x0;x<=b.x1;x++){
          const i=y*img.width+x;
          if(img.data[4*i+3]%255)fail('Exact requires binary alpha (0 or 255).');
          row+=b.ids.includes(f.id[i]) ? colour(img.data,4*i) : '.';
        }
        rows.push(row);
      }
      return {rows,at:[-Math.floor(rows[0].length/2),-rows.length]};
    });
    if(frames.length!==p.count)fail('Not enough cells for '+p.name);
    anims.push({...p,view:s.view??'side',frames});
  }
  if(!fixed)for(const r of Object.values(ramps))if(r.keys.length===1)r.keys.push(r.keys[0]);
  return {ramps,keys,colours:[...chars.keys()],anims,notes};
}
