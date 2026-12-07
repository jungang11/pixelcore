# 09. 위험 요소와 사용자 결정 사항

- 작성일: 2026-12-07 · 상태: **결정 대기**

---

## 1. 위험 요소

| ID | 위험 | 가능성 | 영향 | 근거 | 대응 |
|---|---|---|---|---|---|
| R01 | 재생성 시 Unity 스프라이트 참조(fileID)가 유지되지 않음 | 중 | **치명** (S4 실패) | Unity 내부 ID 규칙 미검증 | M2 첫날 스파이크. 실패하면 U2(ScriptedImporter, identifier 기반 서브에셋)로 전환 |
| R02 | Windows 기본 GPU(D3D11) 렌더 불가 | **확정** | 높음 | V-03 | vulkan 기본 + swiftshader 재시도. CPU 우선 전략으로 영향 범위 축소. upstream 보고 검토 (D-09) |
| R03 | 기기·OS 간 GPU 결과 불일치 (macOS Metal vs Windows Vulkan) | 중 | 중 | 미검증 | 골든은 CPU 경로 기준. GPU 에셋 골든은 플랫폼별로 둠. manifest 해시는 재현 확인용이며 교차 기기 동일성을 보장하지 않는다고 명시 |
| R04 | upstream 엔진 기본값 변경으로 같은 스펙이 다른 결과 | 높음 | 중 | 0.1→0.2 기본값 다수 변경 (CHANGELOG) | 워크스페이스 엔진 고정 + 해시 + `pxa engine update` 골든 diff |
| R05 | 액션 포즈(attack/hurt/death) 품질 부족 | 높음 | 중 | 내장 포즈 없음 | P1로 분리. 1개 포즈로 품질 확인 후 확장. custom 모듈 escape hatch |
| R06 | 절차적 figure kit의 화풍 범위가 게임 요구와 맞지 않음 | 중 | **높음** | 바디 플랜 기반 화풍 고정 | **M1 직후 사용자 시각 평가 게이트**: 원하는 화풍이 아니면 스타일·모듈 전략을 재검토 |
| R07 | 굽힌 명암 + flipX → 좌우 광원 불일치 | 확정 | 낮음~중 | figure 명암 albedo 고정 [V-15] | 기본 flipX 허용 + 문서화. P1 drawn facing |
| R08 | 캐릭터 normal 없음 → URP 2D Lit 불가 | 확정 | 낮음 (P2) | V-15 | baked 모드 기본. P2 연구 |
| R09 | 디더 앵커 mod 4로 GPU 프레임 간 패턴 변화 | 중 | 낮음 | lut.glsl.js:126 [I] | GPU 경로 dither 0 또는 4px 정렬 고정 |
| R10 | PNG·manifest Import 순서 경합 | 중 | 중 | Unity Import 순서 미보장 [I] | sha 기반 재Import + 재진입 방지, EditMode 테스트 |
| R11 | Chrome 의존성 (설치·버전·헤드리스 정책 변경) | 중 | 중 | GPU 경로 | CPU 우선, `pxa doctor`, CHROME 수동 지정 |
| R12 | 범위 확장 (타일, FX, 편집 GUI) | 높음 | 중 | 후보 25개 | P0/P1/P2 엄수. P2는 M6 이후 재평가 |
| R13 | 갤러리·AI 생성물 권리 불확실 | 중 | 중 (공개 시) | gallery.md | 배포물·홍보에서 제외 (`08` §4) |
| R14 | 두 스킬(pixelcore·pxa)이 같은 요청에 동시 트리거 | 중 | 낮음 | 둘 다 "pixel art" 트리거 | pxa description을 "Unity sprite/asset export"로 한정, pixelcore 작업은 장면용으로 남김 |
| R15 | 공개 저장소에 개인정보·절대 경로 유출 | 중 | 높음 | record.json 절대 경로 [V-13] | check-public 스크립트, manifest 게이트, 승인 기반 push |
| R16 | upstream 프로젝트 방향 전환 (예: 라이선스 변경, 저장소 폐쇄) | 낮음 | 중 | 신생 프로젝트 | fork에 현재 MIT 사본 보존. 이후 변경분은 별도 판단 |
| R17 | 엔진 전역 상태(`setFrame` 단위)와 리그 포즈 잔존으로 빌드 순서가 결과를 바꿈 | **확정** | 높음 | 검토 재현: 기본 키 6px↔11px, `S.pose` 뒤 walk 해시 변화 | 에셋별 `setFrame(w,h,unit)`, 애니메이션별 새 리그, 순서 섞기 골든 |
| R18 | 줄바꿈·zlib 차이로 해시가 OS마다 다름 → 결정론 판정·덮어쓰기 보호 오작동 | 중 | 중 | autocrlf=true, zlib 빌드 | RGBA 해시, 정규 JSON, LF 정규화 (`05` §1, §8) |
| R19 | pivot 1px 오차 (발이 지면 아래로 1px 잠김) | **확정** (설계 오류였음) | 높음 | 검토 재현 | pivot을 가장자리 좌표로 정의 (`05` §1), Unity 절대 검사 (U5) |

