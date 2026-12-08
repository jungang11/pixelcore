# 06. 상세 개발계획 (Phase 2)

- 작성일: 2026-12-07 · 상태: **Phase 3 검토 반영본** (반영 내역: `10_PLAN_REVIEW.md`)
- 규모 표기: S(≤0.5일) · M(1–2일) · L(3–5일). 1인 + 에이전트 기준 추정이며 확정치가 아니다.

---

## 1. 마일스톤 개요

```text
(Phase 3 검토 반영 순서)
S0 화풍 스파이크 ─┐                      ← 1일차. 사용자 시각 평가 (R06)
S1 Unity 스파이크 ─┼─► 결정 확정 (화풍 OK? U1/U1+/U2?)
                   ▼
M0 기반 정리 ─► M1 CPU 캐릭터 파이프라인 ─► M2 Unity Import 코어
                                                       ▼
                         M3 GPU 경로(소품·배경)  ← M1·M2가 모두 통과한 뒤
                                                       ▼
                                M4 반복 제작 편의 (증분·미리보기·재생성 회귀)
                                                       ▼
                                M5 P1 기능 (액션 포즈, UI, 레이어, Atlas, Controller, 창)
                                                       ▼
                                M6 실사용 검증 (소형 게임, Phase 6)
                                                       ▼
                                M7 독립 제품화·공개 준비 (Phase 7, push는 승인 후)
```
- **가장 큰 두 위험을 구현 전에 검증한다**: 화풍 적합성(R06)과 재생성 시 참조 유지(R01).
- M3(GPU)는 가장 취약한 의존성(Chrome/Vulkan)을 끌어들이므로 M1·M2가 통과한 뒤에 시작한다.

### S0. 화풍 스파이크 (S, 1일차)
- `poc/cpu-biped.mjs`를 확장해 idle(호흡) / walk / jump(rise·apex·fall) 3개 애니메이션을 그린다. 결과는 1×와 4× 시트, GIF.
- biped 1종 + quadruped 또는 plan 1종 (적 후보).
- **사용자 판정**: "이 화풍으로 게임을 만들 수 있다" / "스타일 조정 필요" / "figure kit 화풍이 맞지 않음 → 전략 재검토". 판정 전에 M1에 착수하지 않는다.

### S1. Unity 참조 유지 스파이크 (M, S0과 병렬)
수작업 PNG + 사이드카만으로 시작한다 (CLI 불필요). 각 행은 PASS/FAIL로 기록한다.

| # | 확인 | 통과 기준 |
|---|---|---|
| a | 같은 이름으로 재생성 (픽셀만 변경) | 프리팹·clip·씬 참조 유지 |
| b | 프레임 추가 | 기존 프레임 참조 유지 |
| c | 프레임 삭제 | 삭제된 것만 Missing |
| d | 애니메이션 순서 변경 / 애니메이션 이름 변경 | 순서 변경: 유지. 이름 변경: 해당 clip만 새로 생성 (문서화) |
| e | `OnPreprocessTexture`에서 `ISpriteEditorDataProvider.Apply()`한 결과가 **.meta에 저장**되는가 | .meta에 스프라이트 목록 존재 |
| f | `Library/` 삭제 후 재Import | 참조 유지 |
| g | **패키지 제거 후** 프로젝트 열기, 재Import | 에셋·참조 정상 (U1의 핵심 근거) |
| h | 참조가 spriteID와 internalID(fileID) 중 무엇으로 연결되는지 | fileID 덤프로 확인 (`execute_code`는 승인 후) |
| i | PNG와 manifest 교체 사이에 자동 갱신이 끼어드는 경합 | Console 오류 0, 최종 상태 정상 |
| j | `context.DependsOnSourceAsset`이 PNG→manifest 의존에 동작 | manifest만 바꿔도 PNG 재Import |
- 판정: a–c, e–g 중 하나라도 FAIL이면 U1+ 또는 U2로 전환하고 `04` AD-3을 갱신한다.

---

## 2. 마일스톤 상세

