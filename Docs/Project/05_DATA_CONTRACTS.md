# 05. 데이터 계약과 출력 규격 (Phase 2)

- 작성일: 2026-12-07 · 상태: **v1 (M1 구현 반영, 2026-12-07)**
- JSON Schema: `skills/pxa/schema/` (style, project, asset). 영문 요약: `skills/pxa/references/spec.md`, `gates.md`. 이 문서가 규범이다.
- M1에서 S0(`11` §5) 9건, §10, §11을 본문에 통합했다. 대체된 문장은 ~~취소선~~과 "(대체: …)"로 남긴다. 구현 중 내린 결정은 §12.
- 표기: **[M1]** = 구현·테스트됨, **(P1)/(P2)/(M2+)** = 예약 필드, 아직 검증·출력하지 않음.

---

## 1. 공통 규칙

| 항목 | 규칙 |
|---|---|
| 버전 | 모든 파일에 `"schema": <정수>`. 하위 호환이 깨지면 정수를 올리고, CLI는 읽기 위해 이전 버전을 자동 변환(마이그레이션)한다 |
| 색 | `"#rrggbb"` 문자열 (스펙). 내부에서는 0xRRGGBB |
| 좌표 | **픽셀, 좌상단 원점, y 아래 방향** (이미지 규약). Unity 변환은 importer가 담당 (§5.3) |
| ID | `^[a-z][a-z0-9]*(_[a-z0-9]+)*$`, 48자 이하 (에셋, 애니메이션, 스타일, 뷰, 변형). **`__`(밑줄 2개) 금지**: 스프라이트 이름의 구분자로 예약 (§5.1) |
| pivot | **가장자리(edge) 좌표.** `pivot.y`는 발이 서는 행의 *아래 가장자리*다. 발 행 = `pivot.y − 1`. figure 리그는 `R.draw(t, pivot.x, pivot.y − 1)`, `drawTiny`는 `drawTiny(b, pivot.x, pivot.y)`로 호출한다 (tiny.js:30 "feet end on y−1"). 근거: figure.js:357 rest (0,0) = 루트 셀의 지면 행 [V, 검토 재현: y=44로 그리면 최저 불투명 행 44] |
| pivot x | figure의 중심선은 `x + 0.5`다 (figure.js:357). `pivot.x`가 열 경계이므로 flipX하면 **정확히 1px 이동**한다 (S0 측정: 그린 좌향 = 우향을 pivot 가장자리 기준으로 반전 + 1px, 마스크 차이 0. M1 테스트 `plans.test.mjs`로 고정). D-16 = 문서화: 기본 `flip: "runtime"`은 컨트롤러가 보정하고, 정확해야 하면 `flip: "drawn"` (§4.2) |
| 해시 | 텍스트는 LF 정규화 후 sha256. **JSON 해시는 압축 정규 JSON(아래 "해시용 JSON")의 UTF-8 바이트 sha256** (리뷰 반영 E-23; ~~정규 직렬화(키 정렬, LF) 후 sha256~~ — 보기 좋은 형식에 의존했음). **픽셀 결정론·골든은 디코드한 RGBA + 크기의 해시(`pixels` = `"sha256:" + sha256("<w>x<h>:" + RGBA)`)** 로 판정한다. PNG 파일 sha256은 덮어쓰기 감지 용도로만 쓴다 (zlib 빌드 차이 가능성) |
| 파일 형식 JSON [M1] | **표시용 (해시하지 않음).** 키 정렬, 들여쓰기 2칸, LF, 끝 줄바꿈. 원시값만 담은 배열·객체는 *그 한 줄 텍스트 길이 + 현재 들여쓰기* 가 100 이하이면 한 줄로 쓴다 (앞에 붙는 `"key": `는 세지 않는다. ~~100자 이하이면 한 줄~~). `-0`은 `0`, NaN·Infinity·undefined 값은 오류 (undefined 멤버는 생략) |
| 해시용 JSON [M1, E-23] | `compactJSON`: 객체 키를 UTF-16 코드 단위 순서로 정렬(JS 기본 sort), 공백 없음, 문자열·숫자는 `JSON.stringify`와 같은 텍스트(ECMAScript 숫자 직렬화), `-0`→`0`, undefined 멤버 생략. 해시 = `"sha256:" + hex(sha256(UTF-8(compactJSON(v))))`. RFC 8785(JCS)와 같은 규칙이므로 C# importer가 그대로 재현할 수 있다. 예: `{"b":2,"a":[1,"x"]}` → `{"a":[1,"x"],"b":2}` → `sha256:8cbd548a…aa37` (테스트에 고정) |
| 경로 | 워크스페이스 기준 POSIX 상대 경로. 절대 경로 금지 |
| 줄바꿈·인코딩 | UTF-8, LF, 키 순서 고정 (결정론적 직렬화) |

---

## 2. 워크스페이스 설정 `pxa.project.json`

