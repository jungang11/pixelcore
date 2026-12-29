import fs from 'node:fs';
import path from 'node:path';
import {isId, PxaError, EXIT} from '../scripts/lib/util.mjs';
import {loadEngine} from '../scripts/lib/engine.mjs';
import {guide} from './index.mjs';

const manual='Without a local model use pxa guide worker --character "a woodcutter" --tool "an axe" --tool-shape head --body stout --actions walk:4,tool:4 -C work';
const record=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const choice=(...values)=>({type:'string',enum:values});
const description={type:'string',minLength:1,maxLength:300};
const action=record({name:choice('walk','idle','run','tool','slash','hurt','talk'),count:{type:'integer',minimum:1,maximum:8}});
const schema=record({
  id:{type:'string',maxLength:48,pattern:'^[a-z][a-z0-9]*(_[a-z0-9]+)*$'},
  character:description,tool:description,tool_shape:choice('rod','blade','head','long'),body:choice('regular','normal','stout'),
  actions:{type:'array',minItems:1,maxItems:7,items:action}
});

function validate(spec,s) {
  if(s===null || (spec.enum && !spec.enum.includes(s)))return false;
  switch(spec.type){
    case 'string': return typeof s==='string' && s.trim() && !/[\x00-\x1f]/.test(s) && s.length<=(spec.maxLength??300);
    case 'integer': return Number.isInteger(s) && s>=spec.minimum && s<=spec.maximum;
    case 'array': return Array.isArray(s) && s.length>=spec.minItems && s.length<=spec.maxItems && s.every(v=>validate(spec.items,v));
    case 'object': return typeof s==='object' && !Array.isArray(s) && Object.keys(s).length===spec.required.length &&
      spec.required.every(k=>Object.hasOwn(s,k) && validate(spec.properties[k],s[k]));
  }
}

export function settings(s) {
  if(!validate(schema,s) || !isId(s.id) || new Set(s.actions.map(a=>a.name)).size!==s.actions.length)
    throw new PxaError('Invalid guide JSON. Use unique actions, valid fields and a lowercase id. '+manual);
  const poses=s.actions.map(a=>({...a}));
  let total=poses.reduce((sum,a)=>sum+a.count,0);
  // Preserve tool poses when shortening a walking cycle.
  while(total>8){
    const flexible=poses.filter(a=>!['tool','slash'].includes(a.name) && a.count>2);
    const longest=(flexible.length?flexible:poses).reduce((a,b)=>a.count>=b.count?a:b);
    longest.count--; total--;
  }
  const character=s.character.replace(/(?:,?\s+(?:(?:while|and)\s+)?(?:holding|carrying|wielding)\b).*$/i,'').trim();
  if(!character)throw new PxaError('Missing character description. '+manual);
  return {id:s.id,character,tool:s.tool.trim(),body:s.body==='normal'?'regular':s.body,
    'tool-shape':/fishing rod|낚싯대/i.test(s.tool)?'long':s.tool_shape,
    actions:poses.map(a=>a.name+':'+a.count).join(',')};
}

export async function ask(dir,args,{url,model='qwen3.5:4b'}) {
  if(args.length!==1 || !args[0].trim() || !url || !URL.canParse(url))throw new PxaError('pxa ask "request" --url http://127.0.0.1:11434 [--model name]. '+manual);
  const endpoint=new URL(url);
  if(!['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname) || !['http:','https:'].includes(endpoint.protocol)
    || endpoint.username || endpoint.password || endpoint.search || endpoint.hash)
    throw new PxaError('Use a loopback URL without credentials or query parameters.');
  const route=endpoint.pathname.replace(/\/$/,'');
  const openai=route==='/v1'||route==='/v1/chat/completions';
  if(!openai && !['','/api','/api/chat'].includes(route))throw new PxaError('Use the Ollama base URL or an OpenAI-compatible /v1 URL.');
  endpoint.pathname=openai?'/v1/chat/completions':'/api/chat';
  const messages=[
    {role:'system',content:'Convert the request into a JSON pose guide in English. Describe only appearance and clothes in character. Put equipment in tool, or none. Use long for fishing rods and spears, blade for swords, head for axes and hammers, rod otherwise. Unique actions, at most eight poses total. Prefer walk 4 and tool 4 for work.'},
    {role:'user',content:args[0]}
  ];
  const format=openai?{response_format:{type:'json_schema',json_schema:{name:'guide',strict:true,schema}}}:{format:schema,think:false};
  let data;
  try {
    const res=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(180000),
      headers:{'content-type':'application/json'},body:JSON.stringify({model,messages,stream:false,...format})});
    if(!res.ok)throw new Error('HTTP '+res.status);
    const reply=await res.json();
    data=JSON.parse(openai?reply.choices[0].message.content:reply.message.content);
  } catch(e){throw new PxaError('Local model failed ('+(e instanceof SyntaxError?'invalid JSON':e.message)+'). '+manual,EXIT.ENV);}
  const options=settings(data);
  for(const ext of ['guide.png','guide.json','prompt.txt']){
    if(fs.existsSync(path.join(dir,'build',options.id+'.'+ext)))throw new PxaError('Guide already exists: '+options.id+'. Choose another name with pxa guide.',EXIT.CONFLICT);
  }
  const {png}=await loadEngine(dir);
  return {...options,...guide(dir,options.id,png,options)};
}
