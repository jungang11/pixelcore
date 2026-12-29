// `pxa trace <id>`: from a picture that only LOOKS like pixel art (an image model's pose sheet, a scan) to real pixels.
// The figures are cut from a plain ground, their colours are found once for the whole asset, every figure is put on a true
// grid of the size the game needs, and the result is written as TEXT frames (assets/<id>/frames/<animation>.txt) that a
// person or an agent can review. The picture itself is never part of the asset.
//
// assets/<id>/trace.json:
// { "height": 72, "colours": 24, "ground": "#00b140",
//   "pixelArt": true, "skin": "#fac594",
//   "sheets": [ { "file": "<picture>", "standing": 232, "poses": [ { "name": "run", "from": 0, "count": 8, "fps": 14, "loop": true } ],
//                 "anchor": "tunic", "order": "rows" } ] }
import fs from 'node:fs';
import path from 'node:path';
import { toOklab } from './color.mjs';
import { listAssets } from './spec.mjs';
import { separate } from './separate.mjs';
import { despill } from './despill.mjs';
import { cells, markBoxes, exactFrames } from './cells.mjs';
import { frameStats } from './frame-stats.mjs';
import { PxaError, EXIT, hex6, isId, sha256 } from './util.mjs';

const lab = (r, g, b) => toOklab((r << 16) | (g << 8) | b);
const d2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/** the picture as OKLab, and which px are figure (not the ground colour, holes between the legs included) */
export function cutOut(img, ground, tolerance = 0.075, pixelArt = false) {
  const { width: W, height: H, data } = img, L = new Float32Array(W * H * 3), mask = new Uint8Array(W * H);
  const g = ground ?? cornerColour(img), G = lab(...g), green = g[1] > g[0] + 50 && g[1] > g[2] + 50;
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2];
    const spill = green && (!pixelArt || gg > Math.max(r, b) * 1.15);
    const p = lab(r, spill ? Math.min(gg, Math.max(r, b)) : gg, b);
    L[i * 3] = p[0]; L[i * 3 + 1] = p[1]; L[i * 3 + 2] = p[2];
    if (data[i * 4 + 3] < 128) continue;
    // on a green ground everything greener than any cloth is ground too (soft edges, shadows on it)
    mask[i] = d2(green ? lab(r, gg, b) : p, G) > tolerance ** 2 && !(green && gg > r * 1.25 && gg > b * 1.25 && gg > 60) ? 1 : 0;
  }
  return { W, H, L, mask };
}
function cornerColour({ width: W, height: H, data }) {
  const at = (x, y) => [0, 1, 2].map((k) => data[(Math.max(0, Math.min(H-1,y)) * W + Math.max(0, Math.min(W-1,x))) * 4 + k]), c = [at(3, 3), at(W - 4, 3), at(3, H - 4), at(W - 4, H - 4)];
  return [0, 1, 2].map((k) => c.map((v) => v[k]).sort((a, b) => a - b)[1]);
}

/** the separate figures of a sheet, in reading order (rows from the top, then left to right); dust is dropped, near pieces are joined */
export function figures(cut, o = {}, notes = []) {
  const { W, H, mask } = cut, id = new Int32Array(W * H), found = [], stack = [];
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || id[s]) continue;
    const n = found.length + 1, b = { n, x0: W, y0: H, x1: 0, y1: 0, area: 0 };
    stack.push(s); id[s] = n;
    while (stack.length) {
      const i = stack.pop(), x = i % W, y = (i / W) | 0;
      b.area++; if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x; if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx, v = y + dy, j = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && mask[j] && !id[j]) { id[j] = n; stack.push(j); } }
    }
    found.push(b);
  }
  const big = found.reduce((n,b) => Math.max(n,b.area),0);
  if (o.inspect) return found;
  if (o.clean) {
    // 칸을 살짝 넘는 도구와 모자도 연결된 몸의 칸으로 함께 옮긴다.
    const [rows,cols] = o.grid.split('x').map(Number);
    if (!/^[1-9]\d*x[1-9]\d*$/.test(o.grid) || rows*cols>4096) throw new PxaError('Invalid guide grid.');
    const list = Array.from({length:rows*cols},(_,k)=>({
      row: Math.floor(k/cols), ids:[], x0:W, y0:H, x1:-1, y1:-1, floor:-1
    }));
    // 도구와 이웃이 붙어 한 칸보다 훨씬 넓으면 경계 부근에서 가장 가는 열을 나눈다.
    const width = W/cols;
    let next = found.length;
    for (const b of found) {
      if (b.area < big*0.002) continue;
      if (b.x1-b.x0 > 1.3*width) {
        const edge = (Math.floor(b.x0/width)+1)*width;
        let best = Infinity, split;
        for (let x=Math.ceil(edge-width*.12);x<=edge+width*.12;x++) {
          let score=Math.abs(x-edge)/width;
          for(let y=b.y0;y<=b.y1;y++) if(id[y*W+x]===b.n) score++;
          if(score<best){split=x;best=score;}
        }
        if (split>b.x0 && split<b.x1) {
          notes.push('Touching guide poses at x='+split+', y='+b.y0+'..'+b.y1+'. Check overlapping tools and feet. Use wider spacing or --mask.');
          const right = {...b,n:++next,x0:split};
          for(let y=b.y0;y<=b.y1;y++)for(let x=split;x<=b.x1;x++)if(id[y*W+x]===b.n)id[y*W+x]=right.n;
          b.x1=split-1;
          found.push(right);
        }
      }
      const k = Math.floor((b.y0+b.y1)*rows/(2*H))*cols + Math.floor((b.x0+b.x1)*cols/(2*W));
      const m = list[k];
      m.ids.push(b.n);
      m.x0=Math.min(m.x0,b.x0); m.y0=Math.min(m.y0,b.y0);
      m.x1=Math.max(m.x1,b.x1); m.floor=m.y1=Math.max(m.y1,b.y1);
    }
    const empty = list.findIndex(b => !b.ids.length);
    if (empty>=0) throw new PxaError('Empty guide cell '+(empty+1)+'. Try --grid '+o.grid+' with --actions for touching figures.');
    return {id,list};
  }
  const main = found.filter((b) => b.area >= big * (o.least ?? 0.25)).map((b) => ({ ...b, ids: [b.n] }));
  // a sword or a tail of cloth that is cut off belongs to the nearest figure
  for (const b of found) {
    if (b.area >= big * (o.least ?? 0.25) || b.area < big * 0.002) continue;
    const near = main.map((m) => [Math.max(0, m.x0 - b.x1, b.x0 - m.x1) + Math.max(0, m.y0 - b.y1, b.y0 - m.y1), m]).sort((p, q) => p[0] - q[0])[0];
    if (!near || near[0] > (o.join ?? 14)) continue;
    const m = near[1]; m.ids.push(b.n); m.x0 = Math.min(m.x0, b.x0); m.x1 = Math.max(m.x1, b.x1); m.y0 = Math.min(m.y0, b.y0); m.y1 = Math.max(m.y1, b.y1);
  }
  // rows: figures whose heights overlap by half stand on one line
  const rows = [];
  for (const m of main.sort((a, b) => a.y1 - b.y1)) {
    const r = rows.find((q) => Math.min(q.y1, m.y1) - Math.max(q.y0, m.y0) > 0.4 * Math.min(q.y1 - q.y0, m.y1 - m.y0));
    if (r) { r.list.push(m); r.y0 = Math.min(r.y0, m.y0); r.y1 = Math.max(r.y1, m.y1); } else rows.push({ y0: m.y0, y1: m.y1, list: [m] });
  }
  rows.sort((a, b) => a.y0 - b.y0);
  return { id, list: rows.flatMap((r) => r.list.sort((a, b) => a.x0 - b.x0).map((m) => ({ ...m, floor: r.y1 }))) };
}

