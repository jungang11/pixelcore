# Spec reference (v1, schema 1)

Normative contract: `Docs/Project/05_DATA_CONTRACTS.md`. JSON Schemas: `skills/pxa/schema/`. Every ID is
`^[a-z][a-z0-9]*(_[a-z0-9]+)*$`, at most 48 characters; `__` is reserved as the sprite-name separator.

## Sprite

`assets/<id>/asset.json`의 `type: "sprite"`는 리그 대신 글자 프레임을 쓴다. [그림에서 시작하기](drawing.md#from-a-picture)와 [스키마](../schema/sprite.schema.json)를 함께 본다.

- `keys`는 문자 하나를 `재질:단계`에 대응시킨다. 단계는 0부터 센다. 점은 투명, `#`은 스타일의 외곽선이다. `frames/<name>.txt`는 `@ 0 at -8 -24`처럼 번호와 좌측 상단 위치를 적고 다음 줄부터 한 줄씩 그린다. 기준점에서 오른쪽과 아래가 양수다. 번호는 0부터 연속이다.
- `animations[]`에는 `name`, `fps`, 선택적으로 `view`(기본 side), `loop`, `file`, `order`(0부터 시작하는 원본 번호), `durs`(재생 순서에 대응하는 양의 틱 수)를 둔다. 시간은 각 값 ÷ fps초다. 같은 파일을 여러 클립이 참조할 수 있다. `breathe: true`는 첫 선택 장에서 네 장을 만들며 기본 길이는 [11,4,12,4]다. 허리와 목을 조절하려면 `{"waist":0.46,"neck":0.8}`처럼 발에서 잰 키의 비율을 쓴다.
- 출력 이름은 `<id>__<name>__<view>__<번호>`다. `normal`은 기본 true이며 별도 `<id>__normal.png`와 manifest의 `normal`을 만든다. 끄면 이전 파일은 남는다. 법선은 완성된 셀 안에서 실루엣과 색 영역의 거리, 밝기로 계산한다. 원화의 입체 정보를 복원하는 기능은 아니다.

### trace.json

| 항목 | 의미 |
|---|---|
| `height`, `colours`, `style` | 목표 직립 키, 후보 색 수(기본 24), 스타일 ID(기본 에셋 ID). 비슷한 색을 합치므로 실제 사용 색은 줄어들 수 있다. |
| `sheets[].file`, `standing` | 에셋 폴더 기준 원화와 원화의 직립 높이. 격자 한 칸은 standing ÷ height 원본 픽셀이다. |
| `ground`, `skin`, `anchor` | 배경과 피부는 #rrggbb다. 배경을 생략하면 모서리에서 추정한다. anchor는 가로 중심을 구할 색 경사 이름이다. 일치하는 색이 없으면 그림의 중앙을 쓴다. |
| `sheets[].poses[]` | 위에서 아래, 왼쪽에서 오른쪽 순으로 `from`부터 `count`개. `name`으로 파일을 만든다. `pool: true`는 프레임만 쓰므로 별도로 animations를 구성한다. |
| `poses[].floor` | `row`는 같은 줄의 최하단, `own`은 각 자세의 최하단, 숫자는 회전 중심을 발 위로 올린 픽셀 수다. |
| `pixelArt` | 기본 false. true면 약한 녹색을 남기고, 가까운 색을 합치고 짙은 그림자를 보랏빛으로 맞춘다. 격자 점유율 0.32, 암색 가중치 1.1, 최소 색 덩어리 2칸을 기본으로 쓴다. 위·왼쪽 빛과 아래쪽 그림자를 남긴다. `edges: false`면 외곽 처리를 생략한다. 피부색이 있으면 축소 전 눈 후보와 턱 그림자를 확인한다. |
| `sheets[].view` | `pixelArt`에서 눈 검출을 조절한다. 기본 `side`는 오른쪽을 본다. `front`는 같은 높이의 두 눈을 찾고 `back`은 눈을 찍지 않는다. 재생 방향은 별도 `animations[].view`가 정한다. |
| `sheets[].turnHair` | 구르기나 쓰러지기가 있는 옆모습 시트의 머리색 #rrggbb. `pixelArt`와 `skin`이 필요하다. 지정하면 시트에서 분리한 각 자세 전체를 네 방향으로 검사한다. 양 볼과 턱에 피부가 있고 머리색이 이마 쪽에 몰린 점을 우선한다. 보통 옆모습은 상단 40%만 탐색한다. 두 경우 모두 눈 후보 주변 11×11 표본에 피부가 12칸 미만이면 보정하지 않는다. |
| `poses[].steadyHead` | 기본 false. `pixelArt`와 `skin`이 필요하다. 기준점을 찾은 장이 3개 이상이면 정렬 후 색·형태 차이 합이 가장 작은 장을 고른다. 옆은 눈 기준 가로 −11…6칸, 앞뒤는 두 눈의 중점 또는 정수리 아래 중심 기준 −9…9칸, 세로는 −12…2칸이다. 표정 변화와 큰 투구에는 쓰지 않는다. |
| `freckles` | 기본 false. `pixelArt`와 `skin`이 필요하다. 피부에 가까운 볼의 남은 칸에 팔레트의 어두운 살색 점을 남긴다. 대응색이 없으면 생략한다. |
| `headRamp` | `pixelArt`의 직립 인물용 선택값. 고정 팔레트의 머리 전용 경사 이름을 지정하면 격자 위쪽 1/3을 제외한 칸에서 그 색을 가장 가까운 다른 경사 색으로 바꾼 뒤 정리한다. 긴 머리나 거꾸로 선 자세에는 쓰지 않는다. |
| `lockFeet` | 기본 false. `pixelArt` 변환 시 같은 시트·크기·설정의 기본 변환을 한 번 더 계산한다. 그때의 가로 중심, 회전 높이와 마지막 두 줄의 불투명 위치를 쓴다. 수동 편집본이나 다른 원화와의 일치를 보장하지 않는다. |

`pixelArt`의 새 팔레트는 갈색과 진홍이 모두 있으면 저채도 적갈색을 갈색에 묶는다. 외곽에서 두 경사가 만나면 안쪽 재질을 따르고, 넓은 천에서 떨어져 갈색과 접한 6칸 이하 진홍 조각을 인접 갈색의 가장 가까운 명도로 맞춘다. 작은 붉은 장식은 확대본으로 확인한다.

기존 글자 파일은 보존한다. `--only walk`는 명명한 원본 파일만, `--force`는 생성 대상 전체를 다시 쓴다. 두 옵션 모두 팔레트를 유지한다. `--palette`는 스타일과 글자 대응을 다시 만든다. 남아 있는 파일의 글자 뜻이 바뀔 수 있으므로 전용 스타일과 임시 사본에서만 전체 재추출과 함께 시험한다. 수동 수정본과 공유 스타일을 먼저 확인한다.

### 스프라이트 검사

`check <id> --json`의 `results[].quality.q`에서 최악의 장(`frame`)과 셀 왼쪽 위 기준 위치(`at`, 0부터)를 읽는다. CLI는 확인할 곳을 최대 세 건 표시한다. 위치는 첫 문제 픽셀 또는 검사 영역의 중심이다. 아래 목표는 검토용 제안이며 게이트와 독립이다.

| 항목 | 측정과 목표 |
|---|---|
| S1, S2 | 전체 사용 색 ≤32. 같은 색 8방 이웃이 없는 픽셀 ≤1.5%. S2의 value는 전체, peak는 최악의 한 장이다. |
| S3 | 4방 중 불투명 이웃이 하나 이하인 외곽 픽셀 ≤6%. 머리끝·검 끝도 포함한다. |
| S4 | 불투명 픽셀 CIE L*의 90백분위 − 10백분위 ≥25. |
| S5 | 가상 배경 L* 15와 70 각각에서 절대 명도차 15 이상인 외곽 비율 중 작은 값 ≥30%. |
| S6, S7 | 외곽 전체 중 안쪽보다 L* 5 이상 밝은 비율 ≥5%, 어두운 비율 ≥15%. 왼쪽·오른쪽·위·아래 순으로 첫 빈칸의 반대편과 비교한다. 반대편도 비면 분모에만 넣는다. |
| S8, S9 | idle·walk·run의 연속 장과 루프 경계에서 면적 변화 ≤20%, 상단 변화 ≤35%. 꼭대기 세 줄의 가로 중심에서 높이의 1/5만큼 양옆과 아래를 보고 가로 ±3칸을 정렬한다. 상단 변화는 100 × (1 − 2 × 동일색 겹침 수 ÷ 두 영역의 불투명 수 합)이다. 모자나 망토도 들어올 수 있다. |
| S10 | 갈색 외곽의 진홍 침범 후보 0칸. 5×5에서 갈색이 4칸 이상이고 진홍보다 많으며 진홍이 5칸 이하인 진홍 외곽을 센다. OKLCH에서 진홍은 h 350° 이상 또는 30° 미만에 C ≥0.10, 갈색은 h 8~75°, C 0.035 이상 0.10 미만, L <0.69다. |
| S11 | 각 동작의 불투명 높이 상단 40%에서 좌우와 아래가 밝은 피부색인 먹색 가로줄(1~3칸)을 찾는다. 아래쪽 끝 중심에서 위로 3×3 범위의 연속된 먹색 줄 합이 2칸 이하여야 한다. 옆은 앞쪽 한 곳, 정면은 중심 가까운 두 곳까지 본다. 회전한 옆모습을 위해 나머지 60%에서도 위아래 양방향으로 검사한다. |

아래쪽 회전 후보는 주변 9×9에 피부 12칸 이상, 이마 방향에 피부와 먹색을 제외한 불투명한 면 5칸 이상이 있어야 한다. 대기·걷기·달리기(idle, walk, run)는 팔이 몸 앞을 지나므로 상단에서 눈을 찾으면 그대로 쓴다. 다른 동작에서 상단 후보를 바꾸려면 주변에서 그 볼과 같은 색이 12칸 미만이어야 한다. 아래쪽 후보는 자기 볼과 같은 색이 12칸 이상이면서 상단보다 5칸 이상 많아야 한다.

S11의 `tested`는 뒷모습을 제외한 검사 장 수, `found`는 후보를 찾은 장 수, `firstMissed`는 첫 미검출이다. 후보가 전혀 없으면 S11을 내지 않는다. 먹색은 OKLab L <0.34, 피부 후보는 OKLCH L ≥0.68, C ≥0.05, 25° < h <85°다. 어두운 피부와 가려진 얼굴, 회전 중인 손, 다른 색 재질의 오염은 별도로 본다.

## Workspace

```text
<game project>/ArtSource/pxa/          (outside Assets)
  pxa.project.json                     { schema, defaults: { style, ppu, padding, maxTextureSize }, unity?: { assetsRoot, outDir }, output?, engine }
  styles/<style>.json
  assets/<id>/asset.json
  .pxa/engine/                         pinned pixelcore copy + tools/png.mjs + LICENSE.pixelcore (commit it)
  .pxa/cache/build/<id>.json           incremental build records (ignored)
  build/                               reports and previews (ignored)
```
Outputs go to `<assetsRoot>/<outDir>/<id>/<id>.png` and `<id>.pxa.json`, or `build/out/<id>/` without a `unity` block.
Props and scenes: `scenes-props.md`.

### Incremental builds

`pxa build` skips an asset (status `up to date`, no render, its last report kept) when its **input key** and its
**outputs** are what they were after its last successful build. Input key = the asset's `sourceHash` (spec without
`notes`, its style, every module / page file; a prop with `light.from` also the scene's `sourceHash`), the pinned
engine's hash, the hash of pxa's own scripts, the workspace `defaults` and the output folder. Outputs = the sha256 of
every file the build wrote (a deleted or hand-edited output is rendered again, and an edit then stops at exit 4). The
record is local (`.pxa/cache/build/<id>.json`): a fresh clone renders once (`unchanged`). `--rebuild` and `--force`
render anyway; `check` and `--no-write` always render. Not inputs: the GPU backend, the browser, environment
variables (use `--rebuild` after changing them).

## Style `styles/<id>.json`

| Field | Default | Meaning |
|---|---|---|
| `ramps` | required | dark → light, each either `{ keys: ["#rrggbb", …], steps: 6 }` (interpolated) or `{ base: "#rrggbb", steps?, hueShift: 20 }` (hue-shifted, see below) |
| `outline` | required | 1 px silhouette colour (also the eyes) |
| `outlineMode` | by `tier` | `ink` (legacy styles): the outline colour · `colour` (lo): each silhouette px takes the darkest step of the material next to it · `selective` (hi): as colour, the lit side one step lighter (ramps of up to 4 colours keep the darkest step there) · `material` (opt-in, no rim): each silhouette px takes the tone just inside it, one step darker away from the light (edge / inside lightness ≈ 0.9–1.0, as Dave the Diver; softer on light backgrounds). Only ramp colours are written (palette gate) |
| `light` | `[-0.55, -0.83]` | screen direction toward the key light |
| `unit` | 1 | fixed engine frame unit (`setFrame(w, h, unit)` per row) |
| `paletteBudget` | 48 | most colours one asset may use |
| `tier` | `"hi"` (with a `proportion`; a style with neither is the legacy `sd`, see below) | pixel-art quality level (D-24, `Docs/Project/15`): `hi` (48–56 px figures, 6-step ramps, selective outline), `hd` (D-29: about 64 px, the hi body with 4-step ramps, selective outline, 3 × 4 eyes, mitt hands, boots and the detail pass: open eyes under a lid line with white / pupil / glint, brows clear of the lid, nose, mouth, ear, a few big hair clumps, collar, a banded side / back torso (light edge, body tone, shadow beside the arm, the underside over the belt), belt and buckle, hands with a thumb, knuckles, a darker palm and a fist closed over the hilt, knee creases, hems, soles and toe caps, corner anti-aliasing; by the body options: a metal top as a breastplate with a ridge and rims, a belt over it, faulds with rivets, cylinder-shaded sleeves with pauldrons and cuffs, a helmet shaded as a sphere with a ridge, a grooved rim and a 2 px specular, gauntlets and greaves (ramp roles `hands`, `greaves`), an apron (`apron`), a beard (`beard`), a front panel (`over`) shaded as hanging cloth (lit edge, dark far edge, a hem), a pointy hat's band, a hat's shadow on the forehead, a belly shaded as a ball, a skirt's hem trim) or `lo` (28–32 px, 4-step ramps, coloured outline) |
| `proportion` | `"stylized"` | body proportions, separate from the tier: `chibi` (2–2.5 heads), `stylized` (3–3.5), `normal` (3.5–4.5). Deprecated, with a warning: no `tier` and no `proportion` (read as the old default `sd`, so a style written before D-24 renders as it did), `sd` / `normal` without `tier` (the old presets, ink outline), `stardew` (= lo + chibi), `dave` (= hi + stylized). A legacy value next to `tier` is an error |
| `ppu`, `bloom` | project / `"off"` | pixels per unit; bloom has no effect on the CPU path |
| `detail` | — | tier hd: `{ "white": <ramp>, "accent": <ramp> }`, the ramps of the detail pass's own colours: `white` (its lightest step) for the eye whites and glints, `accent` (gold-like) for a buckle and a pointy hat's band. A name that is not a ramp of the style is an error; a tier hd style without them warns (a style of another tier with them: a warning, ignored) and falls back to the ramps `hair_white` (else the skin ramp) and `gold` (else `steel`) |

Presets = tier options + proportion options (explicit `body.options` win, key by key; `face` as a whole). No preset
sets `belly`: a belly is a character choice.

| biped | options |
|---|---|
| tier `hi` | H 48, short sleeves, hairLen 0, folds 2, face `{ flat }`, arms 0.85, taper 0.1, chestW 0.95, chestH 1.2, limbs 1.2, handSize 1.35, handTone 1, persp 0.4, shoeSize 1.25, fringe 0.34, capScale 1.08, tufts, hairSides, eyes 2 × 3 + glint |
| tier `hd` | as hi, and H 64, fringe 0.26 (room for the brows), handSize 1.35, handTone 2, eyes 3 × 4 + glint, walkBob 3, handShape `mitt`, shoeShape `boot`; proportion normal: H 70, eyeH 3 (example: `examples/sd-hero/styles/seaside_hd.json`, `assets/hero64`, `knight`, `mage`, `villager`, `merchant`, the village NPCs `elder`, `child`, `blacksmith`, `innkeeper`) |
| tier `lo` | H 28, short sleeves, hairLen 0, folds 0, face `{ flat, no white, no mouth }`, arms 0.8, taper 0.12, chestH 1.3, limbs 1.45, handSize 1.5, handTone 2, persp 0.4, fringe 0.34, capScale 1.08, tufts, hairSides, eyes 1 × 2 |
| hi × chibi / stylized / normal | head 0.4 / 0.28 / 0.22, legLen 0.66 / 0.64 / 0.64, build 1.1 / 1.0 / 0.95, hem 0.3 / 0.38 / 0.43; normal also H 52, chestH 1.1, eyeH 2 |
| lo × chibi / stylized / normal | head 0.42 / 0.36 / 0.28, legLen 0.68 / 0.64 / 0.58, build 1.15 / 1.05 / 1.0, hem 0.3 / 0.35 / 0.4; normal also H 32 |
| legacy `sd` / `normal` | H 28, head 0.5, build 1.3, hem 0.3, short sleeves, folds 1, face / H 36, head 0.25, hem 0.36, long sleeves, folds 2, face (none of the quality options) |

Quadruped: hi L 34; lo and legacy sd: L 24, headSize 0.25, legs 0.32, girth 0.46, snout 0.7, earLen 1.1, tailLen 0.35;
legacy normal L 30. Tiny: H 12 (hi, legacy normal), 9 (lo, legacy sd).

Tier style defaults: `base` ramps get 6 steps (hi, legacy) or 4 (lo); `outlineMode` `selective` (hi), `colour` (lo),
`ink` (legacy).

Hue-shifted ramps (`base`): the base colour is the figure kit's mid step (index 1 for up to 4 steps, else 2). Darker
steps turn toward blue-violet by up to `hueShift` degrees and keep their chroma; lighter steps turn toward warm yellow
(¾ of `hueShift`) and lose chroma. With 5+ steps the darkest step is about 0.38 × the base lightness (dark enough for an
outline); with up to 4 it is a plain shadow (0.62 ×). A ramp has `keys` or `base`, never both.

## Character `assets/<id>/asset.json`

| Field | Meaning |
|---|---|
| `cell` `[w, h]` | fixed frame size; must hold the whole motion incl. weapon reach and a 1 px empty border |
| `pivot` `[x, y]` | edge pivot; feet row = `y - 1`; default `[floor(w/2), h - 2]`; x in 1..w-1, y in 2..h-1 |
| `views` | `side` `front` `back` `threeQuarter` `threeQuarterBack`; **declaring** `views` adds the view to sprite names |
| `facing` | `{ draw: "right" \| "left", flip: "runtime" \| "drawn" }`; `drawn` adds `l` / `r` rows for side views |
| `body.plan` | `biped` \| `quadruped` \| `plan` \| `tiny` |
| `body.options` | whitelisted numeric / string / boolean options (biped: H head build hem sleeve hairLen belt folds face eyes brow smooth + the quality options below; quadruped: L legs girth headSize neck snout ears earLen tailLen tailW smooth; tiny: H; plan: the createPlan object with ramp names and `gait.table` names) |
| `body.ramps` | role → style ramp. biped: skin*, top*, legs, shoes, hair, over, hat, and for tier hd only (drawn by the detail pass; another tier warns): hands (gauntlets: the hands take this ramp one step down), greaves (the lower legs), apron (a panel over the skirt front tied at the waist), beard (over the lower face from sideburns to a moustache and the chin, hanging `beardLen` under it; not from the back) · quadruped: coat*, belly, dark · tiny: skin*, top*, legs*, hair, carry |
| `body.weapon` | biped: `{ ramp, hilt?, len: 0.3, hold? }` a blade on the near hand, shown where `parts.weapon` is true. `hold: "staff"`: a walking staff `len` long through the near hand's palm instead, a knob in the hilt ramp on top; in stand its foot stands 0.28 H ahead, in walk 0.25 H ahead of the far foot (planted and lifted with that foot, like a cane) and the near hand holds it at a steady place, the palm at about 0.55–0.6 of its length up from its foot; in other motions it stands straight under the hand. `hold: "mug"`: an upright cup `len` tall (about 0.1) beside the near hand, its rim in the hilt ramp, a 2 px loop handle (open in the middle) on the side away from the body (forward in profile, outward end-on); the arm hangs and swings as without it |
| `animations[]` | `{ name, fps, frames?, loop?, views?, motion }`; rows of the sheet in this order × views × facings |

Biped quality options (opt-in `body.js` patch, `UPSTREAM.md` "Local patches"; off unless a tier preset or the asset
sets them):

| option | range | effect |
|---|---|---|
| `face` | `true` or `{ lift 1..3, flat, eye, white, mouth }` | `flat`: one-tone face patch (no dark band under the face); `white` / `mouth`: `false` or `"#rrggbb"` |
| `arms` | 0..1.2 | front / back: arms hang on the torso's sides at arms × shoulder half-width, both drawn over the torso |
| `taper`, `chestW`, `chestH` | 0..0.4, 0.5..1.6, 0.5..2 | waist narrower; chest width / height factors |
| `belly` | 0..1.5 | round belly at the waist (the hem band follows its edge; leave `belt` off with it) |
| `limbs`, `handSize`, `shoeSize` | 0.5..2.5, 0.5..3, 0.5..3 | thickness of arms / legs / hands / shoes (hands and shoes default to `limbs`) |
| `fringe`, `tufts`, `capScale` | 0..1, bool, 0.8..1.4 | fringe over the forehead (+ side locks from the front), tufts on the cap, hair volume |
| `hairSides` | bool | `hairLen` seen from the front falls beside the head, not over the face (no S0 warning then) |
| `eyeW`, `eyeH`, `glint` | 1..4, 1..5, bool | eye size in px; a 1 px light dot in each eye (with `face`, eyeW ≥ 2) |
| `selout` | bool | the figure kit's own lit-side outline (default: on from 32 px drawn height) |
| `legLen` | 0.35..0.7 | hip height as a share of the body below the head (upstream 0.47) |
| `ponytail` | 0..1 | a tied tail behind the head (length × H); not with `hairLen` |
| `skirt` | 0..1.5 | the hem flares (dress, robe); use a low `hem` (≤ 0.32) |
| `hatShape` | `cap` `helmet` `pointy` | drawn with the `hat` ramp role (cap with visor, helmet with cheek and nose guards, pointed hat with brim) |
| `topFinish` | `metal` | the torso and arms shade as metal (armour) |
| `handTone` | 0..2 (int) | hands this many ramp steps lighter, so they read against the sleeves |
| `persp` | 0..1 | front / back walk and run: the far foot rises and hands move with depth, so the legs read as crossing |
| `walkBob` | 1..4 (int) | walk bob in px (upstream 1); presets hi and lo: 2, hd: 3 |
| `handShape` | `ball` `mitt` | `mitt`: a palm along the forearm with a thumb, the bare forearm tapering to a wrist (preset hd) |
| `shoeShape` | `round` `boot` | `boot`: heel, a lower toe and a flat sole with square corners (preset hd) |
| `headLag` | 0..1 | the head follows the previous frame's movement this share (±1 px): it settles one frame late (preset hi: 1) |
| `hairLag` | 0..1 | the fringe, tufts (sideways), side locks and the back of the head follow the same way (preset hi: 1) |
| `swingFront` | 0..2 | front / back walk: the hands swing up and down opposite the legs (presets: hi 1.6, lo 1.4) |
| `sway` | 0..2 (int) | front / back walk: the shoulder over the lifted leg dips this many px (no preset since pass 3; `tilt` replaces it) |
| `upright` | true / false | upright walk: straight legs standing and at a contact, the knee bends only on the passing leg, the hips ride the bob in whole px, the back heel lifts at passing (presets hi and lo) |
| `tilt` | 0..2 (int) | front / back walk: counter-tilt while one foot is up, the shoulder over it rises and the hip over it drops this many px (preset hi: 1) |
| `steadyShade` | true / false | the torso's light bands follow its own form, not an arm swinging across it (no shading flicker in a run; presets hi and lo) |
| `beardLen` | 0..0.3 | tier hd with `body.ramps.beard`: how far the beard hangs under the chin, share of H (default 0.05) |
| `stoop` | 0..0.6 | a held forward bend of the upper body at the hips, radians, in stand, walk and keys (added to a key's `bow`); the head follows the bend; the top garment and an `over` panel below the hips hang plumb (a robe's hem does not swing back) |
| `hunch` | 0..1 | a hunched upper back in every pose: the spine curves forward above the waist (up to 0.75 rad at the shoulders), the shoulders rise, the head drops into them and juts forward (the head's parts move with it); in profile a rounded back, from behind a hump over the head's lower half (its own part, no folds; tier hd shades it as the coat: the body tone, its far side and underside in the shadow step); seen end-on every point moves as the spine does at its height (both shoulders rise together), the arms hang from the shoulders' own height and from the front a low dome of the hump part behind the head and the arms rounds the shoulders into the neck; hanging arms move with the shoulders, the weapon stays straight |
| `hemFall` | 0..1 | side views: the top garment's corners below the hips that reach behind the hip width come back by this share (a long coat hangs down from a hunched back) |
| `bun` | 0..0.15 | a round knot of hair high on the back of the head, radius / H (needs `body.ramps.hair`) |
| `softJaw` | bool | tier hd, front face: a short face (under 4 rows from the eyes to the chin) gets no nose (its dark tip would sit on the chin), a longer one a nose tip in the shade step; over the chin row no skin step darker than the shade step inside the face (no dark jaw corners); the silhouette and the chin row stay |
| `skirtSwing` | 0..1 | side views: the top garment's hem corners follow the feet, the front one forward by this share of how far the leading foot reaches past the standing stance, the back one back by the trailing foot's reach (a skirt that opens with the stride; nothing changes standing) |
| `poseFolds` | true / false | the top garment creases with the pose: a pull fold from the shoulder of the arm swung forward toward the opposite hip with a light ridge, and the hem over the forward knee catches the light (preset hi) |

`pxa build` warns about option combinations that draw nothing (glint without eye whites, hair options without a hair
ramp, `tufts` without `fringe`, `hatShape` without a hat ramp, `beardLen` without a beard ramp, `belly` with `belt`, eyes larger than the head allows,
`skirt` with a high `hem`, …). Eye pixels never leave the skin: an eye too wide for the head is narrowed.
With `tier: "hi"` or `"hd"` long hair and the hem trail one frame behind the body (secondary motion).

### Motions

| kind | plans | frames | notes |
|---|---|---|---|
| `stand` | all | default 4, loop | `breath: true` = whole-px steps −1→1→−1, or a px list per frame; `blink: true` = last frame, or a list |
| `walk` | all | default 8, loop | `strides` whole cycles per loop (seam-safe); `stride` half stride / body height (0.1–0.3, default 0.19 with a tier, 0.18 legacy); hi bipeds nod with each step |
| `run` | biped | default 8, loop | `createStates` pose cycle; side, front and back; `air` (0..12 px) lifts the whole figure between the footfalls (flight); with a tier the legs extend (push-off leg straight, the front foot reaching, createStates `runReach`) |
| `climb` | biped | default 8, loop | `createStates` pose cycle; side view only |
| `states` | biped | = `seq` length | `seq: ["rise", "apex", {"state": "fall", "dur": 2}]` (idle run anticipate rise apex fall land climb) |
| `keys` | biped, quadruped, plan | = `keys` length | held key poses, each with `dur`; fields reset per key; `grounded: true` applies the pivot gate; `parts.weapon` |
| `custom` | biped, quadruped, plan | required | `module: "asset.js"` exporting `pose(rig, anim, i, n)` (and optionally `build(ctx)`, `draw(rig, target, x, y)`); relative imports only (all scanned and hashed); no `Math.random`, `Date`, `performance.now`, `crypto` randomness; each render pass gets a fresh module instance |

`motion.parts` is for stand / walk / keys, `motion.tail` for quadruped stand / walk; elsewhere they are errors.
`motion.durs` (stand / walk / run / climb): ticks per frame (1..64, one per frame), to hold the extremes (idle
200 / 200 / 400 ms); keys and states give each key / seq item its `dur` instead. The manifest carries per-frame durations.

Key fields — biped: `hands [near u, near v, far u, far v]` (share of H, `null` = hang), `handsZ [near, far]` (−1..1 ×
H, sideways depth of a hand seen from the front / back, `null` = shoulder; the blade follows the near hand, so a front
attack can pass beside the face instead of over it), `bow`, `lean`, `crouch`, `nod`, `look`, `blink`, `dx` (px along
the facing; negative = knock-back), `flash` (0..1 toward white, outline kept), `parts.weapon`, `smear` (0..1, needs the weapon shown: a crescent in the blade's
lightest tones from where the tip was one frame before (1 = full arc, < 1 = a thinner broken tail from two frames
before); end-on views draw it behind the body so it never covers the face). Quadruped: `head`,
`tail`, `ear`, `pitch`, `lift`, `look`, `blink`, `dx`, `flash`. Plan: `crouch`, `lean`, `nod`, `look`, `bob` (px up,
a leap: not grounded), `blink`, `dx`, `flash`.

## Quality report (`Docs/Project/15`)

Each build reports Q1–Q13 per asset in `build/<id>.report.json` (`quality`) and as one line on the console; a miss is
a warning (`quality Qn: …`), not a failure (yet). Q1 crotch (hip joint − leg radius) over the drawn height from the
soles to the top of the hair (hat and weapon left out), Q2 head / height (biped rig), Q3 eyes
(size, white or glint), Q4 hands (a skin block ≥ 2 × 2 hi, 1 × 2 lo, lighter than the outline), Q5 lone px (hd: plus the 1 px accents the detail pass means, at most 0.5 %), Q6 tones
inside each material (≥ 2 % of its px) and hue shift, Q7 colours without flash frames, Q8 outline mode and pure-black
share of the silhouette, Q9 silhouette IoU against the most similar asset of the same tier (frame 0 of each view's
standing row, aligned on the pivot, compared view by view over the views both have, the most similar view counts; ties
go to the smaller id), Q10 the gates. Motion (bipeds, measured on the rendered frames with the reference study's
definitions, `Docs/Project/17`): Q11 side walk cycle 0.9–1.2 s, head-top bob 1–3 px, foot spread ≥ 0.45 × height;
Q12 an attack with smear keys has a frame ≥ 0.9 × the body height wide; Q13 (hi, hd) 0.08–0.31 of the head band changes
per walk frame. Under tier hd the px sizes (Q3 eye and Q4 hand blocks, the Q11 bob) are read at a
reference height of 48 px and scale with the figure's H: round(px × H / 48), at least 1 (D-29: at 64 px 3 × 3 eyes and
hands and a 1–4 px bob); hi, lo and legacy styles use them as written at any height. hd: the palette gate counts the
hit-flash tints apart (`flash`), Q6 asks for 3–4 tones per material. Q9 is measured only by a build that renders every asset (`build --all --rebuild`;
a plain `--all` skips up-to-date characters): otherwise it reports "not measured" or keeps the previous report's value
(`measured: false`). Legacy styles are measured against
the lo bar and left out of Q9. A generated ramp too close to black or white for distinct steps is a style warning.

## Output names

- Sprite: `<asset>__<anim>[__<view>][__<facing>]__<i>`; clip key: `<anim>[__<view>][__<facing>]`.
- Sprite id: `md5("pxa/" + assetId + "/" + spriteName)` (32 hex). In Unity the fileID follows from it, so **renaming
  an animation, adding `views` later or switching `facing.flip` renames sprites and breaks references to them.**
  Decide views and facing before the art is referenced in scenes.
- `facing.flip: "runtime"`: mirroring a sprite whose pivot sits on a column edge shifts it by 1 px against a drawn
  left view (S0); compensate in the controller or use `drawn`.

## Characters of game quality: patches, attitude, tweens (tier `hd`)

What makes a sprite read like one from a good game is, in this order: silhouette and attitude, layered clothes, then
shading. More frames come last (free run cycles that look smooth have 8). Look at `examples/sd-hero/assets/adventurer`
(style `adventure_hd`: `proportion` normal, `outlineMode` material) and copy from it.

**biped + tier hd 전용**이다. `show: "carry"`는 목록이 아닌 문자열 한 개다.
여러 소품을 함께 보이려면 각 패치에 `when: "carry"`를 쓴다. `unless: ["carry"]`는 숨길 이름 목록이다.

**Drawings as text (`body.patches`).** The rig moves; you place the px that matter (a head, a cape, a scabbard) as rows of
characters. Each character is a step of a style ramp, so colours follow the style. All rows of a view are equally long.

| Field | Meaning |
|---|---|
| `anchor`, `views.<front/side/back>.at` | the joint (`head` `neck` `chest` `hip` `hand`) and the top left px from it, facing right |
| `rows`, `keys` | `.` nothing, `#` outline, else `keys`: character → `"<ramp>:<step>"`, 0 = darkest |
| `replaces` / `over` / `hides` | parts cleared first / parts it may cover (`[]` = behind the figure) / parts that never show behind its rear edge |
| `blink`, `sway` | rows while the eyes are closed / rows that follow one frame late |
| `stream`, `wave`, `root` | cloth: how far it trails at a run, how much it waves, fastened at the `top` or `bottom` row |
| `when` / `unless` | only on / not on keys whose `show` has that name; `when: "sheathed"` = while the weapon is not in the hand |

**Attitude.** `motion.pose` of a `stand` (hands, feet, bow …) is how the character stands. Keys take `feet` (stance) and
`feetUp` (soles off the ground, for a jump).

**Tweens.** `tween: n` on a key draws n frames up to the next key, `ease: in` speeds up into it (a blow), `out` settles
(a recovery). Give both hands numbers, not `null`, where a tween starts or ends. A blow needs: a slow anticipation held 3+
units, a strike of 2 units with `smear: 1`, a tail with `smear: 0.5`, a hold of 4+, an eased recovery. `sweep: "short"` when
the blade must not pass over the head. `spin` (turns) rolls the whole drawn figure over without breaking its px.

**Cost.** You write the keys and the drawings once; the rig draws every frame. `adventurer` has 347 frames from about six
thousand drawn characters. Leave colour variants and repeated builds to a cheaper model; keep faces, poses and the final
look for the best one, and let a person judge the look.
