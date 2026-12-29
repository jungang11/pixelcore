// The asset type "sprite": a figure drawn frame by frame, whole, as text (assets/<id>/frames/<animation>.txt), one letter = one
// px = one step of a ramp of the asset's own style. For characters whose body turns, bends and overlaps from frame to frame, which a
// rig with drawings on it (type "character") cannot show. Where the frames come from: `pxa trace` (a pose picture put on a true
// grid) and then hands; or hands alone. Same sheet, manifest and clips as a character, so a game uses it the same way.
import fs from 'node:fs';
import path from 'node:path';
import { loadSchema, validate, formatErrors } from './schema.mjs';
import { loadStyle } from './spec.mjs';
import { rampsOf } from './render.mjs';
import { lightness, toOklch } from './color.mjs';
import { textToFrames } from './trace.mjs';
import { PxaError, EXIT, isId, jsonHash, lf } from './util.mjs';

const readSpec = (wsDir, id) => { const t = fs.readFileSync(path.join(wsDir, 'assets', id, 'asset.json'), 'utf8'); return JSON.parse(t.charCodeAt(0) === 0xfeff ? t.slice(1) : t); };
/** true when assets/<id>/asset.json says type "sprite" */
export function isSpriteAsset(wsDir, id) { try { return readSpec(wsDir, id)?.type === 'sprite'; } catch { return false; } }

/**
 * A standing figure that breathes, from one drawing: chest, then head sink by one px and come up again, each a beat apart; nothing
 * is drawn anew. Four frames: rest, chest down, head follows, chest up. `waist` and `neck` = height over the feet as shares of the figure.
 */
export function breathing(f, { waist = 0.46, neck = 0.8 } = {}) {
  const r = f.rows, n = r.length, a = n - Math.round(n * neck), b = n - Math.round(n * waist), make = (rows) => ({ at: [...f.at], rows });
  if (a < 2 || b <= a + 2 || b >= n - 1) return [f];
  return [f, make([...r.slice(0, a), r[a], ...r.slice(a, b - 1), ...r.slice(b)]), make(['.', ...r.slice(0, b - 1), ...r.slice(b)]), make(['.', ...r.slice(0, a - 1), ...r.slice(a)])];
}