// 새 설정만 경계 채움과 일반 색상 처리를 사용한다.
// 빈 칸과 두 명이 한 칸에 들어온 경우를 자르기 전에 확인한다. 문자는 OCR 대신 떨어진 글자 모양만 후보로 잡는다.
export function sheetIssues(img, grid, actions, cut) {
  const [rows,cols]=grid.split('x').map(Number);
  const {width:W,height:H,data}=img, h=H/rows,w=W/cols;
  const rgb=cornerColour(img);
  cut??=separate(img,rgb,Math.max(...rgb)-Math.min(...rgb)>140 ? .12 : .055);
  const parts=figures(cut,{inspect:true}), counts=Array(rows*cols).fill(0), issues=[];
  const small=[];
  for(const b of parts){
    const height=b.y1-b.y0+1, width=b.x1-b.x0+1;
    if(height>=h*.42 && b.area>=w*h*.035){
      counts[Math.floor((b.y0+b.y1)/(2*h))*cols+Math.floor((b.x0+b.x1)/(2*w))]++;
    }else if(height>h*.035 && height<h*.2 && width<height*1.6 && b.area>height*width*.12)small.push(b);
  }
  if(counts.some(n=>n!==1))issues.push('Expected '+counts.length+' figures, found '+counts.reduce((a,b)=>a+b,0)+' by cell ['+counts+']');
  if(small.some(a=>small.filter(b=>Math.abs(a.y1-b.y1)<h*.025 && Math.abs(a.y0-b.y0)<h*.035).length>=3))
    issues.push('Possible text or labels');
  let cell=0;
  for(const part of actions.split(',')){
    const [name,n]=part.split(':');
    if(!Number.isSafeInteger(+n) || +n<1 || +n>counts.length-cell)throw new PxaError('Invalid guide action count.');
    for(let j=0;j<+n;j++,cell++){
      if(!['tool','hoe','attack','slash'].includes(name))continue;
      const x0=Math.round(cell%cols*w),y0=Math.round(Math.floor(cell/cols)*h);
      let yellow=0;
      for(let y=y0;y<Math.round(y0+h)&&y<H;y++)for(let x=x0;x<Math.round(x0+w)&&x<W;x++){
        const i=y*W+x,k=i*4;
        if(cut.mask[i] && data[k]>209 && data[k+1]>175 && data[k+2]<95 && data[k]>=data[k+1]-10)yellow++;
      }
      if(yellow>w*h*.006)issues.push('Possible yellow stick in cell '+(cell+1));
    }
  }
  return issues;
}

function readSheet(png, bytes, s, conf, external, notes, inspect) {
  const img = png.decodePNG(bytes);
  if (Math.min(img.width, img.height) < 1) throw new PxaError('Empty sheet.', EXIT.USAGE);
  const ground = s.ground ?? conf.ground;
  const rgb = ground ? [1,3,5].map(k => parseInt(ground.slice(k,k+2),16)) : cornerColour(img);
  const tolerance = s.tolerance ?? conf.tolerance ?? (Math.max(...rgb)-Math.min(...rgb)>140 ? 0.12 : 0.055);
  const cut = conf.exact
    ? { W: img.width, H: img.height, mask: Uint8Array.from({ length: img.width*img.height }, (_,i) => +(img.data[i*4+3]>0)) }
    : conf.background === 'flood' || external
      ? separate(img, rgb, tolerance, external && png.decodePNG(external), notes)
      : cutOut(img, ground ? rgb : undefined, s.tolerance ?? conf.tolerance, conf.pixelArt);
  if (inspect) {
    const issues=sheetIssues(img,s.grid,inspect,cut);
    if(issues.length)throw new PxaError(issues.join('. ')+'. Retry with another --seed or check --grid and --actions manually.');
  }
  if (conf.despill !== undefined && !conf.exact && !external && !cut.alpha) {
    const report=despill(cut,img.data,rgb,conf.despill);
    if(report)notes.push(report);
  }
  const f = s.clean && s.grid && !conf.exact ? figures(cut,s,notes)
    : s.grid || s.boxes ? cells(cut, s, conf.exact) : figures(cut, s);
  const legacy = conf.lockFeet ? cutOut(img, ground ? rgb : undefined, s.tolerance ?? conf.tolerance) : null;
  return { s, img, cut, f, legacy, ground: hex6(rgb[0]<<16|rgb[1]<<8|rgb[2]), tolerance };
}