### M0. 기반 정리 (S~M)
| 작업 | 산출물 | 완료 기준 |
|---|---|---|
| 저장소 규칙 | `AGENTS.md`, `CLAUDE.md`(@AGENTS.md) | upstream 무수정 원칙, 문서 위치, 승인 규칙 명시 |
| 출처·라이선스 | `NOTICE.md`, `UPSTREAM.md`, `skills/pxa/LICENSE` | `08` 문서의 M0 체크리스트 충족 |
| 공개 대비 위생 | 신규 디렉터리 `.gitignore`, `tools/check-public.mjs`(절대 경로, 이메일, 토큰 패턴 검사) | 현 저장소에서 검사 통과 |
| 디렉터리 골격 | `skills/pxa/{scripts,schema,templates,test,references}`, `unity/com.<scope>.pxa/` | 빈 골격, `node --test` 실행됨 |
| 환경 탐지 | `lib/env.mjs`: Chrome/Edge 탐색(Win/mac/Linux), GPU 백엔드 선택·재시도 | Windows 기본 설치에서 `pxa doctor` PASS (V-01, V-03 해소) |

### M1. CPU 캐릭터 파이프라인 (L)
| 작업 | 상세 |
|---|---|
| 스키마·로더 | style / project / asset(character) 스키마, 자체 경량 검증기 (의존성 0), 오류 경로 출력 |
| 워크스페이스 | `pxa init`: 엔진 고정 복사 + 해시, 예제 스타일 |
| CPU 렌더러 | `createUiBuffer` + `{style(){}, rect}` 타깃. biped / quadruped / plan / tiny. `R.draw(target, pivotX, pivotY)` |
| 모션 매핑 | `05` §4.2 표 그대로 (stand = breath·blink 직접, walk = stride, run/air/land/climb = `S.pose`, custom). 허용 상태 이름 검증 |
| 격리 | 에셋마다 `setFrame(w,h,unit)`, 애니메이션마다 새 리그 |
| 프레임 정규화 | 셀 버퍼에 직접 그림 (크롭 없음). 리그는 `(pivot.x, pivot.y−1)`. 셀 넘침 검사 (`fig.stats().dropped`, 경계 픽셀) |
| 게이트 T0/T1 | §5 |
| 패커·manifest | 행·열 레이아웃, 패딩, 결정론적 sprite ID, 정렬된 JSON 직렬화, LF |
| 미리보기 | 1×/4× contact sheet (체커 배경), GIF(선택) |
| 테스트 | 단위(스키마, 패커 좌표, ID, 이름 충돌), 골든(예제 hero 3개 애니메이션의 **RGBA 해시**), 결정론(2회 빌드), **순서 섞기**(에셋·애니메이션 순서를 바꿔도 동일), pivot(최저 불투명 행 = pivot.y−1) |
| **완료 기준** | `pxa build hero` → PNG + manifest, 게이트 전부 통과, 2회 빌드 RGBA 동일, Windows + macOS에서 RGBA 해시와 정규화 manifest가 동일 (CPU 경로라 기대됨, 실측) |

### M2. Unity Import 코어 (L)
| 작업 | 상세 |
|---|---|
| 스파이크 결과 반영 | S1 결과로 U1 / U1+ / U2 확정 |
| 패키지 골격 | `package.json`, Editor asmdef(Editor 전용), Tests/Editor asmdef |
| Postprocessor | manifest 탐지, TextureImporter 설정 (Point, Uncompressed, mip off, Clamp, PPU, alphaIsTransparency, FullRect), SpriteRect 적용 (좌표 변환 `05` §5.3) |
| Import 순서 | 1차: `DependsOnSourceAsset(manifest)`. PNG sha가 manifest와 다르면 이전 rect 유지. 대비책: 수동 재Import + 내용 필드 해시 (`04` §6) |
| 텍스처 크기 | `maxTextureSize` = 크기 이상의 2의 거듭제곱 (조용한 축소 방지) |
| clip 바인딩 경로 | 기본 `""`. SpriteRenderer가 자식에 있는 경우를 위해 설정 가능 (패키지 설정 또는 manifest 옵션) |
| Clip 빌더 | `.anim` 생성·갱신 (GUID 유지), fps, loopTime, SpriteRenderer.m_Sprite 바인딩 |
| EditMode 테스트 | 설정값, 스프라이트 수·이름·rect·pivot, clip 길이·키 수·loop, 재생성 후 fileID·GUID 동일 |
| **완료 기준** | 샌드박스 프로젝트에서 hero가 자동 Import되어 Play 시 idle/walk 재생. 스펙 수정 후 재생성해도 씬 참조 유지. Console 오류·경고 0 |