export function loadSprite(ws, id) {
  if (!isId(id)) throw new PxaError(`"${id}" is not a valid asset id`, EXIT.USAGE);
  const rel = `assets/${id}/asset.json`; let a;
  try { a = readSpec(ws.dir, id); } catch (e) { throw new PxaError(`${rel}: ${e.code === 'ENOENT' ? 'not found' : `invalid JSON (${e.message})`}`, EXIT.USAGE); }
  const bad = validate(loadSchema('sprite'), a);
  if (bad.length) throw new PxaError(`${rel}: ${bad.length} schema error(s)`, EXIT.USAGE, { details: formatErrors(rel, bad) });
  const errs = [], E = (p, m) => errs.push(`${rel}: ${p}: ${m}`), style = loadStyle(ws, a.style ?? ws.defaults.style), steps = (r) => r.colors?.length ?? r.steps ?? 6, files = {};
  if (a.id !== id) E('id', `"${a.id}" must equal the folder name "${id}"`);
  for (const [ch, v] of Object.entries(a.keys)) {
    const m = /^([a-z0-9_]+):(\d+)$/.exec(v);
    if ([...ch].length !== 1 || ch === '.' || ch === '#' || ch === '@') E(`keys.${ch}`, 'a key is one character other than "." "#" "@"');
    else if (!m || !style.ramps[m[1]] || +m[2] >= steps(style.ramps[m[1]])) E(`keys.${ch}`, `"${v}": expected "<ramp>:<step>" of style ${style.id}`);
  }
  const names = new Set(), [w, h] = a.cell, [px, py] = a.pivot;
  const anims = a.animations.map((an, ai) => {
    const at = `animations[${ai}]`, file = an.file ?? `frames/${an.name}.txt`;
    const view = an.view ?? 'side', full = `${an.name}/${view}`;
    if (names.has(full)) E(`${at}.name`, `"${an.name}" (${view}) is used twice`); names.add(full);
    if (/(^|[\\/])\.\.([\\/]|$)|^[\\/]|:/.test(file)) { E(`${at}.file`, 'a file inside the asset folder'); return null; }
    if (!(file in files)) {
      try { files[file] = lf(fs.readFileSync(path.join(ws.dir, 'assets', id, file), 'utf8')); } catch { E(`${at}.file`, `${file} not found`); return null; }
    }
    let drawn; try { drawn = textToFrames(files[file], `assets/${id}/${file}`); } catch (e) { errs.push(e.message); return null; }
    if (an.breathe && drawn.length) { const i = an.order?.[0] ?? 0; if (drawn[i]) drawn = breathing(drawn[i], an.breathe === true ? {} : an.breathe); an = { ...an, order: undefined, durs: an.durs?.length === drawn.length ? an.durs : [11, 4, 12, 4].slice(0, drawn.length) }; }
    const order = an.order ?? drawn.map((_, i) => i), durs = an.durs ?? order.map(() => 1);
    if (!order.length) E(`${at}`, `${file} has no frame`);
    for (const i of order) if (i >= drawn.length) E(`${at}.order`, `frame ${i}: ${file} has ${drawn.length}`);
    if (durs.length !== order.length) E(`${at}.durs`, `has ${durs.length} value(s) for ${order.length} frame(s)`);
    drawn.forEach((f, fi) => f.rows.forEach((r, ri) => { for (const ch of r) if (ch !== '.' && ch !== '#' && !a.keys[ch]) { errs.push(`assets/${id}/${file}: frame ${fi}, row ${ri + 1}: "${ch}" is not in keys`); break; } }));
    return { name: an.name, view, fps: an.fps, loop: an.loop ?? false, kind: 'sprite', motion: {}, frames: order.length, life: order.length, durs, drawn: order.map((i) => drawn[i]).filter(Boolean), seed: 0 };
  });
  if (errs.length) throw new PxaError(`${rel}: ${errs.length} error(s)`, EXIT.USAGE, { details: errs.slice(0, 40) });
  const plain = (v) => (Array.isArray(v) ? v.map(plain) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== 'notes').map(([k, x]) => [k, plain(x)])) : v);
  const model = {
    id, type: 'sprite', rel, spec: a, style, cell: [w, h], pivot: [px, py], padding: a.padding ?? ws.defaults.padding, ppu: a.ppu ?? style.ppu ?? ws.defaults.ppu, seed: 1, maxTextureSize: ws.defaults.maxTextureSize,
    views: [...new Set(anims.filter(Boolean).map((x) => x.view))], viewsDeclared: true, facing: { draw: 'right', flip: 'runtime' }, body: { plan: 'sprite', options: {}, ramps: {} }, anims, warnings: [],
    sourceHash: jsonHash({ asset: plain(a), style: plain({ ...style, rel: undefined }), files, defaults: { padding: ws.defaults.padding, ppu: ws.defaults.ppu } }),
  };
  model.rows = anims.map((x) => ({ anim: x, view: x.view, facing: 'r', turn: 1, clip: `${x.name}__${x.view}`, prefix: `${id}__${x.name}__${x.view}` }));
  return model;
}

/** rows as renderRows (render.mjs) gives them */
export function renderSprite(E, model, order) {
  const RA = rampsOf(E, model.style), [W, H] = model.cell, [px, py] = model.pivot, out = new Array(model.rows.length), line = parseInt(model.style.outline.slice(1), 16);
  const lut = Object.fromEntries(Object.entries(model.spec.keys).map(([c, s]) => { const [r, k] = s.split(':'); return [c, RA[r][+k] & 0xffffff]; }));
  const one = (f) => {
    const data = new Uint8Array(W * H * 4); let opaque = 0, border = 0, lowest = -1, overflow = 0;
    f.rows.forEach((r, j) => { for (let i = 0; i < r.length; i++) {
      const ch = r[i]; if (ch === '.') continue;
      const x = px + f.at[0] + i, y = py + f.at[1] + j;
      if (x < 0 || y < 0 || x >= W || y >= H) { overflow++; continue; }
      const c = ch === '#' ? line : lut[ch]; data.set([c >> 16, (c >> 8) & 255, c & 255, 255], (y * W + x) * 4);
      opaque++; lowest = Math.max(lowest, y); if (x === 0 || y === 0 || x === W - 1 || y === H - 1) border++;
    } });
    return { data, opaque, overflow, border, alphaOdd: 0, lowest };
  };
  for (const ri of order ?? model.rows.map((_, i) => i)) { const a = model.rows[ri].anim; out[ri] = { frames: a.drawn.map(one), seam: a.loop ? one(a.drawn[0]) : null, dropped: 0 }; }
  return out;
}

