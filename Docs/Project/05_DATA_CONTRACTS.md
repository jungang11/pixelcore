# 05. 데이터 계약과 출력 규격 (Phase 2)

- 작성일: 2026-12-07 · 상태: **초안 v1**
- JSON Schema 파일은 구현 단계(M1)에서 `skills/pxa/schema/`에 작성한다. 이 문서가 규범이다.

---

## 1. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 버전 | 모든 파일에 `"schema": <정수>`. 하위 호환이 깨지면 정수를 올리고, CLI는 읽기 위해 이전 버전을 자동 변환(마이그레이션)한다 |
| 색 | `"#rrggbb"` 문자열 (스펙). 내부에서는 0xRRGGBB |
| 좌표 | **픽셀, 좌상단 원점, y 아래 방향** (이미지 규약). Unity 변환은 importer가 담당 (§5.3) |
| ID | `^[a-z][a-z0-9]*(_[a-z0-9]+)*$`, 48자 이하 (에셋, 애니메이션, 스타일, 뷰, 변형). **`__`(밑줄 2개) 금지**: 스프라이트 이름의 구분자로 예약 (§5.1) |
| pivot | **가장자리(edge) 좌표.** `pivot.y`는 발이 서는 행의 *아래 가장자리*다. 발 행 = `pivot.y − 1`. figure 리그는 `R.draw(t, pivot.x, pivot.y − 1)`, `drawTiny`는 `drawTiny(b, pivot.x, pivot.y)`로 호출한다 (tiny.js:30 "feet end on y−1"). 근거: figure.js:357 rest (0,0) = 루트 셀의 지면 행 [V, 검토 재현: y=44로 그리면 최저 불투명 행 44] |
| pivot x | figure의 중심선은 `x + 0.5`다 (figure.js:357). `pivot.x`가 열 경계이므로 flipX 시 1px 이동이 생길 수 있다. 문서화하고 필요하면 컨트롤러에서 보정 (D-16) |
| 해시 | 텍스트는 LF 정규화 후, JSON은 정규 직렬화(키 정렬, LF) 후 sha256. **픽셀 결정론·골든은 디코드한 RGBA + 크기의 해시(`pixels`)** 로 판정한다. PNG 파일 sha256은 덮어쓰기 감지 용도로만 쓴다 (zlib 빌드 차이 가능성) |
| 경로 | 워크스페이스 기준 POSIX 상대 경로. 절대 경로 금지 |
| 줄바꿈·인코딩 | UTF-8, LF, 키 순서 고정 (결정론적 직렬화) |

---

## 2. 워크스페이스 설정 `pxa.project.json`

```json
{
  "schema": 1,
  "unity": { "assetsRoot": "../../Assets", "outDir": "Art/PXA" },
  "defaults": { "style": "forest", "ppu": 32, "padding": 1 },
  "engine": { "source": "pixelcore", "version": "0.2.0", "hash": "sha256:…" }
}
```
- `assetsRoot`: 워크스페이스 기준 Unity `Assets` 폴더 경로. 출력 = `assetsRoot/outDir/<id>/`.
- `engine.hash`: `.pxa/engine/`의 **LF 정규화** 파일 내용을 경로순으로 해시한 값. OS와 autocrlf 설정에 관계없이 같아야 한다. 고정 대상에는 엔진뿐 아니라 PXA가 import하는 upstream 도구(`scripts/lib/png.mjs`, `image.mjs`, `harness.mjs`, `serve.mjs`, `lib/px.mjs` 등)도 포함한다 (`.pxa/engine/tools/`). 형제 스킬을 직접 import하면 upstream 업데이트가 기존 워크스페이스의 출력을 바꾸기 때문이다. `pxa init`이 기록하고 `pxa engine update`만 바꾼다.

## 3. 스타일 `styles/<style>.json`

