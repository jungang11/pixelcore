# Scenes and props (GPU path)

Normative contract: `Docs/Project/05_DATA_CONTRACTS.md` §13 (scenes), §14 (props). Schemas:
`skills/pxa/schema/scene.schema.json`, `prop.schema.json`. Both render in headless Chrome with the pinned engine
(`pxa doctor` must pass; on Windows set `CHROME` and `PX_GPU=vulkan`, see `troubleshooting.md`). Templates to copy:
`examples/scenes/assets/` (`harbour` living scene, `workshop` interior, `backdrop` static scrolling background, props
`barrel` `crate` `bollard` in the harbour's light, `lamp` `sign` `plant` standalone).

## Scene `assets/<id>/asset.json` (`"type": "scene"`)

| Field | Meaning |
|---|---|
| `size` `[w, h]` | the view in px (16..2048) |
| `module` | the page script next to `asset.json` (default `main.js`); it renders with the engine's `createApp` into `canvas#view` and leaves out the items named in the URL parameter `hide=<id,…>` |
| `loop` `{ seconds, fps }` | loop length; seconds × fps must be whole. **Omit for a static background** (1 frame, no movers / fx, no clip in Unity) |
| `movers[]` `{ id, steps?, parallax?, influence? }` | moving items (a Batch item or a drawn layer of the page). `steps` = held drawings per loop (must divide the frames); `influence: { min }` = a `<id>_light` sheet of the light / shadow it casts on static layers, `false` = none |
| `fx[]` `{ id, z?, mode, follows? }` | light shafts, haze, glints: `over` (default, exact in Linear projects) or `add`. `follows: "<light id>"` (needs `lights`): the fx belongs to that light (haze, sparks round a lamp) and moves with the light's band; mode defaults to `add-linear` (see below) |
| `scroll` `{ x, layers? }` | the camera may pan x px in all (x/2 each side); the page must take its width from the URL parameter `width` (see `backdrop/main.js`). `layers`: `"reach"` (default) keeps of each static layer only the columns the camera can reach (smallest textures; far layers end short of the scene in the editor); `"full"` keeps every layer as wide as the bake, so the sky and far layers span the whole scene in the editor and in a wider view (gate `page-cover`). Use `"full"` for maps a level designer works on in the scene view |
| `scale` `{ figure }` | px height of a 1.75 m figure on the play plane; props built in this scene's light check their `height` against it |
| `lights` `true` or `{ halo, glow, reach }` | opt-in scene lights for Unity (see *Scene lights* below). Off = the manifest has no `lights` / `glow`, byte for byte as before |
| `gates` `{ maxRecomposeError: 2, maxMemoryMB: 64 }` | limits of the `recompose` and `memory` gates |
| `layout` `{ editable?, groups?, notes? }` | for the Unity scene layout editor (D-32): plan ids it may move (default: the ids the page reads from `plan.json`) and ids that move together. Not an input: adding it rebuilds nothing (see `unity.md` *Scene layout editor*) |
| `ppu`, `padding`, `notes` | as for sheets (`notes` is not an input) |

Every file in the scene folder is an input (hashed; `.js` files are checked for `Math.random`, `Date`,
`performance.now`, `crypto` randomness). Time-driven light must follow the loop clock (periods that divide the loop).

Output: `<id>__<element>.png` per element + `<id>.pxa.json` (`format: "pxa-scene"`). Elements: static layers (engine
layer names; a layer a mover passes through is split into `_back` / `_front`), movers, `<mover>_light`, fx. Unity
builds a prefab with a loop clip and an Animator from it (`unity.md`). `build/<id>.recompose.png` shows engine |
recomposed | difference × 8 for frame 0; a scrolling scene also writes `build/<id>.scroll.png`.

### 움직이는 부분만 분리하기

정지층은 물체가 지나간 뒤 드러날 자리까지 채운다.
[선반 예제](../../../examples/relief/README.md)를 복사한 작업 폴더 `$work`에서
`assets/shelf/asset.json`의 `"size"` 줄 바로 앞에 두 줄을 넣는다.

```text
"loop": { "seconds": 1, "fps": 8 },
"movers": [{ "id": "bead" }],
```

같은 폴더의 `main.js`에서 import 목록에 `makeStyle`을 더하고 `const app` 앞에 아래를 넣는다.

```js
const hidden = (new URLSearchParams(location.search).get('hide') || '').split(',');
const bead = makeStyle({ z: 0.25, occ: 0, outline: null });
let x = 0;
```

마지막의 `update() {}`부터 `boxes: () => [],`까지 다음으로 바꾼다.
`hide=bead`일 때 사각형만 빼야 배경과 움직이는 그림이 따로 나온다.

```js
update() {},
time(t) { x = 56 + Math.round(24 * Math.sin(2 * Math.PI * t)); },
render(r) {
  if (hidden.includes('bead')) return;
  r.batch.style(bead);
  r.batch.rect(x, 4, 6, 6, wood[8]);
},
inspect: () => ({ loop: 1 }), boxes: () => [],
```

```powershell
node skills/pxa/scripts/pxa.mjs build shelf -C $work
node skills/pxa/scripts/pxa.mjs preview shelf --no-gif -C $work
```

`build/out/shelf/shelf__bead.png`와 `build/shelf.preview.png`를 본다. 잔상이 있으면 정지층과 `hide` 조건을 확인한다.
`seam`은 한 주기 뒤와 시작이 같은지 검사한다. 그림의 중심을 맞춘 뒤 테두리만 변하면 경고만 한다.
상하좌우가 모두 채워진 안쪽 픽셀이 16개 미만이면 건너뛴다. 반짝임을 의도했다면 해당 항목에만
`{"id":"bead","warnEdgeOnly":false}`처럼 설정한다.

### Scene lights (`lights`, opt-in)

`"lights": true` (or `{ "halo": "baked" | "runtime", "glow": true, "reach": 16 }`) adds two manifest sections; the
layers and their PNGs stay byte for byte the same:

- `lights[]`: every light the page passes to `renderer.addLight` on any frame of the loop (not only `PXH.lights`):
  `id` = the light's `name` (give every light a stable lower-case name: `lamp`, `door`; unnamed lights get
  `light<k>` with a warning and their id changes when the order changes), `at` [x, y] scene px, `layer` (the static
  element = parallax band whose emitters are nearest, or the element under it; null = play plane) and `parallax`,
  `color` {space "linear", linear [r,g,b], srgb "#rrggbb"}, `intensity`, `radius` (px), `kind` plain|point|spark|glow,
  `soft` / `important` / `aspect` / `gi` when set, `glow` [glow ids], and `frames` [{dur, on, intensity, at}] only when
  the light changes over the loop (flicker, breath, on / off).
