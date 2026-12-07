# 13. 캐릭터 픽셀아트 기법 레퍼런스 조사 (생성기 튜닝용)

- 작성일: 2026-12-07 · 상태: **조사 완료 (1차, 웹 문헌 기반)**
- 목적: 절차적 캐릭터 생성기를 Dave the Diver / Stardew Valley 수준으로 끌어올리기 위한 **측정 가능한 기법 파라미터** 수집. 대상 게임의 캐릭터·아트는 복제하지 않으며 이미지도 저장하지 않았다.
- 표기: **[F]** = 출처로 확인한 사실, **[E]** = 추정 (공개 스크린샷/일반 지식 기반, 실측 아님). 신뢰도 **H/M/L**.
- 한계: spriters-resource, Stardew 공식 위키, PCGamingWiki, Nexus는 자동 접근이 403으로 차단되어 시트 치수를 직접 확인하지 못했다. Dave the Diver의 인게임 스프라이트 치수는 공개 자료가 없다 (§6 gap).

## 1. 핵심 결론

| 항목 | 결론 |
|---|---|
| 확인된 가장 단단한 수치 | Stardew 농부: 프레임 16×32, 걷기 4프레임×200 ms, 달리기 8프레임(60–140 ms), 피부 3색·셔츠 3색·신발 4색·눈 2색 팔레트 스왑, 눈 높이 2 px, 화면 배율 4× [F, 디컴파일 코드] |
| Dave the Diver | 사람이 찍은 도트 캐릭터 + 3D/HD 배경 하이브리드, 고해상도 3D 원본을 도트로 옮길 때 "적절한 중간값"을 찾는다는 아트 리더 발언 [F]. 캐릭터 픽셀 치수는 미공개 → 45–60 px 높이 추정 [E-L] |
| DNF | 800×600 기준 화면, 와이드 모드에서도 캐릭터 크기 비율 유지 [F]. 몬스터 예시 180×160 px, 기본형 5일 → 러프 애니 3주 → 디테일 4개월 [F]. "오버 애니메이션"(타격 부위 과장)이 핵심 [F] |
| 생성기 목표 2단계 | **S-tier(Stardew형)**: 16×32 캔버스, 키 24–28 px, 2–2.5 등신, 재질당 3톤. **D-tier(Dave형)**: 48–64 캔버스, 키 40–56 px, 3–3.5 등신, 재질당 3–5톤 + 색조 이동 + 선택적 외곽선 (§4) |
| 조잡함과 좋은 도트의 차이 | 고아 픽셀 0에 가까움, 1px 선의 계단 리듬 균일, 색조 이동 램프, 순흑 외곽선 회피(셀아웃), 읽히는 얼굴(눈 2px 높이 이상의 대비), 손·발 덩어리 형태, 포즈 과장과 2차 모션 (§5) |

## 2. 게임별 조사

### 2.1 Stardew Valley (1차 타깃)

| 항목 | 값 | 근거 |
|---|---|---|
| 프레임 캔버스 | 농부·NPC 16×32, 아이템/타일 16×16, 초상화 64×64 | [F-H] 포럼·모드 페이지 (S2, S3, S4) |
| 실제 캐릭터 키 | 약 24–28 px (32 중 상단 여백·그림자 제외) | [E-M] |
| 등신 | 약 2–2.5 등신 (머리+머리카락 11–13 px) | [E-M] |
| 레이어 구성 | 몸 베이스 + 팔 + 셔츠 + 바지 + 머리카락(별도 텍스처, 16×32 소스, 색 틴트) + 액세서리 + 모자 | [F-H] 디컴파일 `FarmerRenderer` (S5) |
| 재질당 색 수 | 피부 3색(darkest/medium/lightest), 셔츠 3색, 신발 4색, 눈 2색은 고정 인덱스 팔레트 스왑. 바지·머리카락은 틴트 | [F-H] S5, S6 |
| 외곽선 | 1 px 어두운 외곽선, 순흑이 아닌 짙은 갈색 계열. 내부 경계는 어두운 톤으로 분리 | [E-M] |
| 음영 | 평면 셀 2–3톤, 캐릭터에 디더링 없음, AA 거의 없음, 하이라이트 1 px 수준 | [E-M] |
| 얼굴 | 눈은 2 px 높이 (정면 소스 폭 6 px = 양 눈+사이), 뒷모습에선 눈을 그리지 않음, 깜박임/눈 종류는 별도 프레임. 오버월드 스프라이트에 입은 사실상 없음 → 감정은 64×64 초상화가 담당 | [F-H] 눈 S5 / [E-H] 입 |
| 방향 | 4방향 (down/right/up/left 각각 별도 프레임 인덱스) | [F-H] S6 |
| 애니메이션 | 걷기 4f × 200 ms (=5 fps). 달리기 8f, 60–140 ms, 프레임별 수직 오프셋 −1~−4 px. 도구 5f (100/40/40/220+30·power/75 ms). 검 7f (55/45/25/25/25 ms…). 프레임별 머리·얼굴 Y 오프셋 표(−4~+6 px)로 몸통과 머리를 따로 바운스 | [F-H] S6, S5 (구버전 코드, 최신판과 수치 차이 가능) |
| 대기 | 별도 idle 루프 없음, 정지 프레임 | [E-M] |
| 렌더 배율 | `pixelZoom` = 4 (16 px 타일 → 화면 64 px). 줌 75–200% 비정수 시 선형 필터로 흐려짐 | [F-M] S5, S7 |
| 배경 분리 | 외곽선 + 캐릭터가 배경보다 채도·명도 대비가 높음, 발밑 타원 그림자 | [E-M] |
| 개발자 발언 | Barone은 도트 경험 없이 독학, 초기 버전을 스스로 "꽤 끔찍했다"고 평가 (반복 리드로우) | [F-M] S8 |

