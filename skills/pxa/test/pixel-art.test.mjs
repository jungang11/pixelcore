import test from 'node:test';
import assert from 'node:assert/strict';
import { lightness, toOklab } from '../scripts/lib/color.mjs';
import { trace, toRamps } from '../scripts/lib/trace.mjs';
import { spriteQuality } from '../scripts/lib/sprite.mjs';

// 세 포즈의 합성 시트. 한쪽 눈은 축소하면 한 칸도 채우지 못한다.
function poseSheet(variant) {
  const width = 144, height = 84, data = new Uint8Array(width * height * 4);
  const rect = (x, y, w, h, c) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) data.set([...c, 255], (j * width + i) * 4);
  };
  rect(0, 0, width, height, [0, 177, 64]);
  for (const x of [8, 56, 104]) {
    rect(x, 2, 32, 80, [100, 112, 72]);
    if (variant === 'turn') {
      rect(x + 12, 6, 12, 12, [240, 180, 130]);
      rect(x + 17, 11, 2, 2, [19, 13, 23]);
      rect(x, 74, 32, 8, [128, 80, 61]);
      rect(x + 4, 58, 26, 16, [240, 180, 130]);
      rect(x + 13, 67, 2, 3, [19, 13, 23]);
      continue;
    }
    rect(x, 2, 32, 8, [19, 13, 23]);
    rect(x + 6, 10, 26, 16, [240, 180, 130]);
    rect(x + 23, 15, 2, 3, [19, 13, 23]);
    if (variant === 'front') rect(x + 15, 15, 2, 3, [19, 13, 23]);
    if (variant === 'foot') rect(x + 20, 72, 12, 10, [0, 177, 64]);
    if (x === 56) rect(x + 6, 10, 6, 4, [100, 112, 72]);
  }
  return { width, height, data };
}
const conf = { height: 40, colours: 4, ground: '#00b140', skin: '#f0b482', sheets: [{ file: 'test', standing: 80, poses: [{ name: 'walk', count: 3 }] }] };
const run = (options, fixed, variant) => trace({ decodePNG: () => poseSheet(variant) }, '.', options, () => import.meta.filename, fixed);

test('pixelArt는 선택 기능이며 기존 색과 달리 약한 녹색을 보존하고 재추출과 재사용이 같다', () => {
  const before = run(conf);
  assert.deepEqual(run({ ...conf, pixelArt: false }), before);
  const opts = { ...conf, pixelArt: true }, after = run(opts);
  assert.notDeepEqual(after.ramps, before.ramps);
  assert.ok(after.colours.some(([, a]) => a < -0.03));
  assert.ok(after.colours.every(([L]) => L > 0.15));
  assert.deepEqual(run(opts), after);
  assert.deepEqual(run(opts, after).anims, after.anims);
});

test('steadyHead는 작은 눈을 중심으로 같은 머리를 고르고 동작별로 켠다', () => {
  const opts = structuredClone({ ...conf, pixelArt: true });
  const loose = run(opts).anims[0].frames;
  opts.sheets[0].poses[0].steadyHead = true;
  const result = run(opts);
  assert.ok(!result.notes.some((s) => s.includes('eye not detected')));
  const [a, b, c] = result.anims[0].frames;
  assert.notDeepEqual(loose[0], loose[1]);
  assert.deepEqual(a, b);
  assert.deepEqual(a, c);
  const ink = result.char[result.colours.findIndex(([L]) => L < 0.25)];
  assert.equal(a.rows[7][11], ink);
  assert.notEqual(a.rows[7][10], ink);
  assert.throws(() => run({ ...opts, skin: undefined }), /steadyHead/);
  assert.throws(() => run({ ...opts, skin: 'red' }), /skin/);
  assert.throws(() => run({ ...opts, pixelArt: 'false' }), /pixelArt/);
});

