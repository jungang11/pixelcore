# Docs/Project — PXA(가칭) 개발 문서

pixelcore(upstream, MIT)를 외부 생성기로 써서 **Unity 6 URP 2D 게임 에셋**을 만드는 독립 파이프라인의 설계 문서다.
upstream 원본 문서는 `skills/pixelcore/`(SKILL.md, references/)에 있다. 이 폴더는 신규 개발 부분만 다룬다.

## 현재 상태 (2026-12-23)
- **최신**: 주인공 `adventurer`와 액션 (점프 · 대시 · 구르기 · 3연속 베기, WORK_LOG (41)–(43)), 엔진 pixelcore 0.3.0, 저장소 안 Unity 프로젝트 `unity-sample/`, 배포 방향 `18`. **다음**: 기사 · 마법사 · NPC를 같은 방식으로 → 마을 게임 요소 (대화 · 상호작용 · UI)
- Phase 0~3, S0, S1 완료 → **M0 + M1 구현 완료**: `skills/pxa` CLI, 예제 `examples/sd-hero`, 테스트 61개
- 계약: `05` v1 (M1 반영, 결정 기록 §12). 실행: `node skills/pxa/scripts/pxa.mjs --help`, 테스트 `node --test skills/pxa/test`
- **M2 Unity Import 코어 구현**: `unity/com.pixelcoreunity.pxa`, EditMode 테스트 63개(리뷰 반영), 구현 노트·U1–U13 상태는 `07` §10
- **S3 캐릭터 품질 목표 (D-24, `15`)**: 스타일 `tier` hi/lo × `proportion` chibi/stylized/normal, 빌드 리포트 Q1–Q13 (Q11–Q13 움직임), 예제 로스터 9개(인간형 5 + lo 1 + 몬스터 2 + 회귀용). 측정 `15` §7, 결과 `14` §9–§10, 애니메이션 2–4차 `14` §12–§14·`17` §4.4–§4.6, 미리보기 `spikes/s3/previews/roster-*.png`·`pass2-*`–`pass4-*`
- **M3 장면 에셋 1부 (2026-12-07)**: `pxa build <scene>` (GPU 렌더 → 정적 레이어·이동체·빛 변화·fx 시트, `pxa-scene` manifest `05` §13), Unity 장면 프리팹 (`07` §11), 예제 `examples/scenes` 항구. 상태 `06` M3
- **M3 2부 (2026-12-07)**: 소품 `prop` (`05` §14, 예제 6개), 정적 배경 (`loop` 없는 장면, `05` §13.4), `pxa preview <scene>`, 실내 장면 workshop (갤러리 clocktower 대역 FAIL 3, `16` §13), Unity `Workshop.unity` 패럴랙스 확인 (`07` §11.4). 근거 `spikes/m3/`
- **M4 반복 제작 편의 (2026-12-07)**: 증분 빌드 (`up to date`, `--rebuild`, `05` §8.1), `pxa engine status|update [--accept]`, 재생성 회귀 실행기 `tools/unity-regress.mjs` (복사본에서 Unity batchmode Baseline → 스펙 변경·빌드 → Verify, `07` §12), `skills/pxa/SKILL.md`·references 정리, 반투명 그림자 fixture. 상태 `06` M4
- **M3 4부 (2026-12-07)**: 장면의 빛으로 굽는 소품 `light.from`/`at` (외곽선 끔, 장면 팔레트), 접지 그림자 스프라이트, 장면 크기 힌트 `scale.figure` + 게이트 `scale` (`05` §14.4), HarbourProps 재구성·전후 비교 (`07` §11.7)
- **M3 3부 (2026-12-07)**: 스크롤 장면 넓은 굽기 `scroll` (`05` §13.5, 게이트 `scroll-cover`, Unity ±160 px 확인 `07` §11.5), workshop 밀도 보강 (갤러리 대역 FAIL 1, washed 해소, depth 동률 경고 0, `16` §13.2), 항구 + 소품 데모 씬 (`07` §11.6)
- **M5a 장면 빛 (2026-12-08, D-28)**: 장면 스펙 `lights` (opt-in) → manifest `lights[]` + 발광 px 글로우 `glow[]` (`05` §13.6, 끄면 바이트 동일), Unity `Lights/<id>` + 글로우 렌더러 + URP 2D Light2D(런타임 옵트인) + `PxaSceneLights` 런타임 API + Glow Bloom 프로필 메뉴 (`07` §13). 예제 harbour·workshop 켬, 미리보기 `spikes/m5/previews/`
- **픽셀 밀도 tier `hd` (2026-12-08, D-29)**: 약 64 px, 4단 램프, 디테일 패스, 손·부츠 실루엣(P22), 해상도 비례 Q 기준. 예제 `hero64`. `14` §15, `15` §1–§2. 다듬기 1회(열린 눈, 측면 몸통 형태, 손·쥐기, 머리 뭉치): `14` §15.1. 로스터(knight·mage·villager·merchant)도 hd로, 갑옷·모자·밑단·배 디테일, style `detail` 필드: `14` §15.2 (hero 48 px·farmer·wolf·toad는 그대로). 기사 판금 갑옷(armor 램프·견갑·건틀릿·정강이 판·투구 테)과 마을 여성 앞치마: `14` §15.3
- **M6a 플레이그라운드 (2026-12-08)**: 패키지 샘플 `Samples~/Playground` (플레이어 컨트롤러·클립 재생·Y 정렬·접지 그림자·발 먼지·추적 카메라) + 메뉴 PXA > Playground가 harbour + hero64 + 소품으로 `Assets/__PxaDemo__/Playground.unity`를 만듦. 조작 WASD/화살표, Shift 달리기. 사용법 `skills/pxa/references/unity.md` "Playground sample", 미리보기 `spikes/m6/previews/`. **M6b (2026-12-08, D-30)**: 480×270 ×4 추적 카메라가 기본, harbour `halo: "runtime"` + 빛을 따르는 fx(`follows`, `add-linear`)로 가로등 후광·안개가 카메라 이동에도 램프에 붙음, 떨림 수정(`SnapFollow`), 걷기 1.75 u/s + 클립 1.4배 재생, `frameLocked`는 옵션(기본 끔, 사용자 결정). **배치 다듬기 (2026-12-08, D-31, WORK_LOG (28))**: parallax 기준 높이 = 카메라가 쉬는 높이, 앞 레이어 가장자리 고정(`PxaForegroundEdges`), 램프 안개 원뿔, fore 실루엣, 물레방아 받침, 그린 볼라드 제거(소품으로), 등대 접지. **F20 장면 배치 편집기 (2026-12-08, D-32, WORK_LOG (33))**: PXA > Scene Layout Editor — 장면 페이지가 plan.json에서 읽는 항목(가로등·방앗간·바퀴 등)을 Scene 뷰 핸들·숫자로 옮기고 Apply하면 plan.json의 바뀐 숫자만 쓰고 백그라운드 `pxa build <scene>` + 재임포트 (빛·그림자·후광·안개 다시 구움). 사용법 `skills/pxa/references/unity.md` "Scene layout editor"
- **M6c RPG 시작 마을 1부 (2026-12-08, WORK_LOG (34))**: 시안 (Antigravity CLI, 맵마다 다른 시간대), 맵 1 `village_square` (아침 광장, 걷는 면 1640 px), 마을 NPC 4명 (elder · child · blacksmith · innkeeper, hd), Unity 맵 이동 (`PxaMapSwitcher`, 페이드 · spawn) · 서 있는 NPC (`PxaNpc`) · 메뉴 PXA > Playground > Create Village Scene. 2부 (WORK_LOG (35)): 맵 2 `village_market` (늦은 오후 시장). 3부 (WORK_LOG (36)): 맵 3 `village_gate` (흐린 날 출구, 기사 · 마법사), 맵 1 ↔ 2 ↔ 3 이동 실측 — 3맵 마을 완성. 다듬기 (WORK_LOG (37)): 맵 3개 · elder · innkeeper, 뒷배경 전체 폭 `scroll.layers "full"` (게이트 page-cover). 다듬기 2 · 3차 (WORK_LOG (38) · (39)): 교회 · 안개 · 대장간 빛 · 고사목 · 촌장 굽은 등 · 여관 주인, Unity에서 늘어진 씬 빛 (`aspect`)을 Freeform Light2D로
- upstream 패치 (`body.js`·`figure.js` P1–P6, P7–P15, P16, P17, P20, P22; 렌더러 P18 layer id 뷰, P19 렌더 마스크; `UPSTREAM.md` "Local patches", 고정 엔진 버전 `0.2.0+pxa.<패치 수>`). push 없음.