```json
{
  "schema": 1,
  "unity": { "assetsRoot": "../../Assets", "outDir": "Art/PXA" },
  "defaults": { "style": "forest", "ppu": 32, "padding": 1, "maxTextureSize": 4096 },
  "engine": { "source": "pixelcore", "version": "0.2.0", "hash": "sha256:…" }
}
```
- `assetsRoot`: 워크스페이스 기준 Unity `Assets` 폴더 **상대** 경로 (절대 경로는 스키마 오류). **`..`는 `assetsRoot`에만 허용한다.** `unity.outDir`와 `output`에 `.`/`..` 세그먼트가 있거나 결과 폴더가 `assetsRoot`(또는 워크스페이스) 밖이면 exit 2 (E-21). 출력 = `assetsRoot/outDir/<id>/`. `pxa init --unity <outDir>`는 상위 폴더에서 `Assets` + `ProjectSettings`가 있는 Unity 프로젝트를 찾아 `assetsRoot`를 계산하고, 못 찾으면 `../../Assets`를 쓴다 [M1].
- `unity` 블록이 없으면 출력은 `output`(기본 `build/out`) 아래 `<id>/`다 [M1]. 엔진 중립 core를 Unity 없이 쓰기 위한 기본값 (§12 E-06).
- `engine.hash`: `.pxa/engine/`의 **LF 정규화** 파일 내용을 경로순으로 해시한 값. OS와 autocrlf 설정에 관계없이 같아야 한다. 고정 대상에는 엔진뿐 아니라 PXA가 import하는 upstream 도구도 포함한다 (`.pxa/engine/tools/`). 형제 스킬을 직접 import하면 upstream 업데이트가 기존 워크스페이스의 출력을 바꾸기 때문이다. `pxa init`이 기록하고 `pxa init --update-engine`(S3, E-38)과 같은 재고정인 `pxa engine update --accept`(M4)만 바꾼다.
  - [M1] 고정 도구는 CPU 경로가 쓰는 `scripts/lib/png.mjs` 하나다. GPU 경로 도구(`image.mjs`, `harness.mjs`, `serve.mjs`, `lib/px.mjs`)는 GPU 렌더러를 넣는 M3에서 추가한다 (§12 E-07). upstream 라이선스는 `.pxa/engine/LICENSE.pixelcore`로 함께 복사한다.
  - [M1] 해시 = 경로순으로 각 파일의 `"<상대경로>\0<LF 정규화 내용>\0"`을 이어 sha256. 점(.)으로 시작하는 파일·폴더는 제외한다 (도구가 만드는 `.omc/` 등).
  - [M1] `.pxa/engine`이 없거나 엔진을 불러오지 못하면 exit 3. 게임 저장소에는 `.pxa/engine`을 커밋하고 `.pxa/cache/`, `build/`, `.*.tmp`만 무시한다 (`pxa init`이 `.gitignore` 작성).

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
  "proportion": "sd",
  "bloom": "off"
}
```
- ramp는 `rampFrom(keys, steps)`로 변환한다. [S3] 또는 `{ "base": "#rrggbb", "steps"?, "hueShift"?: 20 }`: 한 색에서 색조 이동 램프를 만든다 (base = figure kit 중간 단계, 어두운 쪽은 청보라로 최대 `hueShift`°, 밝은 쪽은 따뜻한 노랑으로 ¾·`hueShift`°, 5단계 이상이면 최암 단계가 외곽선용 어두운 색). `keys`와 `base` 중 하나만 (exit 2). 생성 색은 `loadStyle`에서 고정되어 sourceHash에 들어간다 (E-34). 스타일 팔레트는 모든 ramp 색 + outline의 합집합이다. ~~`lit: { env, bloom, dither }`~~ (대체: 최상위 `bloom`, D-18. `lit`은 GPU 경로와 함께 M3에서 다시 정한다)
- `proportion` [M1]: `"sd"`(기본, D-17) | `"normal"` | [S3, D-22] `"stardew"` | `"dave"` (품질 단계: 값은 `skills/pxa/references/spec.md` 표, E-33). 캐릭터 옵션의 기본값 세트를 고른다. **개별 `body.options`가 우선한다.** 값 (S0 + M1 시각 비교로 확정, §12 E-13):

| plan | sd | normal |
|---|---|---|
| biped | `H 28, head 0.5, build 1.3, hem 0.3, sleeve "short", hairLen 0, folds 1, face true` | `H 36, head 0.25, build 1.0, hem 0.36, sleeve "long", face true` |
| quadruped | `L 24, headSize 0.25, legs 0.32, girth 0.46, snout 0.7, earLen 1.1, tailLen 0.35` | `L 30` (나머지 upstream 기본) |
| tiny | `H 9` | `H 12` |

- `outlineMode` [S3]: `"ink"`(sd·normal 기본) | `"colour"`(stardew 기본: 실루엣 외곽 픽셀 = 인접 재질 ramp의 최암 단계) | `"selective"`(dave 기본: colour + 광원 쪽 한 단계 밝게). 렌더 후 후처리이고 ramp 색만 쓰므로 팔레트 게이트가 유지된다. 피격 플래시는 후처리 뒤 픽셀마다 적용 (E-35).
- `base` ramp의 기본 `steps`: stardew 5, 그 외 6.
| plan | 프리셋 없음 (createPlan 객체가 전부 명시) | |

- `bloom` (D-18): `"off"`(기본) | `"baked"` | `"separate"`(P1). `baked`는 GPU 경로에서 블룸 번짐을 알파로 남기고 이진 알파 게이트를 면제하며, manifest `texture.alpha: "soft"`로 표시한다 (M3). **CPU 경로(character)에서는 효과가 없고 경고만 낸다** [M1].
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
| `renderer` | | `auto`(기본) \| `cpu` \| `gpu`. auto: character/ui → cpu, prop/background → gpu. [M1] character에 `gpu`는 exit 2. character 이외의 type은 "아직 구현 안 됨"으로 exit 2 |
| `cell` | ○(애니메이션) | `[w, h]` 고정 프레임 크기 px. **무기·이펙트 도달 범위를 포함한 최대 프레임 기준** (S0 #4: 48² 셀은 공격 시 칼끝 이탈). 템플릿 기본 `[56, 48]` |
| `padding` | | 셀 사이·외곽 여백 px, 기본 project `defaults.padding` (1) |
| `bloom` | | 스타일 값을 덮어쓴다 (§3) |
| `pivot` | | `[x, y]` 셀 안 **가장자리 좌표** (§1). character 기본 = `[floor(w/2), h − 2]` → 발 행은 h−3, 아래 2px은 여유 (게이트 `fits-cell`의 1px 테두리 규칙 충족). 범위: `x` 1..w−1, **`y` 2..h−1** (발 행 ≤ h−2, 맨 아래 행은 테두리; E-27) |
| `views` | | [M1] `side` `front` `back` `threeQuarter` `threeQuarterBack`. 생략하면 side로 그리되 **스프라이트 이름에 view 세그먼트가 없다.** 선언하면 모든 이름에 view가 붙는다 (§5.1, §12 E-02). 애니메이션별 `views`는 에셋 `views`의 부분집합. ~~(v1 예약) `["side"]` 기본.~~ 탑다운용 `["front","back","side"]` (pose.yaw, sheet.js:110). 결정 D-15 |
| `variants` | | (v1 예약, P1) 팔레트 변형: `[{ "name": "red", "ramps": { "top": "cloak_red" } }]` → 같은 레이아웃, 같은 타이밍, 별도 PNG/manifest |
| `shadow` | | (v1 예약, P1) 접지 그림자를 별도 스프라이트로 출력. CPU 경로는 `r.fx`로 그리는 접촉 그림자를 그리지 않기 때문이다 (body.js:503) |
| `ppu` | | 기본 style.ppu |
| `seed` | | 정수, 기본 1. 무작위성이 있는 페인터에만 의미 (CPU character는 쓰지 않음) |
| `module` | | `"asset.js"`: 커스텀 그리기 모듈 (§4.5) |
| `outputs` | | `{ "albedo": true, "normal": false, "emission": false }` (P2) |
| `notes` | | 사람·에이전트용 설명 (빌드에 영향 없음, 해시에서 제외). 애니메이션·키 안의 `notes`도 제외 [M1] |

- `asset.sourceHash` [M1] = jsonHash({ asset: `notes`를 뺀 asset.json, style, defaults: { padding, ppu }, module: { "<워크스페이스 상대 경로>": LF 정규화 텍스트 } }). `module`에는 `asset.js`와 **그것이 import하는 모든 파일**이 들어간다 (E-16).
- 예약 필드(`variants`, `shadow`, `outputs`)는 스키마만 통과시키고 빌드에서 무시한다.

### 4.2 character
```json
{
  "schema": 1, "id": "hero", "type": "character", "style": "forest",
  "cell": [56, 48], "pivot": [24, 46],
  "views": ["side", "front", "back"],
  "body": {
    "plan": "biped",
    "options": { "belt": true },
    "ramps": { "skin": "skin", "top": "cloak", "legs": "steel", "hair": "hair" },
    "weapon": { "ramp": "steel", "hilt": "gold", "len": 0.3 }
  },
  "facing": { "draw": "right", "flip": "runtime" },
  "animations": [
    { "name": "idle", "frames": 4, "fps": 6,  "motion": { "kind": "stand", "breath": true, "blink": true } },
    { "name": "walk", "frames": 8, "fps": 12, "motion": { "kind": "walk", "strides": 1 } },
    { "name": "jump", "fps": 10, "views": ["side"], "motion": { "kind": "states", "seq": ["rise", "apex", { "state": "fall", "dur": 2 }] } },
    { "name": "attack", "fps": 12, "views": ["side", "front"], "motion": { "kind": "keys", "grounded": true, "parts": { "weapon": true }, "keys": [
        { "hands": [0.1, 0.75, null, null], "lean": -0.05, "dur": 1 },
        { "hands": [0.45, 0.35, null, null], "lean": 0.08, "dur": 2 } ] } },
    { "name": "hurt", "fps": 12, "motion": { "kind": "keys", "keys": [ { "flash": 0.7, "dx": -1, "lean": -0.1, "dur": 1 }, { "dur": 2 } ] } }
  ]
}
```
- `body.plan`: `biped` \| `quadruped` \| `plan` \| `tiny` [M1 모두 구현]. `options`는 upstream 생성자 옵션(`BipedOptions`, body.js:79-121 등)의 숫자·문자열·불리언 필드를 그대로 넘긴다 (화이트리스트 검증). ramp 필드(`skin`, `top`, `legs`, `shoes`, `hair`, `over`)는 `ramps`에서 스타일 ramp 이름으로 지정하고, `outline`·`light`는 스타일에서 채운다. `add`·`drawHead` 같은 콜백은 `asset.js`로만 가능하다.
- [M1] 옵션 화이트리스트 — biped: `H head build hem sleeve hairLen belt folds face eyes brow smooth` + [S3] `arms taper chestW chestH belly limbs handSize shoeSize fringe tufts capScale hairSides eyeW eyeH glint selout` (범위 검사, `face`는 bool 또는 `{ lift, flat, eye, white, mouth }`, E-36) · quadruped: `L legs girth headSize neck snout ears earLen tailLen tailW smooth` · tiny: `H` · plan: createPlan 객체 전체 (ramp 자리에는 스타일 ramp 이름, `gait.table`은 이름 문자열, 색은 `"#rrggbb"`). 모르는 옵션은 exit 2.
- [M1] ramp 역할 — biped: `skin`*, `top`*, `legs`, `shoes`, `hair`, `over` · quadruped: `coat`*, `belly`, `dark` · tiny: `skin`*, `top`*, `legs`*, `hair`, `carry` (* 필수).
- [M1] `body.weapon` (biped): `{ ramp, hilt?, len }` 가까운 손의 칼날. `parts.weapon`이 true인 프레임에만 그린다. 리그 위 사용자 상태라서 애니메이션마다 초기화한다 (S0 #3).
- [M1] 경고 (S0 #5): `views`에 front가 있는데 `hairLen > 0` 또는 `over`를 쓰면 경고 (얼굴 가림, 평판). quadruped의 front/back view는 품질 경고.
- `motion.kind`별 엔진 호출 (Phase 3 검토로 확정, 재현 확인):

| kind | 엔진 호출 (프레임 i, 총 N) | 주의 |
|---|---|---|
| `stand` | `pose.legs='stand'`, 프레임마다 **px 단위 호흡** (S0 #1): `breath: true` = `[-1, 0, 1, 0]` 형태의 삼각 px 시퀀스(N에 맞춤), 또는 프레임별 정수 px 목록(−3..3). 엔진 값으로는 plan별 변환 (biped `2·px`, quadruped `px / max(1, girth·L·0.04)`, plan `px / max(1, rv·scale·0.04)`). `blink: true` = 마지막 프레임, 또는 프레임 번호 목록. ~~`pose.breath = 곡선(i/N)` (−1..1)~~ (대체: −1과 0이 같은 그림이 됨, S0 #1) | **`S.pose('idle', k)`는 k를 무시한다** (states.js:127-164, 호흡은 내부 시간 `V[TIME]` 의존 :208). 검토 재현: k=0..0.75 네 프레임 해시 동일 |
| `walk` | `pose.legs='walk'`, `pose.stride = strides × i/N` (mod 1) | 보폭 위상만 사용. 모든 plan |
| `run`, `climb` [M1] | `createStates(R)`의 `S.pose(name, i/N)` 루프 | biped, **side view 전용**. ~~`air`, `land` kind~~ (대체: `states`의 `seq`로 표현) |
| `states` [M1] | `seq`의 각 항목 = `S.pose(state, k)` 한 프레임. 항목은 이름 또는 `{ state, k?, dur? }` | biped, side 전용, 비루프 기본 |
| (원문) `run`, `air`, `land`, `climb` | `createStates(R)`의 `S.pose(name, k)` | 허용 이름은 `POSE_STATES` 그대로: `idle run anticipate rise apex fall land climb` (states.js:54). `slide`·`wall`·`swim`은 바디 머신(`bipedPlan`) 전용 → v1에서는 `custom` |
| `keys` [M1, **P0으로 승격**, S0 #2] | 키 포즈 목록, 키마다 `dur`(정수, 1 = 1/fps). 프레임 수 = 키 수. **키마다 모든 포즈 필드를 기본값으로 리셋** 후 적용 | biped 필드: `hands [near u, near v, far u, far v]`(H 비율, `null` = 늘어뜨림; ~~NaN~~ JSON에 없으므로 null), `bow`, `lean`, `crouch`, `nod`, `look`, `blink`, `dx`(px, facing 방향, 음수 = 넉백), `flash`(0..1 흰색 쪽 혼합, 외곽선 유지; ~~`tint`~~ 대체), `parts.weapon`. quadruped: `head`, `tail`, `ear`, `pitch`, `lift`, `look`, `blink`, `dx`, `flash`. `grounded: true`면 pivot 게이트 적용. 비루프 기본 |
| `custom` | `asset.js`의 `pose(rig, anim, i, n)` (`frames` 필수) | escape hatch. biped, quadruped, plan |

- **애니메이션(= 시트의 행: 애니메이션 × view × facing)마다 새 리그를 만들고 `setFrame(cellW, cellH, unit)`을 다시 호출한다** [M1] (`build()`는 약 6 ms). 리그 `R.pose`는 애니메이션 사이에 상태가 남아서 (`S.pose('rise')` 뒤 walk의 해시가 새 리그의 walk와 다름, 검토 재현), 스펙의 애니메이션 순서가 다른 애니메이션의 픽셀을 바꾸기 때문이다.
- `createClothTail`(펄럭이는 망토)은 verlet 시뮬레이션이라 닫힌 형태의 루프가 아니다 → `seam` 게이트를 통과할 수 없다. v1에서는 쓰지 않는다. 예시의 "cloak"는 `top` 의복 ramp다.
- `facing.flip` [M1]: `runtime`(기본. 한 방향만 그리고 게임 엔진이 런타임에 반전 — Unity는 SpriteRenderer.flipX. 명암 방향 반전과 1px 이동(§1)을 감수) \| `drawn`(side·threeQuarter 계열 view에 `r`/`l` 두 행을 출력, 이름에 facing 세그먼트). ~~`unity`~~ (대체: core 계약에 엔진 이름을 두지 않음, §12 E-01). front/back은 facing 세그먼트가 없다.
- 루프 기본값: `stand`·`walk`·`run`·`climb`은 `loop: true`, `states`·`keys`·`custom`은 `false`. `loop`로 덮어쓴다.
- 프레임 시각: 루프면 `t_i = i/N`, 비루프면 키 시퀀스 순서. 루프 행은 `t = 1`(= N번째) 프레임도 그려서 프레임 0과 비교한다 (게이트 `seam`).
- 프레임 중복 제거는 하지 않는다: 스프라이트 i = 프레임 i (§12 E-03). 같은 그림이 이웃하면 `frame-unique` 경고 → 키 하나에 `dur: 2`로 합치게 한다.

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
- → M3 2부 (2026-12-07)의 실제 계약은 §14다. 선언형 `surfaces`는 만들지 않았고 그리기 모듈(`prop.js`)만 받는다 (E-70).

### 4.4 background (P0 한 장, P1 레이어 분리)
```json
{ "schema": 1, "id": "forest_bg", "type": "background", "size": [480, 270], "module": "asset.js",
  "layers": ["far", "mid", "near"], "split": false }
