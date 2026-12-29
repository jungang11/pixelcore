import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cli, tmpDir, readJSON, writeJSON } from './helpers.mjs';
import { initWorkspace } from '../scripts/lib/workspace.mjs';
import { loadEngine } from '../scripts/lib/engine.mjs';
import { build } from '../scripts/lib/build.mjs';
import { status } from '../scripts/lib/studio.mjs';
import { EXIT, sha256 } from '../scripts/lib/util.mjs';

function sprite(normal) {
  const d = tmpDir('sprite'), at = (p) => path.join(d, p);
  initWorkspace(d);
  const spec = at('assets/dot/asset.json'), output = at('build/out/dot');
  fs.mkdirSync(at('assets/dot/frames'), { recursive: true });
  writeJSON(spec, { schema: 1, type: 'sprite', id: 'dot', normal, cell: [12, 12], pivot: [6, 10],
    keys: { a: 'top:2' }, animations: [{ name: 'idle', fps: 8 }] });
  fs.writeFileSync(at('assets/dot/frames/idle.txt'), '@ 0 at -2 -4\naaaa\naaaa\naaaa\naaaa\n');
  return { d, spec, output, map: at('build/out/dot/dot__normal.png'), man: at('build/out/dot/dot.pxa.json'),
    cache: at('.pxa/cache/build/dot.json'), run: async (o = {}) => (await build(d, ['dot'], o)).results[0] };
}

// 충돌 시 새 파일 생성과 기존 파일 변경을 모두 확인한다.
function snapshot(d) {
  return Object.fromEntries(fs.readdirSync(d, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile()).map((f) => [path.relative(d, path.join(f.parentPath, f.name)), sha256(fs.readFileSync(path.join(f.parentPath, f.name)))]));
}

test('sprite 기본 법선과 시트는 결정적이며 잘못된 normal은 스키마에서 거부한다', async () => {
  const { d, spec, run, output, map, man } = sprite();
  const first = await run();
  assert.equal(first.exit, EXIT.OK, first.error);
  const before = snapshot(output), m = readJSON(man);
  assert.deepEqual(m.normal, { file: 'dot__normal.png', sha256: sha256(fs.readFileSync(map)) });
  const { png } = await loadEngine(d);
  const { data, width, height } = png.decodePNG(fs.readFileSync(map));
  assert.deepEqual([width, height], [m.texture.width, m.texture.height]);
  assert.ok(data.some((v, i) => i % 4 === 0 && v !== 128));
  assert.equal((await run({ force: true })).exit, EXIT.OK);
  assert.deepEqual(snapshot(output), before);
  writeJSON(spec, { ...readJSON(spec), normal: 'yes' });
  const bad = await run();
  assert.equal(bad.exit, EXIT.USAGE);
  assert.match(bad.details.join(' '), /normal/);
  assert.deepEqual(snapshot(output), before);
});

test('sprite의 check, build, 캐시, look은 법선이 포함된 출력 세 개를 지원한다', async () => {
  const { d, run, cache, output } = sprite();
  const expected = ['dot.png', 'dot.pxa.json', 'dot__normal.png'].map((f) => 'build/out/dot/' + f);
  assert.deepEqual(cli(['check', 'dot', '-C', d, '--json']).json().results[0].outputs, expected);
  assert.ok(!fs.existsSync(output));
  assert.deepEqual((await run()).outputs, expected);
  assert.deepEqual(readJSON(cache).outputs.map((x) => x.file), expected);
  const next = await run();
  assert.equal(next.status, 'up to date');
  assert.deepEqual(next.outputs, expected);
  assert.equal(cli(['look', 'dot', '-C', d]).code, EXIT.OK);
});

test('법선만 사라지면 일반 빌드와 --rebuild 모두 복원한다', async () => {
  const { d, run, map } = sprite();
  await run();
  const bytes = fs.readFileSync(map);
  for (const o of [{}, { rebuild: true }]) {
    fs.unlinkSync(map);
    assert.equal(status(d).assets[0].state, 'changed');
    assert.equal((await run(o)).status, 'updated');
    assert.deepEqual(fs.readFileSync(map), bytes);
  }
});

test('이전 두 항목 캐시는 법선 누락을 숨기지 않는다', async () => {
  const { d, run, cache, map } = sprite();
  await run();
  const rec = readJSON(cache);
  writeJSON(cache, { ...rec, outputs: rec.outputs.slice(0, 2) });
  fs.unlinkSync(map);
  assert.equal(status(d).assets[0].state, 'changed');
  assert.equal((await run()).status, 'updated');
  assert.equal(readJSON(cache).outputs.length, 3);
});