/** 색과 실루엣의 약점을 찾는 참고값. 출력 게이트에는 영향을 주지 않는다. */
export function spriteQuality(model, rows, colours) {
  const [w, h] = model.cell, cache = new Map(), q = { S1: { value: colours, want: '<= 32 colours', ok: colours <= 32 } };
  const round = (n) => +n.toFixed(2);
  const tones = new Map();
  let lone = 0, pixels = 0, tested = 0, found = 0, firstMissed;
  rows.forEach(({ frames }, ri) => {
    const { anim, view } = model.rows[ri];
    const moving = ['idle', 'walk', 'run'].includes(anim.name);
    let previous, first;
    frames.forEach(({ data }, fi) => {
      const frame = `${anim.name}.${view}.${fi}`;
      const rgb = new Int32Array(w * h).fill(-1), values = [];
      const at = (x, y) => x < 0 || x >= w || y < 0 || y >= h ? -1 : rgb[y * w + x];
      let top = h, bottom = -1, left = w, right = -1;
      for (let i = 0; i < rgb.length; i++) {
        const j = i * 4;
        if (!data[j + 3]) continue;
        const c = rgb[i] = data[j] << 16 | data[j + 1] << 8 | data[j + 2];
        if (!cache.has(c)) {
          cache.set(c, lightness(c));
          const [L, C, hue] = toOklch(c);
          tones.set(c, {
            red: (hue < 30 || hue >= 350) && C >= 0.1,
            brown: hue >= 8 && hue <= 75 && C >= 0.035 && C < 0.1 && L < 0.69,
            skin: L >= 0.68 && C >= 0.05 && hue > 25 && hue < 85,
            ink: L < 0.34,
          });
        }
        values.push(cache.get(c));
        const x = i % w, y = Math.floor(i / w);
        top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x);
      }
      if (!values.length) return;
      const center = [Math.floor((left + right) / 2), Math.floor((top + bottom) / 2)];
      const worst = (key, value, limit, label, point = center, min = false) => {
        if (q[key] && (min ? value >= q[key].value : value <= q[key].value)) return;
        q[key] = { value, want: (min ? '>= ' : '<= ') + limit + ' ' + label, ok: min ? value >= limit : value <= limit, frame, at: point };
      };
      let isolated = 0, tips = 0, rim = 0, lit = 0, shade = 0, dark = 0, bright = 0;
      let dot, tip, dim, pale, edge, highlight;
      const band = Math.ceil((bottom - top + 1) / 5);
      // 어깨나 망토가 들어와도 중심이 밀리지 않게 꼭대기 세 줄에서 기준점을 잡는다.
      let sumX = 0, count = 0;
      if (moving || view === 'front') for (let y = top; y < top + 3; y++) for (let x = left; x <= right; x++) {
        if (at(x, y) >= 0) { sumX += x; count++; }
      }
      const cx = count ? Math.round(sumX / count) : center[0], head = [];
      const tone = (x, y) => tones.get(at(x, y)), eyes = [];
      let turned;
      let bleed = 0, stain;
      for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) {
        const c = at(x, y); if (c < 0) continue;
        if (moving && y < top + band && Math.abs(x - cx) <= band) head.push([x, y - top, c]);
        const sides = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)];
        // 머리카락이나 턱과 이어진 검은 선은 눈만 남은 경우보다 3×3 안에서 더 많은 칸을 차지한다.
        const upper = y <= top + (bottom - top) * 0.4;
        if (view !== 'back' && (upper || view === 'side') && tones.get(c).ink && tones.get(sides[0])?.skin) {
          let width = 1;
          while (width < 3 && tone(x + width, y)?.ink) width++;
          const mid = x + Math.floor(width / 2);
          if (tone(x + width, y)?.skin) for (const dy of upper ? [1] : [1, -1]) {
            const cheek = at(mid, y + dy);
            if (!tones.get(cheek)?.skin) continue;
            let size = width;
            for (let j = 1; j <= 2; j++) {
              let row = 0;
              for (let i = mid - 1; i <= mid + 1; i++) if (tone(i, y - j * dy)?.ink) row++;
              if (!row) break;
              size += row;
            }
            // 손가락, 신발 장식과 구분할 때는 볼과 같은 색의 넓이와 이마 쪽의 불투명한 면을 본다.
            let face = 0, same = 0, brow = 0;
            for (let v = -4; v <= 4; v++) for (let u = mid - 4; u <= mid + 4; u++) {
              const colour = at(u, y + v * dy), t = tones.get(colour);
              if (t?.skin) { face++; if (colour === cheek) same++; }
              else if (v < 0 && t && !t.ink) brow++;
            }
            const eye = { x: mid, y, size, same };
            if (upper) eyes.push(eye);
            else if (face >= 12 && brow >= 5 && (!turned || same > turned.same)) turned = eye;
          }
        }
        if (!sides.includes(c) && ![at(x - 1, y - 1), at(x + 1, y - 1), at(x - 1, y + 1), at(x + 1, y + 1)].includes(c)) {
          isolated++; dot ??= [x, y];
        }
        if (!sides.includes(-1)) continue;
        rim++;
        // 넓은 붉은 옷은 제외하고 갈색 면에 붙은 가느다란 진홍 테두리만 센다.
        if (tones.get(c).red) {
          let red = 0, brown = 0;
          for (let j = y - 2; j <= y + 2; j++) for (let i = x - 2; i <= x + 2; i++) {
            const t = tone(i, j);
            if (t?.red) red++;
            if (t?.brown) brown++;
          }
          if (brown >= 4 && red <= 5 && brown > red) { bleed++; stain ??= [x, y]; }
        }
        if (sides.filter((v) => v >= 0).length <= 1) { tips++; tip ??= [x, y]; }
        const L = cache.get(c);
        if (Math.abs(L - 15) >= 15) dark++; else dim ??= [x, y];
        if (Math.abs(L - 70) >= 15) bright++; else pale ??= [x, y];
        const inner = sides[sides.indexOf(-1) ^ 1];
        if (inner < 0) continue;
        const delta = L - cache.get(inner);
        if (delta >= 5) { lit++; highlight ??= [x, y]; }
        if (delta <= -5) { shade++; edge ??= [x, y]; }
      }
      pixels += values.length; lone += isolated;
      worst('S2', 100 * isolated / values.length, 1.5, '% lone px', dot);
      worst('S3', 100 * tips / rim, 6, '% rim tips', tip);
      values.sort((a, b) => a - b);
      worst('S4', values[Math.floor(values.length * 0.9)] - values[Math.floor(values.length * 0.1)], 25, 'L* P90-P10', center, true);
      worst('S5', 100 * Math.min(dark, bright) / rim, 30, '% background contrast', dark <= bright ? dim : pale, true);
      worst('S6', 100 * lit / rim, 5, '% lit edges', edge, true);
      worst('S7', 100 * shade / rim, 15, '% shaded edges', highlight, true);
      worst('S10', bleed, 0, 'px red on brown rim', stain);
      if (view !== 'back') {
        tested++;
        // 오른쪽을 보는 옆모습에서는 앞쪽 눈을 고른다. 회전 후보는 상단에 얼굴이 없거나 근거가 약할 때만 쓴다.
        const line = eyes.filter((e) => e.y <= eyes[0].y + 1);
        line.sort(view === 'front' ? (a, b) => Math.abs(a.x - cx) - Math.abs(b.x - cx) : (a, b) => b.x - a.x);
        // 대기·걷기·달리기는 상단에 눈이 있으면 몸 앞을 지나는 맨팔을 얼굴로 바꾸지 않는다.
        if (turned && (!line.length || (!moving && line[0].same < 12 && turned.same >= 12 && turned.same > line[0].same + 4))) line.unshift(turned);
        if (line.length) found++;
        else firstMissed ??= frame;
        for (const e of line.slice(0, view === 'front' ? 2 : 1)) worst('S11', e.size, 2, 'px ink around eye', [e.x, e.y]);
      }
      if (moving && head.length) {
        const current = { at, top, cx, band, area: values.length, count: head.length };
        first ??= current;
        const compare = (other) => {
          worst('S8', 100 * Math.abs(current.area - other.area) / other.area, 20, '% area change');
          // 바운스와 좌우 이동을 빼고 상단 1/5의 색과 모양을 비교한다.
          let best = 0;
          for (let dx = -3; dx <= 3; dx++) {
            let same = 0;
            for (const [x, y, c] of head) if (y < other.band && Math.abs(x - cx + dx) <= other.band && c === other.at(x - cx + other.cx + dx, y + other.top)) same++;
            best = Math.max(best, same);
          }
          worst('S9', 100 * (1 - 2 * best / (head.length + other.count)), 35, '% head change', [cx, top + Math.floor(band / 2)]);
        };
        if (previous) compare(previous);
        if (anim.loop && fi === frames.length - 1 && previous) compare(first);
        previous = current;
      }
    });
  });
  for (const metric of Object.values(q)) metric.value = round(metric.value);
  if (q.S11) Object.assign(q.S11, { found, tested, firstMissed });
  if (q.S2) {
    q.S2.peak = q.S2.value;
    q.S2.value = round(100 * lone / pixels);
    q.S2.ok = lone / pixels <= 0.015;
  }
  return { tier: 'sprite', proportion: 'drawn', q, masks: {} };
}
