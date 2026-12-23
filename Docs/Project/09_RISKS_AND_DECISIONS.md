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
| D-19 | upstream(pixelcore) 수정·개선 **허용** (2026-12-07). 단, 각 수정은 `upstream-patch:` 접두어의 별도 커밋으로 남기고 `UPSTREAM.md` "Local patches"에 기록한다 (동기화 시 다시 적용하기 위함). LICENSE와 MIT 고지는 변경하지 않는다 |
| D-20 | macOS·Linux 검증은 **완성 후 포팅 단계로 보류**. 코드는 경로·줄바꿈을 OS 중립으로 유지한다 |
| D-21 | 캐릭터 품질 목표: 데이브 더 다이버, 스타듀 밸리 수준(보조 참고: 루카노르 백작, 여피 사이코, 던전앤파이터). 해당 게임의 캐릭터·아트를 복제하지 않고, 해상도·비율·명암·외곽선·프레임 수 같은 기법 수준을 목표로 한다 (S3 스파이크) |
| D-22 | 캐릭터 품질 개선 범위 **B** (2026-12-07): pxa(색조 램프, 유채색 외곽선, 비율 프리셋) + upstream `body.js` 소형 opt-in 패치 묶음 (`14` P1–P6). 프리셋은 스타듀급과 데이브급 둘 다 제공하고, 예제 기본은 **데이브급(T4)**. 정면 공격·걷기와 체형·머리 모양 프리셋(C)은 이후 |
| D-23 | 모듈식 캐릭터는 **페이퍼돌 레이어 출력(B)** + 팔레트 스왑(C) (2026-12-07). 부위별 시트, 같은 셀 배치·pivot, 방향별 가림 순서는 manifest에 기록. Unity는 2D Animation의 Sprite Library/Resolver 우선. 캐릭터 품질(15) 확정 후 착수 (`03` §8.5 F28) |
| D-24 | "데이브급"은 품질 등급이지 체형이 아님. 스타일을 `tier`(hi/lo)와 `proportion`(chibi/stylized/normal)으로 분리하고, 배 나온 체형은 옵션으로만 둔다. 완성 기준은 `15_QUALITY_BAR.md` |
| D-25 | S2 장면 분해 방식 (2026-12-07, 자율 진행 정책에 따라 권장안 채택, 사용자 변경 가능). 정적 레이어는 **C: 렌더 마스크 upstream 패치**(`16` §7 제안 4, 1번 item/layer ID 뷰와 함께)로 가려진 px까지 정확히 뽑는다. 패치 전 임시로 B(depth-key + 단독 렌더로 채움)를 쓴다. fx는 **A: 가산 차분**(패럴랙스 가능). 밝기가 변하는 빛은 **B: N단계 미리 굽기**. 정적 굽기에서는 시간 의존 조명을 끈다(`env.static`) |
| D-26 | 애니메이션 2차 다듬기 방식 (2026-12-07, 권장안 채택): `17` §7의 **B**. 1단계에서 `skills/pxa` 쪽 공격 스미어, 공격 키, 프레임별 길이(끝 자세 길게), 걷기 주기 0.9–1.2 s를 고친다. 2단계에서 upstream `body.js`에 기본값을 바꾸지 않는 옵션으로 걷기 상하 2 px, 머리 지연, 정면 팔·어깨, 머리 미세 움직임, 데이브식 외곽선(가장자리를 같은 재질의 어두운 색으로)을 추가한다 |
| D-27 | D-25의 fx 방식을 **B: over(최종 색 알파 레이어)**로 바꾼다 (2026-12-07, S2b 측정: Unity Linear 색공간에서 가산·곱셈은 8 % 오차, over는 0.87 %이고 Node 재조립과 바이트 단위로 같음). 제약: fx는 바로 뒤 레이어와 같은 패럴랙스를 써야 하고(예외: 빛에 속한 fx는 D-30의 `follows` + `add-linear`로 빛의 밴드를 따른다), 런타임 페이드는 불가. 가산 방식은 Gamma 프로젝트나 전용 셰이더용 옵션으로 남긴다. 갤러리 장면 소스는 저장소에 없으므로 장면은 직접 저작한다 (upstream 작성자에게 문의하는 것은 사용자 결정 사항) |
| D-28 | 장면 빛은 **B: 빛 위치를 내보내 Unity가 런타임 빛과 글로우 전용 레이어를 자동 배치** (2026-12-08, 사용자 선택). 구현: 장면마다 opt-in 스펙 `lights` → manifest `lights[]`(id = 빛 이름, 장면 px 위치, 밴드, linear+sRGB 색, 세기, 반경, 종류, 루프 변화) + `glow[]`(엔진 `emissive` 뷰의 발광 px만, 요소별·빛별 PNG). upstream 패치 없음 (`addLight` 가로채기 + 기존 디버그 뷰). 끄면 출력 바이트 동일, 켜도 `layers[]`·PNG 동일. `halo` 기본 `baked`(엔진 후광을 굽는다, Unity 글로우 끔 = 지금 모습 그대로), `runtime`은 엔진 bloom을 끄고 구워 Unity Bloom이 후광을 그린다. Unity: 프리팹 `Lights/<id>`(`PxaSceneLight`, 밴드 패럴랙스를 따름) + 요소 아래 `glow`/`glow__<빛>`(가산 HDR 셰이더 `PXA/Sprite Glow`), URP 2D Renderer일 때만 Light2D(Point)를 붙인다 (ProjectSettings·파이프라인 자산은 바꾸지 않음). 런타임 `PxaSceneLights` (켜고 끄기, 세기 배율, 빛별 접근, 깜빡임). Bloom은 opt-in 메뉴(Volume Profile, threshold 1.5 감마 = LDR px는 0 기여). HDR 카메라에서만 글로우(Auto). HDR은 색을 1단위 바꿀 수 있어(D-27) 글로우를 쓰지 않으면 HDR 끔이 정확. 05 §13.6, 07 §13. **남은 항목 결정 (2026-12-08, 사용자, 다른 세션에서 전달):** (1) Light2D 기본값은 끔 유지 (`PxaSceneLights.light2D` 런타임 옵트인), (2) 글로우 값 유지 (glowIntensity 4, Bloom threshold 1.5 / scatter 0.7, Light2D 세기 = 엔진 값 1:1). (3) workshop 뒤에서 비친 시계판은 지금처럼 발광으로 내보낸다 (의도된 광원으로 읽힘, 코드 변경 없음) |
| D-29 | 픽셀 밀도 **B** (2026-12-08, 밀도 스파이크 후 사용자 선택): 스타일 tier **`hd`** 추가. hi 체형을 약 64 px(항구 장면 `scale.figure`, 데이브 더 다이버 인게임 NPC와 같은 화면 비율)로, 재질당 4단 색조 램프(큰 클러스터), 3 × 4 눈, upstream P22 손(`handShape: "mitt"`)·부츠(`shoeShape: "boot"`) 실루엣, pxa 디테일 패스(`detail.mjs`: 눈·눈썹·코·입·귀, 머리 뭉치, V 칼라, 벨트·버클, 손목·손가락, 무릎·밑단, 밑창·앞코, 모서리 AA, 외톨이 px 정리)를 켠다. hd의 Q 지표 중 px 크기(Q3 눈, Q4 손, Q11 상하 움직임)는 기준 높이 48 px에 대한 비율로 바꾸며(hi·lo·legacy는 그대로, 기존 결과 불변), Q5는 디테일 패스가 의도한 1 px 강조를 상한 0.5 %까지 허용하고, hd의 palette 게이트는 피격 플래시 색을 따로 센다. 범위: 이번 단계는 주인공(`hero64`)만, 로스터 전환은 사용자 시각 판단 후 (`14` §15) |
| D-30 | 플레이그라운드 카메라·빛 정렬 (2026-12-08, 사용자 피드백 "추적 카메라가 좋다, 가로등 후광이 떨어진다"): **480 × 270 ×4 추적 카메라를 Playground 기본값**으로 하고 어긋남을 원인에서 고친다. (1) harbour는 `lights.halo: "runtime"` (후광 = 램프 밴드의 글로우 + Unity Bloom, 하늘에 굽지 않음). (2) 장면 스펙 fx에 opt-in `follows: "<빛 id>"`: 그 fx는 빛의 밴드 parallax를 쓰고(E-66 예외, manifest `light`), 기본 모드는 새 `add-linear` = 채널마다 `srgb8(linear(최종) − linear(뒤))`를 저장해 Unity Linear 가산(One One, sRGB 텍스처)으로 배경 위 어디서나 정확히 더한다 (재조립 `srgb8(linear(뒤) + linear(a))`, Node 테스트에서 1 이하). `follows`는 `lights`가 필요, `over`와 함께 쓰면 경고. 쓰지 않는 장면은 출력 바이트 동일. Unity: add-linear 요소에 `PxaSpriteAdd.mat` (PXA/Sprite Glow, `_Intensity` 1, 글로우로 취급 안 함), Gamma 프로젝트는 경고. harbour의 `haze`(램프 안개 + 불티)가 `follows: "lamp"`. (3) 떨림: 카메라 자리 = `SnapFollow` (스냅한 목표 − 스냅한 차이) 뒤 clamp·스냅 → 연속 이동에서 주인공 화면 x 반전 128 → 0. (4) `frameLocked` (옵션; 사용자가 플레이해 본 뒤 기본 **끔**으로 결정, 2026-12-08): 스프라이트가 애니메이션 프레임마다 몸을 따라잡고 프레임 동안은 제자리 → 프레임 안 발 미끄러짐 걷기 3.1 → 0 px, 달리기 9.1 → 0 px (대가: 카메라가 미끄러지는 동안 화면에서 주인공이 프레임마다 한 칸씩 나아가는 톱니, 진폭 걷기 약 4 px). (5) 주인공 조명(Sprite-Lit + Light2D)은 Playground의 선택이고 패키지 기본은 끔 그대로 (D-28). (6) 걷기 속도 (사용자 "걷기가 느리다", 2026-12-08): 이동 1.25 → 1.75 u/s, 걷기 클립 재생 1.4배(`matchAnimationSpeed`, 생성 클립은 그대로) → 주기 1.0 → 0.71 s, 보폭 일치 유지; 달리기 4 u/s 그대로 (달리기/걷기 2.29배). 측정·근거: WORK_LOG (26) |
| D-31 | 장면 배치 다듬기 규칙 (2026-12-08, 사용자 "배경은 아주 좋다, 위치가 안 맞는 부분을 조정"): **조정하되 다시 디자인하지 않는다**. (1) Playground의 장면 parallax 기준점은 x = 장면 가운데, y = 카메라가 쉬는 높이(이 view에서는 아래 끝) → 밴드는 구운 높이 그대로, 옆으로만 미끄러진다 (전: 집 14 px·바다 25 px 가라앉고 fore 아래 5 px 틈). (2) 앞 레이어(parallax > 1)가 장면 한쪽 가장자리에 닿으면 그쪽 카메라 끝에서 구운 자리에 놓는다 (샘플 `PxaForegroundEdges` + `PxaSceneParallax.ShiftRest`, 실행 중만): 가장자리가 보이는 곳은 그 끝뿐. 대가: 가운데에서는 fore가 8 px 더 왼쪽. (3) 걸을 수 있는 자리의 물건은 소품(콜라이더·장면 빛)으로만 두고 장면 그림에 같은 물건을 그리지 않는다 (harbour 그린 볼라드 제거, 볼라드 소품이 그 자리로). (4) `lights.halo: "runtime"` 장면의 `light.from` 소품도 bloom·breath 없이 굽고 halo 변경에 다시 빌드. (5) 장면 앞 레이어 실루엣은 장면 램프의 기존 팔레트 항목만 쓴다 (새 색을 넣으면 전역 팔레트 스냅이 배경을 바꿈). 근거: WORK_LOG (28) |
| D-32 | 장면 배치 편집기 (F20, 2026-12-08, 사용자 결정 "AI 없이 배치 편집"): Unity **PXA > Scene Layout Editor**가 열린 씬의 PXA 장면 prefab 인스턴스에 그 장면 `plan.json` 항목(shape box·outline, `light.lamps[n]`)을 Scene 뷰 핸들·숫자로 보여 주고 옮긴다. (1) 원본은 pxa 워크스페이스의 `assets/<id>/plan.json` — 워크스페이스는 manifest가 놓인 폴더를 `unity.assetsRoot` + `outDir`로 쓰는 `pxa.project.json`을 Unity 프로젝트 아래에서 찾는다 (경로를 프로젝트에 저장하지 않음; 기기별 덮어쓰기는 EditorPrefs). (2) 움직일 수 있는 것 = 장면 페이지가 plan에서 읽는 id (`box('<id>')`, `.id === '<id>'`, `plan.light.lamps[n]`) 또는 스펙 `layout.editable`; 함께 움직이는 묶음은 `layout.groups` (harbour: 가로등·등·램프 빛, 방앗간·지붕). 나머지는 읽기 전용 ("장면 스크립트로, AI 보조"). `layout`은 편집기 데이터 → sourceHash·lightHash 밖 (넣어도 다시 빌드 안 함). (3) 단위는 장면 px 정수: box는 페이지처럼 Math.round(값 × 크기), 쓸 때는 그 px로 반올림되는 가장 짧은 소수, outline 점은 정확히 이동. 쓰기는 바뀐 숫자 토큰만 교체 (나머지 바이트 그대로), px가 같은 값은 원래 글자 유지 → 되돌리면 원래 파일, `unchanged`. 같은 box를 가진 `regions`도 함께. (4) Apply = 디스크가 읽을 때와 다르면 거부 → 쓰기 → `pxa build <id> --json` 백그라운드 실행 (Node·pxa.mjs·환경 변수는 EditorPrefs) → 재임포트; 게이트 실패·exit 4(손 편집 출력)는 창에 표시, 출력은 건드리지 않음, 실패 뒤 "이전 plan.json 복원". 핸들은 밴드의 현재 parallax 오프셋을 더해 그림 위에 (Edit 모드에서는 0). 편집은 Edit 모드만. 근거: WORK_LOG (33) |
| D-33 | 원본 업데이트는 계속 가져온다 (2026-12-23, 사용자). 병합 안에서 충돌을 풀지 않고, 우리 코드를 먼저 `upstream-patch:` 커밋으로 비켜 놓은 뒤 자동 병합한다. 커밋을 버리는 동기화는 쓰지 않는다 (`UPSTREAM.md`) |
| D-34 | Unity 샘플을 저장소에 둔다 (2026-12-23, 사용자): `unity-sample/` = 허용 목록으로 거른 사본. 작업용 프로젝트(MCP, 실험)는 저장소 밖에 유지한다. 유료 에셋은 넣지 않는다 |
| D-35 | 배포 목표 (2026-12-23, 사용자): 설치한 사람이 어떤 AI로든 도트를 만들고 게임에 쓰게 한다. 추천 형태는 도구를 포함한 UPM 패키지 하나 (`18_DISTRIBUTION.md` A안). 구현은 M7 |
| D-36 | 캐릭터 그림은 **움직임은 뼈대, 중요한 픽셀은 글자 격자로 직접** (2026-12-23, 사용자). 이미지 파일 입력은 계속 금지한다. 주인공 비율은 성인(`normal`), D-17의 SD 기본값은 귀여운 화풍용으로 남긴다 |
| D-37 | 부드러움 목표는 산나비 · Katana ZERO (2026-12-23, 사용자). 프레임은 도구가 만들고(`tween`), AI는 핵심 자세와 그림만 만든다 |