test('수정된 법선은 --adopt로도 덮지 않고 --force로만 복구한다', async () => {
  const { d, run, map, spec } = sprite();
  await run();
  const bytes = fs.readFileSync(map);
  fs.appendFileSync(map, 'edit');
  assert.equal(status(d).assets[0].state, 'changed');
  for (const o of [{}, { rebuild: true }, { adopt: true }]) {
    if (o.adopt) writeJSON(spec, { ...readJSON(spec), keys: { a: 'top:3' } });
    const before = snapshot(d), r = await run(o);
    assert.equal(r.exit, EXIT.CONFLICT);
    assert.match(r.error, /dot__normal.png/);
    assert.deepEqual(snapshot(d), before);
  }
  writeJSON(spec, { ...readJSON(spec), keys: { a: 'top:2' } });
  assert.equal((await run({ force: true })).status, 'forced');
  assert.deepEqual(fs.readFileSync(map), bytes);
});

test('manifest가 없거나 법선을 기록하지 않은 경우 기존 파일 인수에 동의가 필요하다', async () => {
  for (const existing of [false, true]) {
    const { d, run, output, spec, map, man } = sprite(false);
    if (existing) assert.equal((await run()).outputs.length, 2);
    fs.mkdirSync(output, { recursive: true });
    fs.writeFileSync(map, 'foreign');
    writeJSON(spec, { ...readJSON(spec), normal: true });
    const before = snapshot(d), r = await run();
    assert.equal(r.exit, EXIT.CONFLICT);
    assert.match(r.hint, /--adopt/);
    assert.deepEqual(snapshot(d), before);
    assert.equal((await run(existing ? { adopt: true } : { force: true })).status, existing ? 'adopted' : 'forced');
    assert.equal(readJSON(man).normal.sha256, sha256(fs.readFileSync(map)));
  }
});

test('법선을 끄면 이전 파일은 경고와 함께 남기고 출력과 기록에서는 제외한다', async () => {
  const { run, spec, map, man, cache } = sprite();
  await run();
  fs.appendFileSync(map, 'edit');
  const bytes = fs.readFileSync(map);
  writeJSON(spec, { ...readJSON(spec), normal: false });
  const r = await run();
  assert.equal(r.exit, EXIT.OK);
  assert.match(r.warnings.join(' '), /dot__normal.png/);
  assert.deepEqual(fs.readFileSync(map), bytes);
  assert.equal(readJSON(man).normal, undefined);
  assert.equal(readJSON(cache).outputs.length, 2);
  assert.equal((await run()).status, 'up to date');
});

async function picture(style) {
  const d = tmpDir('trace');
  initWorkspace(d);
  const dir = path.join(d, 'assets/pose');
  fs.mkdirSync(dir);
  const { png } = await loadEngine(d), data = new Uint8Array(16 * 16 * 4);
  for (let y = 3; y < 13; y++) for (let x = 5; x < 11; x++) data.set([180, 60, 30, 255], (16 * y + x) * 4);
  fs.writeFileSync(path.join(dir, 'pose.png'), png.encodePNG({ data, width: 16, height: 16 }, { alpha: true }));
  writeJSON(path.join(dir, 'trace.json'), { style, colours: 1, height: 10, sheets: [{ file: 'pose.png', standing: 10, poses: [{ name: 'idle', count: 1 }] }] });
  return { d, dir, trace: (...flags) => cli(['trace', 'pose', '-C', d, ...flags]) };
}

test('trace 첫 실행과 재실행은 직접 고친 프레임과 스타일을 보존한다', async () => {
  const { d, dir, trace } = await picture();
  assert.equal(trace().code, EXIT.OK);
  fs.appendFileSync(path.join(d, 'styles/pose.json'), '\n');
  fs.appendFileSync(path.join(dir, 'frames/idle.txt'), '\n');
  const before = snapshot(d);
  assert.equal(trace().code, EXIT.OK);
  assert.deepEqual(snapshot(d), before);
});

test('trace는 기존 스타일을 --force로도 덮지 않는다', async () => {
  const { d, trace } = await picture('starter');
  const before = snapshot(d);
  for (const flags of [[], ['--force']]) {
    const r = trace('--json', ...flags);
    assert.equal(r.code, EXIT.CONFLICT);
    assert.match(r.json().hint, /style.*--palette/);
    assert.deepEqual(snapshot(d), before);
  }
});

test('trace --palette는 명시적·기본 스타일 공유 에셋만 경고하며 도움말에 표시된다', async () => {
  const { d, trace } = await picture('starter');
  for (const [id, style] of [['named', 'starter'], ['implicit', undefined], ['unrelated', 'other']]) {
    const dir = path.join(d, 'assets', id);
    fs.mkdirSync(dir);
    writeJSON(path.join(dir, 'asset.json'), { id, style });
  }
  const broken = path.join(d, 'assets/broken');
  fs.mkdirSync(broken);
  fs.writeFileSync(path.join(broken, 'asset.json'), '{');
  const r = trace('--palette');
  assert.equal(r.code, EXIT.OK, r.err);
  assert.match(r.out, /warn: .*broken/);
  const warning = r.out.split('\n').find((l) => /warn: --palette/.test(l));
  assert.match(warning, /implicit/);
  assert.match(warning, /named/);
  assert.doesNotMatch(warning, /unrelated|\bpose\b/);
  assert.ok(readJSON(path.join(d, 'styles/starter.json')).ramps.red);
  assert.match(cli(['--help']).out, /pxa trace .*--palette/);
});