### M3. GPU 경로 (M~L, M1과 병렬 가능)
| 작업 | 상세 |
|---|---|
| 세션 관리 | in-process `startServer` + `harness.launch` 1회 재사용, 종료 보장 |
| 템플릿 | `prop.page.js`(선언형 surfaces → paintSurface), `background.page.js`(module.paint) |
| env 고정 | sheetEnv 계열, bloom·shafts·rim·areas·fx 끔, q=high, 디더 정책 |
| depth-key | `final` + `depth` 캡처 → 알파. 선택적 z 대역 필터 |
| 게이트 | GPU 결정론(2회 캡처 sha 일치), 배경 번짐 검사(하늘/회색 배경 차이 0) — 선택 게이트, 비용 2배 |
| **완료 기준** | barrel 소품 투명 PNG + manifest, Unity Import 성공. 배경 한 장 Import. Windows에서 백엔드 자동 선택 동작 |

**M3 상태 (2026-12-07): 장면 에셋 1부·2부·3부 완료.** 2부: 소품(`prop`), 정적 배경(`loop` 없는 장면), `pxa preview <scene>`, 실내 장면 workshop.
3부: 스크롤 장면 넓은 굽기(`scroll`), workshop 밀도 보강, 항구 + 소품 데모 씬.
4부: 소품을 장면의 빛으로 굽기(`light.from`), 접지 그림자, 장면 크기 힌트.

| 항목 | 상태 |
|---|---|
| `pxa build <scene>` | 완료. GPU 렌더 → 정적 레이어 / 이동체 시트 / 빛 변화 시트 / fx 시트 분해, `pxa-scene` manifest (05 §13), 게이트 10개 |
| upstream 패치 | P18 layer id 뷰, P19 렌더 마스크 (opt-in, 기본 렌더 바이트 동일: `scene-gpu.test.mjs`) |
| 예제 | `examples/scenes` 항구 (640×360, 6 s / 30 fps, 19 요소): 재조립 0.866 % px 다름 (>8: 0.005 %), 42.7 MB (통짜 158.2 MB), 빌드 약 140 s (데스크톱 GPU, Vulkan) |
| Unity | 프리팹·loop clip·controller 자동 생성, 재생성 시 GUID·fileID·씬 참조 유지, `PxaSceneParallax` (07 §11) |
| 소품 (2부) | `pxa build <prop>`: pxa 페이지 + 그리기 모듈, depth 키 알파, 스타일 key light, 루프 애니메이션 → `pxa-sheet` (05 §14). 예제 소품 6개 (항구 스타일): 각 2–3 s |
| 정적 배경 (2부) | `loop` 없는 장면 = 1프레임, movers·fx 거부, Unity는 Animator 없이 패럴랙스만 (05 §13.4). 예제 `backdrop` 6 레이어 |
| 미리보기 (2부) | `pxa preview <scene>`: 재조립 프레임 8장 + 요소 띠 + 루프 GIF, `pxa preview <prop>`: 시트 + GIF |
| 실내 장면 (2부) | `workshop` 640×360, 19 요소, 재조립 0.125 %, 46.2 MB, 빌드 약 70 s. 갤러리 clocktower 대역 15개 중 FAIL 3 (16 §13). Unity `Workshop.unity`, 카메라 이동 패럴랙스 확인 (07 §11.4) |
| 스크롤 (3부) | `scroll: { x }`: 레이어마다 뷰 + parallax × x 폭으로 굽고 자른다, 게이트 `scroll-cover`, `build/<id>.scroll.png` (05 §13.5). backdrop x 320: Unity ±160 px에서 빈 곳 없음 (07 §11.5) |
| 밀도 보강 (3부) | workshop: 빛나는 탑시계 판, 세 깊이의 톱니(이동체 6), 파이프·사슬·다락·사다리, 어두운 앞 틀과 바닥 띠, 램프 후광. 갤러리 대역 FAIL 1 (luma p50 0.155 대 0.156), 값 구조 ok, depth 동률 경고 0, 재조립 0.597 %, 62.4 MB (16 §13.2) |
| 항구 + 소품 (3부) | `Assets/__PxaScene__/HarbourProps.unity`: 통·상자·계류주, 정렬 정상, 조명 방향 일치, 차이 3가지 (07 §11.6) |
| 장면 소속 소품 (4부) | `light.from`/`at`: 장면 env·팔레트·등불로 굽고 외곽선 끔, `shadow` 스프라이트(over, Unity SortingGroup 안에서 소품 아래), 장면 `scale.figure` + 소품 `height` → 게이트 `scale`. 예제 통·상자·계류주를 항구 크기로 키움 (05 §14.4, 07 §11.7) |
| 테스트 | Node: CPU 7개 + GPU 2개 (Chrome 없으면 이유와 함께 skip), 2부 CPU 7개 (`prop.test.mjs`) + GPU 2개. EditMode: 장면 12개 (fixture `Tests/Editor/Fixtures~/scene`) |
| 남은 일 | 렌더 시간 단축 (캡처 3151회 중 검증 렌더 포함), 스크롤용 넓은 배경 굽기 (지금은 뷰 크기라 카메라가 움직이면 가장자리에 하늘 레이어가 드러남), 선언형 소품 `surfaces`(필요하면), workshop 남은 FAIL 3 (flat·contrast·중간 평면) |