export async function startSheet(ws, id, png, opts) {
  const { sheet, actions, height = 48, skin = '#ffc398', kind = 'human', exact = false, tier = 'hi', ppu = ws.defaults.ppu } = opts;
  const fail = msg => { throw new PxaError(msg, EXIT.USAGE); };
  if (!isId(id) || !actions || !sheet) fail('pxa trace <id> --sheet poses.png --actions idle:2,walk:6,tool:4');
  if (!Number.isInteger(+height) || height < 8 || height > 256) fail('--height 8..256');
  if (!Number.isInteger(+ppu) || ppu < 1 || ppu > 4096 || !['lo','hi','hd'].includes(tier)) fail('--ppu 1..4096, --tier lo|hi|hd');
  if (!['object','human'].includes(kind)) fail('--kind human|object');
  if (!/^#[0-9a-f]{6}$/i.test(skin)) fail('--skin #rrggbb');
  if (exact && (opts.mask || opts.height || opts.skin)) fail('--exact keeps source pixels. Omit --mask, --height and --skin.');
  const dir = path.join(ws.dir,'assets',id);
  if (fs.existsSync(dir) || fs.existsSync(path.join(ws.dir,'styles',id+'.json'))) {
    throw new PxaError('Asset or style already exists: '+id+'. Choose another name.', EXIT.CONFLICT);
  }
  const files = sheet.split(','), views = (opts.view ?? 'side').split(','), masks = opts.mask?.split(',');
  if (new Set(views).size !== views.length || views.some(v => !['side','front','back'].includes(v)) ||
      files.length !== views.length || masks && masks.length !== files.length)
    fail('Use one PNG per view: --sheet s.png,f.png,b.png --view side,front,back. Mirror left-facing poses to face right first.');
  const person = !exact && kind === 'human', storage = new Map(), grids = [], said = [];
  const conf = { kind, ppu:+ppu, tier, background:'flood', exact, pixelArt: !exact, edges: !exact,
    ...(!exact && {height:+height,colours:32,twin:0.032,despill:true,natural:true}), ...(person && { skin }), sheets:[] };
  const read = (name, dest) => {
    try {
      const bytes = fs.readFileSync(path.resolve(ws.dir,name));
      storage.set(dest,bytes); return bytes;
    } catch (e) { fail('Cannot read '+name+' relative to the workspace. Check -C and --sheet. If using a guide, finish pxa guide and save the generated result first. '+e.message); }
  };
  for (const [i,view] of views.entries()) {
    const suffix = views.length === 1 ? '' : '.'+view;
    const s = { file:'poses'+suffix+'.png',view,poses:[] };
    if (masks) s.mask='mask'+suffix+'.png';
    if (opts.grid) s.grid=opts.grid;
    if (opts.guide) s.clean=true;
    if (opts.boxes) s.boxes=opts.boxes.split(';').map(t=>t.split(',').map(Number));
    if (exact && !s.boxes && !s.grid) s.grid='1x1';
    let input;
    try { input=readSheet(png,read(files[i],s.file),s,conf,s.mask && read(masks[i],s.mask),[],opts.guide && actions); }
    catch (e) { fail(files[i]+': '+e.message); }
    const {f:{list},img,ground,tolerance}=input;
    const rows=[...Map.groupBy(list,b => b.row ?? b.floor).values()].map(row=>row.length);
    const grid={ground,rows:rows.length,columns:Math.max(0,...rows),counts:rows,figures:list.length};
    const summary=view+' '+ground+' '+grid.rows+' rows x up to '+grid.columns+' columns ['+rows+'], '+list.length+' figures';
    const mismatch = message => {
      const file=markBoxes(ws,id+'.'+view,png,img,list);
      fail(summary+'. '+message+' Inspect '+file+' and set --grid rowsxcols or --boxes "x,y,w,h;...".');
    };
    const parts=actions.split(','), byRow=!actions.includes(':'), names=new Set();
    if (!list.length || byRow && parts.length!==rows.length) mismatch('Supply one action per row or counts, e.g. idle:2,walk:6.');
    let from=0;
    for (const [j,part] of parts.entries()) {
      const [name,n]=part.split(':'),count=byRow?rows[j]:Number(n);
      if (!isId(name) || names.has(name) || !byRow && !/^[^:]+:[1-9]\d*$/.test(part)) fail('Invalid or repeated action: '+part);
      names.add(name);
      const loop=kind==='human' && ['idle','walk','run','talk'].includes(name);
      s.poses.push({name,from,count,floor:'own',fps:name==='idle'?2:loop?10:12,loop,
        ...(person && { steadyHead:['idle','walk','run'].includes(name), alignLegs:!loop })});
      from+=count;
    }
    if (from!==list.length) mismatch('Expected '+from+' figures.');
    const heights=list.slice(0,kind==='object'?list.length:s.poses[0].count).map(b=>b.y1-b.y0+1).sort((a,b)=>a-b);
    s.standing=kind==='object'?heights.at(-1):Math.round((heights[(heights.length-1)>>1]+heights[heights.length>>1])/2);
    Object.assign(s,{ground,tolerance});
    grids.push(grid); said.push(summary); conf.sheets.push(s);
  }
  if (views.includes('side') && kind==='human') said.push('Side poses must face right. Mirror a left-facing sheet before tracing.');
  if (exact) exactFrames(conf.sheets.map(s => readSheet(png,storage.get(s.file),s,conf,null,[])),null,[]);
  fs.mkdirSync(dir);
  for (const [name,bytes] of storage) fs.writeFileSync(path.join(dir,name),bytes);
  fs.writeFileSync(path.join(dir,'trace.json'),JSON.stringify(conf,null,2)+'\n');
  const result=await traceAsset(ws,id,png);
  result.said.unshift(...said);
  return { ...result, grid:grids[0], grids };
}


/** the colours of all figures: k-means in OKLab from a fixed start (no chance), then near twins joined */
export function palette(samples, k, o = {}) {
  const P = samples, seeds = [P[0]];
  while (seeds.length < Math.min(k, P.length)) { let best = -1, at = 0; for (let i = 0; i < P.length; i++) { let m = Infinity; for (const s of seeds) { const d = d2(P[i], s); if (d < m) m = d; } if (m > best) { best = m; at = i; } } seeds.push(P[at]); }
  let C = seeds.map((s) => [...s]), n = [];
  for (let it = 0; it < 24; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (const p of P) { let b = 0, m = Infinity; for (let c = 0; c < C.length; c++) { const d = d2(p, C[c]); if (d < m) { m = d; b = c; } } const s = S[b]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; s[3]++; }
    n = S.map((s) => s[3]);
    C = C.map((c, i) => (S[i][3] ? [S[i][0] / S[i][3], S[i][1] / S[i][3], S[i][2] / S[i][3]] : c));
  }
  let list = C.map((c, i) => ({ c, n: n[i] })).filter((x) => x.n > P.length * (o.least ?? 0.0015));
  for (let again = true; again;) {
    again = false;
    outer: for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (d2(list[i].c, list[j].c) < (o.twin ?? 0.028) ** 2) {
      const a = list[i], b = list[j], t = a.n + b.n; a.c = a.c.map((v, q) => (v * a.n + b.c[q] * b.n) / t); a.n = t; list.splice(j, 1); again = true; break outer;
    }
  }
  return list;
}
export function labToRgb([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
}

/**
 * One figure on the true grid: each cell takes the colour that fills most of it. Dark px weigh more, so that a thin line, an
 * eye or a gap between fingers does not vanish.
 * @returns {{ w: number, h: number, px: Int16Array }} palette index or -1
 */
export function toGrid(cut, ids, id, box, scale, colours, o = {}) {
  const { W, H, L } = cut, own = new Set(ids), x0 = box.x0 + (o.phase?.[0] ?? 0), y0 = box.floor + 1 - Math.ceil((box.floor + 1 - box.y0) / scale) * scale + (o.phase?.[1] ?? 0);
  const w = Math.ceil((box.x1 + 1 - x0) / scale), h = Math.round((box.floor + 1 - y0) / scale) + (box.y1 > box.floor ? Math.ceil((box.y1 - box.floor) / scale) : 0), px = new Int16Array(w * h).fill(-1);
  const vote = new Float32Array(colours.length), ink = o.ink ?? 1.7;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const xa = Math.round(x0 + i * scale), xb = Math.max(xa + 1, Math.round(x0 + (i + 1) * scale)), ya = Math.round(y0 + j * scale), yb = Math.max(ya + 1, Math.round(y0 + (j + 1) * scale));
    vote.fill(0); let filled = 0, all = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      all++; if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const q = y * W + x; if (!own.has(id[q])) continue;
      filled++; const p = [L[q * 3], L[q * 3 + 1], L[q * 3 + 2]]; let b = 0, m = Infinity;
      for (let c = 0; c < colours.length; c++) { const d = d2(p, colours[c]); if (d < m) { m = d; b = c; } }
      vote[b] += colours[b][0] < 0.33 ? ink : 1;
    }
    if (filled < all * (o.cover ?? 0.5)) continue;
    let b = 0; for (let c = 1; c < colours.length; c++) if (vote[c] > vote[b]) b = c;
    px[j * w + i] = b;
  }
  return tidyGrid({ w, h, px }, o.pixelArt ? 1 : 2);
}

/** px that have no equal neighbour join the commonest colour round them; single px in the air go, single holes close */
export function tidyGrid(g, rounds = 2) {
  const { w, h } = g; let px = g.px;
  for (let r = 0; r < rounds; r++) {
    const n = Int16Array.from(px);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = px[i], m = new Map(); let same = false, round = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const u = x + dx, v = y + dy; if (u < 0 || v < 0 || u >= w || v >= h) continue; const q = px[v * w + u]; if (q === c) same = true; if (q >= 0) { round++; m.set(q, (m.get(q) ?? 0) + 1); } }
      const most = () => [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
      if (c < 0) { if (round >= 7) n[i] = most(); } else if (round <= 1) n[i] = -1; else if (!same) n[i] = most();
    }
    px = n;
  }
  return { w, h, px };
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
/** patches of one colour smaller than `least` px join the colour they touch most; `keep(i)` protects a px (an eye) */
export function mergeSmall(g, least, keep = () => false) {
  const { w, h } = g, px = Int16Array.from(g.px), seen = new Uint8Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || px[s] < 0) continue;
    const c = px[s], list = [s], round = new Map(); seen[s] = 1; let safe = keep(s);
    for (let k = 0; k < list.length; k++) { const x = list[k] % w, y = (list[k] / w) | 0; for (const [dx, dy] of N4) { const u = x + dx, v = y + dy, j = v * w + u; if (u < 0 || v < 0 || u >= w || v >= h) continue; if (px[j] === c) { if (!seen[j]) { seen[j] = 1; list.push(j); safe ||= keep(j); } } else if (px[j] >= 0) round.set(px[j], (round.get(px[j]) ?? 0) + 1); } }
    if (list.length >= least || safe || !round.size) continue;
    const to = [...round].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]; for (const i of list) px[i] = to;
  }
  return { w, h, px };
}

/**
 * One line round the figure in the dark of its own material: a rim px takes a darker step of the ramp it borders; what is left of the
 * picture's black line takes the material inside it. Thin things (a blade, a strand) keep their light.
 * @param {{ ramp: string, L: number }[]} info per colour
 */