---

## 2. 검증된 사실 vs 미검증 가설

| 구분 | 내용 |
|---|---|
| **검증됨** | Windows 기본 탐색·GPU 실패와 우회 (V-01~04) · depth-key 알파 (V-05, V-08) · 배경 번짐 0 (sheetEnv) · **CPU 캐릭터 = GPU albedo 픽셀 동일** (V-07) · 같은 기기 백엔드 간 결정론, 루프 이음매 (V-09, V-10) · 캐릭터 normal 없음, 소품 normal 있음 (V-15, V-08) |
| **코드 근거 추론** | quadruped/plan/UI 키트의 CPU 래스터 가능성 · 배경 레이어 분리 가능성 · 디더 앵커 영향 · upstream 함수 import 안전성 (biped 경로는 확인) |
| **미검증 가설** | Unity 스프라이트 ID 안정성 (R01) · Import 순서 처리 · macOS·Linux 동작과 교차 기기 일치 · D3D11 실패의 근본 원인과 다른 GPU에서의 재현 · 액션 포즈 품질 · 사용자가 원하는 화풍과의 적합성 |

---

## 3. 사용자 결정 사항

| ID | 결정 | 선택지 | 추천 | 영향 |
|---|---|---|---|---|
| D-01 | 제품명·CLI명 | PXA(가칭) / 다른 이름 | 혼동 없는 독자 이름 (pixelcore는 설명에만). "PXA"는 Intel/Marvell XScale PXA 칩 계열과 이름이 겹친다 | 패키지 ID, 문서 |
| D-02 | Unity 기준 버전 | 6000.3 LTS / 6000.0 LTS / 최신(6000.5) | **6000.3 LTS 기준, 6000.0 최저** | 테스트 매트릭스 |
| D-03 | 기본 조명 모드 | baked / unity-lit | **baked** (P0) | Unity 머티리얼 지침 |
| D-04 | Unity Import 방식 | U1 PNG+Postprocessor / U2 ScriptedImporter | **U1** (R01 스파이크 결과로 재확인) | 패키지 구조 |
| D-05 | 워크스페이스 위치 | 게임 프로젝트 안 `ArtSource/pxa/` / 별도 중앙 에셋 저장소 | **게임 프로젝트 안** (Assets 밖) | 재사용·버전 관리 |
| D-06 | Unity 샌드박스 위치 | fork 밖 별도 폴더 / fork 안 | **fork 밖** | 저장소 청결 |
| D-07 | 공개 시 루트 README | 신규 README로 교체(원본은 `docs/upstream-README.md`로 보존) / 원본 유지 + 상단 고지 추가 | 공개 시점에 결정. 그 전까지는 원본 유지 | upstream 병합 충돌 1개 파일 |
| D-08 | 신규 코드 라이선스·저작권 표기 | MIT(디렉터리별, 추천 A) / 루트 병기 / 다른 라이선스 | **MIT, 디렉터리별** + 공개용 저작권자 표기 결정 | `08` §1 |
| D-09 | upstream 버그 보고·PR (Windows Chrome 탐색, D3D11) | 보고·PR / fork 내부 우회만 | 우회는 즉시 하고, 보고는 사용자 승인 후 | 대외 활동 |
| D-10 | 좌우 방향 기본 | flipX / drawn 양방향 | **flipX** (P0), drawn은 P1 옵션 | 프레임 수 |
| D-11 | 기본 PPU·기준 해상도 | 16 / 32 PPU, 320×180 / 480×270 / 640×360 | 게임별 스타일에서 지정 (예시 32 PPU, 480×270) | 스타일 기본값 |
| D-12 | 에이전트 스킬 구성 | 별도 스킬 `skills/pxa/` / pixelcore 스킬 수정 | **별도 스킬** | upstream 무수정 |
| D-13 | 공개 커밋 author 정보 | 현재 설정 / GitHub noreply 이메일 | 공개 전에 결정 | 개인정보 |
| D-14 | Phase 4 착수 범위 | 스파이크 먼저 / M0~M3 한 번에 | **S0 화풍 스파이크 + S1 Unity 스파이크 (병렬)** → 사용자 판정 → M0 → M1 → M2 → M3 | 일정 |
| D-15 | 방향(view) 축 필요 여부 | 횡스크롤 전용(side) / 탑다운 포함(front·back·side) | 게임 장르에 따름. 스키마에는 v1부터 `views` 예약 | 프레임 수, 이름 규칙 |
| D-16 | flipX 1px 이동 처리 | 문서화만 / 컨트롤러 보정 / 셀 너비 홀수 권장 | 문서화 + 홀수 셀 폭 권장 검토 (S0에서 확인) | 좌우 전환 시 흔들림 |