### M4. 반복 제작 편의 (M)
- 입력 해시 증분 빌드 (`--all`), 덮어쓰기 안전 규칙 (exit 4), `pxa engine status/update` + 골든 비교.
- **재생성 회귀 테스트 자동화**: 스펙 변경 → 빌드 → Unity batchmode EditMode 테스트 (참조 유지).
- `skills/pxa/SKILL.md` 초안과 references (spec, gates, unity, troubleshooting).

**M4 상태 (2026-12-07): 완료.**

| 항목 | 상태 |
|---|---|
| 증분 빌드 | `pxa build`가 입력 키(sourceHash + 엔진 해시 + pxa 스크립트 해시 + defaults + 출력 폴더)와 출력 sha256이 지난 성공 빌드와 같으면 렌더하지 않는다 (`up to date`). 기록은 `.pxa/cache/build/<id>.json` (커밋 안 함, manifest 계약 변경 없음). 캐릭터·소품·장면 공통, `light.from` 소품은 장면 변경에 따라 다시 빌드. `--rebuild`로 강제 렌더, `--force`·`check`·`--no-write`는 항상 렌더 (05 §8.1) |
| 덮어쓰기 안전 | 손수정 PNG/manifest → 건너뛰지 않고 렌더 후 exit 4, 출력 삭제 → `updated` (테스트 `incremental.test.mjs`) |
| no-op `--all` 시간 | sd-hero 9 캐릭터 0.6–0.8 s, scenes 9 에셋 0.63–0.71 s (전체 빌드 289 s 대비). pxa 코드가 바뀐 뒤 첫 빌드는 전부 렌더 |
| `pxa engine status / update` | status: 고정 엔진 대 pixelcore 스킬 (버전·해시·파일 차이), 다른 엔진으로 빌드된 출력. update: 임시 복사본에서 스킬 엔진으로 빌드 → 스프라이트별(시트) / 텍스처별(장면) 픽셀 비교, `--accept`만 재고정 (`init --update-engine`과 같음) |
| 재생성 회귀 | `tools/unity-regress.mjs`: 프로젝트를 scratch에 복사(Assets·Packages·ProjectSettings + 워크스페이스, 패키지 경로를 이 저장소 절대경로로, git 패키지 제외) → Unity batchmode Baseline → 스펙 변경(hero 램프+fps, backdrop scroll) → `pxa build` → Verify. 실측: 1990 스프라이트 fileID·182 생성 에셋 GUID 유지, 참조 5776개 깨짐 0, 사용자 커브·씬 오브젝트·프리팹 인스턴스 자식 유지. 실행 시간 81 s (복사 5.6 · Baseline 35.1 · 빌드 7.2 · Verify 32.5), 첫 실행은 Library 임포트 포함 315 s. `--negative`(애니메이션 이름 변경) 대조 실행은 깨진 참조를 잡아 실패 (07 §12) |
| 문서 | `SKILL.md` 에이전트 흐름 재작성, references `spec`(증분), `gates`(소품·장면·상태), `scenes-props`, `unity`, `troubleshooting`(Windows GPU 포함) |
| 작은 공백 | 반투명 그림자 스프라이트 EditMode fixture (`PxaPropShadowTests`, barrel). 장면 캡처 시간 단축은 보류: raw readback이 프레임당 약 27 ms 줄지만 PNG 경로와 픽셀이 달라 출력이 바뀐다 |
| 남은 일 | GPU 백엔드·브라우저 변경은 입력이 아님 (`--rebuild`), 장면 렌더 시간 (harbour 약 140 s), 회귀 실행은 수동 (CI 없음) |