export function edges(g, info, o = {}) {
  const { w, h } = g, px = Int16Array.from(g.px), at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : g.px[y * w + x]), byRamp = {}, drop = o.drop ?? 0.16;
  info.forEach((c, i) => (byRamp[c.ramp] ??= []).push(i)); for (const r of Object.values(byRamp)) r.sort((a, b) => info[a].L - info[b].L);
  const nearest = (ramp, L) => byRamp[ramp].reduce((b, i) => (Math.abs(info[i].L - L) < Math.abs(info[b].L - L) ? i : b));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = at(x, y); if (c < 0) continue;
    const open = N4.filter(([dx, dy]) => at(x + dx, y + dy) < 0); if (!open.length) continue;
    // how thick is the figure here, away from the open side?
    const deep = Math.max(...open.map(([dx, dy]) => { let n = 0; while (n < 5 && at(x - dx * n, y - dy * n) >= 0) n++; return n; })); if (deep < 4) continue;
    const inner = new Map(); for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const q = at(x + dx, y + dy); if (q >= 0 && info[q].L > 0.24) inner.set(q, (inner.get(q) ?? 0) + (Math.abs(dx) + Math.abs(dy) < 3 ? 2 : 1)); }
    const most = inner.size ? [...inner].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0] : c, base = info[c].L > 0.24 ? c : most;
    const to = nearest(info[base].ramp, Math.max(0.17, info[base].L - drop)); px[y * w + x] = info[to].L < info[c].L || info[c].L <= 0.24 ? to : c;
  }
  return { w, h, px };
}

function litEdges(g, info, dark, generic, natural) {
  const same = (a,b) => a.ramp === b.ramp && (!natural || Math.abs(a.C-b.C)<.055);
  const { w, h, px } = g, out = px.slice();
  const at = (x, y) => x < 0 || x >= w || y < 0 || y >= h ? -1 : px[y * w + x];
  for (let i = 0; i < px.length; i++) {
    const c = px[i]; if (c < 0) continue;
    const x = i % w, y = Math.floor(i / w);
    const top = at(x, y - 1) < 0, bottom = at(x, y + 1) < 0;
    const left = at(x - 1, y) < 0, right = at(x + 1, y) < 0;
    if (!(top || bottom || left || right)) continue;
    if ((top && bottom) || (left && right)) {
      // 3칸이 꽉 찬 평평한 면에서 한 칸만 튀어나온 경우. 대각선과 가는 끈은 남긴다.
      if ([top, bottom, left, right].filter(Boolean).length === 3) {
        const dx = Number(left) - Number(right), dy = Number(top) - Number(bottom);
        if (at(x + dx - dy, y + dy - dx) === c && at(x + dx + dy, y + dy + dx) === c) out[i] = -1;
      }
      continue;
    }
    const inner = top ? at(x, y + 1) : bottom ? at(x, y - 1) : at(x + (left ? 1 : -1), y);
    // 갈색 가죽·머리카락과 붉은 천이 닿는 곳은 안쪽 재질을 따라간다.
    const warm = [info[c].ramp, info[inner].ramp];
    const base = info[c].L < 0.29 || (!generic && warm.includes('red') && warm.includes('brown')) ? inner : c;
    const lit = top || (left && !bottom && at(x - 1, y - 1) < 0 && at(x + 2, y) >= 0);
    const target = lit ? info[base].L + (top ? 0.135 : 0.075) : Math.max(0.2, info[base].L - (bottom ? 0.4 : 0.29));
    let best = dark;
    for (let j = 0; j < info.length; j++) if (same(info[j],info[base]) && Math.abs(info[j].L - target) < Math.abs(info[best].L - target)) best = j;
    out[i] = lit || info[best].L < info[c].L ? best : c;
  }
  const clean = tidyGrid({ w, h, px: out }, 1), shaded = clean.px.slice();
  for (let i = 0; i < px.length; i++) {
    const c = shaded[i];
    if (c < 0 || i < w || px[i - w] >= 0 || !(px[i + w] >= 0) || i % w === w - 1 || shaded[i + 1] < 0 || info[shaded[i + 1]].ramp !== info[c].ramp) continue;
    const next = info.findIndex((q) => same(q,info[c]) && q.L > info[c].L + 0.055 && q.L < info[c].L + 0.22);
    if (next >= 0) clean.px[i] = clean.px[i + 1] = next;
  }
  const result = tidyGrid(clean, 1);
  // 천에서 떨어져 갈색 면에 둘러싸인 작은 진홍 조각에는 비슷한 명도의 갈색을 쓴다.
  const red = new Set(info.flatMap((p, i) => p.ramp === 'red' && p.C >= 0.1 ? [i] : []));
  if (!generic && red.size && info.some((p) => p.ramp === 'brown')) {
    const seen = new Set();
    for (let i = 0; i < px.length; i++) {
      if (!red.has(result.px[i]) || seen.has(i)) continue;
      const island = [i], next = new Set();
      seen.add(i);
      for (const j of island) for (const [dx, dy] of N4) {
        const u = j % w + dx, k = j + dx + dy * w;
        if (u < 0 || u >= w || seen.has(k)) continue;
        const c = result.px[k];
        if (red.has(c)) { island.push(k); seen.add(k); }
        else if (info[c]?.ramp === 'brown') next.add(c);
      }
      if (island.length <= 6 && next.size) for (const j of island) {
        const L = info[result.px[j]].L;
        result.px[j] = [...next].reduce((a, b) => Math.abs(info[b].L - L) < Math.abs(info[a].L - L) ? b : a);
      }
    }
  }
  return result;
}