### 2.2 Dave the Diver (1차 타깃)

| 항목 | 값 | 근거 |
|---|---|---|
| 아트 구조 | 도트 캐릭터 + 3D 오브젝트/배경(수중) + HD 배경. 2D만으로는 수중이 "보기 좋지 않아" 3D를 추가, 이후 생물까지 3D로 확장. "2D Dave가 3D 상어와 싸우는 것이 가장 어려웠다" | [F-H] S9, S10 |
| 엔진/렌더 | Unity URP, Shader Graph, Cinemachine, 플랫폼별 RP Asset | [F-H] S10, S11 |
| 도트 제작 원칙 | "최종 도트는 사람이 찍는다", AI는 스케치 단계만 | [F-H] S12 |
| 3D→도트 변환 | (콜라보 캐릭터) "원본은 디테일한 해상도의 3D 캐릭터인데 픽셀로 옮기다 보니 적절한 중간값을 찾아 작업", 수염 톤을 2–3회 조정, "픽셀 몇 개 더" 요청 다수 → 미세 톤 차이를 도트로 표현하기 어렵다 | [F-H] S12 |
| 컷인 도트 장면 | 320×180 이미지를 4×로 1920×1080 컨테이너에 표시 (타임스킵 등 연출 장면) | [F-H] S13 (모드 분석) |
| 실제 캐릭터 키 | 인게임 약 45–60 px | [E-L] 공개 수치 없음 |
| 등신 | 약 3–3.5 등신, 둥글고 두꺼운 체형 (초기 디자인부터 "둥글고 뚱뚱한 조형") | [F-M] 체형 S14 / [E-M] 등신 |
| 외곽선 | 짙은 유채색 외곽선(남색·갈색 계열), 밝은 면은 외곽선이 밝아지는 셀아웃 경향 | [E-M] |
| 음영 | 재질당 3–5톤, 그림자 쪽 색조를 차갑게 이동, 디더링 최소, 하이라이트 1–2 px 점·선, 수중에서는 전역 색 그레이딩 위에 캐릭터 대비 유지 | [E-M] |
| 얼굴 | 작은 눈(1–2 px 폭), 눈썹·입이 1–3 px 선으로 표정 전달, 과장된 컷신 표정 | [E-M] |
| 방향 | 횡스크롤 측면 위주 (좌우 미러) + 레스토랑 구간은 측면/정면 혼용 | [E-M] |
| 애니메이션 | 슬랩스틱 과장, 스쿼시·스트레치, 2차 모션(배·장비), 프레임 수 많음 (걷기 6–8f, 10–12 fps 수준) | [E-L] |
| 배경 분리 | 2D 도트(경계 선명) vs 3D/HD(부드러운 텍스처)의 렌더링 질감 차이 자체가 분리 수단 | [F-M] S15(2차 분석) / [E-M] |

### 2.3 The Count Lucanor

