import fs from 'node:fs';
import path from 'node:path';
import { isId, PxaError } from '../scripts/lib/util.mjs';

function plan(actions, view, cols) {
  const cells = [], seen = new Set();
  if (!['side','front','back'].includes(view)) throw new PxaError('--view side|front|back');
  if (typeof actions !== 'string') throw new PxaError('Missing guide actions.');
  for (const part of actions.split(',')) {
    const [name,n] = part.split(':');
    if (!/^(idle|walk|run|tool|slash|hurt|talk|attack|hoe):[1-9]\d*$/.test(part) || seen.has(name) || cells.length + +n > 24)
      throw new PxaError('Use unique idle, walk, run, tool, slash, hurt or talk with counts (up to 24 poses): '+part);
    seen.add(name);
    for (let i=0;i<+n;i++) cells.push({name,i,count:+n});
  }
  const columns = Number(cols ?? [4,3,5,2].find(n=>cells.length%n===0) ?? cells.length);
  if (!Number.isInteger(columns) || columns<1 || cells.length%columns) throw new PxaError('--cols must divide the pose count.');
  return { actions,view,rows:cells.length/columns,columns,cells };
}

export function readGuide(dir, flags) {
  if (!flags.sheet || flags.actions || flags.grid || flags.boxes || flags.view || flags.exact)
    throw new PxaError('Use --sheet with --guide alone for layout, or omit --guide for manual settings.');
  let layouts;
  try { layouts = flags.guide.split(',').map(f=>JSON.parse(fs.readFileSync(path.resolve(dir,f),'utf8'))); }
  catch (e) { throw new PxaError('Cannot read guide: '+e.message); }
  const {actions,columns,rows} = layouts[0] ?? {};
  for (const l of layouts) {
    if (!l || !Number.isInteger(columns) || !l.view || l.actions!==actions || l.columns!==columns || l.rows!==rows || plan(actions,l.view,columns).rows!==rows)
      throw new PxaError('Expected matching guide layouts and action counts.');
  }
  return {actions,view:layouts.map(l=>l.view).join(','),grid:rows+'x'+columns};
}

// 발바닥을 기준으로 한 48칸 인체. 뼈대의 장식과 머리카락은 생성기에 전달하지 않는다.
function pose(dot, {name,i,count}, view, radius, stout) {
  const side=view==='side', run=name==='run', walk=run||name==='walk', hurt=name==='hurt';
  const swing=['tool','hoe','attack','slash'].includes(name), slash=name==='slash'||name==='attack';
  const t=i/Math.max(1,count-1), phase=2*Math.PI*i/count, stride=walk?Math.cos(phase):0;
  const k=Math.round(t*3), bob=walk?Math.round((run?3:2)*stride**2):swing?[0,-1,4,3][k]:Math.round(2*t);
  const lean=side?(swing?[0,-2,6,4][k]:hurt?-5+3*t:run?4:walk?1:0):0;
  const hip=-19+Math.min(2,bob), shoulder=-48+2*radius+2+bob;
  const dark=0x43526b, mid=0x8499ac, light=0xcbd6dc, ink=0x233247;
  function line(x,y,u,v,r,col) {
    const steps=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)*2));
    for(let j=0;j<=steps;j++){
      const a=Math.round(x+(u-x)*j/steps),b=Math.round(y+(v-y)*j/steps);
      for(let m=-r;m<=r;m++)for(let n=-r;n<=r;n++)if(m*m+n*n<=r*r)dot(a+m,b+n,col);
    }
  }
  function leg(sign) {
    const near=side?sign===1:sign*stride>=0, s=sign*stride;
    const lift=walk?Math.max(0,-sign*Math.sin(phase))*(run?10:5):0;
    const x=side?(walk?s*(run?12:8):sign*(swing?6:4)):sign*4;
    const y=-3-lift-(side?0:Math.max(0,-s*4));
    const knee=side?x*.47+lift*.85+Math.max(0,bob):sign*4;
    line(sign*2,hip,knee,-11-lift*.5,3,near?mid:dark);
    line(knee,-11-lift*.5,x,y,2,near?mid:dark);
    line(x,y,x+(side?3:sign),y+1,2,near?light:dark);
  }
  const rod=swing?(slash?[[4,-21,-12,-34],[6,-26,15,-45],[9,-23,28,-23],[8,-20,24,-7]]:
    [[6,-18,24,-7],[8,-28,12,-48],[9,-16,25,-3],[8,-16,27,-8]])[k]:null;
  function grip(x,y) {
    line(x,y,x,y,3,ink);
    line(x,y,x,y,2,0xfff4df);
  }
  function arm(sign) {
    const front=sign===1, colour=side&&!front?dark:light;
    let x=side?lean-sign*(2+stride*(run?10:8)):sign*9, y=shoulder+13-Math.abs(stride)*(run?8:3);
    if(rod) {
      const f=front?0:.32;
      x=rod[0]+f*(rod[2]-rod[0]);y=rod[1]+f*(rod[3]-rod[1]);
    } else if(hurt || (name==='talk'&&front)) {
      x=side?9:sign*12;y=shoulder+(hurt?-2:8-10*t);
    }
    const a=lean+(side?-sign*2:sign*5), b=(a+x)/2+(side?-2:sign*2), c=(shoulder+y)/2+3;
    line(a,shoulder,b,c,2,colour);line(b,c,x,y,2,colour);
    if(rod)grip(x,y);
  }
  const first=side||stride>=0?-1:1;
  leg(first);leg(-first);
  if(rod&&view==='back')line(...rod,2,0xffdf32);
  arm(-1);
  if(view==='back')arm(1);
  line(0,hip,lean,shoulder,side?5:6,mid);
  if(stout)line(side?lean+2:0,hip-3,side?lean+2:0,hip-4,side?7:8,mid);
  if(side)line(lean+2,shoulder,lean+2,shoulder+3,4,mid);
  const hx=lean+(side?1:0),hy=shoulder-radius-2;
  line(hx,hy,hx,hy,radius,light);

  if(view!=='back'){
    for(const x of side?[hx+radius-2]:[-2,2])line(x,hy,x,hy+1,1,ink);
    if(rod){
      line(...rod,2,0xffdf32);
      grip(rod[0]*.68+rod[2]*.32,rod[1]*.68+rod[3]*.32);
    }
    arm(1);
  }
}