## 읽는 순서

| 순서 | 문서 | 내용 | 독자 |
|---|---|---|---|
| 1 | [09_RISKS_AND_DECISIONS.md](09_RISKS_AND_DECISIONS.md) | 위험, 검증된 사실과 가설, **사용자 결정 사항** | 사용자 (먼저) |
| 2 | [03_REQUIREMENTS.md](03_REQUIREMENTS.md) | 제품 정의, 시나리오, P0/P1/P2, 공개 배포 요구 | 사용자 |
| 3 | [04_ARCHITECTURE.md](04_ARCHITECTURE.md) | 아키텍처 결정(옵션 비교), 구성, 책임 경계, 디렉터리, OS 전략 | 구현자 |
| 4 | [05_DATA_CONTRACTS.md](05_DATA_CONTRACTS.md) | 스펙/스타일/manifest 규격, pivot·좌표·ID·해시 규칙, CLI 계약 | 구현자 (규범) |
| 5 | [06_DEVELOPMENT_PLAN.md](06_DEVELOPMENT_PLAN.md) | 스파이크, 마일스톤, 의존성, 테스트, 게이트, 완료 기준 | 구현자 |
| 6 | [07_UNITY_INTEGRATION_AND_TEST_PLAN.md](07_UNITY_INTEGRATION_AND_TEST_PLAN.md) | Import 설정, 슬라이스, clip, Phase 5 테스트, Phase 6 시나리오 | 구현자 |
| 7 | [08_OSS_LICENSE_AND_RELEASE.md](08_OSS_LICENSE_AND_RELEASE.md) | 라이선스 구조, Credits, 갤러리 권리, 비밀정보 관리, 릴리스 | 사용자·구현자 |
| 근거 | [01_SOURCE_ANALYSIS.md](01_SOURCE_ANALYSIS.md) | 원본 상세 분석 (코드 인용) | 참고 |
| 근거 | [02_VERIFICATION_LOG.md](02_VERIFICATION_LOG.md) | 실측 검증 V-01~V-15 | 참고 |
| 근거 | [10_PLAN_REVIEW.md](10_PLAN_REVIEW.md) | Phase 3 독립 검토 결과와 반영 내역 | 참고 |
| 8 | [18_DISTRIBUTION.md](18_DISTRIBUTION.md) | 배포 형태, 설치 흐름, 에이전트 중립 지침 | 사용자·구현자 |
| 기록 | [WORK_LOG.md](WORK_LOG.md) | 작업 일지 (최신이 위) | 모두 |
| PoC | [poc/](poc/) | 재현 스크립트: CPU 캐릭터, depth-key 알파, GPU 테스트 페이지 | 구현자 |

## PoC 재실행
```sh
node Docs/Project/poc/cpu-biped.mjs <out.png>                        # 브라우저 없이 캐릭터 1프레임 (RGBA)
node Docs/Project/poc/depth-key-alpha.mjs final.png depth.png out.png # GPU 캡처 → 투명 PNG
# GPU 페이지: new-project.mjs <tmp> --size 64x64 후 poc/gpu-*-page.js를 main.js로 복사
# Windows: CHROME=<chrome.exe 경로>, PX_GPU=vulkan 필요 (02 V-01, V-03)
```
