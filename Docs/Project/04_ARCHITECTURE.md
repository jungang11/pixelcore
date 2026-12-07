# 04. 시스템 아키텍처 (Phase 2)

- 작성일: 2026-12-07 · 상태: **초안 (사용자 검토 대기)** · 가칭 PXA

---

## 1. 아키텍처 결정 (옵션과 tradeoff)

### AD-1. 전체 방향

| 옵션 | 설명 | 장점 | 단점 |
|---|---|---|---|
| **A (추천)** | pixelcore를 외부 생성기로 둔다. Node CLI가 출력·후처리를 맡고 Unity Editor 패키지가 Import를 맡는다 | upstream 무수정, 엔진 품질 그대로, Unity 런타임 의존 0 | 생성 시 Node(+GPU 경로에서는 Chrome) 필요 |
| B | 엔진을 패치한다 (알파 타깃, mask 뷰 추가) | 단일 경로 | upstream 병합 충돌. 검증 결과 **패치 없이도 알파 가능** [V-05, V-07] |
| C | 엔진을 Unity(C#/URP)로 이식 | 에디터 안에서 완결 | 55k줄 이식, 조명 파이프라인 재현 비용이 매우 큼, upstream 추종 불가 |

→ **A 채택 권장.** B는 필요한 최소 지점이 생기면 그때 upstream PR로 제안한다 (D-09).

### AD-2. 렌더 경로

| 옵션 | 설명 | 장점 | 단점 |
|---|---|---|---|
| **H (추천) CPU 우선 하이브리드** | 캐릭터와 UI는 Node CPU 래스터로 그린다 [V-07]. 계산 조명이 필요한 소품과 배경은 GPU(헤드리스 Chrome) + depth-key로 만든다 [V-05, V-08] | 캐릭터는 빠르고 Chrome이 필요 없고 결정론적. 조명 품질도 유지 | 렌더러 2개 유지. 같은 에셋 안에서 경로를 섞으면 안 됨 [V-12] |
| G GPU 전용 | 모든 에셋을 브라우저로 캡처 | 원본 페이지와 동일한 모습 | Chrome 기동 비용, Windows 백엔드 문제 [V-03], 교차 기기 결정론 불확실 |
| N CPU 전용 | 브라우저를 쓰지 않음 | 가장 단순 | 소품·배경이 평평한 albedo가 됨 (조명 손실) |

### AD-3. Unity Import 방식

| 옵션 | 설명 | 장점 | 단점 |
|---|---|---|---|
| **U1 (추천)** | 표준 PNG + 사이드카 `<id>.pxa.json`. `AssetPostprocessor`가 TextureImporter 설정, 스프라이트 rect, pivot을 적용하고 `.anim`을 생성·갱신 | 결과물이 표준 Unity 에셋. **패키지를 지워도 에셋 동작.** 사용자가 Import 설정을 조정 가능. Sprite Atlas, Tilemap 호환 | 사이드카와 PNG의 Import 순서를 처리해야 함. sprite ID 안정성을 직접 관리 |
| U2 | `ScriptedImporter`(`.pxa` 파일 하나)가 텍스처, 스프라이트, clip을 서브에셋으로 생성 | 원자적 재생성, ID 관리가 쉬움 | **패키지가 없으면 에셋이 깨짐.** 텍스처 플랫폼 오버라이드 UI가 제한됨 |
| U3 | CLI가 `.meta` YAML을 직접 작성 | Unity 코드 불필요 | Unity 버전별 meta 포맷에 취약, 비공식 |
| U1+ (검토에서 추가) | 텍스처·스프라이트는 U1 방식. `.pxa.json`은 ScriptedImporter가 맡아 clip을 서브에셋으로 생성하고 `DependsOnSourceAsset`으로 PNG에 연결 | Import 순서 로직 불필요, clip 재생성이 원자적 | clip이 패키지에 의존 (패키지를 지우면 clip이 사라짐). 사용자가 clip을 직접 편집할 수 없음 |

→ **U1 추천은 유지한다.** M2 스파이크 결과(`06` M2 표)로 U1, U1+, U2 중에서 확정한다. U2로 전환하더라도 재사용되는 부분: manifest 계약, 좌표 변환, ID 규칙, clip 빌더 로직 전부.

### AD-4. 신규 코드 위치

| 옵션 | 장점 | 단점 |
|---|---|---|
| **같은 fork, 별도 디렉터리 (추천)** | `skills/pxa/`(스킬+CLI), `unity/`(패키지). upstream 동기화 쉬움, 한 저장소에서 버전 관리 | 저장소에 upstream 자산(갤러리 12 MB)이 같이 있음 |
| `skills/pixelcore/` 내부에 추가 | 설치 1회 | upstream 파일 근처를 수정하게 되어 병합 충돌, 기여 경계 흐림 |
| 별도 저장소 + upstream을 서브모듈로 | 경계가 가장 명확 | 서브모듈 운영 부담. 현재 fork 상태와 어긋남 |

### AD-5. 조명 모드

| 옵션 | 설명 | 판단 |
|---|---|---|
| **baked (P0 기본)** | pixelcore 명암이 픽셀에 들어간 상태로 출력. Unity에서는 Sprite-Unlit 또는 Global Light 1.0 | 캐릭터는 원래 명암이 albedo에 있음 [V-15]. 가장 충실함 |
| unity-lit (P2) | albedo + normal(+mask) 출력 → URP 2D Lit secondary texture | 소품만 가능 [V-08]. 캐릭터는 normal 생성 연구 필요 |

### AD-6. 에이전트 작업 정책

| 옵션 | 판단 |
|---|---|
| upstream `round.mjs` (예산 시계, 80% 인계 거부) | 에셋 단위 작업에 부적합 (`01` §2.1) |
| **게이트 기반 (추천)** | 객관 게이트(T0/T1/T2)를 통과하고 사람이 시트를 1회 확인하면 완료. 시각 이슈당 수정 최대 2회, 그 후에는 gap으로 보고. `round.mjs`는 호출하지 않는다 (호출하면 시계가 생김) |

---

## 2. 전체 구성도

```text
 ┌─────────────────────────── 생성 PC (Windows / macOS) ───────────────────────────┐
 │                                                                                    │
 │  Agent (Claude Code / Codex) 또는 사람                                             │
 │     │ 읽기: skills/pxa/SKILL.md (≤15 KB)   쓰기: asset.json / style.json / asset.js │
 │     ▼                                                                              │
 │  ┌──────────── PXA CLI (Node ≥22, 의존성 0)  skills/pxa/scripts/ ────────────┐     │
 │  │ spec 로더·검증 → 렌더러 선택 ┬ CPU: anim/ui/paint → createUiBuffer        │     │
 │  │                              └ GPU: harness(세션 재사용) → __px.capture    │     │
 │  │                                     final + depth → depth-key 알파         │     │
 │  │ 프레임 정규화(고정 셀·pivot) → 게이트 → 시트 패킹 → manifest → 미리보기   │     │
 │  │ 출력: 원자적 쓰기 (임시 파일 → rename) → Unity 프로젝트 Assets/...          │     │
 │  └───────────────▲─────────────────────────────────────────────────────────┘     │
 │                  │ import만 (수정 없음)                                            │
 │  upstream: skills/pixelcore/ (engine, scripts/lib)  ← 워크스페이스에 엔진 고정 복사 │
 └────────────────────────────────────────┬─────────────────────────────────────────┘
                                          │ PNG + <id>.pxa.json (상대 경로만)
 ┌────────────────────────── Unity 6 URP 프로젝트 ──────────────────────────────────┐
 │ Packages/<pkg> (Editor 전용 asmdef)                                               │
 │   PxaPostprocessor: OnPreprocessTexture → 설정·슬라이스·pivot·안정 ID              │
 │   PxaClipBuilder: OnPostprocessAllAssets → .anim 생성/갱신, (P1) Controller/Atlas  │
 │   (P1) PxaWindow: 목록·상태·재생성(로컬 CLI 호출)                                  │
 │ Assets/Art/PXA/<id>/<id>.png, <id>.pxa.json, <id>_<anim>.anim                     │
 │ 게임 런타임: 표준 SpriteRenderer / Animator / Image만 사용 (패키지 의존 0)         │
 └──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. 책임 경계

| 구성요소 | 소유 | 책임 | 하지 않는 것 |
|---|---|---|---|
| `skills/pixelcore/` | upstream (무수정) | 엔진, 원본 스킬, 원본 스크립트 | — |
| `skills/pxa/SKILL.md` + references | 신규 | 에셋 파이프라인 모드의 에이전트 지침, 스펙 작성법, 게이트 해석 | 장면 아트 디렉션 (upstream 문서를 링크) |
| `skills/pxa/scripts/` (CLI) | 신규 | 스펙→프레임→게이트→시트→manifest, 환경 탐지(Chrome, GPU), 워크스페이스 관리 | Unity 에셋 직접 생성 (.meta, .anim 작성 안 함) |
| `skills/pxa/templates/` | 신규 | 에셋 타입별 렌더 모듈 (character / prop / background / ui) | |
| `unity/<pkg>/` | 신규 | Import 설정, 슬라이스, clip, (P1) atlas, controller, 창 | 픽셀 생성, 엔진 호출 (재생성 버튼은 CLI 프로세스 실행만) |
| 워크스페이스 (게임별) | 사용자 | 스펙, 스타일, 커스텀 코드, 고정 엔진 | |
| Unity 테스트 프로젝트 | 사용자 (fork 밖) | 검증용 샌드박스 | 제품 코드 보관 |

---

## 4. 디렉터리 구조

### 4.1 fork 저장소 (제안)
```text
/                              (fork 루트)
  README.md                    upstream 원본 유지. 공개 시점 전략은 D-07
  LICENSE                      upstream MIT 그대로 (수정 금지)
  NOTICE.md                    [신규] 출처, 디렉터리별 저작권·라이선스 경계, 독립 프로젝트 고지
  UPSTREAM.md                  [신규] upstream URL, 동기화 커밋 이력, 동기화 절차
  AGENTS.md / CLAUDE.md        [신규] 에이전트용 저장소 규칙 (CLAUDE.md는 AGENTS.md를 import)
  CHANGELOG.md                 upstream 것 (수정 금지)
  Docs/Project/                [신규] 설계 문서, WORK_LOG.md, poc/
  skills/pixelcore/            upstream (수정 금지)
  skills/pxa/                  [신규] 스킬 + CLI (설치 단위)
    SKILL.md, LICENSE(MIT, 신규 저작권자), CHANGELOG.md
    references/                spec.md, gates.md, unity.md, troubleshooting.md
    templates/                 character.mjs, ui.mjs (CPU) · prop.page.js, background.page.js (GPU)
    schema/                    asset.schema.json, style.schema.json, manifest.schema.json
    scripts/pxa.mjs            CLI 진입점
    scripts/lib/               env(chrome/gpu), spec, cpu-render, gpu-render, frames, gates, pack, manifest, io
    test/                      node:test 단위·골든 테스트, fixtures/
  unity/com.<scope>.pxa/       [신규] UPM 패키지 (Editor 전용)
    package.json, LICENSE.md, THIRD_PARTY_NOTICES.md, CHANGELOG.md, README.md
    Editor/ (asmdef: includePlatforms Editor)   Tests/Editor/   Documentation~/
  examples/                    [신규] 자체 제작 예제 스타일·스펙 (MIT)
```

### 4.2 게임별 워크스페이스 (Unity 프로젝트 안, `Assets` 밖 권장: D-05)
```text
<UnityProject>/ArtSource/pxa/
  pxa.project.json     Unity 출력 루트(Assets 기준 상대), 기본 PPU, 기본 스타일, 엔진 고정 정보
  styles/<style>.json
  assets/<id>/asset.json  [+ asset.js 커스텀 그리기 모듈]
  .pxa/engine/         고정 엔진 복사본 (pxa init / pxa engine update)   ← 커밋 권장 (재현성)
  .pxa/cache/          빌드 캐시 (gitignore)
  build/               미리보기, 리포트 JSON, 로그 (gitignore)
<UnityProject>/Assets/Art/PXA/<id>/   ← CLI 출력 (PNG + manifest), Unity가 .anim 생성
```
- `Assets` 밖에 두는 이유: Unity가 스펙 JSON을 TextAsset으로 Import하지 않게 하고, 빌드에 포함될 위험을 없애기 위해서다.

---

## 5. 빌드 흐름 (단건, `pxa build hero`)

1. `pxa.project.json`, `styles/forest.json`, `assets/hero/asset.json`을 읽고 스키마로 검증한다.
2. 입력 해시를 계산한다: spec + style + asset.js + 엔진 해시 + PXA 버전 + 렌더러 옵션. 캐시가 일치하고 출력이 있으면 skip (P1 증분).
3. 렌더러를 선택한다 (`type`과 `renderer`): character/ui → CPU, prop(lit)/background → GPU.
   - **격리**: 에셋마다 `setFrame(cellW, cellH, style.unit)`로 전역 프레임 단위를 고정하고, **애니메이션마다 새 리그를 생성**한다. upstream 전역 상태와 포즈 잔존 때문에 빌드 순서가 결과를 바꾸는 것을 막는다 (`05` §3, §4.2, 검토 재현). 골든 테스트에 "에셋·애니메이션 순서를 섞어서 빌드해도 동일"을 넣는다.
4. 애니메이션마다 프레임 i = 0..N-1의 포즈를 셀 크기 버퍼에 그린다 (`05` §4.2 매핑 표). 리그는 `(pivot.x, pivot.y − 1)`에 그린다 (pivot은 가장자리 좌표).
5. 루프 검사용으로 frame N(t=T)도 그려서 frame 0과 비교한다 (게이트 `seam`).
6. 게이트 T0/T1/T2를 실행한다 (`06` §5). 실패하면 출력하지 않고 exit 1. 리포트는 `build/<id>.report.json`.
7. 시트를 패킹한다 (행 = 애니메이션, 열 = 프레임, 패딩 p). manifest를 만든다 (안정 sprite ID, 상대 경로).
8. 원자적으로 쓴다: `<out>/<id>.png.tmp` → rename. **manifest는 PNG 다음에 쓴다** (Unity 쪽 순서 처리, `07` §3).
9. 미리보기를 만든다: `build/<id>.preview.png` (1× + 4× contact sheet), 선택적으로 GIF.
10. 요약 출력 (≤10줄) + `--json`.

### 5.1 GPU 경로 세부
- 템플릿 페이지(`prop.page.js` 등)를 워크스페이스 엔진과 함께 임시 서버 루트에 놓는다 (`serve.mjs startServer`, in-process, port 0).
- `harness.launch()` 1회 → 에셋·프레임마다 `__px.set/time` → `__px.capture('final')`, `__px.capture('depth')`.
- env 강제: `sheetEnv` 계열 + `bloom.enabled:false`, shafts·rim·areas·fx 끔, `?q=high&nohud=1`. 하늘만 배경.
- 알파 = **"하늘이 아닌 픽셀"** (depth 뷰 값이 하늘의 0이 아님). 단, 빈 픽셀(z=0)은 depth 뷰에서 보라색 `(0.4,0,0.4)`로 나오므로 (lut.glsl.js:171) 그런 픽셀이 하나라도 있으면 빌드를 실패시킨다. (선택) z 대역 필터로 피사체만 남긴다.
- 디더 안정: 피사체 루트를 4px 정렬 위치에 고정하거나 `grade.dither: 0` [I, `01` §3.3].

---

## 6. Unity Editor 연동 구조 (요약, 상세는 `07`)

| 클래스 (가칭) | 시점 | 동작 |
|---|---|---|
| `PxaManifest` | — | JSON 역직렬화 (JsonUtility, 할당 최소) |
| `PxaPostprocessor.OnPreprocessTexture` | PNG Import 직전 | 같은 폴더의 `<id>.pxa.json`이 있으면 `context.DependsOnSourceAsset(manifestPath)`로 의존성을 등록한다. manifest가 바뀌면 Unity가 PNG를 자동으로 다시 Import한다 (`GetVersion()`도 올림). **PNG의 sha256이 `manifest.texture.sha256`과 다르면** (PNG와 manifest 교체 사이에 갱신이 끼어든 경우) 이전 rect를 유지하고 조용히 넘어간다. 일치하면 TextureImporter 설정과 SpriteRect(name, rect, pivot, spriteID)를 적용한다 |
| `PxaPostprocessor.OnPostprocessAllAssets` | Import 직후 | PNG Import가 끝나면 clip을 생성·갱신한다. 수동 `ImportAsset(ForceUpdate)` + `userData` 방식은 의존성 등록이 동작하지 않을 때만 쓰는 대비책이다. 재Import 판단 키는 manifest 전체 sha가 아니라 **내용 필드**(texture.sha256, sprites, animations)다. `generator.version`만 바뀌었을 때 전부 재Import되는 것을 막는다 |
| `PxaClipBuilder` | 위에서 호출 | `AnimationUtility.SetObjectReferenceCurve`(SpriteRenderer.m_Sprite, P1에서 UI Image 옵션), fps, loopTime. 기존 `.anim`은 내용만 교체 (GUID 유지) |
| (P1) `PxaAtlasBuilder`, `PxaControllerBuilder` | 옵션 | SpriteAtlas, AnimatorController 생성 (기존 것은 건드리지 않음) |
| (P1) `PxaWindow` | 수동 | 에셋 목록, manifest 버전·해시, 상태, "CLI로 재생성" 버튼 (Node 경로 설정 필요) |

- 어셈블리: `includePlatforms: ["Editor"]` → 플레이어 빌드에 포함되지 않음.
- 의존: `com.unity.2d.sprite` (Sprite Editor Data Provider API).

---

## 7. 에이전트 작업 흐름 (스킬 `pxa`)

```text
1. pxa doctor (최초 1회) → 2. 스타일 확인/작성 → 3. asset.json 작성 (스키마 참고)
4. pxa build <id> → 게이트 FAIL이면 리포트의 첫 실패 항목만 수정 (최대 2회/항목)
5. pxa preview <id> → 사람(또는 에이전트 1회 시각 확인) 승인
6. 완료 보고: 게이트 요약, 미검증 항목, 파일 목록
```
- upstream 레퍼런스는 "어떤 바디 플랜을 고를지" 같은 필요한 섹션만 링크한다 (`ref.mjs characters 0.4` 형식). 전체 경로를 읽지 않는다.

---

## 8. 설치·실행 방식

| 대상 | 설치 | 실행 |
|---|---|---|
| 스킬 + CLI | `npx skills add <owner>/<repo>` (pixelcore와 pxa 둘 다) 또는 폴더 복사. CLI는 형제 폴더 `../pixelcore`를 찾고, 없으면 `PXA_PIXELCORE` 환경변수 사용 | `node <skills>/pxa/scripts/pxa.mjs <cmd>` (P1: 얇은 `pxa` 셸 래퍼, 선택) |
| Unity 패키지 | Package Manager → git URL (`...?path=unity/com.<scope>.pxa#vX.Y.Z`) 또는 로컬 `file:` 경로 | 자동 (Import 시) |
| 외부 도구 | Node ≥22 필수. Chrome은 GPU 경로에서만 필요. ffmpeg는 GIF 미리보기에만 필요 (선택) | `pxa doctor`가 점검 |

## 9. 운영체제별 호환성 전략

| 문제 | 대응 (upstream 무수정) |
|---|---|
| Windows Chrome 탐색 실패 [V-01] | `env.mjs`가 `%ProgramFiles%`, `%ProgramFiles(x86)%`, `%LocalAppData%`의 Chrome → Edge 순서로 탐색하고 `launch({ chromePath })`로 전달 |
| Windows D3D11 셰이더 실패 [V-03] | Windows 기본 `gpu=vulkan`. 페이지 오류 `[gl] link failed`/`compile failed`를 감지하면 swiftshader로 자동 재시도. 사용한 백엔드는 build 리포트에만 기록 |
| 프로세스 정리 | detached serve 대신 in-process `startServer`. 종료 시 harness `close()` 보장 (try/finally, SIGINT 처리) |
| 경로 | 내부적으로 `path` 사용, manifest는 POSIX 상대 경로로 정규화 |
| 줄바꿈 | 생성 JSON은 LF로 고정. 신규 디렉터리에 `.gitattributes`(신규 파일) 추가 검토 |
| macOS | upstream 기본(Metal) 사용. M1에서 실측 (미검증) |
| Linux | CPU 경로 보장. GPU는 swiftshader 기본 |

---

## 10. 보완 정책 (2026-12-07 사용자 지시)

### 10.1 계층
```text
[core: 엔진 무관]  spec/style → render(cpu|gpu) → frames → gates → pack → PNG + manifest(JSON)
[adapter: unity]   manifest → TextureImporter/Sprite/AnimationClip/Animator (Editor 전용 패키지)
```
- core는 Unity를 모른다. adapter는 픽셀을 만들지 않는다. 다른 엔진 어댑터는 지금 구현하지 않지만 manifest가 이를 막지 않게 한다.

### 10.2 렌더 경로 적합성은 유형별로 판단한다
- CPU 동일성은 **biped에서만 검증됐다** (V-07). quadruped, plan, tiny, UI, 소품은 S0에서 유형별로 확인하고 결과를 표로 기록한다. 확인하기 전에는 CPU 적합으로 간주하지 않는다.
- depth-key 알파는 **불투명 피사체에서만 검증됐다.** 반투명 효과, 그림자, 블룸은 별도로 분류한다. 기본은 끄고, 필요하면 별도 레이어로 낸다 (그림자 스프라이트, FX P2).

### 10.3 upstream 규칙 2("No sprite sheets") 재정의
- upstream의 뜻은 **입력 측 금지**다: 엔진이 기성 비트맵을 붙여 장면을 구성하지 않는다 (빛이 칠해진 스티커가 되기 때문).
- 이 제품의 시트는 **출력 측**이다: 절차적으로 생성하고 계산한 결과를 게임 엔진용 컨테이너로 내보낸다. 생성 과정에서 기성 비트맵을 입력으로 쓰지 않는다는 원칙은 그대로 지킨다.
- `skills/pxa/SKILL.md`에 이 구분을 적는다. upstream SKILL.md는 수정하지 않는다.

### 10.4 Unity 조명·Material 정책 (이중 명암 방지)
| 출력 유형 (manifest `lighting`) | 픽셀 내용 | Unity Material | 2D Light |
|---|---|---|---|
| `baked` (기본) | 명암이 들어간 최종색 | `Sprite-Unlit-Default` | 영향 없음 (이중 명암 원천 차단) |
| `lit` (P2) | albedo + normal(+mask) | `Sprite-Lit-Default` + secondary textures | 사용 |
- importer가 manifest의 `lighting` 값으로 권장 Material을 지정한다 (P1: 생성 프리팹/Renderer에 적용). 한 오브젝트에서 두 유형을 섞지 않는다.
- upstream의 동적 조명·장면 생성 능력은 제거하거나 제한하지 않는다 (upstream 스킬은 그대로 사용 가능).

### 10.5 S1 결과 반영 (2026-12-07)
- AD-3: **U1 확정** (`12_S1_RESULTS.md`). U1+와 U2는 기각했다. 패키지를 제거해도 텍스처·스프라이트·참조가 유지된다 (S1-h).
- §6 `OnPostprocessAllAssets`: "대비책"이 아니라 **필수** (의존성 + 내용 키 2중 감지, 이동 처리, clip은 GUID로 찾기). 세부 규칙은 `07` §9.