export function guide(dir,id,png,{actions='walk:4,tool:4',view='side',cols,ground='#ff00ff',proportion='normal',body='regular',character='an original gardener in a blue coat',tool='a steel shovel'}={}) {
  if(!['regular','stout'].includes(body))throw new PxaError('--body regular|stout');
  if(!isId(id)||!/^#[0-9a-f]{6}$/i.test(ground)||!['big','normal','small'].includes(proportion))
    throw new PxaError('Expected guide <id> --ground "#rrggbb" --proportion big|normal|small');
  character=character.trim();tool=tool.trim();
  if(!character || !tool)throw new PxaError('Provide non-empty --character and --tool descriptions.');
  const layout=plan(actions,view,cols), {columns,rows,cells}=layout;
  const width=352*columns,height=320*rows;
  const data=Buffer.alloc(width*height*4,Buffer.from(ground.slice(1)+'ff','hex'));
  cells.forEach((cell,j)=>{
    const X=j%columns*352+166,Y=Math.floor(j/columns)*320+276;
    pose((x,y,c)=>{
      const pixel=(c*256+255)>>>0;
      for(let v=0;v<5;v++)for(let u=0;u<5;u++)data.writeUInt32BE(pixel,4*((Y+5*y+v)*width+X+5*x+u));
    },cell,view,{big:9,normal:7,small:5}[proportion],body==='stout');
  });
  const facing={side:'in side view facing right',front:'facing the viewer',back:'facing away from the viewer'}[view];
  const word=n=>'zero one two three four five six seven eight nine ten eleven twelve'.split(' ')[n]??String(n);
  const count=word(cells.length), one=cells.length===1;
  const standard=actions==='walk:4,tool:4' && columns===4;
  const verbs={walk:'walk',idle:'stand still',run:'run',talk:'talk',hurt:'recoil',tool:'use',hoe:'use',slash:'swing',attack:'swing'};
  const lines=[];
  for(let i=0;i<rows;i++){
    const row=rows===2?(i?'lower':'upper'):rows===1?'only':'number '+(i+1);
    const start=i*columns,end=start+columns;
    for(let j=start;j<end;){
      const {name}=cells[j];
      let k=j+1;
      while(k<end && cells[k].name===name)k++;
      const full=k-j===columns;
      const single=k===j+1;
      const who=single?'The figure in column '+(j-start+1):full?'The '+word(columns)+' figures':'Figures '+(j-start+1)+' through '+(k-start);
      const where=rows>2?' in row '+(i+1):' in the '+row+' row';
      if(['tool','hoe','slash','attack'].includes(name)){
        lines.push((full && !single?'All '+word(columns)+' figures':who)+where+(single?' holds the tool':' hold the same tool')+(verbs[name]==='swing'?(single?' and swings it':' and swing it'):'')+
          ': repaint every yellow stick as '+tool+' with a dark handle, at the same angle and length, no yellow left.');
      } else lines.push(who+where+(standard?' have empty hands.':' '+(single?verbs[name].replace(/^(\w+)/,'$1s'):verbs[name])+' with empty hands.'));
      j=k;
    }
  }
  const text='Turn the plain mannequin in this pose sheet into '+character+'. Keep exactly the same '+(one?'figure':count+' figures')+' in '+
    rows+(rows===1?' row and ':' rows and ')+columns+(columns===1?' column':' columns')+', the same positions, sizes, body poses, arm and leg positions, '+(one?'':'all ')+facing+'. '+
    lines.join(' ')+(one?'':' The same character, clothes and colors in all '+count+' figures.')+' Flat cel shading, thick clean dark outlines, big readable shapes, friendly game character. Plain solid '+
    (ground.toLowerCase()==='#ff00ff'?'magenta ':'')+ground+' background, no text, no shadow, nothing else.\n';
  const base='build/'+id, image=base+'.guide.png', prompt=base+'.prompt.txt', file=base+'.guide.json';
  fs.mkdirSync(path.join(dir,'build'),{recursive:true});
  fs.writeFileSync(path.join(dir,image),png.encodePNG({width,height,data}));
  fs.writeFileSync(path.join(dir,prompt),text);
  fs.writeFileSync(path.join(dir,file),JSON.stringify(layout,null,2)+'\n');
  return {image,prompt,layout:file,...(/[가-힣]/.test(character+tool) && {hint:'For local image models, ask your assistant to translate the character and tool into English before generating.'})};
}