```json
{
  "schema": 1,
  "id": "forest",
  "ppu": 32,
  "ramps": {
    "skin":  { "keys": ["#2c1810", "#6e4030", "#b07858", "#dcaa84", "#f6dcc0"], "steps": 6 },
    "cloak": { "keys": ["#0e2014", "#1f4a2a", "#3a7a42", "#6aa860", "#b0d890"], "steps": 6 },
    "steel": { "keys": ["#14161a", "#3a3e46", "#646a74", "#9aa0a8", "#d0d4d8"], "steps": 6 }
  },
  "outline": "#0b0a0e",
  "light": [-0.55, -0.83],
  "unit": 1,
  "paletteBudget": 48,
  "lit": { "env": "sheet", "bloom": false, "dither": 0 }
}
```
- ramp는 `rampFrom(keys, steps)`로 변환한다. 스타일 팔레트는 모든 ramp 색 + outline의 합집합이다.
- `light`: 화면 공간에서 광원을 향하는 방향 (figure kit 규약: x 오른쪽, y 아래). 캐릭터 명암과 GPU 키 라이트에 공통으로 쓴다.
- `paletteBudget`: 이 스타일을 쓰는 한 에셋의 고유 색 상한 (게이트 `palette`).
- `unit`: **엔진 프레임 단위 고정값.** upstream은 `setFrame(w,h)`가 전역 `unitOf() = min(w,h)/360`을 바꾸고, anim/에서 17개, paint/에서 4개 기본값이 이를 따른다 (scale.js:82-122). 고정하지 않으면 셀 크기와 빌드 순서에 따라 그림이 달라진다 (검토 재현: 기본 키가 48² 셀에서 6px, 128² 셀에서 11px). CLI는 에셋마다 `setFrame(cellW, cellH, unit)`로 고정한다. 스펙에서 크기를 명시하는 것(`H` 등)이 원칙이고, `unit`은 명시하지 않은 기본값을 안정시키는 장치다.

## 4. 에셋 스펙 `assets/<id>/asset.json`

### 4.1 공통 필드
| 필드 | 필수 | 설명 |
|---|---|---|
| `schema` | ○ | 1 |
| `id` | ○ | 폴더명과 같아야 함 |
| `type` | ○ | `character` \| `prop` \| `background` \| `ui` (P2: `tile`, `fx`) |
| `style` | | 기본값은 project defaults |
| `renderer` | | `auto`(기본) \| `cpu` \| `gpu`. auto: character/ui → cpu, prop/background → gpu |
| `cell` | ○(애니메이션) | `[w, h]` 고정 프레임 크기 px |
| `pivot` | | `[x, y]` 셀 안 **가장자리 좌표** (§1). character 기본 = `[floor(w/2), h − 2]` → 발 행은 h−3, 아래 2px은 여유 (게이트 `fits-cell`의 1px 테두리 규칙 충족) |
| `views` | | (v1 예약) `["side"]` 기본. 탑다운용 `["front","back","side"]` (pose.yaw, sheet.js:110). 결정 D-15 |
| `variants` | | (v1 예약, P1) 팔레트 변형: `[{ "name": "red", "ramps": { "top": "cloak_red" } }]` → 같은 레이아웃, 같은 타이밍, 별도 PNG/manifest |
| `shadow` | | (v1 예약, P1) 접지 그림자를 별도 스프라이트로 출력. CPU 경로는 `r.fx`로 그리는 접촉 그림자를 그리지 않기 때문이다 (body.js:503) |
| `ppu` | | 기본 style.ppu |
| `seed` | | 정수, 기본 1. 무작위성이 있는 페인터에만 의미 |
| `module` | | `"asset.js"`: 커스텀 그리기 모듈 (§4.5) |
| `outputs` | | `{ "albedo": true, "normal": false, "emission": false }` (P2) |
| `notes` | | 사람·에이전트용 설명 (빌드에 영향 없음, 해시에서 제외) |