| 항목 | 값 | 근거 |
|---|---|---|
| 스타일 | "8비트와 16비트의 중간" 레트로 도트, 8-bit 미학 | [F-H] S16, S17 |
| 엔진 | Yuppie Psycho와 같은 자체 엔진 계열 (PCGW는 MonoGame으로 기재) | [F-L] S18 (유저 글) |
| 캐릭터 키 / 등신 | 약 24–32 px, 2–2.5 등신, 탑다운 4방향 | [E-L] |
| 외곽선 / 음영 | 순흑에 가까운 외곽선, 제한 팔레트, 2–3톤 셀 | [E-L] |
| 애니메이션 | 인게임은 저프레임, 컷신은 고품질 — "컷신 1분에 약 2주", 전편 유지는 불가 | [F-H] S17 |
| 시사점 | 저해상도 캐릭터 + 공들인 이벤트 연출 분리 전략 | |

### 2.4 Yuppie Psycho

| 항목 | 값 | 근거 |
|---|---|---|
| 스타일 | 탐색 화면은 16-bit 풍 도트, 컷신·초상화는 로파이 애니메 풍. 영향: 이토 준지, 카고 신타로 | [F-H] S19, S20, S21 |
| 엔진 | 자체 엔진 (Count Lucanor 계열) | [F-M] S18, S22 |
| 캐릭터 키 / 등신 | 약 32 px, 2.5 등신, 탑다운 4방향 | [E-L] |
| 외곽선 / 음영 | 어두운 외곽선, 2–3톤, 형광 녹색 브랜딩과 대비되는 무채색 사무실 배경 | [F-M] 색 방향 S22 / [E-L] |
| 얼굴 | 오버월드 얼굴 최소화, 감정은 초상화 담당 (Stardew와 같은 분업) | [E-M] |
| 평가 | 한 리뷰는 탐색 도트를 "평범"하다고, 컷신·초상화는 호평 → 캐릭터 소형 도트만으로는 인상이 약함 | [F-M] S20 |

### 2.5 Dungeon & Fighter (상한 레퍼런스)

| 항목 | 값 | 근거 |
|---|---|---|
| 기준 화면 | 800×600 (이후 1066×600 / 1280×720 / 1600×900 와이드). 와이드에서도 "800×600과 크게 다르지 않은 캐릭터 크기 비율" 유지 | [F-H] S23 |
| 몬스터 캔버스 예 | 180×160 px (레이드 몬스터) | [F-H] S24 |
| 플레이어 캐릭터 키 | 약 110–140 px (800×600 기준) | [E-M] |
| 등신 | 약 6–7 등신 애니메 비율 | [E-M] |
| 제작 공정 | 원화 → 인게임 크기 자세 시안 → 도트 기본형 → 대기·이동·공격 러프 애니 → 디테일 → 인게임 테스트 → 최종. 기본형 5일, 러프 3주, 디테일 약 4개월 | [F-H] S24 |
| 단순화 | "큰 원화를 작은 도트로 표현하는 것"이 가장 어려움, 팀 간 협의로 원화 일부를 생략·강조 | [F-H] S25 |
| 핵심 기법 | "오버 애니메이션": 타격 순간 주먹 확대 등 부위 과장 (3D에서 어려운 2D 고유 장점) | [F-H] S25 |
| 품질 철학 | "작을수록 퀄리티가 높아진다기보다 작을수록 정교한 작업을 해야 한다", 얼굴은 원화와 최대한 유사, 실루엣 보호 | [F-H] S24 |
| 음영 | 재질당 5–8톤 이상, 부드러운 그라데이션, 외곽 AA, 외곽선은 유채색 | [E-M] |
| 방향 / 애니 | 측면 2방향(좌우 미러), 벨트스크롤. 공격은 다수 프레임 + 스미어/잔상 + 히트스톱 | [E-M] |
| 배경 분리 | 몬스터를 배경에 올린 뒤 색감 최종 조정 | [F-M] S25 |

## 3. 비교 표

