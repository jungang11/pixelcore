// 한 레이어의 수명을 60 Hz로 진행한다. 시트 순서 검증 때마다 새 시뮬레이션을 만든다.
import { createMatter, MATTER } from '../../../pixelcore/assets/engine/fxkit/matter.js';

export function createBurst({ material, radius: r }, seed) {
  const fire = material === 'fire', id = fire ? MATTER.FIRE : MATTER.SMOKE;
  const ticks = fire ? 36 : 152;
  const cx = 2 * r + 24, cy = 3 * r + ticks / 2 + 12, w = cx * 2, h = cy + r + 6;
  const sim = createMatter({ x: 0, y: 0, w, h, cell: 1, seed });
  // 중심과 양옆의 작은 덩어리로 시작한다. 위로 오르는 모양과 소멸은 원작이 결정한다.
  sim.paint(cx, cy - r, r, material);
  sim.paint(cx - r, cy - r * 0.7, r * 0.6, material);
  sim.paint(cx + r, cy - r * 0.6, r * 0.5, material);
  if (fire) {
    sim.paint(cx + r * 0.25, cy - 1.9 * r, r * 0.57, material);
    sim.paint(cx + r * 0.48, cy - 2.4 * r, r * 0.3, material);
    sim.paint(cx - r, cy - 1.35 * r, r * 0.36, material);
  }
  let tick = 0;
  return (u, plot) => {
    const target = Math.floor(u * ticks);
    while (tick < target) { sim.update(1 / 60); tick++; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const inside = sim.at(x, y) === id;
      if (!inside && sim.at(x, y + 1) !== id) continue;
      // 온도와 주변 밀도를 사용자 램프의 명도로 바꾼다. 빈 칸은 투명하게 둔다.
      let density = 0;
      for (const d of [1, 2, 3]) {
        density += Number(sim.at(x - d, y) === id) + Number(sim.at(x + d, y) === id)
          + Number(sim.at(x, y - d) === id) + Number(sim.at(x, y + d) === id);
      }
      if (density < (inside ? 3 : 5)) continue;
      const heat = fire ? (sim.tempAt(x, inside ? y : y + 1) - 175) / 95 + density / 21
        : density / 19 + (sim.at(x - 3, y - 3) === id ? 0 : 0.38);
      plot(x - cx, y - cy, heat);
    }
  };
}
