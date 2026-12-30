# Effects (`"type": "vfx"`)

[0.4.0 선택 기능으로 불·연기 시트 만들기](pixelcore-04.md)

Slashes, hits, dust, fire, magic, debris as sprite sheets, drawn on the CPU in milliseconds. You describe shapes and how
they change; no frame is painted. Examples to copy: `examples/vfx/assets/` (`fx_slash` `fx_hit` `fx_dust` `fx_fire`
`fx_magic` `fx_fade` `fx_ground` `fx_pickup` `fx_tell`), style `examples/vfx/styles/effects.json`. Schema:
`skills/pxa/schema/vfx.schema.json`.

```json
{ "schema": 1, "id": "fx_hit", "type": "vfx", "style": "effects", "cell": [104, 104], "pivot": [52, 52],
  "animations": [ { "name": "light", "fps": 30, "frames": 7, "durs": [1, 2, 1, 1, 1, 1, 1],
    "light": { "color": "#ffcf80", "radius": 60, "intensity": 1.1 },
    "layers": [
      { "kind": "ring", "ramp": "impact", "r": [6, 19], "w": [6, 1], "erode": [0, 0.6], "from": 0.1, "to": 0.75 },
      { "kind": "star", "ramp": "impact", "n": 6, "r": [[0, 14], [0.2, 25], [1, 27]], "r0": [[0, 0], [0.25, 3], [1, 24]], "w": [9, 2], "hot": 0.15 } ] } ] }
```

- Layers are drawn back to front. Px count from the pivot: x ahead (right), **y up**. Angles in degrees: 0 ahead, 90 up.
- **Pivot:** where the game puts it. A sword arc: the feet, as the character's sheet, so it is played at the character's place.
  A hit: the point of the blow. Fire: its base.
- **A value that changes:** `7`, `[start, end]` over the layer's life (`ease`: out, in, inout, linear), or points
  `[[0, 14], [0.2, 25], [1, 27]]`. `from` / `to` say which part of the animation the layer lives in.
- **Colour:** `ramp` of the style, `tones` `[lowest, highest]` step, `heat` (1 as is, below 1 cooler), `hot` (this share of
  the life all in the lightest step: the flash).
- **Going away:** `erode` 0 → 0.8 eats it with holes of `grain` px. Nothing fades with alpha.
- `loop: true`: every kind closes its loop by itself. `seed` (animation or layer) for another throw of the dice.
- `light` (colour, radius px, intensity, `at`) = the light it throws in Unity. `lit: true` = the place's light falls on it
  (dust, stone, wood); without it, it shines by itself (fire, magic, sparks).

| kind | fields | for |
|---|---|---|
| `arc` | `r` `thick` `a0` → `a1`, `head` / `tail` (how far the two ends have come, 0..1), `squash`, `tilt` | a blade's sweep |
| `star` | `n` spikes, `r`, `r0` (hollow from inside), `w`, `turn`, `long` (length of every second spike), `wild`, `floor` | impact, glint, a lunge (`n: 1`) |
| `ring` | `r`, `w`, `squash` (0.34 = lying on the ground), `gaps` | shock wave |
| `puff` | `n` balls, `spread` [a, b], `dist`, `size`, `rise`, `stagger`, `squash`, `floor` | dust, smoke |
| `sparks` | `n`, `spread`, `start`, `speed`, `gravity`, `drag`, `len`, `w` | hot streaks |
| `shards` | `n`, `spread`, `speed`, `gravity`, `size`, `spin`, `floor` | stone, wood, bone |
| `flame` | `w`, `h`, `lick`, `lean` | fire (two or three over each other) |
| `orb` | `r`, `tail`, `wob` | a projectile |
| `bolt` | `to` [x, y], `w`, `jag`, `branches`, `hold` | lightning |
| `rune` | `r`, `squash`, `sides`, `skip`, `ticks`, `draw` (0..1 drawn on), `turn` | a magic circle |
| `motes` | `n`, `w`, `h`, `size`, `sway`, `stagger` | light rising |
| `beam` | `w`, `h`, `soft` | a pillar of light |
| `draw` | `frames` (lists of rows), `keys` | a shape placed by hand |

## 글자로 물건 만들기

| 무엇을 만들까 | 선택과 좌표 |
|---|---|
| 인물이나 긴 동작을 글자 파일로 편집 | `sprite`의 `@ 0 at -4 -9`는 피벗에서 왼쪽 4칸, 위 9칸이다. 아래가 +Y다. |
| 작은 물건을 JSON에 직접 그리기 | `object`의 `draw.at: [-4, 9]`도 같은 자리다. 위가 +Y다. 두 형식 모두 첫 줄부터 아래로 쓴다. |
| 장면 조명과 그림자를 미리 구운 소품 | [prop](scenes-props.md)은 Chrome에서 그린다. 노멀이 필요하면 아래처럼 새 `object`에 소품을 글자로 다시 그리고 `"normal": true`를 켠다. `prop.js`는 자동 변환되지 않는다. |

저장소 루트에서 시작한다. 이미 `work`가 있으면 초기화를 건너뛴다.

```sh
node skills/pxa/scripts/pxa.mjs init work
```

`work/assets/locket/asset.json`을 만들고 아래를 저장한다. 기본 `starter`의 쇠와 옷 색을 쓴다.

```json
{ "schema": 1, "id": "locket", "type": "object", "style": "starter",
  "cell": [12, 12], "pivot": [6, 10], "normal": true, "tidy": false,
  "animations": [{ "name": "idle", "fps": 1, "frames": 1, "layers": [{
    "kind": "draw", "at": [-4, 9],
    "keys": { "a": "steel:2", "b": "steel:4", "c": "top:3", "d": "top:1" },
    "frames": [[
      "...aa...",
      "..abba..",
      "...aa...",
      ".aaaaaa.",
      "abbbbbaa",
      "abccccaa",
      "abccddaa",
      ".aaddaa.",
      "..aaaa.."
    ]]
  }] }] }
```

```sh
node skills/pxa/scripts/pxa.mjs build locket -C work
```

`work/build/out/locket/`에 `locket.png`와 `locket__normal.png`가 생긴다.
기본 정리(`tidy`)는 8방향에 같은 색이 없는 1px을 주변 다수 색으로 바꾸거나 공중이면 지운다.
눈이나 씨앗 한 칸을 살리려면 `asset.json` 최상위에 `"tidy": false`를 둔다. 모든 레이어에 적용된다.

## What makes an effect feel right

1. **Loud at once, gone slowly.** The biggest frame is the first or the second, held (`durs` 2); then it is eaten up. (V1, V2)
2. **One idea per effect,** plus one small companion (star + sparks). Three equal layers are mud.
3. **Colour says what it is** before shape does: white-blue the hero's blade, warm a foe's, violet magic, teal souls and
   healing, red "get away". Keep it through the game.
4. 5 to 10 frames at 24 to 30 fps. Longer only for magic and fire.
5. The game does half of it: hit stop, shake, light, sound. See `unity.md` (`PxaVfx.Play`).

`pxa build` reports V1–V4 (biggest frame early, no pop at the end, at most 24 colours, frames up to 1/8 s) as warnings;
`pxa look <id>` shows the frames. Empty frames at the end are dropped.