```
- P0: `split:false` → 불투명 한 장 (`<id>.png`). P1: `split:true` → 레이어별 투명 PNG (`<id>_far.png` …). 분리 방법(레이어 단독 렌더)은 M5에서 검증한다.
- → M3 2부 (2026-12-07): 별도 `background` 타입 대신 `loop` 없는 장면 = 정적 배경 (§13.4, E-74).

### 4.5 커스텀 모듈 `asset.js` 계약
```js
// CPU 렌더러 (character/ui): 순수 함수만, DOM 없음, Math.random 금지 (lint로 검사)
export function build(ctx) { /* ctx: { E (엔진 모듈), spec, style, ramps, options } → 리그 반환 (없으면 body.plan으로 만든 리그) */ }
export function pose(rig, anim, i, n) { /* 프레임 i의 포즈 설정. anim = { name, view, facing, frames, … } */ }
export function draw(rig, target, pivotX, pivotY) { /* target: { style(), rect(x,y,w,h,c) } */ }
// GPU 렌더러 (prop/background): 템플릿 페이지가 import
export function paint(ctx, P, spec) { /* bakeScene stage 안에서 레이어 P에 칠하기 */ }
```
- ~~[M1] 모듈은 행마다 `import`가 아니라 한 번 불러오고 … 소스에 `Math.random`, `Date`, `performance.now`가 있으면 exit 2~~ (대체: 아래, 리뷰 E-16/E-17)
- **import 규칙 (E-16)**: 상대 경로(`./`, `../`) import만 허용하고 재귀로 따라간다. 워크스페이스 밖, `.pxa/` 안(엔진은 `ctx.E`/리그로 전달), bare·`node:` specifier, 계산된 `import()`는 exit 2.
- **금지어 검사**: 모듈과 import된 모든 파일에서 `Math.random`, `Math['random']`, `Date.now`, `Date()`, `new Date`, `performance.now`, `crypto.getRandomValues/randomUUID/randomBytes/randomInt`(점·대괄호 모두)를 찾으면 exit 2. 메시지에 파일과 줄 번호.
- **새 인스턴스 (E-17)**: 렌더 패스마다 `asset.js?pxa-fresh=<n>`로 새로 import하고, resolve 훅(`lib/fresh-hooks.mjs`, `node:module` register)이 같은 쿼리를 상대 import에 전달한다. 두 패스(본 렌더, 섞은 순서의 검증 렌더)가 서로 다른 모듈 인스턴스를 쓰므로 로드 시점의 난수·상태가 `deterministic` 게이트에서 잡힌다. 리그는 행마다 새로 만든다.
- 한계: 금지어 검사는 정적이다(`globalThis['Ma'+'th']` 같은 우회는 못 찾음). 그런 값은 두 패스에서 달라지므로 결정론 게이트가 대신 잡는다 (테스트: 로드 카운터).

## 5. 출력 manifest `<id>.pxa.json` (Unity가 읽는 계약)

[M1] 실제 출력 (키 정렬 정규 JSON, 일부 생략). 아래 "원문 예시"는 예약 필드를 보이기 위해 남긴다.

```json
{
  "animations": [
    { "clip": "walk__side", "fps": 12, "loop": true, "name": "walk", "view": "side",
      "frames": [ { "dur": 1, "sprite": "hero__walk__side__0" }, … ] },
    { "clip": "attack__side", "fps": 12, "loop": false, "name": "attack", "view": "side",
      "frames": [ { "dur": 1, "sprite": "hero__attack__side__0" }, { "dur": 2, "sprite": "hero__attack__side__1" }, … ] }
  ],
  "asset": { "id": "hero", "sourceHash": "sha256:…", "type": "character" },
  "cell": { "h": 48, "padding": 1, "w": 56 },
  "facing": { "draw": "right", "flip": "runtime" },
  "format": "pxa-sheet",
  "generator": { "engine": "pixelcore 0.2.0", "engineHash": "sha256:…", "name": "pxa", "renderer": "cpu", "version": "0.1.0" },
  "integrity": "sha256:…",
  "lighting": "baked",
  "palette": ["#0b0a0e", "…"],
  "schema": 1,
  "sprites": [ { "id": "(32 hex)", "name": "hero__idle__front__0", "pivot": [24, 46], "rect": [1, 1, 56, 48] }, … ],
  "texture": { "alpha": "binary", "file": "hero.png", "filter": "point", "height": 491, "pixels": "sha256:…", "ppu": 32, "sha256": "…", "width": 457 }
}
```

원문 예시 (v1 초안, 예약 필드 포함):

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
- M3 4부 (2026-12-07, §14.4): 소품 manifest에 선택 최상위 필드 `light` {from, at}, `shadow` {mode, sprite, blend, below}가 붙고, 그림자 스프라이트는 `sprites`에만 있고 `animations`에는 없을 수 있다 (clip 없는 스프라이트). 그림자가 있으면 `texture.alpha` = `soft`.
- 원문 대비 [M1] 변경: ~~`flip: "unity"`~~ → `facing: { draw, flip: "runtime" | "drawn" }` · `texture.alpha`(`binary` | `soft`, D-18) 추가 · 최상위 `lighting: "baked"`(명암이 픽셀에 구워짐, M3의 GPU 노멀맵 경로와 구분) · 애니메이션에 `clip`(`<anim>[__<view>][__<facing>]`, 시트의 행 = Unity clip 하나)과 `view`/`facing` 추가 · `integrity` 추가 (§8) · `secondary`, `border`, `events`, `points`, `box`는 **출력하지 않음** (P1/P2 예약, 빈 값도 쓰지 않는다). Unity 전용 필드는 넣지 않는다 (core/adapter 분리, 04 §10).

### 5.1 규칙
- `rect`: 시트 내 좌상단 원점 `[x, y, w, h]`. `pivot`: 셀 내 좌상단 원점의 **가장자리 좌표** (§1).
- `texture.sha256` = PNG 파일 바이트 (덮어쓰기 감지용), `texture.pixels` = 디코드 RGBA + 크기 해시 (결정론·골든용).
- 스프라이트 이름: `<asset>__<anim>[__<view>][__<facing>]__<i>`. [M1] view 세그먼트는 에셋에 `views`를 **선언했을 때만**, facing 세그먼트는 `flip: "drawn"`이고 side/threeQuarter 계열 view일 때만 붙는다. 이름 중복은 대소문자 무시로 검사한다 (게이트 `names-unique`, Windows·macOS 파일시스템 대비). 세그먼트는 `__`로 구분하고 ID에는 `__`를 쓸 수 없으므로 충돌하지 않는다 (예: 애니메이션 `walk_l`과 facing `l`이 구분됨).
- `id`: `md5("pxa/" + asset.id + "/" + sprite.name)`의 32자 hex. 이름이 같으면 재생성해도 같다 (R-10). ~~이 값이 Unity fileID와 연결되는지는 M2 스파이크로 확인한다 (`07` §3).~~ (대체: S1에서 확인됨, 아래)
  - [S1 확정] Unity internalID = `spriteID.GetHashCode()` → 씬·프리팹·clip 참조의 localFileID. 에셋 id와 스프라이트 이름을 고정하면 Library 삭제나 .meta 재생성 뒤에도 fileID가 같다 (S1 a–h, k). **스프라이트 이름을 바꾸면 새 fileID가 된다** (기존 참조는 Missing). 따라서 애니메이션 이름 변경, `views`를 나중에 선언, `flip` 전환은 모두 참조를 끊는다 — 씬에서 쓰기 전에 정한다.
  - 게임 프로젝트는 PNG의 `.meta`를 반드시 VCS에 커밋한다 (internalID와 nameFileIdTable 저장 위치).
  - 삭제된 프레임 이름은 nameFileIdTable에 남긴다. 같은 이름을 다시 추가하면 같은 fileID로 복구된다 (S1-d). (Unity 패키지 책임, M2)
  - 테스트: md5 값 하나를 리터럴로 고정 (`pack.test.mjs`).
- `frames[]` (v1 스키마에 포함, 일부 필드는 P1에서 채움):
  - `dur`: 이 프레임의 길이 (1 = 1/fps). 홀드는 **시트에 셀을 중복하지 않고** `dur`로 표현한다 (keys·states의 `dur`). [M1] 자동 중복 제거는 하지 않으므로 루프 애니메이션에서 같은 그림이 나와도 셀은 따로 있다 (§12 E-03).
  - `events[]` (P1): 예: `{"name":"footstep"}` → Unity AnimationEvent. 엔진이 발디딤 위상을 안다 (states.js:218 "footfalls at 0 and 0.5").
  - `points{}` (P1): 프레임별 소켓 (손, 머리, 발; 셀 좌표). 리그 `R.J` / `R.at()`에서 나온다. 무기 부착·이펙트 위치용으로, 절차적 리그만의 장점이다.
  - `box` (P1): 프레임별 불투명 바운드 또는 히트박스 (`fig.bounds`).
- `border`: 9-slice (UI, P1). 값: 장식 있는 window 스타일 `[6,6,6,6]`, 장식 없음 `[2,2,2,2]` (S0 #7, 재구성 차이 0). 패널 장식은 24px 미만에서 사라지므로 9-slice 원본은 24×24 이상으로 렌더한다. 순서는 Unity `Vector4(left, bottom, right, top)`와 같게 정의한다.
- `secondary[]` (P2): `{ "name": "_NormalMap", "file": "hero_n.png", "sha256": "…" }`.
- 금지: 절대 경로, 사용자명, 기기·GPU 문자열, 타임스탬프. 바이트 결정론을 지키기 위해서다. 이런 정보는 `build/<id>.report.json`(커밋하지 않음)에만 둔다.

### 5.2 시트 레이아웃
- 행 = `animations` 순서 × (그 애니메이션의 view, 에셋 `views` 순서) × (facing `r`, `l`) [M1], 열 = 프레임. 셀 사이와 외곽에 `padding` px. 정적 에셋은 1×1.
- 너비 = `maxFrames × (w + p) + p`, 높이 = `rows × (h + p) + p`. 2의 거듭제곱 강제는 하지 않는다 (Point·비압축 기본). 예: 48×48, p=1, 최대 8프레임, 3행 → 393×148 (테스트로 고정).
- [M1] 그리기: 셀 안쪽 `margin = max(w, h)`만큼 넓은 임시 버퍼에 그려 셀 밖으로 나간 픽셀 수를 센다 (`fits-cell`). 셀 밖 픽셀은 잘려서 이웃 셀을 침범하지 않는다.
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
- [M1] 실제 필드: `id ok exit status renderer backend size rows frames pixels gates[] warnings[] outputs[] ms{}`. `gates[]` 항목은 `{ id, tier, ok, warn?, first?, fix?, … }` (`first` = 첫 실패 위치, `fix` = 한 줄 조언, `skills/pxa/references/gates.md`).
- `ms` = 시간 분리 `engine spec render verify gates encode write total` (D-14 측정 요구). `engine`은 프로세스당 한 번(엔진 import)이라 두 번째 에셋부터 0이다. `verify` = 결정론 게이트용 두 번째 렌더.
- `outputs`는 Unity 출력이면 `Assets` 기준, 아니면 워크스페이스 기준 상대 경로. **리포트는 `pxa build`·`pxa check`·`--no-write` 모두, 게이트·렌더·스펙 오류·쓰기 실패에도 쓴다** (id가 유효할 때; E-25).
- [M1, E-18] 메시지·리포트·`--json` 출력의 경로는 치환한다: 워크스페이스 → `<workspace>`, 고정 엔진(`.pxa/engine`)·upstream 스킬 → `<engine>`, pxa 스킬 → `<pxa>`, 홈 → `~`, `file://` URL → 경로로 바꾼 뒤 같은 치환, 남은 절대 경로 → `<path>`.
- 게이트 (T0/T1, 전체 표는 `gates.md`): T0 `render-ok deterministic alpha-binary non-empty fits-cell palette texture-size names-unique manifest-clean` (+ 경고 `lone-px`), T1 `seam pivot-stable` (+ 경고 `frame-unique`). `deterministic`은 행 순서를 섞고(고정 시드) 새 리그로 한 번 더 렌더해 픽셀을 비교한다. `palette`의 허용 색 = 스타일 ramp + outline + `body.options`에 명시한 `#rrggbb` + 피격 플래시 색.

## 7. CLI 계약

