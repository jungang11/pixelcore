// 새 trace 설정 전용. 원본 색은 마스크 처리 중 바꾸지 않는다.
import { PxaError, EXIT } from './util.mjs';
import { toOklab } from './color.mjs';

const fail = message => { throw new PxaError(message, EXIT.USAGE); };
const transparent = data => data.some((v, i) => (i & 3) === 3 && v < 128);

export function separate(img, ground, tolerance, external, notes = []) {
  const { width: W, height: H, data } = img, N = W * H;
  const L = new Float32Array(N * 3), mask = new Uint8Array(N);
  if (external && (external.width !== W || external.height !== H)) fail('Mask dimensions must match the sheet.');
  const src = external?.data ?? data, alpha = transparent(src);
  const rgb = i => data[i * 4] << 16 | data[i * 4 + 1] << 8 | data[i * 4 + 2];
  for (let i = 0; i < N; i++) {
    L.set(toOklab(rgb(i)), i * 3);
    mask[i] = alpha ? +(src[4 * i + 3] >= 128) : external ? +(src[i * 4] >= 128) : 1;
  }
  const cut = { W, H, L, mask };
  if (external || alpha) {
    cut.alpha=alpha;
    notes.push(external ? 'External mask used.' : 'Background from alpha only.');
    return cut;
  }

  const [r,g,b] = ground, [l,a,c] = toOklab(r << 16 | g << 8 | b);
  const distance = i => (L[3*i]-l)**2 + (L[3*i+1]-a)**2 + (L[3*i+2]-c)**2;
  const delta = (i,j) => Math.max(Math.abs(data[4*i]-data[4*j]), Math.abs(data[4*i+1]-data[4*j+1]), Math.abs(data[4*i+2]-data[4*j+2]));
  const queue = new Int32Array(N);
  let end = 0;
  function flood(visit) {
    for (let k = 0; k < end; k++) {
      const i = queue[k];
      if (i % W) visit(i-1,i);
      if (i % W < W-1) visit(i+1,i);
      if (i >= W) visit(i-W,i);
      if (i < N-W) visit(i+W,i);
    }
  }
  // 귀와 비슷한 가장자리에서 출발한다. 이웃 차가 작은 곳은 배경 그라데이션을 따라간다.
  const outside = (i,j) => {
    if (mask[i] && (distance(i) <= tolerance ** 2 || (j !== undefined && delta(i,j) <= 7))) {
      mask[i] = 0; queue[end++] = i;
    }
  };
  for (let x = 0; x < W; x++) { outside(x); outside(N-W+x); }
  for (let y = 0; y < H; y++) { outside(y*W); outside(y*W+W-1); }
  flood(outside);

  // 갇힌 배경과 바닥 그림자는 위치, 모양과 주변 접촉을 함께 본다.
  const seen = new Uint8Array(N), norm = r*r + g*g + b*b;
  for (let i = 0; i < N; i++) {
    if (!mask[i] || seen[i]) continue;
    const hole = distance(i) < 0.012 ** 2;
    const ratio = (data[4*i]*r + data[4*i+1]*g + data[4*i+2]*b) / norm;
    if (!hole && !(ratio > 0.35 && ratio < 0.94 && Math.max(Math.abs(data[4*i]-r*ratio), Math.abs(data[4*i+1]-g*ratio), Math.abs(data[4*i+2]-b*ratio)) < 14)) continue;
    let left = W, right = 0, top = H, bottom = 0;
    end = 0;
    const add = j => {
      if (!mask[j] || seen[j] || (hole ? distance(j) >= 0.012 ** 2 : delta(i,j) > 10)) return;
      seen[j] = 1; queue[end++] = j;
      const x = j % W, y = Math.floor(j / W);
      left = Math.min(left,x); right = Math.max(right,x); top = Math.min(top,y); bottom = Math.max(bottom,y);
    };
    add(i); flood(add);
    const w = right-left+1, h = bottom-top+1;
    let erase = false, label;
    if (hole) {
      // 같은 색의 옷과 구별하기 어려운 큰 면이나 작은 눈은 남긴다.
      if (end < 12 || Math.max(w,h) < 1.6*Math.min(w,h)) continue;
      erase = true; label = 'enclosed background';
    } else {
      if (w < Math.max(5, W/45) || w < 2*h || end < w*h*0.45) continue;
      let above = 0, below = 0;
      for (let x = left; x <= right; x++) {
        if (mask[(top-1)*W+x]) above++;
        if (mask[(bottom+1)*W+x]) below++;
      }
      if (below > w/4 || above === w) continue;
      erase = w >= 4*h && above > 0 && above < w*0.65 && !below;
      label = 'possible floor shadow';
    }
    if (erase) for (let k = 0; k < end; k++) mask[queue[k]] = 0;
    notes.push((erase ? 'Removed ' : 'Kept ambiguous ') + label + ' [' + [left,top,w,h] + ']. Override with --mask.');
  }
  if (notes.some(n => n.includes('Kept ambiguous')) && !notes.some(n => n.includes('extras'))) {
    notes.push('Ambiguous background: use an external --mask or see pxa extras list.');
  }
  return cut;
}