### 4.2 character
```json
{
  "schema": 1, "id": "hero", "type": "character", "style": "forest",
  "cell": [48, 48], "pivot": [24, 46],
  "body": {
    "plan": "biped",
    "options": { "H": 32, "head": 0.3, "build": 1.0, "belt": true, "hairLen": 0.1, "sleeve": "long", "face": true },
    "ramps": { "skin": "skin", "top": "cloak", "legs": "steel", "hair": "steel" }
  },
  "facing": { "draw": "right", "flip": "unity" },
  "animations": [
    { "name": "idle", "frames": 4, "fps": 6,  "loop": true,  "motion": { "kind": "stand", "breath": true } },
    { "name": "walk", "frames": 8, "fps": 12, "loop": true,  "motion": { "kind": "walk", "strides": 1 } },
    { "name": "jump", "frames": 3, "fps": 10, "loop": false, "motion": { "kind": "states", "seq": ["rise", "apex", "fall"] } }
  ]
}
```
- `body.plan`: `biped` \| `quadruped` \| `plan` \| `tiny`. `options`는 upstream 생성자 옵션(`BipedOptions`, body.js:79-121 등)의 숫자·문자열·불리언 필드를 그대로 넘긴다 (화이트리스트 검증). ramp 필드(`skin`, `top`, `legs`, `shoes`, `hair`, `over`)는 `ramps`에서 스타일 ramp 이름으로 지정하고, `outline`·`light`는 스타일에서 채운다. `add`·`drawHead` 같은 콜백은 `asset.js`로만 가능하다.
- `motion.kind`별 엔진 호출 (Phase 3 검토로 확정, 재현 확인):

| kind | 엔진 호출 (프레임 i, 총 N) | 주의 |
|---|---|---|
| `stand` | `pose.legs='stand'`, `pose.breath = 곡선(i/N)` (−1..1, 기본 삼각파), 선택적 `pose.blink` 프레임 지정 | **`S.pose('idle', k)`는 k를 무시한다** (states.js:127-164, 호흡은 내부 시간 `V[TIME]` 의존 :208). 검토 재현: k=0..0.75 네 프레임 해시 동일 |
| `walk` | `pose.legs='walk'`, `pose.stride = strides × i/N` (mod 1) | 보폭 위상만 사용 |
| `run`, `air`, `land`, `climb` | `createStates(R)`의 `S.pose(name, k)` | 허용 이름은 `POSE_STATES` 그대로: `idle run anticipate rise apex fall land climb` (states.js:54). `slide`·`wall`·`swim`은 바디 머신(`bipedPlan`) 전용 → v1에서는 `custom` |
| `keys` (P1) | 키 포즈 목록 + 프레임별 `dur` | attack/hurt/death |
| `custom` | `asset.js`의 `pose(state, anim, i, n)` | escape hatch |

- **애니메이션마다 새 리그를 만든다** (`build()`는 약 6 ms). 리그 `R.pose`는 애니메이션 사이에 상태가 남아서 (`S.pose('rise')` 뒤 walk의 해시가 새 리그의 walk와 다름, 검토 재현), 스펙의 애니메이션 순서가 다른 애니메이션의 픽셀을 바꾸기 때문이다.
- `createClothTail`(펄럭이는 망토)은 verlet 시뮬레이션이라 닫힌 형태의 루프가 아니다 → `seam` 게이트를 통과할 수 없다. v1에서는 쓰지 않는다. 예시의 "cloak"는 `top` 의복 ramp다.
- `facing.flip`: `unity`(한 방향만 그리고 SpriteRenderer.flipX 사용. 명암 방향이 반전됨을 감수) \| `drawn`(양방향 모두 출력, 스프라이트 이름의 facing 세그먼트 `l`/`r`, P1).
- 프레임 시각: 루프면 `t_i = i/N`, 비루프면 키 시퀀스 순서.

### 4.3 prop (GPU, 조명 계산)
```json
{
  "schema": 1, "id": "barrel", "type": "prop", "style": "forest",
  "cell": [32, 40], "pivot": [16, 38],
  "surfaces": [
    { "shape": { "blob": [16, 22, 12, 16] }, "form": { "round": "cylinder" },
      "material": { "ramp": "wood", "pattern": { "kind": "boards", "cell": 0.08 } } }
  ],
  "light": { "key": { "azimuth": 120, "elevation": 50 } }
}
```
- `surfaces`는 `paintSurface(shape, form, material)`를 선언형으로 표현한 것이다. 지원 범위는 M3에서 확정한다 (blob, poly, rect × flat, plane, round, relief × materialOf). 범위를 벗어나면 `module`로 작성한다.
- 정적 소품은 `animations`를 생략하면 프레임 1장(`<id>_0`)이다.