test('품질 진단은 고립점의 프레임과 셀 위치를 보고하며 통째로 이동한 머리를 떨림으로 세지 않는다', () => {
  const model = { cell: [12, 16], rows: [{ anim: { name: 'walk', loop: true }, view: 'side' }] };
  const frame = (dx) => {
    const data = new Uint8Array(12 * 16 * 4);
    for (let y = 2; y < 14; y++) for (let x = 2; x < 8; x++) data.set([100, 100, 100, 255], 4 * (y * 12 + x + dx));
    return { data };
  };
  const frames = [frame(0), frame(2)];
  frames[1].data.set([255, 255, 255, 255], 4 * (8 * 12 + 6));
  const { q } = spriteQuality(model, [{ frames }], 2);
  assert.equal(q.S2.frame, 'walk.side.1');
  assert.deepEqual(q.S2.at, [6, 8]);
  assert.equal(q.S4.ok, false);
  assert.equal(q.S9.value, 0);
  assert.equal(lightness(0), 0);
  assert.equal(lightness(0xffffff), 100);
  for (let y = 2; y < 5; y++) for (let x = 4; x < 10; x++) frames[1].data.set([220, 80, 30, 255], 4 * (12 * y + x));
  assert.equal(spriteQuality(model, [{ frames }], 3).q.S9.ok, false);
});

test('진홍이 있을 때만 저채도 적갈색을 가죽 경사로 나눈다', () => {
  const list = [0x643732, 0x965d44, 0xaa2034].map((rgb) => ({ c: toOklab(rgb), n: 10 }));
  const group = (v, on) => { const { keys, char } = toRamps(v, on); return char.map((ch) => keys[ch].split(':')[0]); };
  assert.deepEqual(group(list, false), ['red', 'brown', 'red']);
  assert.deepEqual(group(list, true), ['brown', 'brown', 'red']);
  assert.deepEqual(group(list.slice(0, 2), true), ['red', 'brown']);
});

test('lockFeet는 비대칭 발의 기준점과 끝 두 줄을 원래 격자에 고정한다', () => {
  const base = { ...conf, anchor: 'green' };
  const contact = (opts) => run(opts, null, 'foot').anims[0].frames.map(({ at, rows }) =>
    rows.slice(-2).map((row, y) => [...row].flatMap((c, x) => c === '.' ? [] : [[at[0] + x, at[1] + rows.length - 2 + y]])));
  const opts = { ...base, pixelArt: true };
  assert.notDeepEqual(contact(opts), contact(base));
  assert.deepEqual(contact({ ...opts, lockFeet: true }), contact(base));
  assert.throws(() => run({ ...base, lockFeet: true }), /lockFeet/);
});

test('정면의 두 눈과 주근깨를 남기고 뒷모습과 몸에는 머리 전용 보정을 적용하지 않는다', () => {
  const fixed = {
    keys: { a: 'ink:0', b: 'skin:0', c: 'wood:0', d: 'hair:0' },
    ramps: { ink: { keys: ['#190e1a'] }, skin: { keys: ['#f0b482'] }, wood: { keys: ['#976444'] }, hair: { keys: ['#647048'] } },
  };
  const opts = structuredClone({ ...conf, pixelArt: true, freckles: true, headRamp: 'hair' });
  const sheet = opts.sheets[0];
  sheet.poses[0].steadyHead = true;
  sheet.view = 'front';
  const result = run(opts, fixed, 'front');
  assert.ok(!result.notes.some((x) => x.includes('eye not detected')));
  const { rows } = result.anims[0].frames[0];
  assert.equal(rows[7].slice(7, 12), 'abbba');
  assert.equal(rows[8].slice(7, 12), 'bcbcb');
  assert.ok(!rows.slice(15).some((row) => row.includes('d')));
  sheet.view = 'back';
  const back = run(opts, fixed, 'front');
  assert.deepEqual(back.anims, run({ ...opts, freckles: false }, fixed, 'front').anims);
  assert.ok(!back.notes.some((x) => x.includes('eye not detected')));
  assert.throws(() => run({ ...opts, headRamp: 'missing' }, fixed), /headRamp/);
  assert.throws(() => run({ ...opts, freckles: 1 }, fixed), /freckles/);
  sheet.view = 'unknown';
  assert.throws(() => run(opts, fixed), /view/);
});