---

## 4. 확정된 결정 (2026-12-07 사용자 승인)

| ID | 확정 내용 |
|---|---|
| D-01 | 제품명 가칭 **Pixelcore for Unity**, 저장소명 가칭 **pixelcore-unity**. 최종 브랜드는 공개 전에 확정. 이름에 pixelcore가 들어가므로 "독립 프로젝트, upstream과 무관" 고지를 더 눈에 띄게 둔다 (`08` §3). 문서의 "PXA"는 내부 코드명(CLI `pxa`)으로 유지 |
| D-02 | 기준 **Unity 6000.3 LTS**. 6000.0은 호환을 고려하되, 실제로 검증하기 전에는 지원을 보장하지 않는다 |
| D-05 | 워크스페이스는 게임 프로젝트 안, `Assets` 밖 |
| D-08 | upstream MIT·저작권 유지. 신규 코드도 MIT로 공개하는 방향. 신규 저작권자 표기는 공개 전에 확정하고, 임의의 개인정보를 쓰지 않는다 (자리표시자 유지) |
| D-14 | S0·S1 스파이크를 먼저 진행 |
| D-15 | **횡스크롤과 탑다운을 모두 지원.** 방향(view) 축을 P0 스키마·CPU 렌더에 포함 |
| 그 외 | 추천안을 기본값으로 쓴다 (D-03 baked, D-04 U1 우선, D-06 샌드박스는 fork 밖, D-07 README 유지, D-09 우회 우선·보고는 승인 후, D-10 flipX, D-11 스타일별, D-12 별도 스킬, D-13 공개 전 결정, D-16 문서화). 구현 중 더 나은 방법이 나오면 근거를 남기고 개선 |

커밋 정책: 작업 단위별 로컬 커밋 허용. 관계없는 변경은 포함하지 않는다. 원격 push, 공개, Release는 별도 승인 전까지 금지.

### 4.1 S0 이후 확정 (2026-12-07)
| ID | 확정 내용 |
|---|---|
| D-17 | 캐릭터 기본 비율은 **SD(큰 머리)**. 스타일 프리셋 기본값을 SD로 두고, 일반 비율은 옵션으로 남긴다 (`11` §7) |
| D-18 | 블룸·발광은 **생성할 때 선택**한다. 스타일 또는 에셋 스펙의 `bloom: "off" \| "baked" \| "separate"`. 기본 `off`(Unity URP Bloom에 맡김). `baked`는 번짐을 픽셀에 굽고 반투명 알파를 허용한다. `separate`는 발광 레이어를 별도 PNG로 낸다 (P1) |