| 명령 | 동작 | 주요 옵션 |
|---|---|---|
| `pxa doctor` [M1] | Node ≥ 22, pixelcore 스킬, 쓰기 권한, Chrome, GPU 백엔드(실제 엔진 셰이더 링크 포함), ffmpeg(선택) 점검. GPU 백엔드를 순서대로 재시도 (Windows `vulkan` → `swiftshader`, macOS `metal` → `swiftshader`, Linux 하드웨어 → `swiftshader`; `PX_GPU`가 있으면 먼저) | `--json`, `--cpu`(Chrome·GPU 생략) |
| `pxa init [dir]` [M1] | 워크스페이스 생성(기존 파일 유지), 엔진 고정 복사, 시작 스타일, `.gitignore` | `--unity <Assets 기준 출력 폴더>`, [S3] `--update-engine` (엔진 다시 고정 + `engine.hash` 갱신) |
| `pxa new <type> <id>` [M1: character] | 스펙 템플릿 생성. 이미 있으면 exit 4 | `--style` |
| `pxa build [<id>…] \| --all` [M1] | 렌더→게이트→PNG→manifest. 미리보기는 만들지 않음. [M4] 입력·출력이 그대로면 건너뜀 (`up to date`, §8.1) | `--force`, `--adopt`, `--no-write`(dry), `--json`, [M4] `--rebuild`(건너뛰지 않음). ~~`--renderer`, `--gpu`~~ (M3) |
| `pxa check <id>` [M1] | 게이트만 (출력 없음, `build/<id>.report.json`은 씀) | `--json`, `--strict-visual`(P1) |
| `pxa preview <id>` [M1] | `build/<id>.preview.png`: 위 1×, 아래 `--scale`×(기본 4), 체커 배경. ffmpeg가 있으면 `build/<id>.preview.gif` (24 fps 타임라인, 행마다 자기 clip의 fps·dur로 재생) | `--scale`, `--no-gif` |
| `pxa engine status` [M4] | 고정 엔진(버전·해시·`engine.hash` 일치 여부) 대 현재 pixelcore 스킬(임시 폴더에 고정해 해시), 파일 차이(changed/added/removed), manifest `generator.engineHash`가 고정 엔진과 다른 에셋과 빌드 안 된 에셋. 아무것도 쓰지 않음 | `--json` |
| `pxa engine update [<id>…]` [M4] | 임시 복사본(스펙·스타일·에셋, 출력은 `build/out`)에 스킬 엔진을 고정해 빌드 → 현재 출력과 픽셀 비교: 시트는 스프라이트 이름별 rect 바이트·크기·pivot (`same`/`differs`, changed/added/removed), 장면은 텍스처별. sourceHash가 다르면 `stale`, 출력 없으면 `not built`. 엔진이 같으면 `current`(비교 없음). 실패한 에셋이 있으면 exit 1, `--accept` 거부. id를 주면 그 에셋만 확인하고 재고정한다 (전부 확인하려면 id 없이) | `--accept`(재고정 = `init --update-engine`), `--json` |
| `pxa clean` (미구현) | 캐시와 build/ 정리 | |

- 공통 옵션 [M1]: `-C <workspace>`(기본: 현재 폴더에서 위로 `pxa.project.json` 탐색), `--help`, `--version`. `--json`과 함께 쓰면 help·version도 JSON 1개(`{ ok, help }`, `{ ok, version }`)를 낸다 (E-29).
- 모든 명령은 시작할 때 Node ≥ 22를 확인한다 (아니면 exit 3; help·version 제외).
- `pxa new --style <id>`는 id 형식을 검사한다 (exit 2). `pxa init`은 기존 `pxa.project.json`이 JSON·스키마 오류면 고치지 않고 exit 2.
- 다중 에셋: 에셋 하나의 쓰기 실패(디스크, 잠금, 폴더 자리에 파일)는 그 에셋만 `status: "write failed"`, `exit: 3`으로 기록하고 나머지를 계속 빌드한다. `--json` 결과의 모양은 성공·실패 모두 같다 (E-22).

- 종료코드: `0` 성공 · `1` 게이트 실패 또는 렌더 실패 · `2` 사용법·스키마 오류 · `3` 환경 오류(Chrome/GPU 없음, 고정 엔진 없음, Node < 22) · `4` 출력 충돌(사람이 수정한 파일 보호, §8; 이미 있는 스펙에 `new`).
- [M1] 여러 에셋을 빌드하면 에셋마다 결과를 내고, 전체 종료코드는 우선순위 **3 > 2 > 4 > 1 > 0** 중 가장 앞의 것이다. 한 에셋이 실패해도 나머지는 빌드한다.
- [M1] 스키마 오류 메시지는 경로를 포함한다: `assets/hero/asset.json: animations[0].motion.kind: must be one of …`. 메시지·리포트·manifest에 절대 경로를 쓰지 않는다.
- 표준출력: 요약 ≤ 10줄. `--json`이면 표준출력에 JSON 1개만.

## 8. 덮어쓰기 안전 규칙
- PNG는 이전 manifest의 `texture.sha256`과 현재 파일이 일치할 때만 덮어쓴다. manifest 자체는 **정규화 비교**한다 (LF 정규화 + 정규 JSON). Windows의 git autocrlf가 줄바꿈만 바꾼 것을 사람의 수정으로 오인하지 않기 위해서다. 불일치면 사람이 수정한 것으로 보고 exit 4.
- [M1 구현] manifest의 `integrity` = `integrity` 필드를 뺀 manifest의 정규 JSON sha256. 기존 manifest를 파싱해 다시 계산한 값이 `integrity`와 같으면 pxa가 쓴 그대로다 (줄바꿈·공백 변경에 무관, 테스트로 확인). 다르면 손으로 고친 것 → exit 4 (`--force`만 통과, `--adopt`로는 안 됨). **manifest가 있는데 JSON으로 읽히지 않으면 손상으로 보고 exit 4, `--force`만 통과**하며 메시지는 그 manifest 경로를 쓴다 (E-20; `--adopt`는 pxa가 쓰지 않은 파일 전용). 출력 상태: `new` `updated` `unchanged`(바이트 동일, 쓰지 않음) `forced` `adopted` `conflict` `write failed` `not written (dry run)` `not written (gate failed)` (실패 시 `spec error` `render failed` `environment error`).
- [M1] 쓰기 순서: PNG를 먼저, manifest를 나중에 원자적으로 쓴다 (숨김 임시 파일 `.<file>.<pid>.tmp` → rename; ~~`<file>.<pid>.pxa-tmp`~~ 는 Unity가 import할 수 있어 대체, E-24). 임시 파일은 `exit`·SIGINT(→ exit 130)·SIGTERM(→ exit 143)에서 지운다. `.gitignore`는 `.*.tmp`. 중간에 끊기면 manifest가 옛 PNG 해시를 가리키므로 다음 빌드가 PNG 수정으로 보고 멈춘다 → 사람이 확인 후 `--force`.
- 첫 빌드 때 출력 폴더에 같은 이름의 파일이 이미 있으면 거부한다 (`--adopt`로 현재 파일을 인수한 뒤 덮어씀). `--force`는 모든 보호를 무시한다.
- [M4] 출력 상태 `up to date`: §8.1에 따라 렌더하지 않은 에셋 (게이트 없음, 리포트를 다시 쓰지 않음).
- 손 보정 흐름 (P1): 사람이 PNG를 고친 경우 `pxa keep <id>` → 스펙에 `locked: true`와 보정본 해시를 기록 → 이후 빌드에서 건너뛰고 경고만 출력. 스펙을 다시 바꿀 때 보정을 버릴지 묻는다.
- Unity 프로젝트에 `*.pxa.json text eol=lf`를 넣은 `.gitattributes`를 권장한다 (`pxa init`이 안내).
- `.anim`, `.meta`는 CLI가 쓰지 않는다 (Unity 패키지 담당).
- Windows에서 rename이 EPERM/EBUSY로 실패할 수 있다 (Unity·백신이 파일을 잡고 있는 경우). 짧은 지수 백오프로 재시도한다. 임시 파일은 `process.on('exit')`에서 정리한다. upstream `harness.launch()`는 SIGINT/SIGTERM 핸들러에서 `process.exit`를 호출하므로 (harness.mjs:142-149) try/finally에 기대지 않는다.

### 8.1 증분 빌드 (M4, 2026-12-07)
- 입력 키 = jsonHash `{ v: 1, id, type, source: sourceHash, engine: 고정 엔진 해시, pxa: skills/pxa/scripts 전체 파일의 LF 정규화 해시, defaults: pxa.project.json defaults, out: 워크스페이스 기준 출력 폴더 }`. sourceHash는 manifest의 것과 같다 (notes 뺀 스펙, 스타일, 모듈·페이지 파일; `light.from` 소품은 장면 sourceHash 포함).
- 기록 `.pxa/cache/build/<id>.json` = `{ key, type, renderer, outputs: [{ file, sha256 }], size, rows, frames }`. 상태 `new` `updated` `unchanged` `forced` `adopted`인 성공 빌드 뒤에만 쓴다. 워크스페이스 로컬(`.pxa/cache/`는 무시 대상)이고 manifest 계약은 바뀌지 않는다. 새 clone은 한 번 렌더한다 (`unchanged`).
- 건너뜀 조건: 키가 같고 기록된 출력 파일이 모두 있으며 sha256이 같고, 마지막 `build/<id>.report.json`이 실패(`ok: false`)가 아니다 (기록 뒤 실패한 빌드·check가 있었으면 렌더해 리포트를 출력과 맞춘다). 렌더 뒤 입력 키를 다시 계산해 렌더 중에 스펙이 바뀌었으면 기록하지 않는다. 건너뛸 때도 고정 엔진이 `engine.hash`와 다르면 경고한다. 출력이 지워졌거나 손수정됐으면 렌더한다 (손수정은 §8대로 exit 4). 스펙 읽기 오류면 키가 없으므로 렌더해서 오류를 보고한다.
- `--rebuild`·`--force`는 건너뛰지 않는다. `check`, `--no-write`는 항상 렌더한다. GPU 백엔드·브라우저·환경 변수는 입력이 아니다 (바꾼 뒤 `--rebuild`).
- 한 에셋이라도 건너뛰면 roster 전체 품질 항목(Q9)은 측정하지 않는다.

---

## 10. ~~S0 이후 추가 필드~~ → 본문 통합 (M1, 2026-12-07)
- `proportion`, `bloom` → §3, §4.1. manifest `alpha` → `texture.alpha` (§5). Unity importer는 `soft`이면 alphaIsTransparency를 유지한다 (M2/M3).
- `11` §5의 9건: #1 호흡 px → §4.2 stand · #2 keys P0 → §4.2 · #3 행마다 새 리그·사용자 상태 초기화 → §4.2 · #4 셀 크기·fits-cell → §4.1, §6 · #5 정면 머리카락·quadruped 경고 → §4.2 · #6 flip 1px → §1, §4.2 (D-16 = 문서화, `drawn` 선택 가능) · #7 border 값 → §5.1 · #8 UI `fillAlpha` 1 강제, 버튼 반투명 그림자 줄 처리, press 상태 셀 높이 h+1 → **UI 타입(M4)에서 반영, 미구현** · #9 타일은 주기 있는 패턴만 → **P2, 미구현**.

## 11. S1 확정 사항 (2026-12-07, `12_S1_RESULTS.md`) → §5.1에 통합
- Unity internalID = `spriteID.GetHashCode()` → 씬·프리팹·clip 참조의 localFileID. 에셋 id와 스프라이트 이름을 고정하면 Library 삭제나 .meta 재생성 뒤에도 fileID가 같다 (S1 a–h, k). **스프라이트 이름을 바꾸면 새 fileID가 된다** (기존 참조는 Missing). 이것을 계약으로 둔다 (§5.1 "스파이크로 확인" 문구를 대체).
- 게임 프로젝트는 PNG의 `.meta`를 반드시 VCS에 커밋한다 (internalID와 nameFileIdTable이 저장되는 곳).
- 삭제된 프레임 이름은 nameFileIdTable에 남긴다. 같은 이름을 다시 추가하면 같은 fileID로 복구된다 (S1-d).

## 12. M1 구현 결정 기록 (2026-12-07)

구현 중 문서에 없던 것을 정하거나 문서와 다르게 한 것. 바꾸려면 이 표와 테스트를 같이 고친다.

