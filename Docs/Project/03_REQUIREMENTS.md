# 03. 제품 방향과 요구사항 (Phase 1)

- 작성일: 2026-12-07 · 상태: **초안 (사용자 검토 대기)**
- 가칭: **PXA** (Pixel Asset pipeline). CLI 이름은 `pxa`. 최종 이름은 결정 사항 D-01 (`09_RISKS_AND_DECISIONS.md`)

---

## 1. 제품 정의

> 에이전트(Claude Code, Codex 등)나 사람이 **텍스트 스펙**으로 2D 픽셀아트 에셋을 정의하면, pixelcore 엔진이 **결정론적으로** 그린다. 결과는 **Unity 6 URP**에 그대로 들어가는 PNG 시트와 메타데이터로 나오고, Unity Editor 패키지가 Import 설정·슬라이싱·AnimationClip을 자동으로 만든다. 스펙을 고쳐 다시 생성해도 Unity 쪽 참조는 유지된다.

### 1.1 범위 밖 (Non-goals)
- pixelcore 엔진을 Unity로 이식하기 (런타임 조명 재현 포함)
- 범용 이미지 생성 AI, 텍스트→이미지 모델 연동 (특정 AI 서비스 종속 금지)
- 수작업 픽셀 편집기 (Aseprite 대체 아님)
- HTML 게임 제작 (원본 기능은 그대로 두지만 이 제품의 목표가 아님)
- 3D, 벡터, 고해상도 일러스트

### 1.2 핵심 원칙
1. **스펙이 원본이다.** PNG는 언제든 다시 만들 수 있는 빌드 산출물이다. 스펙, 스타일, 커스텀 코드, 고정된 엔진 버전으로 같은 바이트를 재현한다.
2. **Unity는 결과물만 안다.** 게임 런타임과 Unity 프로젝트는 Node, Chrome, pixelcore에 의존하지 않는다. Editor 패키지를 지워도 이미 Import된 에셋은 동작한다.
3. **upstream 무수정.** 신규 기능은 별도 디렉터리에 둔다. upstream은 import만 한다.
4. **CPU 우선, GPU는 필요할 때만.** 브라우저 없이 되는 것은 Node에서 만든다 [V-07]. 계산된 조명이 필요한 것만 GPU 경로를 쓴다.
5. **게이트로 끝낸다.** 시간을 채우지 않는다. 객관 게이트를 통과하고 사람이 시트를 1회 확인하면 완료다.

---

## 2. 사용자와 사용 맥락