| 항목 | Stardew | Dave the Diver | Count Lucanor | Yuppie Psycho | DNF |
|---|---|---|---|---|---|
| 캔버스 | 16×32 [F] | 미공개 (48–64 □) [E-L] | ~32 [E-L] | ~32 [E-L] | 가변, 수백 px [E] |
| 캐릭터 키 | 24–28 [E-M] | 45–60 [E-L] | 24–32 [E-L] | ~32 [E-L] | 110–140 [E-M] |
| 등신 | 2–2.5 | 3–3.5 | 2–2.5 | 2.5 | 6–7 |
| 외곽선 | 짙은 갈색 1px | 유채색 + 셀아웃 | 흑에 가까움 | 어두운 색 | 유채색 + AA |
| 재질당 톤 | 3 (신발 4) [F] | 3–5 | 2–3 | 2–3 | 5–8+ |
| 디더링 | 없음 | 최소 | 소량 가능 | 소량 | 거의 없음 (AA로 대체) |
| 얼굴 | 눈 2px 높이 [F], 입 없음, 초상화 64×64 [F] | 눈 1–2px + 입·눈썹 선 | 최소 | 최소 + 초상화 | 원화 유사 상세 얼굴 |
| 방향 | 4방향 [F] | 측면(+정면) | 4방향 | 4방향 | 측면 |
| 걷기 | 4f × 200 ms [F] | 6–8f [E-L] | 저프레임 [E] | 저프레임 [E] | 다프레임 [E] |
| 렌더 배율 | 4× [F] | 컷인 4× [F], 인게임 미상 | 미상 | 미상 | 800×600 기준 [F] |
| 배경 분리 | 대비 + 발밑 그림자 | 2D/3D 질감 차 + 대비 | 외곽선 | 외곽선 + 색 대비 | 색감 최종 조정 [F] |

## 4. 생성기 기법 타깃

| 파라미터 | S-tier (Stardew형) | D-tier (Dave형) | 측정 방법 |
|---|---|---|---|
| 캔버스 | 16×32 | 48×48 또는 64×64 | 고정 |
| 캐릭터 키 | 24–28 px | 40–56 px | 불투명 픽셀 bbox 높이 |
| 등신 | 2.0–2.5 (머리 11–13 px) | 3.0–3.5 (머리 14–18 px) | 키 / 머리 bbox 높이 |
| 재질당 톤 | 3 (그림자/기본/하이라이트) | 3–5 (+반사광/스페큘러 1) | 재질 마스크별 고유 색 수 |
| 캐릭터 전체 색 | 12–20 | 20–32 | 고유 색 수 (외곽선 포함) |
| 색조 이동 | 그림자 쪽 −10~−20°, 하이라이트 +5~+15° (따뜻한 쪽) | 그림자 −15~−30°, 채도는 중간톤 최대 | HSV 램프 검사 [E: 일반 기법 S27, S28] |
| 외곽선 | 1 px, 순흑 금지 (명도 L* 10–25, 인접 재질 색조) | 셀아웃: 재질 그림자 톤 −1 단계, 광원 쪽은 외곽선 밝힘 | 외곽 픽셀 색과 인접 내부 색의 색조 차 |
| 얼굴 | 눈 1×2 px 2개 (정면 양 눈 간격 2–3 px), 입 없음, 뒷모습 눈 없음 | 눈 1–2×2–3 px + 1 px 하이라이트 선택, 눈썹 1 px, 입 1–3 px | 얼굴 영역 템플릿 검사 |
| 머리카락 | 1개 덩어리 + 틴트 3톤, 앞머리 1–2개 돌출 클러스터 | 큰 덩어리 2–4개, 끝 가늘게, 하이라이트 띠 1줄 | 클러스터 수 |
| 손·발 | 손 2×2–2×3 덩어리, 발 2–3 px 폭, 신발은 별도 색 | 손 3×3 이상 (엄지 암시), 발 4–6 px 앞코 | 말단 클러스터 크기 |
| 방향 | 4 (좌는 우 미러 허용) | 측면 2 (미러) + 정면 선택 | |
| 대기 | 1f (정지) 또는 2f 호흡 | 4–6f, 1 px 호흡 + 2차 모션 | |
| 걷기 | 4f, 200 ms/f (5 fps), 머리 Y ±1 px 바운스 | 6–8f, 80–120 ms/f, 몸통 Y −1~−2 px | 프레임 수·타이밍 |
| 달리기 | 8f, 60–140 ms 가변, Y −1~−4 px | 6–8f, 60–90 ms | |
| 공격/도구 | 5–7f, 예비동작 길게·임팩트 짧게 (예: 100/40/40/220/75 ms) | 5–8f + 스미어 1f + 임팩트 홀드 2–3f, 부위 과장 | 타이밍 곡선 |
| 렌더 | 정수 배율 4×, 포인트 필터 | 정수 배율 3–4×, 포인트 필터 | |