### M5. P1 기능 (L, 항목별 독립)
| 기능 | 핵심 위험 |
|---|---|
| F15 액션 포즈 (`motion.kind: keys`) | 품질: 내장 포즈가 없어 키 포즈 설계가 필요 → 1개(attack)로 사용자 품질 확인 후 확장 |
| F16 UI 조각 + 9-slice border | `createUiBuffer` CPU 렌더 검증 필요 |
| F17 배경 레이어 분리 | 레이어 단독 렌더 방법 검증 (다른 레이어 비활성 또는 레이어별 bake) |
| F18 Sprite Atlas, F19 AnimatorController | 기존 에셋을 덮어쓰지 않는 생성 규칙 |
| F20 Editor 창 | Node 경로 설정, 비동기 프로세스 실행, 결과 표시 |
| F20 장면 배치 편집기 (**완료 2026-12-08**, D-32, WORK_LOG (33): PXA > Scene Layout Editor, harbour 가로등 +20 px → 재빌드 → 되돌리면 plan.json·출력 26개 바이트 동일, EditMode 129/129) | Unity Scene 뷰 핸들로 구운 장면 오브젝트(plan.json shape/region: 가로등, 방앗간, 바퀴, 집, fore 기둥 등)를 옮기고 크기를 바꾸면 정규화 박스를 pxa 워크스페이스의 그 장면 plan.json에 다시 쓰고 증분 `pxa build <scene>` + 재임포트를 실행한다. 빛·그림자는 다시 빌드할 때 다시 계산. 목표: AI 없이 배치 편집. 모양·재질·새 오브젝트는 계속 장면 스크립트(AI 보조)로. 위험: plan.json 박스와 main.js 좌표의 대응(스크립트가 박스를 쓰는 요소만 편집 가능), 장면 렌더 시간(harbour 약 140 s), parallax 밴드 안 위치 ↔ 장면 px 변환 |
| F21 drawn facing | 프레임 2배, clip 이름 규칙 |
| M5a 장면 빛 (D-28, 2026-12-08 완료) | 빛 위치·글로우 export + Unity 런타임 빛. 결과 `05` §13.6, `07` §13. 남은 위험: Light2D와 lit 캐릭터 조합의 모습(사용자 판단) |

### M6. 실사용 검증 (Phase 6, M~L)
- 소형 2D 플랫폼 게임 시나리오 13단계를 수행한다 (`07` §6). 반복 제작 소요 시간과 수정 횟수를 기록한다.

### M7. 독립 제품화·공개 준비 (Phase 7, M)
- 설치 문서, 튜토리얼, 문제 해결, 버전 정책, 예제, 라이선스 동봉, 공개 전 점검 (`08`). **원격 push와 공개는 사용자 승인 후에만 한다.**

---

## 3. 의존성 표

| 작업 | 선행 |
|---|---|
| M1 패커/manifest | M0 골격 |
| S0 화풍 스파이크 | 없음 (`poc/` 확장) |
| S1 Unity 스파이크 | 없음 (수작업 PNG+JSON) |
| M0, M1 | S0 사용자 판정 |
| M2 본 구현 | S1 결과, M1 manifest 확정 |
| M3 | M1·M2 통과, M0 env |
| M4 재생성 회귀 | M2 |
| M5 각 기능 | M4 |
| M6 | M5 중 필요한 것 (액션 포즈, UI, 배경) |

## 4. 테스트 전략

| 층 | 도구 | 범위 | 실행 시점 |
|---|---|---|---|
| 단위 | `node:test` (Node 내장) | 스키마, ID, 좌표, 패커, manifest 직렬화, env 탐색 로직 | 매 커밋 (로컬) |
| 골든 | `node:test` + fixtures | 예제 에셋 PNG sha256 (CPU 경로) | 매 커밋. 엔진 업데이트 시 diff 리포트 |
| GPU 통합 | CLI 스모크 | prop 1개, 백엔드 자동 선택 | 수동 또는 GPU 있는 기기에서 |
| Unity EditMode | Unity Test Framework | Import 설정, 슬라이스, clip, 재생성 참조 | M2 이후, batchmode 스크립트 |
| 수동 확인 | 미리보기 시트, Unity Play | 시각 품질, 재생 | 기능 완료 시 1회 |
| 크로스 플랫폼 | 같은 골든을 macOS에서 실행 | CPU 경로 RGBA 해시 일치 | M1 완료 시, 릴리스 전 |
| Unity 버전 | 기준(6000.3)에서 EditMode 전체, 최저(6000.0)에서 batchmode 1회 | 지원 선언의 근거 | M2 완료 시, 릴리스 전 |