// 축소 전의 어두운 동공을 찾는다. 좌우와 아래에 피부가 있어야 머리카락과 턱을 피할 수 있다.
function pinEye(cut, id, box, scale, g, skin, { darkest: dark, colours }, phase = [0, 0], { view, turnHair }, freckles) {
  const { W, L } = cut, own = new Set(box.ids), r = Math.max(1, Math.round(scale));
  const flesh = (i) => own.has(id[i]) && d2(L.subarray(i * 3, i * 3 + 3), skin) < 0.14 ** 2;
  const hair = turnHair && toOklab(parseInt(turnHair.slice(1), 16));
  const axes = hair ? N4 : [[1, 0]], hits = [];
  const upper = box.y0 + (box.y1 - box.y0) * 0.4, end = hair ? box.y1 + 1 : upper;
  for (let y = box.y0; y < end; y++) for (let x = box.x0 + r; x <= box.x1 - r; x++) {
    const i = y * W + x;
    if (!own.has(id[i]) || L[i * 3] > 0.38) continue;
    for (const [a, b] of axes) {
      const right = a + b * W, down = a * W - b;
      if (!flesh(i + r * down) || !flesh(i - r * right) || !flesh(i + r * right)) continue;
      let score = 0;
      for (let dx = -r; dx <= r; dx++) for (let dy = 0; dy <= r; dy++) if (flesh(i + dx * right + dy * down)) score++;
      if (score < r * r * 1.4) continue;
      if (view !== 'front') {
        // 구르는 동안 손가락과 귀를 피하려면 양 볼과 턱, 이마 방향에 몰린 머리색이 함께 있어야 한다.
        let left = 0, face = 0, chin = 0, brow = 0;
        for (let u = -5; u <= 5; u++) for (let v = -5; v <= 5; v++) {
          const sx = x + r * (u * a - v * b);
          if (sx < box.x0 || sx > box.x1) continue;
          const j = i + r * (u * right + v * down);
          if (flesh(j)) { face++; if (u < 0) left++; if (v > 0) chin++; }
          else if (hair && own.has(id[j]) && d2(L.subarray(j * 3, j * 3 + 3), hair) < 0.125 ** 2) brow += v < 0 ? 1 : -1;
        }
        if (face < 12 || (hair && brow <= 0)) continue;
        if (hair) score = 10 * score / (r * r) + face + 2 * Math.min(left, face - left) + Math.min(chin, 14) + Math.min(brow, 16);
      }
      hits.push({ x, y, score, a, b });
    }
  }
  if (!hits.length) return;
  hits.sort((a, b) => b.score - a.score);
  // 직립 얼굴에서 같은 동공을 두 축으로 찾으면 눈의 방향을 유지한다.
  let hit = hits[0];
  if (hit.y < upper && hit.a !== 1) hit = hits.find((q) => q.a === 1 && Math.hypot(q.x - hit.x, q.y - hit.y) <= r) ?? hit;
  const { a, b } = hit;
  const x0 = box.x0 + phase[0], y0 = box.floor + 1 - Math.ceil((box.floor + 1 - box.y0) / scale) * scale + phase[1];
  const y = Math.floor((hit.y - y0) / scale), xs = [Math.floor((hit.x - x0) / scale)];
  if (view === 'front') {
    const pair = hits.find((q) => Math.abs(q.y - hit.y) <= r && Math.abs(q.x - hit.x) >= 2.5 * scale && Math.abs(q.x - hit.x) <= 8 * scale);
    if (!pair) return;
    xs.push(Math.floor((pair.x - x0) / scale));
    xs.sort((a, b) => a - b);
  }
  const index = (x, dx, dy) => {
    const u = x + a * dx - b * dy, v = y + b * dx + a * dy;
    return u < 0 || v < 0 || u >= g.w || v >= g.h ? -1 : v * g.w + u;
  };
  if (xs.some((x) => x <= 0 || x >= g.w - 1 || !(g.px[index(x, 0, 0)] >= 0 && g.px[index(x, 0, 1)] >= 0))) return;
  const light = colours.reduce((j, c, k) => d2(c, skin) < d2(colours[j], skin) ? k : j, 0);
  if (d2(colours[light], skin) > 0.13 ** 2) return;
  const shade = colours.reduce((j, c, k) => c[0] < colours[light][0] - 0.06 && d2(c, skin) < d2(colours[j], skin) ? k : j, dark);
  const blush = d2(colours[shade], skin) < 0.24 ** 2 ? shade : light;
  for (const x of xs) {
    // 얼굴 방향을 기준으로 눈 위와 양옆을 비우고 동공을 한 열에 최대 두 칸 남긴다.
    for (let dy = -2; dy <= 0; dy++) for (let dx = -1; dx <= 1; dx++) {
      const j = index(x, dx, dy);
      if (!(g.px[j] >= 0)) continue;
      if (!dx && dy !== -2) g.px[j] = dark;
      else if (dy === 0 || (dy === -1 && dx < 0)) g.px[j] = light;
      else if (colours[g.px[j]][0] < 0.34) g.px[j] = blush;
    }
    g.px[index(x, 0, 1)] = light;
    // 직립 얼굴의 볼과 턱은 원화에서 피부가 적게 남은 칸만 한 단계 어둡게 한다.
    if (a === 1 && blush !== light) for (let dy = 1; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const u = x + dx, v = y + dy, j = v * g.w + u;
      if (u < 0 || u >= g.w || g.px[j] !== light) continue;
      const sx = Math.round(x0 + (u + 0.5) * scale), sy = Math.round(y0 + (v + 0.5) * scale);
      if (sx >= W || !flesh(sy * W + sx) || (dy >= 2 && (u === g.w - 1 || g.px[j + 1] < 0 || g.px[j + g.w] < 0))) g.px[j] = blush;
    }
    if (freckles) {
      const c = [skin[0] - 0.26, skin[1] + 0.02, skin[2] - 0.01], dot = colours.reduce((j, p, k) => d2(p, c) < d2(colours[j], c) ? k : j, 0);
      const inward = x === xs[0] ? 1 : -1;
      const cheek = xs.length === 1 ? [-1, 1] : [xs[1] - xs[0] >= 4 ? inward : -inward];
      if (d2(colours[dot], c) < 0.11 ** 2) for (const dx of cheek) {
        const j = index(x, dx, 1);
        if (g.px[j] === light || g.px[j] === blush) g.px[j] = dot;
      }
    }
  }
  return [Math.round((xs[0] + xs.at(-1)) / 2), y];
}

// 눈을 맞춘 뒤 다른 장들과 가장 닮은 머리를 고른다. 뒤를 볼 땐 정수리 아래의 중심을 쓴다.
function steadyHead(grids, view) {
  if (view === 'back') for (const grid of grids) {
    const { g } = grid, top = Math.floor(g.px.findIndex((c) => c >= 0) / g.w);
    let sum = 0, count = 0;
    for (let i = (top + 3) * g.w; i < (top + 8) * g.w; i++) if (g.px[i] >= 0) { sum += i % g.w; count++; }
    if (count) grid.eye = [Math.round(sum / count), top + 9];
  }
  const [left, right] = view === 'back' || view === 'front' ? [-9, 9] : [-11, 6];
  const heads = grids.filter(({ eye }) => eye);
  if (heads.length < 3) return;
  const sample = ({ g, eye: [x, y] }, dx, dy) => {
    const u = x + dx, v = y + dy;
    return u < 0 || u >= g.w || v < 0 || v >= g.h ? -1 : g.px[v * g.w + u];
  };
  const scores = heads.map(() => 0);
  for (let y = -12; y <= 2; y++) for (let x = left; x <= right; x++) {
    const row = heads.map((h) => sample(h, x, y));
    const counts = new Map();
    for (const c of row) counts.set(c, (counts.get(c) ?? 0) + 1);
    row.forEach((c, i) => {
      const different = heads.length - counts.get(c);
      scores[i] += different + (c < 0 ? different : counts.get(-1) ?? 0);
    });
  }
  const ref = heads[scores.indexOf(Math.min(...scores))];
  for (const { g, eye: [x, y] } of heads) {
    for (let dy = -12; dy <= 2; dy++) for (let dx = left; dx <= right; dx++) {
      const u = x + dx, v = y + dy;
      if (u < 0 || u >= g.w || v < 0 || v >= g.h) continue;
      const c = sample(ref, dx, dy);
      if (dy < 1 || dx >= 0 || (c >= 0 && g.px[v * g.w + u] >= 0)) g.px[v * g.w + u] = c;
    }
  }
}

/** the eye of a face of a few px: the darkest place of the picture inside the topmost skin, one or two px, always kept */
export function findEye(cut, ids, id, box, scale, g, skin, dark) {
  if (!skin.size) return []; const { w, h } = g, own = new Set(ids), y0 = box.floor + 1 - h * scale;
  let top = -1; for (let i = 0; i < w * h && top < 0; i++) if (skin.has(g.px[i])) top = (i / w) | 0; if (top < 0 || top > h * 0.45) return [];
  const face = []; for (let y = top; y < Math.min(h, top + 9); y++) for (let x = 0; x < w; x++) if (skin.has(g.px[y * w + x])) face.push([x, y]); if (face.length < 8) return [];
  const xs = face.map((p) => p[0]), xa = Math.min(...xs), xb = Math.max(...xs); let best = null;
  for (let y = top; y < top + 6; y++) for (let x = xa; x <= xb; x++) {
    const near = N4.filter(([dx, dy]) => skin.has(g.px[(y + dy) * w + x + dx])).length; if (near < 2 || !skin.has(g.px[(y + 1) * w + x])) continue;
    let n = 0, all = 0; for (let v = Math.round(y0 + y * scale); v < Math.round(y0 + (y + 1) * scale); v++) for (let u = Math.round(box.x0 + x * scale); u < Math.round(box.x0 + (x + 1) * scale); u++) { const q = v * cut.W + u; if (u < 0 || v < 0 || u >= cut.W || v >= cut.H || !own.has(id[q])) continue; all++; if (cut.L[q * 3] < 0.36) n++; }
    const share = all ? n / all : 0; if (share > 0.14 && (!best || share > best[2])) best = [x, y, share];
  }
  if (!best) return []; const [x, y] = best; g.px[y * w + x] = dark; return [y * w + x];
}