### 4.4 background (P0 한 장, P1 레이어 분리)
```json
{ "schema": 1, "id": "forest_bg", "type": "background", "size": [480, 270], "module": "asset.js",
  "layers": ["far", "mid", "near"], "split": false }
```
- P0: `split:false` → 불투명 한 장 (`<id>.png`). P1: `split:true` → 레이어별 투명 PNG (`<id>_far.png` …). 분리 방법(레이어 단독 렌더)은 M5에서 검증한다.

### 4.5 커스텀 모듈 `asset.js` 계약
```js
// CPU 렌더러 (character/ui): 순수 함수만, DOM 없음, Math.random 금지 (lint로 검사)
export function build(ctx) { /* ctx: { spec, style, ramps, engine } → rig 또는 상태 객체 반환 */ }
export function pose(state, anim, i, n) { /* 프레임 i의 포즈 설정 */ }
export function draw(state, target, pivotX, pivotY) { /* target: { style(), rect(x,y,w,h,c) } */ }
// GPU 렌더러 (prop/background): 템플릿 페이지가 import
export function paint(ctx, P, spec) { /* bakeScene stage 안에서 레이어 P에 칠하기 */ }
```

## 5. 출력 manifest `<id>.pxa.json` (Unity가 읽는 계약)

```json
{
  "format": "pxa-sheet",
  "schema": 1,
  "generator": { "name": "pxa", "version": "0.1.0", "engine": "pixelcore 0.2.0", "engineHash": "sha256:…", "renderer": "cpu" },
  "asset": { "id": "hero", "type": "character", "sourceHash": "sha256:…" },
  "texture": { "file": "hero.png", "width": 393, "height": 148, "ppu": 32, "filter": "point", "sha256": "…", "pixels": "sha256:…" },
  "secondary": [],
  "cell": { "w": 48, "h": 48, "padding": 1 },
  "sprites": [
    { "name": "hero__idle__0", "id": "5f0c…(32 hex)", "rect": [1, 1, 48, 48], "pivot": [24, 46], "border": [0, 0, 0, 0] }
  ],
  "animations": [
    { "name": "idle", "fps": 6, "loop": true,
      "frames": [
        { "sprite": "hero__idle__0", "dur": 1, "events": [], "points": { "hand_r": [31, 30] }, "box": [18, 14, 13, 32] },
        { "sprite": "hero__idle__1", "dur": 1 }, { "sprite": "hero__idle__2", "dur": 1 }, { "sprite": "hero__idle__3", "dur": 1 }
      ] }
  ],
  "palette": ["#0b0a0e", "#…"],
  "flip": "unity"
}
```

### 5.1 규칙
- `rect`: 시트 내 좌상단 원점 `[x, y, w, h]`. `pivot`: 셀 내 좌상단 원점의 **가장자리 좌표** (§1).
- `texture.sha256` = PNG 파일 바이트 (덮어쓰기 감지용), `texture.pixels` = 디코드 RGBA + 크기 해시 (결정론·골든용).
- 스프라이트 이름: `<asset>__<anim>[__<view>][__<facing>]__<i>`. 세그먼트는 `__`로 구분하고 ID에는 `__`를 쓸 수 없으므로 충돌하지 않는다 (예: 애니메이션 `walk_l`과 facing `l`이 구분됨).
- `id`: `md5("pxa/" + asset.id + "/" + sprite.name)`의 32자 hex. 이름이 같으면 재생성해도 같다 (R-10). 이 값이 Unity fileID와 연결되는지는 M2 스파이크로 확인한다 (`07` §3).
- `frames[]` (v1 스키마에 포함, 일부 필드는 P1에서 채움):
  - `dur`: 이 프레임의 길이 (1 = 1/fps). 홀드는 **시트에 셀을 중복하지 않고** `dur`로 표현한다 (rect 수 = 고유 프레임 수).
  - `events[]` (P1): 예: `{"name":"footstep"}` → Unity AnimationEvent. 엔진이 발디딤 위상을 안다 (states.js:218 "footfalls at 0 and 0.5").
  - `points{}` (P1): 프레임별 소켓 (손, 머리, 발; 셀 좌표). 리그 `R.J` / `R.at()`에서 나온다. 무기 부착·이펙트 위치용으로, 절차적 리그만의 장점이다.
  - `box` (P1): 프레임별 불투명 바운드 또는 히트박스 (`fig.bounds`).