S-tier 수치 중 프레임 수·타이밍·팔레트 스왑 개수·눈 높이·배율은 [F], 나머지는 [E]. D-tier는 전부 [E].

## 5. 좋은 도트 캐릭터 vs 조잡한 절차 생성 — 판별 기준

| 기준 | 좋은 캐릭터 | 조잡한 생성물의 흔한 증상 | 자동 검사 아이디어 |
|---|---|---|---|
| 실루엣 | 단색으로 칠해도 직업·포즈가 읽힘, 팔·다리 사이 음수 공간 | 직사각형 덩어리, 팔이 몸통에 붙음 | 실루엣 볼록도·음수 공간 비율 |
| 얼굴 가독성 | 눈이 피부와 명도 대비 큼, 양 눈 대칭, 머리카락이 눈을 덮지 않음 | 눈이 1 px 점이거나 피부와 비슷한 톤 | 눈 픽셀과 피부의 ΔL* ≥ 30 |
| 손·발 | 의도된 덩어리(장갑·신발 색 구분), 끝이 둥글거나 앞코 | 1 px 막대 팔 끝, 발 구분 없음 | 말단 클러스터 ≥ 2×2 |
| 선택적 외곽선 | 외곽선이 인접 재질 색을 따르고 광원 쪽은 밝음 | 전체 #000 외곽선 → 스티커처럼 평평 | 외곽선 색 = 인접 그림자 톤 −1 |
| 색조 이동 램프 | 어두울수록 차갑게·밝을수록 따뜻하게, 중간톤 채도 최대 | 명도만 바꾼 "직선 램프" → 탁함 | 램프 색조 단조 이동 검사 |
| 클러스터 청결 | 고아 픽셀 거의 없음, 1 px 선의 계단 길이 규칙적 (1-2-3 또는 2-2-2) | 노이즈 같은 단일 픽셀, 불규칙 계단(재기) | 고아 픽셀 수 ≤ 1–2 (눈·하이라이트 제외), 계단 길이 단조성 |
| 밴딩·필로우 셰이딩 회피 | 광원 방향이 일관됨 (보통 좌상단) | 외곽에서 중심으로 동심원 음영, 톤 경계가 평행 | 음영 경계 방향 일관성 |
| 포즈 과장 | 걷기·공격에 예비동작, 무게 이동, 임팩트 프레임 과장 (DNF "오버 애니메이션") | 팔다리만 좌우로 흔듦, 몸통 고정 | 프레임 간 몸통 Y 변화 ≥ 1 px |
| 2차 모션 | 머리카락·옷자락·배가 1–2프레임 늦게 따라옴, 머리와 몸 별도 Y 오프셋 (Stardew 표 방식) | 전 부위 동시 이동 | 부위별 위상 지연 |
| 배경 분리 | 캐릭터 채도·명도 대비가 배경보다 큼, 발밑 그림자 | 배경과 같은 명도대에 묻힘 | 캐릭터 평균 L* vs 배경 L* 차 |

## 6. Gap (미검증)

| 항목 | 상태 |
|---|---|
| Dave the Diver 인게임 캐릭터 픽셀 높이·프레임 수·외곽선 정책 | 공개 자료 없음. 보유 게임 스크린샷(정수 배율 확인 후)으로 직접 실측 필요 |
| Count Lucanor / Yuppie Psycho 스프라이트 치수·내부 해상도 | 공개 자료 없음 (PCGamingWiki 403). 실측 필요 |
| DNF 플레이어 캐릭터 실제 픽셀 키 | 공식 수치 없음, 추정값만 |
| Stardew 수치의 버전 차이 | 디컴파일 저장소는 구버전 코드. 1.6 기준 타이밍 재확인 권장 |
| spriters-resource 시트 치수 | 자동 접근 403으로 미확인 |

## 7. 출처

