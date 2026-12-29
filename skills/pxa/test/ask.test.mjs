import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {once} from 'node:events';
import {ask,settings} from '../guide/ask.mjs';
import {initWorkspace} from '../scripts/lib/workspace.mjs';
import {tmpDir,cli} from './helpers.mjs';

const plan={id:'worker',character:'a bearded farmer while holding an axe',tool:'an axe',tool_shape:'head',body:'normal',
  actions:[{name:'walk',count:5},{name:'tool',count:4}]};
test('서버 주소가 없으면 guide 옵션을 안내한다',()=>{
  const r=cli(['ask','a baker','-C',tmpDir('manual')]);
  assert.match(r.err,/pxa guide .*--tool-shape.*--body.*--actions/);
});

test('모델 응답 보정과 허용 필드',()=>{
  assert.deepEqual(settings(plan),{id:'worker',character:'a bearded farmer',tool:'an axe','tool-shape':'head',body:'regular',actions:'walk:4,tool:4'});
  const fisher=settings({...plan,tool:'a fishing rod',tool_shape:'rod',actions:[{name:'idle',count:2},...plan.actions]});
  assert.equal(fisher['tool-shape'],'long');
  assert.equal(fisher.actions,'idle:2,walk:2,tool:4');
  for(const bad of [{id:'../escape'},{command:'anything'},{actions:[{name:'walk',count:-1}]},{body:'bad'},{character:5},{actions:[plan.actions[0],plan.actions[0]]}])
    assert.throws(()=>settings({...plan,...bad}),/Invalid guide JSON/);
});

test('로컬 서버 모의 응답으로 두 형식의 밑그림을 만들고 기존 파일은 보존한다',async t=>{
  const dir=tmpDir('ask');
  initWorkspace(dir);
  const requests=[];
  const server=http.createServer(async(req,res)=>{
    let raw='';
    req.setEncoding('utf8');
    for await(const chunk of req)raw+=chunk;
    const body=JSON.parse(raw);
    requests.push([req.url,body]);
    if(body.model==='missing'){res.writeHead(404);res.end();return;}
    const message={content:JSON.stringify({...plan,id:body.model})};
    res.end(JSON.stringify(req.url==='/api/chat'?{message}:{choices:[{message}]}));
  }).listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>server.close());
  const url='http://127.0.0.1:'+server.address().port;
  const run=(model,address=url)=>ask(dir,['도끼 든 나무꾼'],{url:address,model});
  for(const [model,route] of [['one',''],['two','/v1']]){
    const r=await run(model,url+route);
    assert.equal(JSON.parse(fs.readFileSync(path.join(dir,r.layout))).cells.length,8);
    assert.match(fs.readFileSync(path.join(dir,r.prompt),'utf8'),/a bearded farmer\. Keep/);
    assert.ok(fs.existsSync(path.join(dir,r.image)));
  }
  assert.equal(requests[0][0],'/api/chat');
  assert.equal(requests[1][0],'/v1/chat/completions');
  assert.deepEqual(requests[0][1].format,requests[1][1].response_format.json_schema.schema);
  assert.equal(requests[0][1].messages[1].content,'도끼 든 나무꾼');
  await assert.rejects(run('one'),/already exists/);
  await assert.rejects(run('missing'),/404.*pxa guide/);
  await assert.rejects(run('bad','https://example.org'),/loopback/);
});