const LETTERS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789+*=%&@$?!';
/** colours sorted into ramps by hue, dark to light; names say what they look like */
export function toRamps(list, separate = false) {
  const items = list.map(({ c, n }, i) => { const C = Math.hypot(c[1], c[2]), h = (Math.atan2(c[2], c[1]) * 180 / Math.PI + 360) % 360; return { i, c, n, C, h, group: C < 0.022 ? 'grey' : HUES.find(([, a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b))[0] }; });
  if (separate && items.some((p) => p.group === 'brown') && items.some((p) => p.group === 'red' && p.C >= 0.1)) {
    // 명도순으로만 묶으면 저채도 적갈색 바로 다음 단계가 선명한 진홍이 된다.
    for (const p of items) if (p.group === 'red' && p.C < 0.09 && p.h >= 8 && p.h < 38) p.group = 'brown';
  }
  const ramps = {}, keys = {}, char = new Array(list.length); let next = 0;
  for (const group of [...new Set(items.map((x) => x.group))].sort()) {
    const sorted = items.filter(x => x.group === group).sort((a,b) => a.c[0]-b.c[0]);
    // 한 경사에 담을 수 있는 색은 규격상 12개까지다.
    for (let start=0;start<sorted.length;start+=12) {
      const name=start ? group+'_'+(start/12+1) : group;
      const g=sorted.slice(start,start+12);
      const hex = g.map((x) => hex6((([r, gg, b]) => (r << 16) | (gg << 8) | b)(labToRgb(x.c))));
      ramps[name] = { keys: hex.length > 1 ? hex : [hex[0], hex[0]], steps: Math.max(2, hex.length) };
      g.forEach((x, k) => { const ch = LETTERS[next++]; keys[ch] = `${name}:${k}`; char[x.i] = ch; });
    }
  }
  return { ramps, keys, char };
}
const HUES = [['red', 350, 38], ['brown', 38, 78], ['yellow', 78, 115], ['green', 115, 170], ['teal', 170, 220], ['blue', 220, 290], ['violet', 290, 350]];

/** frames as text: "@ <n> at <x> <y>" (top left, px from the pivot, y down), then the rows */
export function framesToText(head, frames) {
  return `# ${head}\n` + frames.map((f, i) => `@ ${i} at ${f.at[0]} ${f.at[1]}\n${f.rows.join('\n')}\n`).join('\n');
}
export function textToFrames(text, where = 'frames') {
  const out = []; let f = null;
  String(text).replace(/\r\n?/g, '\n').split('\n').forEach((l, i) => {
    if (l.startsWith('@')) { const m = /^@\s*(\d+)\s+at\s+(-?\d+)\s+(-?\d+)\s*$/.exec(l); if (!m || +m[1] !== out.length) throw new PxaError(`${where}:${i + 1}: expected "@ ${out.length} at <x> <y>"`, EXIT.USAGE); out.push(f = { at: [+m[2], +m[3]], rows: [] }); }
    else if (l.trim() === '' || (l.startsWith('#') && !f)) { /* between frames */ }
    else if (!f) throw new PxaError(`${where}:${i + 1}: rows before the first "@"`, EXIT.USAGE);
    else f.rows.push(l.trimEnd());
  });
  return out;
}
const trimmed = (g, char) => {
  const rows = []; let x0 = g.w, x1 = -1, y0 = g.h, y1 = -1;
  for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.px[y * g.w + x] >= 0) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  for (let y = y0; y <= y1; y++) { let r = ''; for (let x = x0; x <= x1; x++) { const c = g.px[y * g.w + x]; r += c < 0 ? '.' : char[c]; } rows.push(r); }
  return { rows, x0, y0, x1, y1 };
};

/**
 * @param {any} png codec @param {string} dir asset folder @param {any} conf trace.json @param {(p: string) => string} file finds a picture
 * @param {{ ramps: any, keys: Record<string, string> } | null} fixed colours of an earlier trace: new sheets are put into them, so that letters keep their meaning
 * @returns the style ramps, the keys and the frames of every animation
 */
