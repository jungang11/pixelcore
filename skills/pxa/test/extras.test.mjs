import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import fs from 'node:fs';
import { tmpDir, cli } from './helpers.mjs';
import { extras } from '../extras/index.mjs';

test('extras는 기본 설치나 네트워크 없이 계획, 상태와 선택 설치를 제공한다', () => {
  const home = tmpDir('fake-extra'), dir = path.join(home,'.pxa/extras/matte'), calls=[];
  const run = args => {
    calls.push(args);
    if (args.includes('fetch')) {
      fs.mkdirSync(path.dirname(args[0]), {recursive:true});
      fs.writeFileSync(args[0],'fake');
      fs.writeFileSync(path.join(dir,'isnetis.onnx'),'fake');
    }
    if (args.includes('mask')) fs.copyFileSync(args.at(-2),args.at(-1));
  };
  const command = (args,yes=false) => extras(args.split(' '), {yes,C:home}, {home,run}).lines.join('\n');
  assert.match(command('list'), /CPU.*MB.*Apache-2.0.*commercial/);
  assert.match(command('install matte'), /--require-hashes/);
  assert.equal(calls.length,0);
  assert.ok(!fs.existsSync(dir));
  command('install matte',true);
  assert.equal(calls.length,3);
  assert.match(calls[2].at(-2),/^[a-f0-9]{64}$/);
  assert.match(command('status'),/installed/);
  fs.writeFileSync(path.join(home,'in.png'),'sample');
  command('run matte in.png out.png');
  assert.equal(fs.readFileSync(path.join(home,'out.png'),'utf8'),'sample');
  assert.throws(()=>command('run matte in.png out.png'), /already exists/);
  command('remove matte');assert.ok(fs.existsSync(dir));
  command('remove matte',true);assert.ok(!fs.existsSync(dir));
  assert.ok(fs.existsSync(path.join(home,'out.png')));
  fs.mkdirSync(dir);
  assert.throws(()=>command('remove matte',true),/unowned/);
  assert.throws(()=>command('remove ../matte',true),/extras/);
  assert.equal(cli(['extras','list','--json']).json().ok,true);
});