test('넓은 천과 두 칸 눈은 통과하고 갈색 외곽의 붉은 점과 뭉친 눈은 동작과 위치를 보고한다', () => {
  const model = { cell: [14, 20], rows: [{ anim: { name: 'talk' }, view: 'side' }] };
  const frame = (size) => {
    const data = new Uint8Array(14 * 20 * 4);
    for (let y = 1; y < 19; y++) for (let x = 2; x <= 11; x++) {
      const dot = x >= 6 && x < 6 + size && y >= 4 && y <= 5;
      const cloth = y >= 9 && y < 13;
      const c = dot ? 0x1b1624 : y <= 8 ? 0xffca91 : cloth ? 0xaa2034 : 0x965d44;
      data.set([c >> 16, c >> 8 & 255, c & 255, 255], (y * 14 + x) * 4);
    }
    return { data };
  };
  const frames = [frame(1), frame(0)], check = () => spriteQuality(model, [{ frames }], 4).q;
  const good = check();
  assert.equal(good.S10.value, 0);
  assert.equal(good.S11.value, 2);
  assert.equal(good.S11.firstMissed, 'talk.side.1');
  frames.push(frame(3));
  frames[2].data.set([170, 32, 52, 255], (16 * 14 + 2) * 4);
  const bad = check();
  assert.equal(bad.S10.ok, false);
  assert.deepEqual(bad.S10.at, [2, 16]);
  assert.equal(bad.S11.frame, 'talk.side.2');
  assert.equal(bad.S11.value, 6);
  assert.equal(bad.S11.found, 2);
  assert.equal(bad.S11.tested, 3);
  model.rows[0].view = 'back';
  assert.equal(check().S11, undefined);
});

test('거꾸로 선 옆모습은 손가락을 피해 머리색이 있는 쪽에 눈을 남긴다', () => {
  const opts = structuredClone({ ...conf, pixelArt: true });
  opts.sheets[0].turnHair = '#80503d';
  const fixed = {
    keys: { a: 'ink:0', b: 'skin:0', c: 'cloth:0', d: 'hair:0' },
    ramps: { ink: { keys: ['#130d17'] }, skin: { keys: ['#f0b482'] }, cloth: { keys: ['#647048'] }, hair: { keys: ['#80503d'] } },
  };
  const first = run(opts, fixed, 'turn');
  for (const { rows } of first.anims[0].frames) {
    assert.equal(rows.slice(2, 9).map((r) => r.slice(7, 11)).join('').includes('a'), false);
    assert.equal(rows.slice(31, 36).map((r) => r.slice(5, 9)).join('').split('a').length - 1, 2);
  }
  opts.sheets[0].turnHair = 'wrong';
  assert.throws(() => run(opts, fixed, 'turn'), /turnHair/);
});

test('S11은 작은 손보다 뒤집힌 얼굴의 뭉친 눈을 먼저 보고한다', () => {
  const model = { cell: [16, 24], rows: [{ anim: { name: 'flip' }, view: 'side' }] };
  const data = new Uint8Array(16 * 24 * 4);
  for (let y = 1; y < 23; y++) for (let x = 2; x < 14; x++) {
    const ink = (x === 6 && y === 4) || (x >= 7 && x <= 8 && y >= 16 && y <= 17);
    const face = (x >= 5 && x <= 7 && y >= 3 && y <= 5) || (y >= 12 && y <= 18);
    const c = ink ? 0x1b1624 : face ? 0xffca91 : 0x965d44;
    data.set([c >> 16, c >> 8 & 255, c & 255, 255], (y * 16 + x) * 4);
  }
  const { S11 } = spriteQuality(model, [{ frames: [{ data }] }], 3).q;
  assert.equal(S11.value, 4);
  assert.equal(S11.frame, 'flip.side.0');
  assert.deepEqual(S11.at, [8, 16]);
  // 직립 보행에서 같은 배치는 위쪽이 작은 얼굴이고 아래쪽이 몸통 앞을 지나는 팔이다.
  model.rows[0].anim.name = 'walk';
  const eye = spriteQuality(model, [{ frames: [{ data }] }], 3).q.S11;
  assert.equal(eye.value, 1);
  assert.deepEqual(eye.at, [6, 4]);
});