| ID | 출처 |
|---|---|
| S1 | Stardew Valley Wiki, Modding:Farmer sprite — https://stardewvalleywiki.com/Modding:Farmer_sprite (403, 검색 요약만) |
| S2 | Stardew 포럼 "Sprite size (First time modding SV)" — https://forums.stardewvalley.net/threads/sprite-size-first-time-modding-sv.7128/latest |
| S3 | Nexus Mods (농부 동작 16×32 PNG 추출) — https://www.nexusmods.com/stardewvalley/mods/37108 (검색 요약) |
| S4 | Nexus Mods (NPC 16×32 제한) — https://www.nexusmods.com/stardewvalley/mods/14487 (검색 요약) |
| S5 | 디컴파일 FarmerRenderer.cs — https://github.com/E-riCA0/StawdewValley/blob/master/FarmerRenderer.cs |
| S6 | 디컴파일 FarmerSprite.cs — https://github.com/E-riCA0/StawdewValley/blob/master/FarmerSprite.cs ; 피부 3색 스왑: https://forums.stardewvalley.net/threads/issue-with-sleeves.51290/latest |
| S7 | True Zoom 모드 (선형 필터 설명) — https://www.curseforge.com/stardewvalley/mods/true-zoom |
| S8 | PC Gamer 인터뷰 — https://www.pcgamer.com/stardew-valley-interview/ |
| S9 | Game Developer, Dave the Diver 인터뷰 — https://gamedeveloper.com/design/dave-the-diver |
| S10 | Game World Observer (Unity 사례) — https://gameworldobserver.com/2023/12/04/dave-the-diver-unity-2d-3d-graphics-optimization-mintrocket |
| S11 | 80.lv — https://80.lv/articles/dave-the-diver-developer-on-mixing-2d-3d-using-unity-urp ; Unity 사례 — https://unity.com/case-study/dave-diver |
| S12 | 인벤 인터뷰 "10,000,000장의 데이브 더 다이버" — https://www.inven.co.kr/webzine/news/?news=321630 |
| S13 | DaveTheDiver-UltrawideFix README — https://github.com/chrismostert/DaveTheDiver-UltrawideFix |
| S14 | 4Gamer CGDC 2026 보도 — https://www.4gamer.net/games/635/G063598/20260803023/ |
| S15 | 아트 분석 블로그 (2차, 신뢰 낮음) — https://halabaojia.com/collection/20251124-dave-the-diver-pixel-hd-hybrid-visual-design/ |
| S16 | Steam / Epic 상점 페이지 — https://store.steampowered.com/app/440880/ ; https://store.epicgames.com/p/the-count-lucanor |
| S17 | Francisco Calvelo 인터뷰 — https://surrealandcreepy.wordpress.com/2019/05/07/interview-with-francisco-calvelo-from-baroque-decay-the-creators-of-count-lucanor-and-yuppie-psycho/ |
| S18 | Steam 토론 (엔진 공유, 유저 글) — https://steamcommunity.com/app/597760/discussions/1/3001052356449150247/ |
| S19 | Wikipedia Yuppie Psycho — https://en.wikipedia.org/wiki/Yuppie_Psycho |
| S20 | TheSixthAxis 리뷰 — https://www.thesixthaxis.com/?p=333559 ; Rely on Horror — https://www.relyonhorror.com/reviews/review-yuppie-psycho |
| S21 | DualShockers — https://www.dualshockers.com/yuppie-psycho-is-a-survivor-horror-experience-set-inside-a-corporate-office/ |
| S22 | Game Developer 포스트모템 — https://gamedeveloper.com/design/post-mortem-yuppie-psycho |
| S23 | 던전앤파이터 와이드 해상도 모드 공지 — https://df.nexon.com/pr/actupdate/MDAwODU/?cat=102 |
| S24 | 게임톡 "던파 도트 아트가 점점 발전하는 이유는?" — https://www.gametoc.co.kr/news/articleView.html?idxno=89494 |
| S25 | 뉴스토마토 "오버 애니메이션으로 통쾌한 타격감 극대화" — https://www.newstomato.com/ReadNews.aspx?no=981403 |
| S26 | Lospec 외곽선 1·2부 — https://lospec.com/articles/pixel-art-outlines ; https://lospec.com/articles/pixel-art-outlines-part-2-using-color |
| S27 | Gamedev.net Color Palettes (직선 램프 문제) — https://gamedev.net/articles/visual-arts/color-palettes-r4964/ |
| S28 | 고아 픽셀 / AA — https://medium.com/pixel-grimoire/how-to-start-making-pixel-art-2-bcd705cb04d7 ; https://pixelparmesan.com/anti-aliasing-fundamentals-for-pixel-artists |

## 8. 다음 단계

- 생성기에 §4 S-tier 파라미터부터 적용하고 §5 자동 검사(고아 픽셀, 외곽선 색, 램프 색조, 눈 대비)를 golden 검사에 추가할지 결정.
- Dave/Lucanor/Yuppie 수치는 보유 게임 스크린샷 실측으로 [E]→[F] 승격 (이미지는 저장소 밖에서만 다룸).