- 원칙: **변경 위험에 비례한 최소 충분 검증.** 문서 변경은 링크·형식만, CPU 렌더 변경은 골든, Unity 코드 변경은 EditMode, 출력 계약 변경은 골든 + EditMode + 수동 1회.

## 5. 게이트 정의 (에이전트 종료 조건)

| 티어 | 게이트 ID | 판정 | 적용 |
|---|---|---|---|
| T0 | `render-ok` | 예외 0, (GPU) 콘솔·GL 오류 0 | 전부 |
| T0 | `deterministic` | 같은 입력 2회 렌더의 **RGBA 해시** 일치 (CPU: 빌드마다, GPU: `--verify` 시) | 전부 |
| T0 | `alpha-binary` | 알파 ∈ {0, 255} | 전부 (P0) |
| T0 | `fits-cell` | 셀 가장자리 1px에 불투명 픽셀이 닿지 않음 + `dropped == 0` | 애니메이션 |
| T0 | `palette` | 고유 색 ≤ style.paletteBudget, 모든 색이 스타일 팔레트 ∪ outline 안 (CPU) | 전부 |
| T0 | `lone-px` | 알파 인지 고립 픽셀 비율 < 1% (불투명 픽셀 기준) — **경고만** (upstream 갤러리도 초과, `01` §10-6) | 전부 |
| T0 | `manifest-clean` | 절대 경로, 드라이브 문자, 홈 경로, 이메일 패턴 없음 | 전부 |
| T1 | `seam` | 루프: frame(T) == frame(0) 바이트 일치 | loop 애니메이션 |
| T1 | `pivot-stable` | 접지 애니메이션(stand, walk): 최저 불투명 행 = **pivot.y − 1** (가장자리 좌표). run(체공 구간이 있음, states.js:9), air, custom은 제외 | character |
| T1 | `frame-unique` | 연속 동일 프레임 경고 (의도된 홀드는 스펙에 명시) | 애니메이션 |
| T2 | `figure-reads` | upstream `figureCheck` (정확 마스크), 체커 배경 대비 | character, 크기 ≥ 14px |
| T2 | `human-signoff` | 미리보기 시트 1회 확인. **P0에서는 사람이 확인한다** (에이전트가 자기 결과를 승인하지 않음). 에이전트는 이미지를 1회 읽고 소견만 덧붙인다 | 전부 |
| T0 | `no-empty-px` | (GPU) depth 뷰에 빈 픽셀(보라) 없음 | GPU |

- 게이트 실패 시 리포트에 "첫 실패 + 추천 조치 1줄"을 출력한다. 시각 이슈 수정은 항목당 최대 2회, 이후 gap으로 보고한다.

## 6. upstream 업데이트 대응 절차

1. `git fetch upstream && git merge upstream/main` (fork는 upstream 파일을 고치지 않으므로 충돌이 없어야 한다. 충돌이 나면 규칙 위반 신호).
2. `UPSTREAM.md`에 새 커밋과 날짜를 기록하고 upstream CHANGELOG의 "Upgrading" 표를 검토한다.
3. `node --test` (골든) 실행 → 변경된 픽셀 리포트.
4. 기존 게임 워크스페이스는 고정 엔진을 유지한다. 원하면 `pxa engine update` → 골든 diff 미리보기 → `--accept`.
5. PXA가 import하는 upstream API(`createBiped`, `createUiBuffer`, `__px.capture`, `harness.launch` 등) 목록을 `skills/pxa/references/upstream-api.md`에 유지하고, 시그니처 변경을 확인한다.