| 사용자 | 맥락 | 기대 |
|---|---|---|
| 1차: 본인 (Unity C# 개발자, Unity 6 URP) | 개인 게임 여러 개에서 재사용, Windows 주력 + macOS | 에이전트에게 말로 요청하면 Unity에 바로 쓸 수 있는 에셋이 들어오고, 수정 요청 시 갱신 |
| 2차: 공개 후 OSS 사용자 | Claude Code / Codex 사용자, Unity 2D 개발자 | 설치 문서대로 30분 내 첫 캐릭터 Import |
| 에이전트 | 스킬 지침을 읽고 CLI를 호출 | 짧은 지침, 기계가 읽는 출력(JSON), 명확한 종료 조건 |

---

## 3. 대표 사용 시나리오

| # | 시나리오 | 기대 결과 |
|---|---|---|
| S1 | "숲 테마, 32 PPU, 16색 팔레트"로 스타일 정의 | `styles/forest.json` (ramp, 외곽선, 광원 방향, PPU, 팔레트 예산) |
| S2 | "초록 망토의 작은 기사, 32px, idle 4f / walk 8f / jump 3단계" | `hero.png` 시트 (고정 48×48 셀, 발 pivot), `hero.pxa.json`. Unity에서 스프라이트 15장과 clip 3개(idle, walk 루프 / jump 비루프) 자동 생성 |
| S3 | Unity에서 `hero` 프리팹에 Animator 연결 후 플레이 | 셀 크기·pivot이 같아 애니메이션 전환 시 발 위치가 흔들리지 않음 |
| S4 | "망토를 빨간색으로, 키 2px 더 크게" | 스펙 수정 → `pxa build hero` → 같은 GUID/스프라이트 ID로 갱신, 씬·프리팹·clip 참조 유지 |
| S5 | 슬라임, 박쥐 적 캐릭터 | createPlan/createQuadruped 기반 스펙. S2와 같은 계약 |
| S6 | 나무 상자, 돌, 등불 소품 (조명된 모습) | GPU 경로. 투명 배경 PNG + 선택적으로 normal/emission |
| S7 | 배경 (먼 산 / 중간 숲 / 가까운 덤불) | 레이어별 PNG (P1) 또는 한 장 (P0). Unity parallax에 배치 |
| S8 | HP 바, 버튼 4상태, 패널 | UI 조각 PNG + 9-slice border 메타 (P1) |
| S9 | 전체 에셋 일괄 재생성 | `pxa build --all`. 해시 기반 증분 빌드, 변경 없는 에셋은 건너뜀 |
| S10 | upstream 엔진 업데이트 | 기존 워크스페이스는 고정 엔진을 유지하여 같은 결과. `pxa engine update`는 골든 비교 후 사용자 결정으로만 적용 |

---

## 4. 기능 후보 평가와 우선순위

판단 기준:
- **효용**: 게임 제작에 꼭 필요한가.
- **실현성**: 원본 기능과 이번 검증 결과로 얼마나 확실한가.
- **비용**: 신규 개발량.

| ID | 기능 | 우선 | 실현성 근거 | 비고 |
|---|---|---|---|---|
| F01 | 투명 배경 RGBA PNG | **P0** | CPU 그리기 자체 알파 [V-07], GPU depth-key [V-05, V-08] | 색상 키(chroma) 방식은 쓰지 않음 |
| F02 | 개별 캐릭터·오브젝트 출력 | **P0** | biped CPU [V-07], 소품 GPU [V-08] | UI는 F13 |
| F03 | 프레임 시퀀스 + 스프라이트 시트 | **P0** | 시트 패커 신규 (lib/png, image 재사용) | 원본 시트는 검토용이라 재사용 불가 [V-13] |
| F04 | 고정 프레임 크기 + pivot 유지 | **P0** | 리그 루트 = 발 사이 지면 (figure.js:26) | 박스 크롭 금지 [V-14] |
| F05 | 애니메이션별 FPS·Loop·Frame 정보 | **P0** | 루프 이음매 바이트 일치 [V-10] | |
| F06 | Unity용 메타데이터 출력 | **P0** | 신규 (`05_DATA_CONTRACTS.md`) | |
| F07 | 결정론 + Seed 관리 | **P0** | [V-09] 동일 기기 백엔드 독립 | 교차 기기 일치는 미검증 → 골든은 CPU 경로 기준 |
| F08 | 스타일·팔레트 프리셋 | **P0** | `rampFrom`, `buildPalette` | 에셋 간 일관성의 기반 (S1) |
| F09 | 캐릭터 형태·팔레트 일관성 | **P0** | 바디 플랜은 무작위성 없는 순수 함수 | 스펙 + 스타일 공유로 달성 |
| F10 | Unity Editor Import 자동화 | **P0** | TextureImporter + AssetPostprocessor [I, Phase 5 검증] | |
| F11 | Sprite Slicing + AnimationClip 자동 생성 | **P0** | 표준 Editor API [I] | |
| F12 | 기존 에셋 수정·재생성 (참조 유지) | **P0** | 안정 sprite ID 설계 [I, M2 스파이크로 조기 검증] | 최고 위험 항목 |
| F13 | CLI 자동화·일괄 생성 | **P0**(단건) / P1(일괄·증분) | | |
| F14 | 검수 게이트 (객관 지표) | **P0** | 원본 측정 함수 일부 재사용 | 시간 예산 정책 대체 |
| F15 | 커스텀 액션 포즈 (attack, hurt, death) | P1 | 훅만 있고 내장 포즈 없음 | 품질 위험 큼 → 키 포즈 스펙 |
| F16 | UI 에셋 (패널·버튼·바·아이콘, 9-slice) | P1 | `createUiBuffer`, ui.js [I, 미실행] | |
| F17 | 배경 레이어 분리 출력 | P1 | 통째 한 장은 P0 수준, 레이어 분리는 미검증 | |
| F18 | Sprite Atlas 구성 | P1 | Unity API | 선택 기능 |
| F19 | AnimatorController 자동 생성 | P1 | Unity API | 기본 상태 연결만 |
| F20 | Unity Editor 관리 GUI | P1 | 목록·상태·재생성 버튼 | 재생성 버튼은 Node가 있는 개발 PC 전용 |
| F21 | 좌우 양방향 출력 (drawn facing) | P1 | 리그가 좌우 명암을 다시 계산 | 기본은 단방향 + flipX (D-10) |
| F22 | Albedo / Normal / Emission 분리 (URP 2D Lit) | P2 | 소품 normal 있음 [V-08], **캐릭터 normal 없음** [V-15] | 캐릭터 normal 생성은 연구 과제 |
| F23 | Tilemap용 타일 (이음매 없는 + Rule Tile) | P2 | 원본에 시각 타일 기능 없음 | 신규 페인터 필요, 비용 큼 |
| F24 | 반투명 FX 스프라이트 (연기, 빛) | P2 | fx는 depth 미기록, 팔레트 스냅이 비선형 | 별도 연구 |
| F25 | 미리보기 (GIF / 확대 contact sheet) | **P0** | `encodeGif`, image 재사용 | 사람 확인 1회용 |

### 4.1 P0 / P1 / P2 요약
- **P0 (MVP)**: 스타일 정의 → 캐릭터(CPU) / 조명 소품(GPU) / 배경 한 장 → 고정 셀 시트 + 메타 → 게이트 → Unity 자동 Import·슬라이스·clip → 재생성 시 참조 유지. Windows·macOS 동작.
- **P1 (실사용 완성)**: 액션 포즈, UI 조각, 배경 레이어, Atlas, AnimatorController, Editor 창, 일괄·증분 빌드, 양방향 출력.
- **P2 (확장)**: URP 2D Lit용 맵, 타일맵, 반투명 FX, 외부 연동 훅.

---

## 5. 기능 요구사항 상세 (P0)

| ID | 요구사항 | 수용 기준 |
|---|---|---|
| R-01 | 에셋은 `asset.json`(스키마 v1)과 선택적 `asset.js`(커스텀 그리기)로 정의한다 | 스키마 검증 실패 시 exit 2와 필드 경로를 출력 |
| R-02 | 스타일 파일이 ramp, 외곽선, 광원, PPU, 팔레트 예산을 정의하고 여러 에셋이 공유한다 | 같은 스타일의 두 에셋은 팔레트 합집합이 스타일 팔레트 안에 있음 |
| R-03 | 캐릭터 애니메이션은 고정 셀(W×H)과 고정 pivot(px)으로 출력한다 | 모든 프레임에서 리그 루트(발 행)의 아래 가장자리 = pivot (가장자리 좌표, `05` §1). 프레임 내용이 셀을 넘으면 실패(잘림 금지) |
| R-04 | 시트 레이아웃: 행 = 애니메이션, 열 = 프레임, 패딩 설정 가능(기본 1px) | manifest의 rect와 PNG가 일치 (자동 테스트) |
| R-05 | 알파는 0 또는 255만 (P0). 반투명 없음 | 게이트 `alpha-binary` |
| R-06 | 같은 입력(스펙+스타일+커스텀 코드+엔진 해시)이면 같은 PNG 바이트 | 두 번 빌드 sha256 일치. manifest에 `sourceHash`, `engineHash` |
| R-07 | 루프 애니메이션은 frame N(=t=T)이 frame 0과 같다 | 게이트 `seam` |
| R-08 | manifest는 상대 경로만 담고 절대 경로·사용자명·기기 정보를 담지 않는다 | 게이트 `manifest-clean` |
| R-09 | Unity Import 시 Point filter, 비압축, mipmap 끔, PPU, Clamp, sprite mode Multiple을 자동 적용 | EditMode 테스트 |
| R-10 | 스프라이트 이름 `<id>_<anim>_<i>`, 스프라이트 ID는 결정론적 GUID | 재생성 전후 sprite fileID 동일 (EditMode 테스트) |
| R-11 | AnimationClip `<id>_<anim>.anim`을 생성하고, 이미 있으면 **같은 파일을 갱신**(GUID 유지)한다 | 재생성 후 Animator 참조 유지 |
| R-12 | CLI: `pxa init`, `pxa new`, `pxa build`, `pxa check`, `pxa preview`, `pxa doctor` | 모든 명령은 `--json` 결과와 종료코드 규약을 따름 |
| R-13 | GPU 경로는 Windows에서 vulkan → swiftshader 순으로 자동 선택하고 Chrome을 자동 탐색한다 | Windows 기본 설치에서 `pxa doctor` 통과 |
| R-14 | Unity 패키지는 Editor 전용 어셈블리만 가진다 | 플레이어 빌드에 패키지 코드가 포함되지 않음 |

## 6. 비기능 요구사항

| 분류 | 요구 |
|---|---|
| 플랫폼 | Windows 11, macOS (Apple Silicon) 1차 지원. Linux는 CPU 경로 보장, GPU는 best-effort |
| 런타임 | Node ≥ 22 (upstream과 동일), npm 의존성 0. Chrome은 GPU 경로에서만 필요 |
| Unity | Unity 6 (기준 버전 D-02), URP 2D Renderer. 패키지 의존은 `com.unity.2d.sprite`(Editor) 수준 |
| 성능 | CPU 캐릭터: 프레임당 10 ms 이하. 32px 캐릭터 20프레임 빌드 3초 이내. GPU 경로: 브라우저 세션 재사용, 에셋당 Chrome 기동 1회 이하 |
| GC/메모리 | Unity Editor 코드는 Import 시에만 동작한다. 런타임 컴포넌트를 추가하지 않는다 |
| 재현성 | 워크스페이스별 엔진 고정 복사. manifest에 버전·해시 기록 |
| 토큰 효율 | 에이전트 지침 15 KB 이하. CLI 출력은 요약 10줄 이하 + JSON 파일 |
| 보안·개인정보 | 산출물·로그·manifest에 절대 경로, 사용자명, 이메일, 토큰 금지 (게이트로 검사) |

## 7. 공개 배포 대비 요구사항 (2026-12-07 추가 요청 반영)

상세 설계: `08_OSS_LICENSE_AND_RELEASE.md`

| ID | 요구사항 | 단계 |
|---|---|---|
| O-01 | upstream MIT LICENSE와 저작권 고지(© 2026 Shikhar)를 변경 없이 보존한다 | 즉시 (M0) |
| O-02 | 원본과 신규 개발 부분의 기여를 구분한다: 디렉터리 분리, NOTICE/CREDITS, 별도 CHANGELOG | M0 |
| O-03 | upstream 출처(URL, 동기화 커밋)와 Credits를 명시한다 | M0 |
| O-04 | 신규 외부 의존성 0을 원칙으로 한다. 추가 시 라이선스·재배포 조건을 `THIRD_PARTY_NOTICES`에 기록한다 | 상시 |
| O-05 | Unity 패키지와 CLI를 단독 배포할 때 각각 LICENSE와 제3자 고지를 동봉한다 | M7 |
| O-06 | 원본 공식 제품으로 오인되지 않도록 독립 프로젝트임을 README·패키지 설명에 명시하고, 이름에서 혼동을 피한다 | M0 문서, M7 배포 |
| O-07 | 원본 gallery 자산은 신규 배포물에 포함하지 않는다. 예제는 자체 생성물만 쓴다 | M7 |
| O-08 | upstream 동기화 절차와 변경 이력(`UPSTREAM.md`)을 관리한다 | M0 |
| O-09 | 공개용 설치 문서, 예제, 자동 테스트(Node `node:test`, Unity EditMode)를 둔다 | M4~M7 |
| O-10 | 개인정보, 인증정보, 로컬 환경 정보가 저장소에 들어가지 않도록 `.gitignore`, 게이트, 공개 전 점검 스크립트로 관리한다 | M0부터 |
| O-11 | 신규 코드는 MIT를 우선 검토한다. 원격 push와 공개는 사용자 승인 후에만 한다 | 상시 |

---

## 8. 제품 정체성·범위 보완 (2026-12-07 사용자 지시)

- 이 제품은 **횡스크롤 도구도, 특정 화풍의 캐릭터 생성기도 아니다.** 여러 Unity 게임에서 재사용하는 범용 2D 에셋 파이프라인이다.
- 고려 대상 유형: 횡스크롤 캐릭터, 탑다운 캐릭터(정면·후면·측면 view), 정면형 캐주얼 캐릭터, NPC·몬스터, 무기·아이템·소품, UI 버튼·아이콘·프레임, 배경·환경 레이어, 타일·타일셋, 애니메이션·이펙트.
- 초기 실사용 검증은 플랫포머로 하되, 플랫포머 요구가 스키마와 아키텍처를 제한하지 않게 한다 (예: 접지 pivot 게이트는 motion kind별로 선택 적용).
- **계층 분리**: 범용 생성·출력 계층(표준 PNG + JSON manifest)과 Unity 연동 계층을 나눈다. manifest에는 Unity 전용 필드를 넣지 않는다 (좌표 변환·Import 설정은 Unity 어댑터 책임). 다른 엔진에서도 같은 결과물을 읽을 수 있게 한다.

### 8.1 우선순위 변경
| ID | 기존 | 변경 |
|---|---|---|
| F15 공격·피격 | P1 | **P0 최소**: attack 1개, hurt 1개의 기술·품질 검증 (keys 모션, `dur`). 다양한 액션과 품질 개선은 P1 |
| F16 UI 조각 | P1 | **P0 최소**: 버튼 1개(상태 2개 이상), 아이콘 1개, 9-slice 프레임 1개 생성·출력 |
| F02 아이템·소품 | P0 | 유지. 무기·아이템 아이콘 최소 1종 포함 |
| view 축 (D-15) | 예약 | **P0**: front / back / side (+ 3/4 선택) |
| F23 타일 | P2 | P2 유지. S0에서 가능성만 소규모로 확인 |

### 8.2 최종 완료 기준 (사용자 정의)
새 Unity 프로젝트에서 자연어와 레퍼런스로 요청했을 때 다음이 연결되어야 한다.
1. 스타일 정의
2. 캐릭터·환경·오브젝트·UI 생성
3. 애니메이션
4. 에셋과 메타데이터 출력
5. 자동 Import와 설정
6. 실제 게임 화면에서 사용
7. 수정과 재생성
8. 참조를 보존한 채 반영

결과물은 PoC가 아니라 설치·재사용 가능한 독립 도구여야 한다. Unity MCP는 개발·검증 도구일 뿐 제품의 필수 의존성이 아니다. AI-Company 연동은 범위 밖이다.

### 8.3 측정 정책
"수정 1건 5분 이하"는 대표 수정 시나리오로 측정한다. **AI 생성(스펙 작성) 시간 / 렌더링 시간 / Unity Import 시간**을 나누어 기록해 병목을 찾는다.

### 8.4 살아있는 장면 배경 (2026-12-07 사용자 요청)
- 목표 품질: upstream README 상단의 `made-with-engine/` 두 장면(clocktower-interior-dusk, glasshouse-afternoon)이다. 640×360(또는 480×360)이고, 6초 반복 루프이며 엔진이 조명을 계산한다.
- 통째로 프레임을 구우면 쓸 수 없다. 180프레임 × 640×360 RGBA는 메모리에서 약 166MB다.
- F26 (P1, M3 스파이크 후 확정) **장면 분해 출력**:
  - 정적 레이어(하늘·원경·중경·근경)를 투명 PNG로 출력
  - 움직이는 요소(기어, 진자, 새, 인물)를 작은 반복 시트로 출력
  - 빛줄기와 먼지를 가산 합성 스프라이트로 출력
  - Unity에서 패럴랙스와 Animator로 다시 조립
- F27 (P2) 영상 배경: 루프를 VideoClip으로 출력해 정확히 같은 모습을 낸다. 상호작용과 스크롤이 불가능하고, H.264 색 압축으로 픽셀이 뭉개지는 위험이 있다.
- 실시간 엔진 이식(Unity 셰이더로 GI·빛줄기 재구현)은 범위 밖이다.