- `glow[]` + one PNG each: the px the engine's `emissive` view marks (lamp glass, lit windows, a backlit dial), per
  static element, in their final colours: `<element>__glow__<light>` for emitters within `reach` px of a light of the
  same band, `<element>__glow` for the rest. The sky and unlit surfaces never glow.

`halo`: `baked` (default) keeps the engine's bloom / halos in the layers (Unity with the glow off = exactly the baked
look). `runtime` bakes with the engine bloom and light breath off and passes `halo=runtime` to the page (a page may
then leave out its painted halos), so that Unity's Bloom draws the halos instead. `build/<id>.lights.png` shows
frame 0 dimmed, the glow px at full colour and a cross + dotted ring per light.

**fx that follow a light (`follows`, D-30).** By default an fx takes the parallax of the static element right behind
its px (E-66) and `over` bakes its final colours, background included, so it must move with that background. An fx
that belongs to a light (the lamp's haze and sparks, a door's spill) would then drift off the light when a camera moves
in Unity. `"follows": "lamp"` gives the fx the light's `parallax` (manifest `light: "lamp"`) and stores the light
it adds instead of final colours: blend `add-linear`, each channel `srgb8(linear(final) − linear(behind))`, drawn in
Unity by an additive material that is exact in a Linear project and right over any background. With a camera that
moves, use `halo: "runtime"` too (a baked halo stays on the far bands). An `over` fx with `follows` is allowed
but warned (its baked background moves with the light). Scenes without `follows` build byte for byte as before.

### 장면의 노멀 맵 선택

[벽돌과 유리병 예제](../../../examples/relief/README.md)에서 두 층의 기본 색과 좌우 조명을 비교할 수 있다.
장면(`scene`)은 비어 있지 않은 층 이름 배열을 쓴다. 단일 물건(`object`)은 `"normal": true`로
`<id>__normal.png`를 추가한다. 둘 다 생략하면 꺼진다. 소품(`prop`)은 이 옵션을 지원하지 않는다.

예를 들어 `backdrop`의 `asset.json`에 `"normal": ["range", "hills"]`를 넣으면 두 층에만 노멀 맵이 생긴다.
정적 층과 이동 요소의 최종 `layers[].id`를 중복 없이 적는다. 분할된 층은 `surface_front`처럼 분할 후 이름을 쓴다.
효과, 그림자·조명 변화, 발광 전용 층은 선택할 수 없다. 출력을 끄려면 키를 생략한다.