## 7. 완료 기준 (Phase 4 전체, P0)
- [ ] 시나리오 S1~S4, S6, S9(단건)가 Windows와 macOS에서 동작
- [ ] Unity 6 URP 샌드박스에서 Import → Play → 스펙 수정 → 재생성 → 참조 유지, Console 오류·경고 0
- [ ] 골든·EditMode 테스트 통과, CPU 경로 교차 OS 바이트 일치
- [ ] upstream 파일 diff 0 (`git diff <UPSTREAM.md에 기록된 동기화 커밋> -- skills/pixelcore LICENSE CHANGELOG.md README.md`. upstream/main이 앞서 나가면 거짓 차이가 나므로 기록된 커밋과 비교한다)
- [ ] 공개 점검 스크립트 통과 (개인정보·절대 경로 없음)

---

## 8. 스파이크 범위 확정 (2026-12-07 사용자 지시)

### S0 (보완): 표현 범위 검증 (화풍 하나를 고르는 것이 아님)
최소 충분 사례만 만든다. 유형별로 CPU/GPU 적합성을 같이 기록한다.

| 사례 | 확인 |
|---|---|
| 귀여운 캐주얼 캐릭터 (큰 머리, 정면 view) | 동일 캐릭터 idle / walk / attack / hurt, front·side·back view, 팔레트 변경 1회, 외형 변경 1회(head·build), 셀·pivot 일관성 |
| 판타지 RPG 캐릭터·몬스터 (탑다운 4방향 후보 + quadruped/plan 몬스터) | 다른 바디 플랜의 CPU 렌더 가능성 |
| 분위기 있는 횡스크롤 (조명 소품·배경 한 장) | GPU 경로, 조명 표현 |
| 아이템·소품·UI | 무기·아이템 아이콘 1개, 버튼(2상태), 9-slice 프레임 1개 |
- 산출물은 1× 시트, 4× 확대본, GIF, 유형별 적합성 표다. 미적 판단은 사용자에게 보고하지만, 취향이 맞지 않아도 개발을 멈추지 않는다.

### S1 (보완): Unity 참조 유지 검증
- 프로젝트: Unity 6000.3 LTS, Universal 2D, **fork 밖 독립 샌드박스**.
- 확인할 API: `ISpriteEditorDataProvider`, `ISpriteNameFileIdDataProvider`, `SpriteRect.spriteID`, `AssetDatabase.TryGetGUIDAndLocalFileIdentifier`.
- 참조 대상: SpriteRenderer, UI Image, Prefab, Scene, AnimationClip, Animator.
- 변경 상황:
  - 픽셀 변경
  - 프레임 순서·배치 변경
  - 프레임 추가
  - 프레임 삭제 (명시적 참조 처리)
  - 에셋 이름 변경·이동
  - 에디터 재시작, Library 재구축 후 재Import
- 판정은 화면이 아니라 **GUID와 local fileID 비교**로 한다. 의도한 삭제와 예기치 않은 파손을 구분해 기록한다.
- ScriptedImporter는 표준 방식으로 요구를 못 맞춘다는 근거가 있을 때만 검토한다. 채택하더라도 패키지를 제거한 뒤 에셋이 유지되어야 한다 (필요하면 표준 에셋으로 따로 저장).

### 진행 정책
S0·S1이 기술 기준을 충족하면 기록하고 다음 마일스톤으로 계속 진행한다. 사용자 판단이 필요한 경우(미적 방향, 범위 변경, 참조 파손, 데이터 손실 위험)만 멈춰서 보고하고, 그 동안 영향이 없는 작업은 계속한다.

### S2. 장면 분해 스파이크 (M3 안, 2026-12-07 추가)
- 입력: upstream 방식(SKILL.md, `refkit plan`)으로 작은 장면 하나를 만든다. 기어 1개, 등불 1개, 빛줄기 1개, 6초 루프.
- 확인할 것:
  - z 레이어별 depth-key로 정적 레이어를 분리할 수 있는지
  - 움직이는 요소만 따로 반복 프레임으로 굽고, 합성 결과가 원본 렌더와 얼마나 다른지 (픽셀 차이 %)
  - 가산 빛줄기를 별도로 출력할 수 있는지
  - 메모리 추정
  - 렌더 시간 (Vulkan GPU 기준)
- 품질 판정은 원본 루프와 Unity 재조립 결과를 나란히 비교한다.
- 참고: 외부 사용 후기(develrocket pixelcore-skill-guide). SwiftShader에서는 프레임당 약 8.6초가 걸리므로 GPU가 필수다. 렌더 전에 계획 검사(`refkit plan`)를 하고, 녹화 후 `serve --stop`을 한다.