| # | 결정 | 이유 | 대안 |
|---|---|---|---|
| E-01 | `facing.flip`: ~~`unity`~~ → `runtime` | core 계약(manifest, 스펙)에 특정 게임 엔진 이름을 두지 않는다 (04 §10 core/adapter) | `unity` 유지 + 별칭 |
| E-02 | view 세그먼트는 `views`를 선언했을 때만 | 횡스크롤 에셋 이름을 짧게 (`hero__idle__0`). 대신 나중에 선언하면 이름이 바뀌어 참조가 끊긴다 → spec.md에 경고 | 항상 view 세그먼트 |
| E-03 | 프레임 자동 중복 제거 없음 (스프라이트 i = 프레임 i) | 이름·fileID가 프레임 내용에 따라 바뀌지 않게. 홀드는 `dur`로 명시 | 같은 픽셀 셀 병합 |
| E-04 | manifest `integrity` 자기 해시 | §8의 "정규화 비교"를 파일 하나로 판정. autocrlf 무관 | 별도 상태 파일 |
| E-05 | 애니메이션 항목에 `clip`, 최상위 `lighting`, `texture.alpha` | Unity clip = 시트의 행. 조명·알파 방식을 importer가 분기 | name+view+facing 조합을 importer가 계산 |
| E-06 | `unity` 블록이 없으면 출력은 `build/out` | Unity 없이 core만 쓰는 경우 | init에서 unity 필수 |
| E-07 | 엔진 고정 도구는 `png.mjs`만 | CPU 경로만 구현. GPU 도구는 M3에서 고정 (그때 engineHash가 바뀌고 골든 재확인) | 지금 모두 복사 |
| E-08 | 저장소 예제(`examples/sd-hero`)는 `.pxa`를 커밋하지 않음 | upstream 복사본의 중복 방지. 테스트는 임시 폴더에서 `init` 후 빌드 | 예제에 엔진 포함 |
| E-09 | 행마다 새 리그 + `setFrame`, 결정론 게이트가 행 순서를 섞어 다시 렌더 | 순서 독립을 빌드마다 검사 | 테스트에서만 검사 |
| E-10 | `doctor`는 `--cpu` 없이 Chrome·GPU를 필수로 본다 | M3 GPU 경로 준비. CPU만 쓰면 `--cpu` | GPU 선택 사항 |
| E-11 | 키 필드 `flash` (~~`tint`~~), `run`/`climb`/`states`는 side 전용 | 플래시는 흰색 혼합 + 외곽선 유지 하나로 충분. createStates 포즈는 측면용 | 임의 색 tint |
| E-12 | `pxa build`는 미리보기를 만들지 않음 | 빌드를 빠르고 결정적으로. 미리보기는 `pxa preview` | 빌드마다 미리보기 |
| E-13 | SD 프리셋 biped `H 28, head 0.5, build 1.3, hem 0.3` | 6개 변형 시각 비교. head 0.55·H 24는 pivot-stable 실패, `hairLen 0.05`는 정면 얼굴 가림 | head 0.44 (SD 느낌 약함) |
| E-14 | 다중 에셋 종료코드 우선순위 3 > 2 > 4 > 1 | 환경·사용법 오류를 먼저 고치게 | 첫 실패 코드 |
| E-15 | `body.options`에 명시한 `#rrggbb`는 팔레트 게이트 허용 색 | plan의 눈 하이라이트 등 의도한 색 | 스타일 ramp에 추가 강제 |

### 12.1 독립 리뷰 반영 (2026-12-07, M1 수정)

