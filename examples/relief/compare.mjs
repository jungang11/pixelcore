// SPDX-License-Identifier: MIT
// 이 예제의 두 정적 층만 합친다. 왼쪽부터 기본 색, 왼쪽 위 조명, 오른쪽 위 조명.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePNG, encodePNG } from '../../skills/pxa/engine-0.3/scripts/lib/png.mjs';

const build = join(process.argv[2], 'build');
const read = name => readFileSync(join(build, 'out', 'shelf', name));
const { layers, textures, size: [w, h] } = JSON.parse(read('shelf.pxa.json'));
const scale = 3, width = (w * 3 + 4) * scale, height = h * scale;
const data = new Uint8ClampedArray(width * height * 4);

for (const { texture, at: [left, top] } of layers) {
  const image = decodePNG(read(texture));
  const normal = textures.find(t => t.file === texture).normal;
  assert(normal, '두 층 모두 normal을 켜고 다시 빌드하세요.');
  const map = decodePNG(read(normal.file));
  assert.equal(map.width, image.width);
  assert.equal(map.height, image.height);
  let changed = 0;
  for (let i = 0; i < image.data.length; i += 4) {
    if (!image.data[i + 3]) continue;
    const x = left + i / 4 % image.width, y = top + Math.floor(i / 4 / image.width);
    const nx = (map.data[i] - 128) / 127, ny = (map.data[i + 1] - 128) / 127;
    const nz = map.data[i + 2] / 127.5 - 1;
    // 광원 방향 (±2, 1, 1)을 정규화한 벡터과 표면 방향의 내적으로 밝기를 정한다.
    const light = side => 0.35 + 1.25 * Math.max(0, (side * 2 * nx + ny + nz) / Math.sqrt(6));
    const levels = [1, light(-1), light(1)];
    if (levels[1] !== levels[2]) changed++;
    for (const [panel, level] of levels.entries()) {
      const start = (y * width + panel * (w + 2) + x) * scale * 4;
      for (let v = 0; v < scale; v++) for (let u = 0; u < scale; u++) {
        const j = start + (v * width + u) * 4;
        for (let c = 0; c < 3; c++) data[j + c] = image.data[i + c] * level;
        data[j + 3] = 255;
      }
    }
  }
  assert(changed > 0, texture + '의 좌우 밝기가 같습니다.');
  console.log(texture, changed, '픽셀의 밝기 계수가 달라집니다.');
}
writeFileSync(join(build, 'compare.png'), encodePNG({ width, height, data }));
