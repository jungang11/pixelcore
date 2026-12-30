import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli, tmpDir, readJSON, writeJSON, exampleWorkspace } from './helpers.mjs';
import { encodePNG, decodePNG } from '../engine-0.3/scripts/lib/png.mjs';
import { loadAsset, loadWorkspace } from '../scripts/lib/spec.mjs';
import { renderAsset } from '../scripts/lib/build.mjs';
import { qualityWarnings } from '../scripts/lib/quality.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';

const ws = tmpDir('start');
initWorkspace(ws);
const run = (...args) => cli([...args, '-C', ws, '--json']);
const file = p => path.join(ws, p);

test('한 장으로 시작하고 수가 틀리면 초안을 만들지 않는다', () => {
  const data = Buffer.alloc(80 * 96 * 4, Buffer.from([255, 0, 255, 255]));
  for (const x of [10, 50]) for (const y of [6, 54])
    for (let j = 0; j < 36; j++) for (let i = 0; i < 15; i++)
      data.set(j < 10 ? [255, 195, 152, 255] : [50, 60, 80, 255], 4 * ((y + j) * 80 + x + i));
  fs.writeFileSync(file('sheet.png'), encodePNG({ width: 80, height: 96, data }));
  const start = actions => run('trace', 'walker', '--sheet', 'sheet.png', '--actions', actions);
  for (const bad of ['idle:3', 'idle,idle', '../oops,walk']) assert.equal(start(bad).code, 2);
  assert.ok(!fs.existsSync(file('assets/walker')));
  const r = start('idle,walk');
  assert.equal(r.code, 0, r.out);
  assert.deepEqual(r.json().grid, { rows: 2, columns: 2, counts: [2, 2], figures: 4, ground: '#ff00ff' });
  const c = readJSON(file('assets/walker/trace.json'));
  assert.ok(c.pixelArt && c.edges && c.sheets[0].poses[1].steadyHead);
  assert.equal(c.height, 48);
  assert.equal(start('idle,walk').code, 4);
  assert.equal(run('trace', 'second', '--sheet', 'sheet.png', '--actions', 'idle:1,tool:3', '--height', '32').code, 0);
  assert.equal(readJSON(file('assets/second/trace.json')).sheets[0].poses[1].alignLegs, true);
});

test('인체 두 크기, 대표 그림 1×와 4×, 증분 재사용과 look 상대 경로', () => {
  for (const h of [32, 48]) assert.equal(run('new', '--from', 'human' + h, 'actor' + h).code, 0);
  assert.equal(run('check', 'actor32').code, 0);
  assert.ok(!fs.existsSync(file('build/actor32.sample.png')));
  const r = run('build', 'actor32', 'actor48');
  assert.equal(r.code, 0, r.out);
  for (const x of r.json().results) {
    const { cell, animations, sprites } = readJSON(file('build/out/' + x.id + '/' + x.id + '.pxa.json'));
    assert.deepEqual(animations.map(a => [a.name, a.frames.length]), [['idle', 2], ['walk', 8], ['tool', 5]]);
    const img = decodePNG(fs.readFileSync(file(x.sample)));
    assert.equal(img.height, 5 * cell.h + 24);
    const sheet = decodePNG(fs.readFileSync(file('build/out/' + x.id + '/' + x.id + '.png')));
    const [sx,sy] = sprites[0].rect, ys = new Set();
    for (let i = 0; i < cell.w; i++) for (let j = 0; j < cell.h; j++) {
      const k = ((sy+j)*sheet.width+sx+i)*4;
      if (!sheet.data[k+3]) continue;
      ys.add(j);
      const pixel = (u,v) => img.data.slice((v*img.width+u)*4,(v*img.width+u)*4+4);
      assert.deepEqual(pixel(i+9,j+8),sheet.data.slice(k,k+4));
      assert.deepEqual(pixel(i+9,j+8),pixel(15+4*i,19+cell.h+4*j));
    }
    assert.equal(ys.size,Number(x.id.slice(-2)));
  }
  const f = file('build/actor32.sample.png'), m = fs.statSync(f).mtimeMs;
  assert.equal(run('build', 'actor32').json().results[0].sample, 'build/actor32.sample.png');
  assert.equal(fs.statSync(f).mtimeMs, m);
  assert.equal(run('look', 'actor32', '--out', 'build/custom.png').code, 0);
  assert.ok(fs.existsSync(file('build/custom.png')));
});

test('물건 안내의 JSON은 starter만으로 색과 노멀을 내보낸다', () => {
  const guide = fs.readFileSync(new URL('../references/vfx.md', import.meta.url), 'utf8');
  const asset = JSON.parse(guide.split('## 글자로 물건 만들기')[1].split('```json')[1].split('```')[0]);
  const dir = tmpDir('locket');
  initWorkspace(dir);
  assert.equal(readJSON(path.join(dir, 'pxa.project.json')).engine.version, '0.4.0+pxa.9');
  const folder = path.join(dir, 'assets', asset.id);
  fs.mkdirSync(folder);
  writeJSON(path.join(folder, 'asset.json'), asset);
  const r = cli(['build', asset.id, '-C', dir]);
  assert.equal(r.code, 0, r.out);
  for (const name of ['locket.png', 'locket__normal.png'])
    assert.ok(fs.existsSync(path.join(dir, 'build/out/locket', name)));
  writeJSON(path.join(folder, 'asset.json'), { ...asset, style: 'missing' });
  const bad = cli(['build', asset.id, '-C', dir]);
  assert.equal(bad.code, 2);
  assert.match(bad.out + bad.err, /missing.*starter/);
});

test('draw의 양수 y는 위로, 줄은 아래로, tidy는 선택 가능하다', async () => {
  const dir = file('assets/seed');
  fs.mkdirSync(dir);
  const a = { schema: 1, type: 'object', id: 'seed', cell: [16,16], pivot: [8,12],
    animations: [{ name: 'seed', fps: 1, frames: 1, layers: [{ kind: 'draw', at: [-2,4], frames: [['##..#','##...']] }] }] };
  for (const keep of [false,true]) {
    if (keep) a.tidy = false;
    writeJSON(path.join(dir, 'asset.json'), a);
    const r = await renderAsset(loadWorkspace(ws), 'seed'), pixel = (x,y) => r.sheet.data[((y+1)*r.sheet.width+x+1)*4+3];
    assert.equal(pixel(6,8),255); assert.equal(pixel(6,9),255);
    assert.equal(pixel(10,8), keep ? 255 : 0);
    assert.equal(r.warnings.some(w => w.includes('tidy')), !keep);
  }
});

test('show와 when 오타, 목록 입력과 hd 전용 조건을 설명한다', () => {
  const root = exampleWorkspace(), f = path.join(root,'assets/knight/asset.json'), a = readJSON(f);
  const key = a.animations.flatMap(a => a.motion.keys ?? []).find(k => k.show === 'sweep');
  const load = () => { writeJSON(f,a); return loadAsset(loadWorkspace(root), 'knight'); };
  key.show = 'swep';
  assert.match(load().warnings.join(' '), /swep.*sweep/);
  key.show = ['sweep'];
  assert.throws(load, e => /show.*one string/.test(e.details.join(' ')));
  key.show = 'sweep'; a.style = 'seaside';
  assert.throws(load, e => /patches.*tier hd/.test(e.details.join(' ')));
});

test('권장 지표는 실패한 항목에만 수정법을 붙인다', () => {
  const w = qualityWarnings({ q: { S1: { ok: true }, S2: { ok: false, value: 3, want: 1.5 } } });
  assert.equal(w.length, 1);
  assert.match(w[0], /S2.*→ .+/);
});