PXA 패치가 적용된 0.4와 0.3의 `normal` 뷰를 사용한다. 색과 같은 위치에서 표면 방향을 읽고 화면 아래쪽이 양수인 Y를 뒤집는다.
평면은 RGB (128, 128, 255)다. 그림에 표면 방향이 없으면 평면으로 나오므로 그릴 때 `formRelief` 등으로 방향을 지정한다.
색 PNG와 같은 배치의 `<scene>__<element>__normal.png`와 그 SHA-256을 색 텍스처 항목의 `normal`에 기록한다.
Unity 장면 임포터는 이를 Sprite의 `_NormalMap`으로 연결한다. 키를 빼고 빌드하면 기존 PNG는 남고 연결만 해제된다.
다시 켤 때 기존 파일과 충돌하면 내용을 확인한 뒤 보존할 파일을 따로 옮긴다.

기본 프리팹은 베이크된 색을 유지한다. 실시간 조명은 URP 2D에서 선택한 SpriteRenderer에
`Sprite-Lit-Default`를 지정하고 Light2D의 Normal Map Quality를 Accurate로 설정해 확인한다.

## Prop `assets/<id>/asset.json` (`"type": "prop"`)

| Field | Default | Meaning |
|---|---|---|
| `size` `[w, h]` | required | the cell (8..512 px) |
| `module` | `prop.js` | the drawing module next to `asset.json` |
| `style` | project default | its `light` direction is the key light; default ppu; outline colour |
| `pivot` | `[floor(w/2), h − 2]` | edge pivot, as for characters (raised to fit a shadow) |
| `animations[]` | one still `idle` | `{ name, frames: 1, fps: 8, loop: true }` |
| `light` | `{ intensity 0.75, ambient 0.34, warm 0.3 }` | standalone key light, or `{ from: "<scene>", at: [x, y], palette: "scene" \| "both" }`: render in that scene's light, its lamps placed where `at` (the pivot's place in the scene view) puts the prop |
| `outline` | `style` (standalone), `none` (in a scene's light) | the module's `api.outline` |
| `height` | — | metres, with `light.from` and the scene's `scale.figure`: gate `scale` (±12 %) |
| `shadow` | — | `{ mode: "sprite" \| "baked", alpha 0.6, spread 1.15, offset [0, 0] }`: a contact shadow ellipse; `sprite` adds `<id>__shadow` (same cell and pivot, no clip, `texture.alpha: "soft"`) |

Module (`prop.js`): `export const ramps` (palette ramps), `export function paint(L, api)` (the baked art: surfaces with
`z`, `occ`, `emis`), optional `export function frame(r, t, api)` (per frame: `r.batch`, `r.fx`, `r.addLight`), optional
`export const env` (LightEnv patch, standalone only). `api` = `{ PX, W, H, anim, frames, T, key, z, cycle(t, n, ph),
step(t), outline(L, color?), scene, occ }`. In a scene's light pass `occ: api.occ` to solid surfaces (otherwise they
come out about 1.7 × too bright). The alpha is keyed on the depth view (sky = transparent).

Output: a sprite sheet like a character's (`format: "pxa-sheet"`, `generator.renderer: "gpu"`), sprites
`<id>__<anim>__<k>`, one clip per animation; with `light.from` also `light`, with a shadow `shadow` in the manifest.
A prop in a scene's light depends on that scene: editing the scene's spec or page rebuilds the prop on the next
`pxa build` (incremental key, `spec.md`).
A scene with `lights.halo: "runtime"` lights its props the same way: the scene page is read with `halo=runtime` and
the prop is baked with `bloom.enabled` false (as the scene's layers; the halo comes from Unity's Bloom), and a change
of `halo` rebuilds them. Other light settings (`glow`, `reach`) do not rebuild props.

## Iterating on a scene or prop

1. `pxa build <id>`: read the first failing gate and its `fix`; `build/<id>.recompose.png` for a scene.
2. `pxa preview <id>`: scene → `build/<id>.preview.png` (8 recomposed frames + element strip) and a loop GIF (needs
   ffmpeg); prop → sheet at 1× and 4× + GIF. A still scene has no GIF.
3. Change the page / module / spec and build again; unchanged assets report `up to date` and cost nothing.
   A scene build is the slow step (harbour, 19 elements: about 140 s; the static backdrop: a few seconds).
4. Look at the preview once; a person signs it off.

## 물건이 배경에 붙인 것처럼 보일 때

- 물건과 맞닿은 틈이나 테가 바탕의 곡면을 따르는가?
- 물건의 뿌리가 틈 안쪽이나 가장자리에 일부 가려지는가?
- 빛의 방향과 그늘 색이 주변과 같고, 그림자는 받는 면 안에 떨어지는가?
- 채도와 외곽선의 굵기·명도가 건물과 어울리는가?
- 흑백과 실제 표시 크기에서도 물건이 어디에 연결되는지 보이는가?

![관측소 망원경 수정 전과 후. 아래는 흑백 비교](../../../examples/solstice/telescope.png)