- `border`: 9-slice (UI, P1). 순서는 Unity `Vector4(left, bottom, right, top)`와 같게 정의한다.
- `secondary[]` (P2): `{ "name": "_NormalMap", "file": "hero_n.png", "sha256": "…" }`.
- 금지: 절대 경로, 사용자명, 기기·GPU 문자열, 타임스탬프. 바이트 결정론을 지키기 위해서다. 이런 정보는 `build/<id>.report.json`(커밋하지 않음)에만 둔다.

### 5.2 시트 레이아웃
- 행 = `animations` 순서, 열 = 프레임. 셀 사이와 외곽에 `padding` px. 정적 에셋은 1×1.
- 너비 = `maxFrames × (w + p) + p`, 높이 = `rows × (h + p) + p`. 2의 거듭제곱 강제는 하지 않는다 (Point·비압축 기본). 예: 48×48, p=1, 최대 8프레임, 3행 → 393×148.
- 크기 상한: 기본 4096. 초과하면 빌드 실패 (Unity `maxTextureSize`가 작으면 조용히 축소되어 픽셀아트가 깨지므로, importer가 크기 이상의 2의 거듭제곱으로 설정한다).

### 5.3 Unity 좌표 변환 (importer 책임)
- Unity `SpriteRect.rect` 원점은 텍스처 **좌하단**: `x' = x`, `y' = texH − y − h`.
- Unity pivot은 정규화된 값이고 좌하단 원점: `px = pivot.x / w`, `py = (h − pivot.y) / h`. pivot이 가장자리 좌표이므로 정확히 맞는다. 기본 character `[24,46]` in 48×48 → (0.5, 0.04167): 발 행(45)의 아래 가장자리가 transform 위치에 온다.
- 이 변환은 Unity EditMode 테스트로 고정한다 (M2): "발 행 아래 가장자리의 월드 y = transform.position.y" 를 직접 검사한다 (프레임끼리 비교만 해서는 1px 오차를 못 잡는다).

## 6. 빌드 리포트 `build/<id>.report.json` (커밋하지 않음)
```json
{ "id": "hero", "ok": true, "renderer": "cpu", "backend": null, "ms": 812,
  "gates": [ { "id": "alpha-binary", "ok": true }, { "id": "seam", "ok": true, "anim": "walk" } ],
  "warnings": [], "outputs": ["Art/PXA/hero/hero.png", "Art/PXA/hero/hero.pxa.json"] }
```

## 7. CLI 계약

| 명령 | 동작 | 주요 옵션 |
|---|---|---|
| `pxa doctor` | Node, Chrome, GPU 백엔드(실제 엔진 셰이더 컴파일 포함), ffmpeg, 쓰기 권한 점검 | `--json` |
| `pxa init [dir]` | 워크스페이스 생성, 엔진 고정 복사, 예제 스타일 | `--unity <Assets 경로>` |
| `pxa new <type> <id>` | 스펙 템플릿 생성 | `--style` |
| `pxa build [<id>…] \| --all` | 렌더→게이트→출력 | `--force`, `--no-write`(dry), `--renderer`, `--gpu` |
| `pxa check <id>` | 게이트만 (출력 없음) | `--strict-visual`(P1) |
| `pxa preview <id>` | 1×/4× contact sheet, GIF(ffmpeg 있으면) | `--scale` |
| `pxa engine status\|update` | 고정 엔진과 upstream 비교, 골든 재생성 비교 | `--accept` |
| `pxa clean` | 캐시와 build/ 정리 | |

