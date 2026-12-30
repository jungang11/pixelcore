# Docs/Project — PXA(가칭) 개발 문서

pixelcore(upstream, MIT)를 외부 생성기로 써서 **Unity 6 URP 2D 게임 에셋**을 만드는 독립 파이프라인의 설계 문서다.
upstream 원본 문서는 `skills/pixelcore/`(SKILL.md, references/)에 있다. 이 폴더는 신규 개발 부분만 다룬다.

## 현재 상태 (2026-12-30)

인물은 [한 쪽 안내](../../skills/pxa/SKILL.md)에서 시작한다. 밑그림 생성과 자세 변환에는 Unity가 필요 없다. [선택 설치](../../skills/pxa/references/extras.md)는 외부 마스크가 필요할 때만 본다.

| 부분 | 지금 되는 것 | 문서 |
|---|---|---|
| 그림 도구 `skills/pxa` | 캐릭터, 이펙트(`vfx`), 물건(`object`), 소품, 배경을 스펙으로 만들고 검사한다. `status` `watch` `examples` `new --from` `look` `rig` `agents` | `skills/pxa/SKILL.md`, `references/` |
| 예제 `examples/` | 주인공과 마을 사람 8명(손으로 놓은 도트), 이펙트 9묶음, 배경 6장 | `examples/README.md` |
| Unity 패키지 `unity/` | 임포트, 이펙트 재생(`PxaVfx`), PXA Studio 창, 배치 편집기, Playground 샘플 | `07`, `references/unity.md` |
| Unity 프로젝트 `unity-sample/` | 걸어 다닐 수 있는 마을 샘플 (점프, 구르기, 대시, 3연속 베기, 이펙트) | `unity-sample/README.md` |
| 배포 | 도구를 넣은 패키지를 `tools/pack-upm.mjs`로 만든다. 태그와 Release는 아직 만들지 않았다 | `18` |

- [벽돌과 병에 빛 비춰 보기](../../examples/relief/README.md)에서 장면의 원하는 층에만 노멀 맵을 만든다. [대상 선택과 해제](../../skills/pxa/references/scenes-props.md) · [Unity에서 조명 연결](../../skills/pxa/references/unity.md) · [결정 D-44](09_RISKS_AND_DECISIONS.md)
- [원작 0.4.0으로 불·연기 시트 만들기와 장면 미리보기](../../skills/pxa/references/pixelcore-04.md)
- 새 프로젝트는 원작 0.4.0 + PXA 패치를 쓴다. 기존 0.3 고정본은 유지한다. [동지 관측소](../../examples/solstice/README.md)에서 확인할 수 있다([이력](../../UPSTREAM.md)). 테스트: `node --test skills/pxa/test`, Unity EditMode.
- 원작 0.4.0은 2026-12-29에 나란히 두는 방식으로 합쳤다 (`09` D-40, `WORK_LOG.md` (55)).
- 지난 단계(M0–M6)의 요약은 `HISTORY.md`, 날짜별 기록은 `WORK_LOG.md`.
- 다음: `WORK_LOG.md` 맨 위 항목의 "다음".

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
| 9 | [20_SPRITE_REVIEW.md](20_SPRITE_REVIEW.md) | 자세 시트의 공개 화면 비교와 도트 검토 기준 | 작화·구현자 |
| 기록 | [WORK_LOG.md](WORK_LOG.md) | 작업 일지 (최신이 위) | 모두 |
| PoC | [poc/](poc/) | 재현 스크립트: CPU 캐릭터, depth-key 알파, GPU 테스트 페이지 | 구현자 |

## PoC 재실행
```sh
node Docs/Project/poc/cpu-biped.mjs <out.png>                        # 브라우저 없이 캐릭터 1프레임 (RGBA)
node Docs/Project/poc/depth-key-alpha.mjs final.png depth.png out.png # GPU 캡처 → 투명 PNG
# GPU 페이지: new-project.mjs <tmp> --size 64x64 후 poc/gpu-*-page.js를 main.js로 복사
# Windows: CHROME=<chrome.exe 경로>, PX_GPU=vulkan 필요 (02 V-01, V-03)
```