| # | 결정 | 이유 |
|---|---|---|
| E-16 | 커스텀 모듈: 상대 import만 허용·재귀 검사, 금지어(점·대괄호, `Date()`, `new Date`, `performance.now`, `crypto` 난수)를 모든 파일에 적용, 모든 파일을 `sourceHash`에 포함 | helper 파일의 `Math.random()`이 통과해 빌드마다 픽셀이 바뀌던 결함 |
| E-17 | 렌더 패스마다 모듈 새 인스턴스(`?pxa-fresh=<n>` + resolve 훅으로 하위 import까지) | 로드 시점 난수·상태를 결정론 게이트로 잡기 |
| E-18 | 모든 메시지·리포트·`--json` 출력 경로 치환 (`<workspace>`, `<engine>`, `<pxa>`, `~`, `<path>`) | 렌더 실패 메시지에 절대 경로가 새던 결함 |
| E-19 | 고정 엔진 import 실패 = exit 3 (메시지 치환) | 손상된 `.pxa/engine`이 exit 1(게이트)로 보이던 결함 |
| E-20 | 읽을 수 없는 manifest = exit 4, `--force`만 통과 | `--adopt`가 손상된 manifest를 덮어쓰던 결함 |
| E-21 | `..`는 `unity.assetsRoot`에만, 출력 폴더는 Assets(또는 워크스페이스) 안 | 출력이 프로젝트 밖으로 나갈 수 있던 결함 |
| E-22 | 에셋별 쓰기 실패 = `write failed`, exit 3, 나머지 계속 | 쓰기 오류 하나가 다중 빌드 전체를 중단하던 결함 |
| E-23 | 해시 = 압축 정규 JSON(JCS 방식) sha256. 보기 좋은 형식은 표시 전용 | integrity·sourceHash가 출력 포매터에 의존 → C# importer가 재현 불가. **integrity·sourceHash 값이 바뀜** (골든 갱신, 픽셀 해시는 그대로) |
| E-24 | 임시 파일 `.<file>.<pid>.tmp` (숨김), SIGINT/SIGTERM 정리 후 130/143 | Unity가 `*.pxa-tmp`를 import할 수 있음 |
| E-25 | `pxa check`·실패 시에도 리포트 작성 | 05 §7과 구현 불일치 |
| E-26 | GIF = `build/<id>.preview.gif` | 계약과 구현(`build/<id>.gif`) 불일치 |
| E-27 | `pivot.y` 2..h−1 | h는 발 행이 테두리에 닿음 |
| E-28 | 무시되던 필드는 exit 2: `motion.parts`는 stand/walk/keys만, `motion.tail`은 quadruped stand/walk만 | 조용히 무시되던 입력 |
| E-29 | 모든 명령 Node ≥ 22 확인(exit 3), `--json`이면 help·version도 JSON, CLI 진입 판정은 realpath 비교(심볼릭 링크·정션) | 리뷰 지적 |
| E-30 | Unity 패키지 `.meta` 커밋, GUID = md5(저장소 상대 POSIX 경로). 생성·검사 `tools/unity-meta.mjs [--check]` | git URL 설치 패키지는 읽기 전용이라 Unity가 .meta를 만들 수 없음. 파일 이동 시 GUID가 바뀌므로 참조 전에 위치 확정 |
| E-31 | check-public: 자리표시 예외는 드라이브/Users 바로 뒤의 `<…>`·`…`만, WSL `/mnt/<d>/…`·UNC 검사, PNG 텍스트 청크 검사, `check-public: allow`는 `skills/pxa/test/`·`tools/`에서만 (info로 표시) | 실제 사용자명이 예외로 빠질 수 있던 결함 |
| E-32 | manifest의 모든 숫자는 유한하고 \|x\| < 1e15. 벗어나면 CLI가 manifest를 만들지 않는다 (exit 2, `pack.mjs` `checkManifestNumbers`) | 해시 입력의 ECMAScript 숫자 표기를 다른 언어 importer(C#)가 큰 수·지수 표기 경계 없이 재현하게. Unity importer는 ECMAScript Number::toString을 정확히 구현하되 이 범위를 전제로 테스트한다 (07 §10.5 M-16, 2026-12-07 M2 리뷰) |

### 12.2 S3 캐릭터 품질 (2026-12-07, D-22 범위 B, `14_S3_CHARACTER_QUALITY.md`)

| # | 결정 | 이유 | 대안 |
|---|---|---|---|
| E-33 | `proportion` 품질 단계 `stardew`(H 28, head 0.44) · `dave`(H 48, head 0.31): upstream `body.js` opt-in 옵션(UPSTREAM.md "Local patches" `1ec5dac`)을 켠 biped 프리셋. quadruped dave는 `L 36` 잠정 | 14 §4.1 T2·T4 시제품. sd·normal 값은 그대로 | 에셋마다 옵션 직접 지정 |
| E-34 | 색조 이동 ramp `base` 생성은 pxa(`color.mjs`, OKLCH)에서. 생성 색은 `rampFrom`을 거치지 않음 | 정확한 단계 색(중간 단계 = base)과 팔레트 고정 | upstream `rampFrom` 1-anchor 모드 (색조 이동 없음) |
| E-35 | 유채색 외곽선은 렌더 후 셀 후처리: 실루엣의 외곽선색·최암 단계 픽셀 → 인접 재질 ramp[0] (selective: 광원 쪽 ramp[1]). ramp에 없는 색 옆은 잉크 유지. `ink`이면 기존 경로 그대로 | 팔레트 게이트 유지(스냅 불필요: ramp 색만 씀), 기존 골든 불변 | figure kit 안에서 재질별 외곽선 (upstream 큰 변경) |
| E-36 | 품질 옵션은 `body.options`에 노출하고 범위 검사, `face` 객체 허용 (`#rrggbb`는 팔레트 허용색, E-15) | 프리셋 일부만 바꾸는 에셋 | 프리셋 전용 |
| E-37 | `lone-px` 경고는 8-이웃 기준 | 4-이웃은 대각선 1 px 선의 계단을 고아로 셈 (14 결론 6) | 외곽선 제외 4-이웃 |
| E-38 | `pxa init --update-engine`: 고정 엔진을 현재 upstream으로 다시 복사하고 `engine.hash` 갱신 | 패치된 엔진을 기존 게임 워크스페이스에 의도적으로 반영 | `.pxa/engine` 삭제 후 init |

### 12.3 품질 목표 다듬기 (2026-12-07, D-24, `15_QUALITY_BAR.md`)

| ID | 결정 | 이유 | 대안 |
|---|---|---|---|
| E-39 | 스타일 `tier`(hi/lo) + `proportion`(chibi/stylized/normal), 기본 hi + stylized. 프리셋 = 등급 옵션 + 비율 옵션. `sd`·`normal`(tier 없음)은 이전 프리셋 그대로(ink), `stardew` → lo+chibi, `dave` → hi+stylized, 모두 경고. tier와 이전 값을 같이 쓰면 오류 | 등급(도트 품질)과 체형을 분리 (D-24). 기존 워크스페이스는 그대로 렌더 | 이전 값 즉시 제거 |
| E-40 | 어떤 프리셋도 `belly`를 켜지 않음. 체형·머리·의상은 에셋 `body.options` | "데이브급" = 품질 등급 | 체형 프리셋 |
| E-41 | 빌드 리포트 `quality` (Q1–Q10, `15` §2), 미달은 경고. Q9는 한 번에 빌드한 같은 등급끼리만 | 기준 확정 전 측정부터 (15 §6) | 즉시 게이트 |
| E-42 | 키 필드 `handsZ`(정면 손 깊이), plan 키 필드, run의 front/back, hi에서 머리·치맛단 1프레임 지연 | 정면 공격이 얼굴을 가리지 않게, 2차 모션 (15 §3) | 정면 공격 금지 |
| E-43 | 고정 엔진 버전 `<upstream>+pxa.<n>` (n = 들어 있는 로컬 패치 수, `engine.mjs` `LOCAL_PATCHES` = UPSTREAM.md 표), 고정 엔진 README에 패치 목록. `--update-engine`은 `.pxa-old`로 원자적 교체 | manifest의 `generator.engine`만 보고 패치 여부를 알 수 있게. 교체 중 실패해도 엔진이 사라지지 않게 | 해시만 기록 |
| E-44 | 옵션 조합 경고(효과 없는 조합)와 눈 클리핑(피부 밖 눈 px 없음) | 조용히 무시되는 옵션 방지 | 스키마 오류 |
| E-45 | (E-39 수정, 리뷰 옵션 A) `tier`·`proportion` 둘 다 없는 스타일 = 이전 기본값 `sd` + 폐기 경고. legacy 스타일의 칼은 이전 z=0 경로. 새 템플릿은 둘 다 명시 | D-24 이전 워크스페이스가 다시 빌드해도 같은 스프라이트 (`1ec5dac` 출력 해시로 검증) | hi + stylized로 읽기 (출력이 조용히 바뀜) |
| E-46 | check-public: 병합 커밋은 `git merge-tree --write-tree` 자동 병합 결과와 다를 때만 악성 병합 | 깨끗한 upstream 동기화가 오탐되지 않게 | 어느 부모에도 없는 내용 (오탐) |
| E-47 | Q1 = (엉덩이 − 다리 반지름) / 발바닥~머리카락 꼭대기 (모자·무기 제외), 프리셋 legLen 상향. Q9 = view별 stand 0프레임, 같은 view끼리, 동률은 작은 id, `build --all`에서만 (부분 빌드는 이전 값 `measured: false`) | 측정이 그림과 일치, 빌드 순서·부분 빌드에 무관 | 엉덩이 / 머리 꼭대기, 정면만 |
| E-48 | hueRamp는 반올림 뒤 단계를 밝기 방향으로 밀어 겹침·역전 제거, 여지가 없으면(순흑·순백) 스타일 경고. 외곽선 패스 끝에 1 px 외곽선 계단 정리(외곽선 톤만 씀). glint가 있으면 흰자는 glint 옆 (P16) | 깨끗한 ramp, Q5 | 그대로 두고 경고만 |
| E-49 | `--update-engine`: 끊긴 교체(`engine` 없음 + `.pxa-old`)를 먼저 복구, 모든 rename 실패가 PxaError이고 메시지가 실제 상태를 말함 | 중단·잠금 뒤에도 엔진이 사라지지 않음 | 수동 복구 안내 |


### 12.4 애니메이션 2차 (2026-12-07, D-26 접근 B, `17_ANIMATION_REFERENCE.md`)

| ID | 결정 | 이유 | 대안 |
|---|---|---|---|
| E-50 | 키 필드 `smear` (0..1, 무기 표시 키만): 한 프레임 전 칼끝 → 현재 칼끝을 어깨 중심 호(화면 평면, 위로 도는 쪽)로 잇는 초승달, 칼 램프의 밝은 3단계. 1 = 전체 호, < 1 = 두 프레임 전부터 가는 꼬리. 정면·후면은 몸 뒤에 그림 | 레퍼런스 공격 가독성 (스미어 1–2프레임, 폭 0.9–1.5 H), 정면에서 얼굴 가림 금지 | 별도 이펙트 스프라이트 |
| E-51 | 칼은 실제 손 위치(팔 길이로 잘린 위치)에서 시작 | 손이 닿지 않는 키 목표에서 칼이 손과 떨어져 보이던 문제 | 키 값 제한 |
| E-52 | `motion.durs` (stand / walk / run / climb, 프레임당 tick 1..64, 길이 = frames). keys·states는 각 키 `dur` | 극점 보유 (대기 200/200/400 ms), manifest 프레임별 dur는 이미 지원 | 균등 고정 |
| E-53 | run `air` (0..12 px): 발이 바뀌는 사이 몸 전체가 뜸 | 측면 체공 4–6 px | upstream run BOB 변경 |
| E-54 | 걷기 모션 옵션 `walkBob` `headLag` `hairLag` `swingFront` `sway` (upstream P17, opt-in, 프리셋 hi/lo가 사용), hi 걷기는 걸음마다 고개 끄덕임 (`nod`) | bob 2 px, 머리 1프레임 지연, 정면 팔·어깨, 머리 잔차 0.08–0.31 | 커스텀 모듈 |
| E-55 | `outlineMode: "material"` (외곽선 고리 없음, 안쪽 톤 / 빛 반대쪽 한 단계 어둡게) 추가, hi 기본값은 `selective` 유지 | 데이브식 외곽 밝기비 0.9–1.0. 밝은 배경에서 얼굴·손 가장자리가 배경에 묻혀 기본값으로는 채택 안 함 (`spikes/s3/previews/pass2-outline-selective-vs-material.png`) | hi 기본값 교체 |
| E-56 | 빌드 리포트 Q11–Q13 (걷기 주기·bob·보폭, 스미어 폭, 머리 변화), 레퍼런스 측정과 같은 정의, 미달은 경고 | 움직임 품질을 숫자로 유지 | 육안만 |
| E-57 | 걷기 자세 옵션 `upright` (곧은 다리·접지 순간 곧게·엉덩이가 bob을 정수 px로), `tilt` (정면·후면 반대 기울기 px), 걷기 보폭 `motion.stride` (반보폭 / 키, 0.1–0.3, tier 기본 0.19, legacy 0.18). upstream P20, opt-in, 프리셋 hi·lo | 2차 측면 걷기가 웅크린 자세로 읽힘 (`17` §4.5) | 프리셋만 조정 (무릎 굽힘이 다리 뼈 길이에서 나와 불가) |
| E-58 | `steadyShade`: 몸통 파트에 figure 파트 옵션 `formThrough` (빛 행진이 앞 파트를 건너감, 2칸 안 앞 파트는 1단계 가림). figure.js 기본 false | 달리기 셔츠 음영이 팔에 따라 깜빡임 (몸통 톤 변화 0.43 → 0.36) | 몸통 음영 고정(형태 무시), 팔 가림 제거 |
| E-59 | `poseFolds` (hi): 당김 주름·능선·밑단 빛이 팔 흔들기와 앞 다리 쪽을 따라감. 정면·후면 스미어는 머리 위 기둥에 닿는 쪽을 버리고 칼 쪽 호만 | 옷이 포즈를 따라 움직이게, 정면 스미어가 머리 꼭대기와 겹침 | 주름 고정(기존 `folds`), 스미어를 머리 뒤로 반투명 |

## 13. 장면 계약 `pxa-scene` (M3, 2026-12-07)

구현: `skills/pxa/scripts/lib/scene*.mjs`, 스키마 `skills/pxa/schema/scene.schema.json`, Unity `PxaSceneImport.cs`.
배경: `16_S2_SCENE_RESULTS.md` (S2 스파이크, D-27 fx = over).

### 13.1 스펙 `assets/<id>/asset.json` (`"type": "scene"`)

| 필드 | 뜻 |
|---|---|
| `size` [w, h], `module` | 장면 크기(px)와 페이지 모듈(`main.js`, 같은 폴더). 페이지는 pixelcore 페이지 계약 `window.__px`를 따른다 |
| `loop` {seconds, fps} | 루프 길이. N = seconds × fps 프레임, t = T가 t = 0과 같아야 한다 (seam 게이트). 생략 = 정적 배경 (§13.4) |
| `ppu`, `padding` | Unity PPU, 시트 셀 사이 px |
| `movers[]` {id, steps?, parallax?, influence?, notes?} | 움직이는 물체(장면의 batch / 그린 레이어 이름). `steps` = 루프당 다른 그림 수, `influence` {min} = 정적 레이어에 주는 빛·그림자 변화 시트(|Δ| ≥ min), false = 없음 |
| `fx[]` {id, z, mode over\|add\|add-linear, follows?, notes?} | 빛줄기·안개 같은 효과. 켜고 끈 차분으로 뽑는다. 기본 `over` (D-27). `follows` = 빛 id (`lights` 필요): 빛의 밴드를 따르고 기본 모드 `add-linear` (E-81, D-30) |
| `gates` {maxRecomposeError, maxMemoryMB} | 기본 2 % / 64 MB |
| `scroll` {x} | 스크롤 장면: 카메라가 시작점에서 좌우로 x/2씩, 모두 x px(플레이 레이어 px) 움직인다 (§13.5) |
| `scale` {figure} | 놀이면에 선 1.75 m 사람의 px 높이. 이 장면의 빛으로 굽는 소품(`light.from`)의 `height`를 검사한다 (§14.4, E-80) |

### 13.2 출력

`<out>/<id>/<id>.pxa.json`과 요소마다 `<id>__<element>.png`. PNG를 먼저 쓰고 manifest를 마지막에 쓴다 (Unity가
반쯤 쓴 상태를 적용하지 않게). `build/<id>.recompose.png`는 엔진 대 재조립 비교 이미지 (커밋하지 않음).

| manifest 필드 | 내용 |
|---|---|
| `format` | `"pxa-scene"` (시트 manifest와 구분) |
| `generator`, `asset` {id, type "scene", sourceHash}, `lighting` "baked", `size`, `ppu`, `loop` {seconds, fps, frames} | 시트와 같은 뜻 |
| `textures[]` | {file, width, height, filter "point", alpha "binary", sha256, pixels, sprites[{name, id, rect, pivot [0,0]}]}. 스프라이트 id = md5(`pxa/<scene>/<name>`) |
| `layers[]` (그리는 순서) | {id, kind static\|mover\|influence\|fx, order, texture, parallax [x,y] (소수 4자리), depth [lo,hi] (depth 바이트), blend over\|add\|add-linear, light? (fx가 따르는 빛 id, E-81)}. static: `sprite`, `at`, `size`. 나머지: `cells[]`, `size`, `frames[{cell, dur, at}]` (cell −1 = 안 보임, dur 합 = loop.frames), influence는 `follows` |
| `palette`, `integrity` | 시트와 같은 규칙 (§5, E-04) |

이름: 정적 레이어는 엔진 레이어 이름, 이동체 앞뒤로 갈라진 정적 레이어는 `_back` / `_front`, 이동체·fx는 스펙 id,
빛 변화 시트는 `<mover>_light`. 셀 스프라이트 `<scene>__<element>__<k>`.

게이트: render-ok, deterministic(두 번 렌더 바이트 동일), static-stable, seam, recompose(평균 px 다름 ≤ 기준),
palette, texture-size, memory, names-unique, manifest-clean.

### 13.3 결정 (E-60~E-68)

E-57~E-59는 다른 작업용으로 비워 둔다.

| ID | 결정 | 이유 | 대안 |
|---|---|---|---|
| E-60 | 장면 분해는 upstream 패치 P18(layer id 뷰)·P19(렌더 마스크)로. 정적 px의 주인 = layer id, 가려진 px = 마스크 렌더 | S2의 depth 키 + 채우기는 근사였다. 마스크 렌더는 조명을 전체 장면으로 계산해 가려진 px도 실제 색 | depth 키 + fill 유지 |
| E-61 | 정지 굽기는 `lights.breath = 0` | 시간에 따라 변하는 조명은 정적 레이어에 굽힐 수 없다 (16 §1 조건 1) | 조명 시트 |
| E-62 | 이동체 앞뒤로 정적 레이어를 depth 구간으로 가른다 (`_back` / `_front`) | 바퀴가 같은 레이어의 집 앞·뒤에 있다 | 이동체를 레이어 하나에 고정 |
| E-63 | fx는 over(최종 색 알파), 빛 변화 시트도 over | D-27. Linear 프로젝트에서 add·multiply는 8 % 틀어진다 | add / multiply |
| E-64 | 셀은 고정 사각형, 합친 상자가 가장 큰 프레임 상자의 4배를 넘으면 프레임별로 자르고 위치를 `at`으로. 같은 셀은 해시로 합친다 | 메모리 (갈매기, 연기) | 항상 전체 크기 |
| E-65 | 정렬 키 = depth lo, 동률이면 static < mover < fx < influence | 엔진 합성 순서와 같게 | 스펙 순서 |
| E-66 | fx·influence의 parallax = 그 px 아래 가장 가까운 정적 요소 (예외: `follows` fx는 그 빛의 parallax, E-81). batch 이동체는 [1,1], 그린 레이어 이동체는 레이어 값 | 엔진이 fx에 parallax를 주지 않는다 | 스펙 필수 |
| E-67 | Unity: 텍스처마다 합성 시트 manifest로 `PxaTextureImport` 재사용, 프리팹은 root → 요소 → `sprite`, clip 하나 + controller 하나, 이름으로 찾아 제자리 갱신, 사라진 요소는 비활성 | 시트와 같은 ID 규칙, 사용자가 붙인 것 보존 | 요소마다 clip |
| E-68 | 패럴랙스는 런타임 컴포넌트 `PxaSceneParallax` (오프셋 = 카메라 이동 × (1 − p), 1/ppu 스냅) | 데이터만으로는 움직일 수 없다. 패키지의 유일한 런타임 코드 | 사용자 스크립트에 맡김 |
| E-69 | createStates `runReach` (tier 달리기 다리 뻗음), `upright` 측면 걷기 어깨를 척추 쪽으로, `poseFolds` 무릎 빛. upstream P21, opt-in | 3차 리뷰: 달리기 다리 덜 펴짐, 걷기 중간 프레임 몸통 굽어 보임, merchant Q6 | 웅크림만 줄이기(효과 작음), Q6 기준 완화(거부) |
| E-70 | 소품은 pxa가 띄우는 자체 페이지(`/__pxa/prop-page.js` + `/__pxa/prop.json`)에 에셋의 그리기 모듈만 얹는다. 선언형 `surfaces`(§4.3 초안)는 만들지 않음 | paintSurface API가 선언형 부분집합보다 넓고, 페이지·환경·키 알파를 pxa가 쥐어야 결정론과 게이트가 보장된다 | 선언형 surfaces, 에셋마다 전체 페이지 |
| E-71 | 소품 알파 = depth 뷰 키 (depth 바이트 0 = 하늘 = 투명), 이진 알파, bloom 끔 | 엔진 하늘을 빼는 가장 단순하고 정확한 방법 (S0 V-05·V-08) | 두 배경색 차분 (렌더 2배) |
| E-72 | 소품 조명 = 스타일 `light` 방향의 고정 key (`sheetEnv`: intensity·ambient·warm), 시간 변화는 모듈 `frame()`의 빛만 | 같은 스타일의 캐릭터와 같은 방향에서 빛이 온다 | 소품마다 자유 조명 |
| E-73 | 소품 출력 = `pxa-sheet` (§5, `generator.renderer` "gpu"), 스프라이트 `<id>__<anim>__<k>`, 애니메이션마다 clip | Unity 시트 Import를 그대로 재사용 (안정 id, clip, 재생성 규칙) | 소품 전용 manifest |
| E-74 | 정적 배경 = `loop` 없는 장면: N = 1, movers·fx 거부, manifest loop {0, 1, 1}. Unity는 clip·controller·Animator를 만들지 않고 `PxaSceneParallax`만 | 장면 분해·패럴랙스·Import를 그대로 쓴다 | 별도 `background` 타입 (§4.4) |
| E-75 | `pxa preview <scene>`은 엔진 렌더가 아닌 **재조립** 프레임(Unity가 재생할 것)을 보인다: 8프레임 + 요소 띠, GIF는 루프 전체 | 미리보기와 게임 화면이 같아야 한다. 재조립 오차는 `build/<id>.recompose.png` | 엔진 렌더 캡처 |
| E-76 | 스크롤 장면(`scroll.x`)은 페이지를 넓게 굽는다: 굽기 폭 = 뷰 + margin(pmax, x), 페이지는 `?width=`로 폭을 받는다. 측정 뒤 정적 요소마다 카메라가 닿는 열만 남긴다(폭 = 뷰 + margin(p, x), 가운데 정렬). margin(p, x) = p·x 올림 + 스냅 2 px, 짝수로 올림 | 레이어마다 필요한 폭이 parallax에 비례한다. 가운데 정렬이라 Unity 중심 배치(`size` 기준)가 그대로 맞는다 | 모든 레이어를 같은 폭으로(메모리 낭비), 엔진 `bakeScene` size(upstream 패치) |
| E-77 | 스크롤 게이트 `scroll-cover` (T0): Unity 오프셋 공식(Mathf.Round(d·(1 − p)), 짝수 쪽 반올림)으로 d = −h … +h (h = floor(x/2)) 9곳에서 (1) 뷰를 덮지 않는 px 0, (2) 정지 상태에서 뷰 옆 가장자리에 닿는 정적 요소는 그 쪽으로 그린 띠가 이동 끝까지 남아야 한다 (하늘이 뒤를 덮어도 언덕·땅 띠가 끊기면 실패; 실루엣이 가장자리 아래로 내려가는 것은 괜찮다). 미리보기 `build/<id>.scroll.png` = −x/2, 0, +x/2 세 장면 | "선언한 이동 안에서는 하늘 끝이 안 보인다"를 숫자로 보장 | Unity 스크린샷으로만 확인 |
| E-78 | 장면에 놓을 소품은 그 장면의 빛으로 굽는다 (`light.from`): 장면 페이지에서 LightEnv(설정한 값, 엔진 기본값 제외)·팔레트·프레임 조명을 읽고, 소품 페이지가 장면 전체 프레임을 렌더해 셀을 `light.at` 자리에서 잘라 낸다. 외곽선 없음, ppu = 장면 | 같은 빛·팔레트·톤 곡선·단위 k라야 장면 안에서 떠 보이지 않는다. 셀 크기 프레임에서는 같은 빛도 1.7배 밝았다 (점광 감쇠·solid 차이) | 스타일 key에 장면 값을 손으로 맞추기, 장면 페이지에 소품 주입 |
| E-79 | 접지 그림자 = 발 밑 타원(바닥 너비 × spread, 높이 0.3배), 팔레트에서 가장 어두운 색, 알파 2단(안 alpha, 테두리 alpha/2), over (D-27). `sprite`(시트에 `<id>__shadow` 스프라이트 하나, clip 없음, Unity에서 소품 아래로 정렬) 또는 `baked`(모든 프레임의 빈 px에) | over는 Unity Linear에서 Node와 같은 값. 같은 셀·pivot이라 자식 오브젝트를 겹치기만 하면 된다 | multiply 스프라이트, 그림자 없는 소품 |
| E-80 | 크기 힌트: 장면 `scale.figure` = 놀이면에 선 1.75 m 사람의 px 높이, 소품 `height`(m) → 기대 px = figure × height / 1.75. 게이트 `scale`(T1) ±12 % | "작아 보인다"를 숫자로 고정. 사람 높이는 캐릭터 셀(80 px, 그림 약 64 px)과 맞춘다 | ppu만 맞추기 (px 크기는 같아도 비율은 못 잡는다) |
| E-81 | fx `follows: "<빛 id>"` (opt-in, `lights` 필요): parallax = 그 빛의 parallax, manifest `light`, 기본 blend `add-linear` = 채널마다 `srgb8(lin(최종) − lin(뒤))` (뒤 = 그 fx를 끈 프레임), 재조립 `srgb8(lin(뒤) + lin(a))`. palette 게이트에서 빠짐 (add와 같음). 없는 빛 id는 사용 오류, `over`와 함께면 경고 | 빛에 속한 효과(램프 안개·불티)가 카메라 이동 때 빛과 함께 움직여야 한다. over는 배경까지 구워 배경과 함께만 움직일 수 있다 (D-30) | 빛 밴드로 over (구운 배경이 끌려감), 감마 add (Linear에서 8 % 틀림) |

### 13.4 정적 배경 (M3 2부, 2026-12-07)

`loop`를 빼면 정적 배경이다. 프레임 1장(t = 0), `movers`·`fx`가 있으면 스펙 오류. static-stable은 0.5 s 뒤와 비교하고
seam은 검사하지 않는다. manifest `loop` = {seconds 0, fps 1, frames 1}, 모든 요소가 `static`. 예제 `examples/scenes/assets/backdrop`
(6 레이어, 재조립 0.000 %, 1.8 MB, 빌드 약 4 s). 3부부터 이 예제는 `scroll: { x: 320 }`이다 (§13.5).

### 13.5 스크롤 장면 `scroll` (M3 3부, 2026-12-07)

`scroll: { x }` = 카메라가 시작 위치에서 왼쪽·오른쪽으로 x/2씩(합 x px, 플레이 레이어 px) 움직일 수 있다.

| 단계 | 내용 |
|---|---|
| 굽기 폭 | 첫 로드에서 레이어 parallax를 읽고(pmax = max(1, 하늘 뺀 레이어의 \|p\|), 2 이하만 허용) 폭 W' = 뷰 + margin(pmax, x)로 다시 로드한다. 페이지는 `?width=`로 폭을 받아 `setFrame(W', H)`·`bakeScene({ view: [W', H], size: [W', H] })`에 쓴다. 구도는 `OX = (W' − 뷰)/2`에서 시작하게 둔다 (`examples/scenes/assets/backdrop/main.js`). 굽기 폭 상한(크기 + margin(2, x))이 `maxTextureSize`를 넘으면 스펙 오류. 단위 k = min(w, h)/360이라 폭이 늘어도 px 크기는 같다 |
| 자르기 | 분해 뒤 정적 요소마다 열 [c0, c0 + w), w = 뷰 + margin(p, x), c0 = floor((W' − w)/2)만 남긴다. 창 밖에 전부 있으면 버리고 경고 |
| 게이트 | `scroll-cover` (E-77). 정지 상태 뷰 안에서 이미 끊긴 그림은 잡지 않는다 (카메라가 더하는 것만 본다). 페이지가 `width`를 무시하면 캡처 크기 오류(EXIT.USAGE)로 멈추며 그 이유를 말한다 |
| manifest | `size` = 굽기 폭 [W', H] (Unity 중심 배치 기준), 추가 필드 `view` [w, h], `scroll` {x}. Unity 파서는 모르는 키를 무시한다 |
| 미리보기 | `build/<id>.scroll.png`: 카메라 −x/2, 0, +x/2에서 본 뷰 (Unity `PxaSceneParallax`와 같은 오프셋) |

움직이는 요소(movers, fx)는 굽기 좌표 그대로다. 이동체가 있는 스크롤 장면은 3부에서 시험하지 않았다(gap). parallax를 읽으려고 뷰 폭으로 한 번 더 로드한다 (빌드당 로드 1회 추가).
예제 backdrop: W' = 994, 레이어 폭 sky 658 / range 722 / hills 782 / wood 862 / surface 962 / fore 994, 재조립 0.000 %,
2.1 MB. Unity 카메라 ±5 유닛(±160 px)에서 빈 곳 없음, 8 유닛(256 px, 선언 밖)에서는 끝이 보인다
(`spikes/m3/previews/backdrop_scroll_unity.png`).

### 13.6 장면 빛 `lights` (M5, 2026-12-08, D-28)

장면마다 opt-in. 스펙 `"lights": true` 또는 `{ "halo": "baked"|"runtime", "glow": true, "reach": 16, "notes" }`.
끄면(기본) manifest에 `halo`·`lights`·`glow` 키가 없고 출력은 바이트 단위로 이전과 같다 (harbour·workshop·backdrop
전체 30 fps 빌드로 확인: 50개 파일 0 바이트 차이). 켜도 `layers[]`와 그 PNG는 같다 (harbour·workshop 확인).
구현: `skills/pxa/scripts/lib/scene-lights.mjs`, 캡처 `scene-capture.mjs` (`hookLights`, `RUNTIME_HALO_ENV`).
upstream 패치 없음 (엔진 고정 버전 `0.2.0+pxa.8` 그대로).

| 추출 | 방법 |
|---|---|
| 빛 | 페이지가 프레임마다 부르는 `renderer.addLight`를 가로채 기록 (`PXH.lights`뿐 아니라 모든 빛). `renderer.begin`에서 프레임 목록을 비운다 |
| 발광 px | 엔진 디버그 뷰 `emissive`(뷰 4) 한 장: 발광 px = albedo × min(4·emissive, 1), 나머지는 한 가지 어두운 회색(가장 흔한 색) |
| 밴드 | 빛에서 `reach` px 안의 가장 가까운 발광 px의 정적 요소. 없으면 빛 자리의 보이는 정적 요소(가장 먼 요소 제외), 그것도 없으면 null(놀이면, parallax [1,1]) |
| 글로우 소유 | 정적 요소마다 발광 px를 8-연결 덩어리로 묶고, 덩어리는 같은 밴드에서 `reach` 안의 가장 가까운 빛에 속한다 |

manifest 추가 필드 (schema 1 그대로, 파서는 모르는 키를 무시: `view`/`scroll` 선례):

| 필드 | 내용 |
|---|---|
| `halo` | `"baked"` \| `"runtime"` |
| `lights[]` | {id, kind plain\|point\|spark\|glow, at [x,y] (scene px, 소수 2자리), layer (정적 요소 id \| null), parallax [x,y], color {space "linear", linear [r,g,b], srgb "#rrggbb"}, intensity, radius (px), soft?, important?, aspect?, gi?, glow [glow id], frames? [{dur, on, intensity?, at?}]} |
| `glow[]` | {id, of (정적 요소 id), light? (빛 id), order (= of의 order), texture, sprite, at, size, px}. 텍스처 `<scene>__<glow id>.png`, 스프라이트 하나 pivot [0,0] |

규칙: 빛 id = 빛의 `name` (`^[a-z][a-z0-9]*(_[a-z0-9]+)*$`, 48자 이하). 이름 없거나 맞지 않으면 `light<k>`, 같은 이름은
`<name>_2`, 둘 다 경고 (id가 바뀌면 Unity 참조가 끊긴다). `frames`는 루프 동안 켜짐·세기·자리가 바뀔 때만 있다
(dur 합 = loop.frames). 색·반경·종류가 루프 중 바뀌면 경고하고 첫 프레임 값을 쓴다. 글로우 id = `<요소>__glow`(빛 없는
발광) / `<요소>__glow__<빛>`. 글로우는 `layers[]`가 아닌 따로 된 `glow[]`라서 요소 order와 Unity sortingOrder가 바뀌지
않는다. 스크롤 장면은 글로우도 정적 요소와 같은 창으로 자른다 (px는 다시 세고, 남은 px가 없거나 요소가 빠진 글로우는
버린다. 밴드 요소가 빠진 빛은 놀이면으로). 값이 없거나 숫자가 아닌 세기·반경은 엔진 기본값(세기 1, 반경 64 × min(W, H)/360).
`lights`는 이 장면의 빛으로 굽는 소품의 해시(`lightHash`)에서 빠진다: 켜고 꺼도 소품은 다시 빌드되지 않는다. 단 `halo: "runtime"`
장면의 소품은 bloom 끔(`bloom.enabled` false)으로 굽고 해시에 그 표시가 붙어, halo를 바꾸면 다시 빌드된다 (D-31 (4)).
장면 스펙 `layout` `{ editable?, groups?, notes? }`는 Unity 장면 배치 편집기 데이터(D-32)라서 장면 `sourceHash`와 `lightHash`에서 모두 빠진다 (넣거나 바꿔도 다시 빌드하지 않음).

`halo`: `baked` = 엔진 bloom·후광을 레이어에 그대로 굽는다 (Unity 글로우 끔 = 지금 모습 그대로).
`runtime` = `env` {bloom.enabled false, lights.breath 0}으로 굽고 페이지에 URL 인자 `halo=runtime`을 넘긴다 (페이지가
직접 그린 후광을 뺄 수 있게). harbour 측정: 정적 px의 0.37 %(4,773 px, 램프·창 주변)가 바뀐다, 재조립 0.862 %.

예제: harbour = 빛 lamp(surface_front)·door·window(surface_back), 글로우 mid__glow 200 px(마을 창),
surface_back__glow__door 40, surface_front__glow__lamp 224 (window의 유리는 물레방아 집 벽 뒤라 글로우 없음).
workshop = 빛 8개, 글로우 12,552 px (뒤에서 비친 시계판 surface_1 12,280 px 포함: 엔진이 발광으로 칠한 면이다).
미리보기 `build/<id>.lights.png` = 프레임 0을 1/3 밝기로, 보이는 글로우 px는 원래 색으로, 빛마다 십자 + 반경/8 점선 원.

빛을 따르는 fx (D-30, E-81): fx에 `follows: "<빛 id>"`를 주면 그 fx의 parallax는 빛의 것, manifest 요소에 `light`, blend
`add-linear`. Unity는 `PxaSpriteAdd.mat`(가산, `_Intensity` 1, 글로우로 치지 않음)로 그린다. harbour: `halo: "runtime"` + `haze` fx
`follows: "lamp"` → haze parallax [1, 1] (전에는 E-66으로 sea 밴드 0.4375), 재조립 평균 1.04 % / 최대 1.08 % (게이트 통과).
480 × 270 추적 카메라에서 후광 중심 − 램프 유리 = x 0.0 / 0.6 / −0.3 px (왼쪽 끝 / 가운데 / 오른쪽 끝; 전: −57.9 / 0.5 / 50.1 px).

## 14. 소품 계약 `prop` (M3 2부, 2026-12-07)

구현: `skills/pxa/scripts/lib/prop.mjs`, 페이지 `skills/pxa/scripts/page/prop-page.js`, 스키마 `skills/pxa/schema/prop.schema.json`.

| 필드 | 뜻 |
|---|---|
| `size` [w, h] | 셀(px) = 페이지 뷰 크기 |
| `module` | 그리기 모듈 (기본 `prop.js`, 같은 폴더) |
| `style` | `styles/<style>.json` (캐릭터와 같은 검사): `light` 방향 = key light, 기본 ppu. 모듈 `env`가 해 방향을 바꿔도 페이지가 스타일 방향으로 되돌린다 |
| `pivot` | EDGE pivot [x, y] (기본 [floor(w/2), h − 2]) |
| `light` {intensity 0.75, ambient 0.34, warm 0.3} | 고정 key의 세기 |
| `animations[]` {name, frames 1, fps 8, loop true} | 생략 = `idle` 1장 |
| `ppu`, `padding`, `seed`, `notes` | 시트와 같음 (`notes`는 source hash에 안 들어감) |

모듈: `export const ramps` (팔레트), `export function paint(L, api)` (굽는 그림, z·occ·emis), 선택 `frame(r, t, api)`
(프레임마다 `r.batch` / `r.fx` / `r.addLight`), 선택 `env` (LightEnv 덮어쓰기). `api` = {PX, W, H, anim, frames, T, key,
z (Z.ACTOR), cycle(t, n, ph), step(t)}. 금지 호출(Math.random, Date 등)은 시트 모듈과 같고, 폴더의 모든 파일(하위 폴더 포함)을 검사·해시한다.

출력: 시트와 같은 `<id>.png` + `<id>.pxa.json` (§5, format `pxa-sheet`, view `side`, facing right·flip runtime, `generator.gpu` = 백엔드).
게이트: render-ok, deterministic, seam(루프 t = T와 0), not-empty, fits-cell(셀 테두리 1 px 비움), palette(모듈 램프 밖 색,
256색; 램프가 없으면 경고), frames-differ(경고), manifest-clean. `pxa preview <prop>` = 시트(1× + n×) + GIF.
4부부터 `api`에 `outline(L, color?)`(외곽선이 꺼져 있으면 아무것도 안 함), `occ`(장면 빛에서 255), `scene`이 더해졌다.

### 14.4 장면의 빛으로 굽는 소품 (M3 4부, 2026-12-07)

장면에 놓을 소품이 그 장면 소속으로 보이게 한다. 기본(필드 없음)은 지금까지와 같은 단독 소품이다 (6개 예제 중 lamp·sign·plant는
바이트 단위로 같은 PNG).

| 필드 | 뜻 |
|---|---|
| `light.from` | 같은 작업 폴더의 장면 id. 그 장면의 LightEnv(해·ambient·fog·toe·grade)와 팔레트로 렌더한다. 모듈 `env`는 쓰지 않고, `light.intensity/ambient/warm`은 스펙 오류. ppu = 장면 ppu (다른 값을 쓰면 스펙 오류). `api.key` = 장면 해 방향 |
| `light.at` [x, y] | 소품 pivot이 장면 뷰(카메라 0)의 어디에 서는지. 그 자리에 닿는 장면 조명(등불)을 매 프레임 같은 위치에 둔다. 셀이 장면 밖으로 나가면 스펙 오류. 생략하면 등불 없이 env만 |
| `light.palette` | `scene`(기본, 장면 팔레트만) \| `both`(+ 모듈 램프, 256색 이하) |
| `outline` | `style` \| `none`. 기본: 단독 `style`, 장면 빛 `none` (장면 요소에는 1 px 외곽선이 없다) |
| `height` | 소품 높이(m). 장면 `scale.figure`가 있어야 한다. 게이트 `scale` (E-80) |
| `shadow` {mode `sprite`\|`baked`, alpha 0.6, spread 1.15, offset [0, 0]} | 접지 그림자 (E-79). 게이트 `shadow`: 타원이 셀 테두리에 잘리면 실패 |

동작:
- pxa가 장면 페이지를 한 번 열어(t = 0, 모든 요소 표시) `renderer.environment`, 팔레트, `frameLights()`를 읽는다 (같은 장면·엔진은 한 프로세스에 한 번). 장면 `sourceHash`가 소품 `sourceHash`에 들어간다.
- 소품 페이지는 장면 크기 프레임(단위 k, fog, 점광 감쇠가 장면과 같음)에 셀을 `at − pivot`에 두고 그린 뒤, pxa가 셀을 잘라 depth 키로 알파를 만든다.
- 모듈은 장면 빛에서 `occ: api.occ`(255)로 칠해야 한다: 장면의 단단한 면처럼 등불이 가까운 쪽만 밝힌다. occ 없이 칠한 면은 같은 자리 바닥보다 1.7배 밝았다 (`07` §11.7).
- manifest: `texture.alpha` = `soft`(그림자가 있을 때), `light` {from, at}, `shadow` {mode, sprite, blend "over", below true}. 그림자 스프라이트는 `sprites`에만 있고 `animations`에는 없다. Unity 파서는 모르는 키를 무시한다.
- 장면 `scale` {figure}: 스키마 `scene.schema.json`. 예제 harbour = 64 px (ppu 32에서 2 유닛, 캐릭터 셀 80 px와 같은 크기).

한계: 소품은 굽힌 빛이라 `at`에서만 맞는다 (옮기면 다시 굽는다). 바닥에서 튀는 빛(GI)과 장면 물체가 드리우는 그림자는 받지 않는다.
장면의 등불 흔들림(wobble)은 소품에서 멈춘다. 장면 env의 rim·빛줄기는 끄지 않는다 (harbour는 rim gain 0).

주의:
- 등불은 장면 페이지의 `addLight` 호출을 한 프레임 가로채 읽는다 (soft·aspect·gi·important 유지; `frameLights()`는 이 필드를 빼서 대체로만 쓴다).
- `api.outline(L, color)`: 스타일 `outline` 색이 있으면 그것이 우선한다. 모듈이 `PX.propOutline`을 직접 부르면 `outline: "none"`이 듣지 않는다. 장면 빛 + `outline: "style"` + `palette: "scene"`이면 외곽선 색이 장면 팔레트 밖일 수 있다 (palette 게이트 실패: `palette: "both"`로).
- `palette: "both"`가 256색을 넘으면 페이지가 멈추고 render failed로 보고된다.
- `shadow` + `pivot` 생략: 기본 pivot을 h − 2 − ceil(0.15 · w · spread)로 올려 타원 자리를 둔다. `alpha` 최대 0.95 (굽힌 그림자 px가 소품 px와 구별되게).
- Unity에서 소품을 `flipX`로 뒤집을 때 그림자 자식도 같이 뒤집어야 한다 (`offset`이 있으면 좌우가 바뀐다).
- 셀이 장면 뷰 밖으로 나가면(`at` 유무와 관계없이) 스펙 오류.