export function trace(png, dir, conf, file = (p) => path.resolve(dir, p), fixed = null) {
  if (conf.pixelArt !== undefined && typeof conf.pixelArt !== 'boolean') throw new PxaError('trace.json: pixelArt must be boolean', EXIT.USAGE);
  if (conf.lockFeet !== undefined && (typeof conf.lockFeet !== 'boolean' || (conf.lockFeet && !conf.pixelArt))) throw new PxaError('trace.json: lockFeet must be boolean and requires pixelArt', EXIT.USAGE);
  if (conf.freckles !== undefined && (typeof conf.freckles !== 'boolean' || (conf.freckles && !(conf.pixelArt && conf.skin)))) throw new PxaError('trace.json: freckles must be boolean and requires pixelArt and skin', EXIT.USAGE);
  if (conf.pixelArt && conf.skin !== undefined && !/^#[0-9a-f]{6}$/i.test(conf.skin)) throw new PxaError('trace.json: skin must be #rrggbb', EXIT.USAGE);
  const notes = [];
  const parse = (s) => (s ? [1, 3, 5].map((k) => parseInt(s.slice(k, k + 2), 16)) : null), sheets = conf.sheets.map((s) => {
    if (conf.pixelArt && (!(conf.height > 0) || !(s.standing > 0) || !Number.isFinite(s.standing / conf.height))) throw new PxaError('trace.json: height and standing must be positive', EXIT.USAGE);
    try {
      return readSheet(png, fs.readFileSync(file(s.file)), s, conf, s.mask && fs.readFileSync(file(s.mask)), notes);
    } catch (e) { throw new PxaError('trace.json: ' + s.file + ': ' + e.message, EXIT.USAGE); }
  });
  if (conf.exact) return exactFrames(sheets, fixed, notes);
  // the colours: an even sample of every figure of every sheet, so that a small sheet counts as much as a big one
  const samples = [], original = [];
  for (const { cut, f, legacy, s, ground } of sheets) {
    let all = [];
    for (let i = 0; i < cut.mask.length; i++) if (cut.mask[i] && f.id[i]) all.push(i);
    // 원화 테두리 한 줄의 잔색이 독립 경사가 되지 않게 한다. 같은 색의 내부 면은 그대로 표본에 남는다.
    if (conf.despill && !cut.alpha && !s.mask) {
      const [,a,b]=toOklab(parseInt(ground.slice(1),16)), C=Math.hypot(a,b);
      if(C>.08){
        const {W,L,mask}=cut;
        const clean=all.filter(i=>{
          if(mask[i-1] && mask[i+1] && mask[i-W] && mask[i+W])return true;
          const u=L[3*i+1], v=L[3*i+2];
          return u*a+v*b < .93*C*Math.hypot(u,v);
        });
        if(clean.length>all.length*.5)all=clean;
      }
    }
    const step = Math.max(1, Math.floor(all.length / (24000 / sheets.length)));
    for (let k = 0; k < all.length; k += step) {
      const q = all[k] * 3;
      samples.push([cut.L[q], cut.L[q + 1], cut.L[q + 2]]);
      if (legacy) original.push([legacy.L[q], legacy.L[q + 1], legacy.L[q + 2]]);
    }
  }
  if (!samples.length) throw new PxaError('trace.json: no foreground pixels', EXIT.USAGE);
  let named, colours;
  if (fixed) {
    const char = Object.keys(fixed.keys);
    colours = char.map((c) => { const [r, k] = fixed.keys[c].split(':'); return toOklab(parseInt(fixed.ramps[r].keys[+k].slice(1), 16)); });
    named = { ramps: fixed.ramps, keys: fixed.keys, char };
  } else {
    const list = palette(samples, conf.colours ?? 24, conf.pixelArt ? { twin: 0.053, ...conf } : conf);
    if (conf.pixelArt) {
      // 검정에 가까운 단계는 한 잉크로 모으고 그림자는 차갑게, 빛은 따뜻하게 둔다.
      for (const item of list) {
        const [L, a, b] = item.c;
        if (conf.natural) {
          // 채도가 높은 색을 더 밀어 올리면 밝은 단계가 RGB 범위를 벗어난다.
          const gain = Math.min(1, .19 / Math.hypot(a,b));
          item.c = L < .22 ? lab(28,22,38) : lab(...labToRgb([L,a*gain,b*gain]));
          continue;
        }
        item.c = L < 0.26 ? lab(28, 22, 38) : lab(...labToRgb([L + Math.max(-0.02, (L - 0.47) * 0.11), a * 1.13, b * 1.05 + Math.min(0, L - 0.55) * 0.08]));
      }
      for (let i = list.length - 1; i > 0; i--) if (list.findIndex((p) => d2(p.c, list[i].c) === 0) < i) list.splice(i, 1);
    }
    if (!list.length) throw new PxaError('trace.json: no colours found', EXIT.USAGE);
    named = toRamps(list, conf.pixelArt && conf.background !== 'flood');
    // 재실행 시 저장된 keys 순서가 동률 투표의 우선순위가 된다.
    colours = conf.pixelArt ? Object.keys(named.keys).map((ch) => list[named.char.indexOf(ch)].c) : list.map((x) => x.c);
    if (conf.pixelArt) named.char = Object.keys(named.keys);
  }
  const anims = [], tone = conf.kind !== 'object' && conf.skin && lab(...parse(conf.skin));
  const describe = (named, colours) => {
    const info = colours.map((c, i) => ({ ramp: named.keys[named.char[i]].split(':')[0], L: c[0], C: Math.hypot(c[1], c[2]) }));
    const darkest = info.reduce((b, c, i) => (c.L < info[b].L ? i : b), 0);
    const skin = new Set(tone ? colours.flatMap((c, i) => Math.sqrt(d2(c, tone)) < 0.11 ? [i] : []) : []);
    return { info, darkest, skin, colours, char: named.char };
  };
  const paint = describe(named, colours);
  let body;
  if (conf.headRamp !== undefined) {
    const eligible = paint.info.flatMap(({ ramp }, i) => ramp !== conf.headRamp ? [i] : []);
    if (!conf.pixelArt || !eligible.length || eligible.length === colours.length) throw new PxaError('trace.json: headRamp needs a separate hair ramp and pixelArt', EXIT.USAGE);
    body = colours.map((c, i) => paint.info[i].ramp !== conf.headRamp ? i : eligible.reduce((j, k) => d2(colours[k], c) < d2(colours[j], c) ? k : j));
  }
  let reference;
  if (conf.lockFeet) {
    const base = palette(original, conf.colours ?? 24, conf);
    reference = describe(toRamps(base), base.map(({ c }) => c));
    reference.remap = reference.colours.map((c) => colours.reduce((j, q, k) => d2(q, c) < d2(colours[j], c) ? k : j, 0));
  }
  for (const { s, cut, f, legacy } of sheets) {
    if (conf.pixelArt && s.view !== undefined && !['side', 'front', 'back'].includes(s.view)) throw new PxaError('trace.json: view must be side, front or back', EXIT.USAGE);
    if (s.turnHair !== undefined && (!(conf.pixelArt && tone) || (s.view && s.view !== 'side') || !/^#[0-9a-f]{6}$/i.test(s.turnHair))) throw new PxaError('trace.json: turnHair needs side view, #rrggbb, pixelArt and skin', EXIT.USAGE);
    const scale = s.standing / conf.height;
    notes.push(`${s.file}: ${f.list.length} figures, 1 px = ${scale.toFixed(2)} px of the picture`);
    for (const p of s.poses) {
      if (conf.kind !== 'object' && p.steadyHead !== undefined && (typeof p.steadyHead !== 'boolean' || (p.steadyHead && !(conf.pixelArt && tone)))) throw new PxaError('trace.json: steadyHead must be boolean and requires pixelArt and skin', EXIT.USAGE);
      // floor: 'row' (the line the figures of a row stand on), 'own' (each on its lowest px: jumps, the game lifts them), or a number
      // (px of the middle of the body over the feet line: a somersault turns about its middle)
      const list = f.list.slice(p.from ?? 0, (p.from ?? 0) + p.count).map((b) => (p.floor === undefined || p.floor === 'row' ? b : { ...b, floor: b.y1 }));
      if (list.length < p.count) throw new PxaError(`trace.json: "${p.name}" wants ${p.count} figures from ${p.from ?? 0}, ${s.file} has ${f.list.length}`, EXIT.USAGE);
      const draw = (b, { colours, info, skin, darkest }, pixelArt) => {
        const source = pixelArt ? cut : legacy ?? cut;
        let g = toGrid(source, b.ids, f.id, b, scale, colours, { ...(pixelArt ? { cover: 0.32, ink: 1.1 } : {}), ...conf, ...s, pixelArt });
        // 직립 시트에서 머리 전용 경사가 무릎이나 장화의 그림자로 쓰이지 않게 한다.
        if (pixelArt && body) for (let j = Math.ceil(g.h / 3) * g.w; j < g.px.length; j++) if (g.px[j] >= 0) g.px[j] = body[g.px[j]];
        const keep = new Set(pixelArt ? [] : findEye(source, b.ids, f.id, b, scale, g, skin, darkest));
        g = mergeSmall(g, conf.least ?? (pixelArt ? 2 : 3), (i) => keep.has(i));
        if (conf.edges !== false) g = pixelArt ? litEdges(g, info, darkest, conf.background === 'flood', conf.natural) : edges(g, info, { drop: conf.edge });
        return g;
      };
      const grids = list.map((b) => {
        const g = draw(b, paint, conf.pixelArt);
        const eye = conf.pixelArt && tone && s.view !== 'back' && pinEye(cut, f.id, b, scale, g, tone, paint, s.phase ?? conf.phase, s, conf.freckles);
        return { b, g, eye };
      });
      if (conf.kind !== 'object' && p.steadyHead) {
        steadyHead(grids, s.view);
        const missed = grids.flatMap(({ eye }, i) => eye ? [] : [i]);
        if (missed.length) notes.push(`${p.name}: eye not detected at ${missed.join(', ')} (head not stabilised)`);
      }
      const mark = p.anchor ?? s.anchor ?? conf.anchor, layout = reference ?? paint;
      anims.push({ ...p, view: s.view ?? 'side', frames: grids.map(({ b, g }, i) => {
        const orig = reference ? draw(b, reference, false) : g;
        const bounds = trimmed(orig, layout.char);
        // 같은 원화로 기본 변환했을 때의 중심과 마지막 두 줄의 접지 마스크만 고정한다.
        if (reference) for (let j = Math.max(0, (bounds.y1 - 1) * g.w); j < g.px.length; j++) {
          if (orig.px[j] < 0) g.px[j] = -1;
          else if (g.px[j] < 0) g.px[j] = reference.remap[orig.px[j]];
        }
        const t = reference ? trimmed(g, named.char) : bounds;
        let sum = 0, n = 0;
        if (mark) for (let j = 0; j < orig.px.length; j++) if (layout.info[orig.px[j]]?.ramp === mark) { sum += j % orig.w; n++; }
        // 손에 든 도구가 좌우로 크게 움직여도 하체 중심을 유지한다.
        if (conf.kind !== 'object' && p.alignLegs && !mark) {
          const xs = [];
          for (let y = Math.floor(orig.h * 0.7); y < Math.ceil(orig.h * 0.9); y++)
            for (let x = 0; x < orig.w; x++) if (orig.px[y * orig.w + x] >= 0) xs.push(x);
          xs.sort((a, b) => a - b);
          if (xs.length) { sum = xs[xs.length >> 1]; n = 1; }
        }
        const mid = n ? sum / n : (bounds.x0 + bounds.x1) / 2, up = Math.round((b.floor + 1 - b.y0) / scale), shift = p.shift?.[i] ?? [0, 0];
        const lift = typeof p.floor === 'number' ? Math.round(p.floor - (bounds.y1 - bounds.y0 + 1) / 2) : 0;
        return { at: [t.x0 - Math.round(mid) + shift[0], -g.h + t.y0 + shift[1] - lift], rows: t.rows, up };
      }) });
    }
  }
  return { ...named, colours, anims, notes };
}

/**
 * `pxa trace <id>`: assets/<id>/trace.json -> styles/<style>.json (once), assets/<id>/frames/<name>.txt and asset.json.
 * Frames that exist are kept (they may hold corrections by hand) unless they are named in `only` or `force` is set.
 */
export async function traceAsset(ws, id, png, o = {}) {
  if (!isId(id)) throw new PxaError('Invalid asset id', EXIT.USAGE);
  const dir = path.join(ws.dir, 'assets', id), at = (f) => path.join(dir, f), json = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw new PxaError(`${path.basename(f)}: ${e.message}`, EXIT.USAGE); } };
  const conf = json(at('trace.json')); if (!conf) throw new PxaError(`assets/${id}/trace.json not found`, EXIT.USAGE, { hint: 'it names the pictures, the height in the game and which figure is which animation: references/drawing.md, "From a picture"' });
  if (!isId(conf.style ?? id)) throw new PxaError('Invalid asset or style id', EXIT.USAGE);
  const styleId = conf.style ?? id, styleFile = path.join(ws.dir, 'styles', `${styleId}.json`), spec = json(at('asset.json'));
  const current = json(styleFile), style = !o.palette && spec?.keys ? current : null;
  const fixed = style ? { ramps: style.ramps, keys: spec.keys } : null;
  if (!fixed && !o.palette && fs.existsSync(styleFile)) {
    throw new PxaError(`styles/${styleId}.json already exists`, EXIT.CONFLICT, { hint: 'choose another style name in trace.json or use --palette to replace the style' });
  }
  const t = trace(png, dir, conf, undefined, fixed), said = [...t.notes], out = spec ?? { schema: 1, id, type: 'sprite', style: styleId, cell: [96, 96], pivot: [48, 92], keys: t.keys, animations: [] };
  const modern = conf.exact || conf.background === 'flood';
  const basename = a => modern ? a.name + '.' + a.view : a.name;
  const paths = new Set(), edited = [], stats = [];
  for (const a of t.anims) {
    const key = basename(a);
    if (!isId(a.name) || !['side','front','back'].includes(a.view) || paths.has(key)) {
      throw new PxaError('Invalid or duplicate action/view: ' + key + '. Use background: "flood" for multi-view sheets.', EXIT.USAGE);
    }
    paths.add(key);
    a.file = 'frames/' + key + '.txt';
    a.text = framesToText(a.name + ': ' + a.frames.length + ' drawn frame(s); one letter = one px (asset.json "keys")', a.frames);
    if (modern) stats.push(...frameStats(a, t.keys, t.ramps, conf.kind));
    a.exists = fs.existsSync(at(a.file));
    a.selected = o.only?.includes(key) || o.only?.includes(a.name);
    if (!a.exists) continue;
    const prev = fs.readFileSync(at(a.file), 'utf8').replaceAll('\r\n','\n');
    if (conf.hashes?.[key] ? sha256(prev) !== conf.hashes[key] : prev !== a.text) {
      said.push('Edited or untracked: ' + a.file);
      if (a.selected || (!o.only && o.force) || o.palette) edited.push(a.file);
    }
  }
  for (const name of o.only ?? []) if (!paths.has(name) && !t.anims.some(a => a.name === name))
    throw new PxaError('Unknown --only '+name+'. Available: '+[...paths].join(', '),EXIT.USAGE);
  if (o.palette && current) {
    const hex = (ramps, v) => { const [r,i] = v?.split(':') ?? []; return ramps[r]?.keys?.[i] ?? '-'; };
    const changes = [];
    for (const ch of new Set([...Object.keys(spec?.keys ?? {}), ...Object.keys(t.keys)])) {
      const old = hex(current.ramps, spec?.keys?.[ch]), next = hex(t.ramps,t.keys[ch]);
      if (old !== next) changes.push(ch+' '+old+' -> '+next);
    }
    if (changes.length) said.push('Palette changes: '+changes.join(', '));
  }
  if (o.noWrite) return { said, stats, cell:out.cell, pivot:out.pivot };
  if (modern && !o.accept && (edited.length || (o.palette && current)))
    throw new PxaError('Review changes with --no-write. Add --accept to overwrite.',EXIT.CONFLICT,{details:said});
  if (modern && o.palette && current && (!o.force || o.only))
    throw new PxaError('A new palette remaps all letters. Use --palette --force --accept for all frames.',EXIT.USAGE);
  if (o.palette) {
    const shared = [];
    for (const other of listAssets(ws)) {
      if (other === id) continue;
      try {
        const text = fs.readFileSync(path.join(ws.dir, 'assets', other, 'asset.json'), 'utf8');
        if ((JSON.parse(text.replace(/^\uFEFF/, '')).style ?? ws.defaults.style) === styleId) shared.push(other);
      } catch { said.push(`warn: could not check style of ${other}`); }
    }
    if (shared.length) said.push(`warn: --palette replaces style ${styleId}, also used by ${shared.join(', ')}`);
  }
  if (!fixed) {
    fs.mkdirSync(path.dirname(styleFile), { recursive: true });
    fs.writeFileSync(styleFile, JSON.stringify({ schema: 1, id: styleId, ppu: conf.ppu ?? 32, tier: conf.tier ?? 'hd', proportion: 'normal', outline: conf.outline ?? '#14121c', light: [-0.55, -0.83], unit: 1, paletteBudget: conf.exact ? 256 : 64, bloom: 'off', ramps: t.ramps }, null, 2) + '\n');
    out.keys = t.keys; said.push(`styles/${styleId}.json: ${t.colours.length} colours`);
  }
  fs.mkdirSync(at('frames'), { recursive: true });
  for (const a of t.anims) {
    if (o.only && !a.selected) continue;
    if (a.exists && !o.force && !a.selected) { said.push(basename(a) + ': kept (use --only ' + basename(a) + ' to replace)'); continue; }
    fs.writeFileSync(at(a.file), a.text);
    if (modern) (conf.hashes ??= {})[basename(a)] = sha256(a.text);
    said.push(basename(a) + ': ' + a.frames.length + ' frame(s), ' + Math.max(...a.frames.map(q => q.rows.length)) + ' px high' + (a.pool ? ' (pool)' : ''));
    if (a.pool) continue;
    const old = out.animations.find(x => x.name === a.name && (!modern || (x.view ?? 'side') === a.view));
    const mine = { name:a.name, ...(modern && {view:a.view, file:a.file}), fps:a.fps ?? 12, ...(a.order ? {order:a.order} : {}), ...(a.durs ? {durs:a.durs} : {}), loop:a.loop ?? false };
    if (old) Object.assign(old, { ...mine, ...(old.order || old.durs ? { order: old.order, durs: old.durs } : {}) }); else out.animations.push(mine);
  }
  // the cell holds every frame with a border of one px (even sizes; the pivot stays in the middle of the feet)
  let l = 0, r = 0, u = 0, d = 0;
  for (const file of new Set([...out.animations.map((a) => a.file ?? `frames/${a.name}.txt`), ...t.anims.map(a => a.file)])) { let list; try { list = textToFrames(fs.readFileSync(at(file), 'utf8')); } catch { continue; } for (const f of list) { l = Math.max(l, -f.at[0]); r = Math.max(r, f.at[0] + Math.max(...f.rows.map((q) => q.length))); u = Math.max(u, -f.at[1]); d = Math.max(d, f.at[1] + f.rows.length); } }
  const even = (n) => n + (n & 1); out.pivot = [l + 2, u + 2]; out.cell = [even(l + r + 4), even(u + Math.max(0, d) + 4)];
  if (modern) out.cell = out.cell.map(n => Math.max(8, n));
  fs.writeFileSync(at('asset.json'), JSON.stringify(out, null, 2) + '\n');
  if (modern) fs.writeFileSync(at('trace.json'), JSON.stringify(conf, null, 2) + '\n');
  return { said, stats, cell: out.cell, pivot: out.pivot };
}