- 종료코드: `0` 성공 · `1` 게이트 실패 또는 렌더 실패 · `2` 사용법·스키마 오류 · `3` 환경 오류(Chrome/GPU 없음) · `4` 출력 충돌(사람이 수정한 파일 보호, §8).
- 표준출력: 요약 ≤ 10줄. `--json`이면 표준출력에 JSON 1개만.

## 8. 덮어쓰기 안전 규칙
- PNG는 이전 manifest의 `texture.sha256`과 현재 파일이 일치할 때만 덮어쓴다. manifest 자체는 **정규화 비교**한다 (LF 정규화 + 정규 JSON). Windows의 git autocrlf가 줄바꿈만 바꾼 것을 사람의 수정으로 오인하지 않기 위해서다. 불일치면 사람이 수정한 것으로 보고 exit 4.
- 첫 빌드 때 출력 폴더에 같은 이름의 파일이 이미 있으면 거부한다 (`--adopt`로 현재 파일을 인수한 뒤 덮어씀). `--force`는 모든 보호를 무시한다.
- 손 보정 흐름 (P1): 사람이 PNG를 고친 경우 `pxa keep <id>` → 스펙에 `locked: true`와 보정본 해시를 기록 → 이후 빌드에서 건너뛰고 경고만 출력. 스펙을 다시 바꿀 때 보정을 버릴지 묻는다.
- Unity 프로젝트에 `*.pxa.json text eol=lf`를 넣은 `.gitattributes`를 권장한다 (`pxa init`이 안내).
- `.anim`, `.meta`는 CLI가 쓰지 않는다 (Unity 패키지 담당).
- Windows에서 rename이 EPERM/EBUSY로 실패할 수 있다 (Unity·백신이 파일을 잡고 있는 경우). 짧은 지수 백오프로 재시도한다. 임시 파일은 `process.on('exit')`에서 정리한다. upstream `harness.launch()`는 SIGINT/SIGTERM 핸들러에서 `process.exit`를 호출하므로 (harness.mjs:142-149) try/finally에 기대지 않는다.

---

## 10. S0 이후 추가 필드 (2026-12-07, D-17·D-18)
- style `proportion`: `"sd"`(기본) | `"normal"`. 캐릭터 옵션(`head`, `H`, `build`)의 기본값 세트를 고른다. 개별 옵션이 우선한다.
- style/asset `bloom`: `"off"`(기본) | `"baked"` | `"separate"`(P1).
  - `baked`: GPU 경로에서 블룸 번짐을 알파로 남긴다. 이진 알파 게이트는 이 에셋에서 면제한다.
  - manifest `alpha: "binary" | "soft"`로 표시하고, Unity importer는 `soft`이면 alphaIsTransparency를 유지한다.
- 나머지 S0 반영 사항(`11` §6, 9건)은 S1 결과와 함께 이 문서 본문에 통합한다.

## 11. S1 확정 사항 (2026-12-07, `12_S1_RESULTS.md`)
- Unity internalID = `spriteID.GetHashCode()` → 씬·프리팹·clip 참조의 localFileID. 에셋 id와 스프라이트 이름을 고정하면 Library 삭제나 .meta 재생성 뒤에도 fileID가 같다 (S1 a–h, k). **스프라이트 이름을 바꾸면 새 fileID가 된다** (기존 참조는 Missing). 이것을 계약으로 둔다 (§5.1 "스파이크로 확인" 문구를 대체).
- 게임 프로젝트는 PNG의 `.meta`를 반드시 VCS에 커밋한다 (internalID와 nameFileIdTable이 저장되는 곳).
- 삭제된 프레임 이름은 nameFileIdTable에 남긴다. 같은 이름을 다시 추가하면 같은 fileID로 복구된다 (S1-d).
