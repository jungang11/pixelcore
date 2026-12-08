# 14. S3 캐릭터 품질 스파이크 (1부: 내부 분석 + 프로토타입)

- 작성일: 2026-12-07 · 상태: **1부 완료 → D-22 범위 B 적용 완료 (§9 결과)**
- 질문: 애니메이션은 괜찮은데 "사람 자체가 조잡해 보인다". 왜 그런가, 옵션만으로 어디까지 되는가, 무엇을 고쳐야 하는가.
- 목표 수준: `13_CHARACTER_REFERENCE_RESEARCH.md` §4의 S-tier(Stardew형: 키 24–28 px, 2–2.5 등신, 재질당 3톤)와 D-tier(Dave형: 키 40–56 px, 3–3.5 등신, 재질당 3–5톤, 셀아웃).
- 방법: `examples/sd-hero`를 임시 폴더에 복사해 `pxa init` → `build --all` → `preview hero`(13/13 게이트 통과, lone-px 경고 8.0 %). 이어 CPU 경로 스크래치 스크립트로 같은 캐릭터의 변형을 렌더했다. upstream 수정안은 **임시 폴더의 `body.js` 사본**(import만 절대 경로로 바꾼 것)에 `s3` 옵션으로 넣어 시험했다. 저장소의 upstream 파일은 건드리지 않았다.
- 재현 스크립트는 세션 임시 폴더(`<scratch>/s3/`: `lib.mjs`, `body_s3.js`, `v1`–`v7`)에만 있다. 수정 내용은 §6에 다시 만들 수 있을 만큼 적었다.

## 1. 결론

| # | 결론 |
|---|---|
| 1 | 조잡함의 주원인은 **키가 아니라 구성 방식**이다. Stardew도 24–28 px다 (13 §2.1). 현재 H28 SD는 머리 14 px로 S-tier 크기 범위 안에 있다 |
| 2 | 가장 큰 4가지: ① 정면·후면 몸통이 상자이고 팔이 바깥 끝에 1–2 px 막대로 붙음 ② 팔·다리 반지름이 H에 비례해 너무 가늘어 외곽선만 남음 (H28 팔 지름 ≈ 2.6 px) ③ 머리카락이 매끈한 타원 모자 하나뿐 (앞머리·옆머리 없음, 정면에선 얇은 띠) ④ 눈이 H와 무관하게 항상 1×2 px |
| 3 | 2차 원인: 명도만 바꾼 예제 램프(탁함), 순흑 외곽선 (H < 32 px면 selout 자동 꺼짐, 옵션으로 못 켬), 정면 얼굴 아래쪽 그림자 띠가 수염처럼 읽힘 |
| 4 | 옵션만으로: 색조 이동 램프 + 유채색 외곽선(후처리) + 비율 조정으로 **색감은 확실히 좋아지지만**, 상자 몸통·막대 팔·모자 머리·점 눈은 그대로다 (§4 K1, K2, T1) |
| 5 | upstream `body.js`에 opt-in 옵션 5–6개(약 60–90줄)를 넣으면 같은 캐릭터가 게임 스프라이트로 읽히는 수준이 된다 (§4 T2, K4). 기본값을 끄면 기존 출력은 그대로다 |
| 6 | pxa `lone-px` 게이트(4-이웃)는 오해를 부른다: 기준 캐릭터 측면 4-이웃 고아 9.3 % 중 4.0 %p가 대각선 외곽선 계단, **8-이웃 고아는 0.9 %** |

## 2. 진단 (기준: 현재 SD 프리셋 H 28, head 0.5, build 1.3, meadow 램프)

이미지: `spikes/s3/previews/s3-a0-baseline-8x.png` (8×: 측면 대기, 측면 걷기 2장, 3/4, 정면, 정면 걷기, 후면)

| 증상 (보이는 것) | 원인 (코드·수치) | 영향 |
|---|---|---|
| 정면·후면이 "탁자": 넓고 낮은 상자 몸통 + 바깥 끝 막대 팔 | `body.js` createBiped: 팔의 옆 위치 `szL = sw + rArm·0.9` (몸통 바로 바깥), 먼 팔은 몸통보다 먼저 그려 가려짐, 몸통 polygon이 어깨 ±0.95 sw → 허리 ±1.02 hw로 거의 직사각형, 가슴 타원 높이 0.1 H | 최상 |
| 팔·다리가 외곽선뿐 (손발 덩어리 없음) | `rArm = max(1, 0.046 H)`, `rLeg = 0.056 H`, `rHand = 0.05 H`: H28이면 팔 지름 ≈ 2.6 px → 내부 0–1 px. SD 비율이어도 팔다리 굵기는 일반 비율 공식 | 최상 |
| 머리카락이 모자/헬멧처럼 보임, 정면에선 얇은 띠 | 머리카락 = cap 타원 1개 (+ 측면 뒤통수 타원). 앞머리·옆머리·삐침 없음. 정면에서 `lift = capLift + 0.3·front`로 cap이 위로 올라가 띠가 됨 | 상 |
| `hairLen > 0`이면 정면 얼굴 가운데를 머리카락이 가림 | hairLen 캡슐을 머리 **뒤에 u 방향**으로 그리는데, 정면에서는 u가 깊이라 캡슐이 얼굴 한가운데에 겹침 (그리는 순서도 얼굴 뒤) | 상 (S0에서 발견) |
| 큰 캐릭터일수록 얼굴이 비어 보임 | 눈 높이 `eh = H ≥ 22 ? 2 : 1`, 폭 1 고정. H64에서도 1×2 px | 중–상 |
| 정면 얼굴에 대각선 명암 + 아래쪽 어두운 띠 (수염처럼 읽힘) | face 파트도 광원 행진(form tones)을 받음 → 좌상 밝음 / 우하 −1 띠 | 중 |
| 탁한 색, 스티커 같은 외곽 | 예제 램프가 사실상 명도 직선 (색조 이동 약함). 외곽선 순흑 `#0b0a0e`. `selout`은 그려진 키 ≥ 32 px일 때만 자동이고 createBiped가 옵션을 넘기지 않음 | 중 |
| 정면 공격이 약함 | 손 목표가 (u, v)뿐 → 정면에선 u가 깊이라 휘두름이 위아래로만 보이고 칼은 카메라를 향해 짧아짐 (`render.mjs` blade도 (u, v) 평면) | 중 (동작) |
| 정면 걷기에서 팔이 안 흔들림, 다리는 들기만 | 팔 흔들기·보폭 모두 u 방향 → 정면에선 깊이로 사라짐 | 중 (동작) |

## 3. 품질 레버

| 레버 | 현재 (SD) | pxa 스펙에서 | 관찰 결과 |
|---|---|---|---|
| 키 H | 28 | `body.options.H` | 키를 올리면 팔다리·얼굴이 살아나지만 S-tier는 원래 24–28 px. 키만 올리는 건 정답 아님 (§4 A 시트) |
| 머리 비율 head | 0.5 (2 등신) | `head` | 0.44–0.45가 SD에 더 안정적. D-tier는 0.31–0.33 |
| 체격 build | 1.3 | `build` | 1.3은 큰 H에서 냉장고 몸통 (T3 1차 시도). 1.05–1.2 권장. 둥근 체형은 옵션 없음 |
| 상의 길이 hem, 소매, belt, folds | 0.3 / short / 없음 / 1 | 있음 | 효과 작음. belt는 큰 H에서 허리 구분에 도움 |
| 얼굴 face | true | **bool만** | upstream FaceOptions(lift, eye, white, mouth)를 pxa가 못 씀 |
| 눈썹 brow | 없음 | `brow` | 표정이 조금 생김 (B1). 싸고 안전 |
| 눈 크기 | 1×2 고정 | 없음 | **upstream 변경 필요** (P4) |
| 머리 모양 | cap 1개, hairLen | `hairLen` | hairLen은 정면 버그. 앞머리 등은 **upstream 또는 drawHead 모듈 필요** |
| 팔다리 굵기 | 0.046–0.056 H | 없음 | **upstream 변경 필요** (P3) |
| 정면 몸통·팔 배치 | 상자 + 바깥 막대 | 없음 | **upstream 변경 필요** (P1) |
| 램프 단계 수 | 4–6 | `steps` | 단계 수만 늘리면 오히려 어두워짐: 중간 톤 = index 2(5색 이상) 또는 1(4색 이하) 고정. 6색은 "[깊은 그림자, 그림자, **중간**, 밝음, 하이라이트, 반사]"로 직접 지정해야 함 |
| 색조 이동 | 약함 | 키 색을 바꾸면 됨 | 그림자 보라·남색 쪽, 밝은 쪽 주황·크림으로 6색 직접 지정 → 가장 싼 큰 개선 (B3, K1) |
| 외곽선 색 | 순흑 | `style.outline` 한 색 | 짙은 보라·갈색 잉크는 약간 개선. 재질별 색 외곽선은 **후처리 필요** (X1) |
| selout | H < 32 꺼짐 | 없음 | createBiped가 `selout`을 createFigure에 안 넘김 (P6, 1줄) |
| 고아 픽셀 | 4-이웃 6–9 % | 게이트 경고 | 8-이웃 기준 0.9–1.4 % → 실제 노이즈는 적음. 게이트 정의 문제 (X3) |

## 4. 변형 결과 (4× 컨택트 시트, 모든 행: 측면 대기 · 측면 걷기 2장 · 3/4 · 정면 · 정면 걷기 · 후면)

| 이미지 | 행 | 관찰 |
|---|---|---|
| `spikes/s3/previews/s3-a0-baseline-8x.png` | 현재 SD 기준 | §2 진단의 근거 |
| `spikes/s3/previews/s3-c-patch-steps.png` | C0 H40 head .36 + 색조 램프 (패치 없음) → C1 +P1 정면 팔·몸통 → C2 +P3 팔다리 ×1.3 → C3 +P2 앞머리·옆머리·볼륨 | 단계마다 정면이 사람다워짐. P1과 P2의 효과가 가장 큼 |
| `spikes/s3/previews/s3-d-best.png` | K0 기준 · K1 옵션만 SD H36 · K2 옵션만 H40 · K3 패치 SD H36 · K4 패치 H40 | 옵션만(K1·K2)은 색은 좋아지나 정면 상자·막대 팔·모자 머리가 남음. 패치(K3·K4)는 정면·3/4가 읽힘 |
| `spikes/s3/previews/s3-f-tiers.png` | T0 기준 · T1 S-tier 옵션만 (H28 head .44, 4색 색조 램프, 유채색 외곽) · T2 S-tier 패치 · T3 D-tier 옵션만 (H48 head .31) · T4 D-tier 패치 + 배(P5) | T2가 같은 28 px에서 가장 큰 개선. T4는 Dave 방향의 둥근 체형이 처음 나옴 (머리 모양·밑단 띠는 더 다듬어야 함) |

추가로 임시 폴더에만 둔 시트: 키·비율 6종(H28/40/48/64), 옵션 레버 10종(B0–B9), 패치 걷기 8프레임 × 3 view.

### 4.1 추천 (2–3개)

| 순위 | 후보 | 이유 |
|---|---|---|
| 1 | **T2 S-tier 패치**: H28, head .44, build 1.15, 4색 색조 램프, P1+P2+P3(×1.5)+P4(1×2, 평면 얼굴), 유채색 외곽 | 연구 S-tier 수치(키 24–28, 2.2 등신, 재질당 3–4톤)에 맞고, 기존 셀 크기를 유지. 정면·후면이 처음으로 사람 형태 |
| 2 | **K4 중간형**: H40, head .36, build 1.05, 6색 색조 램프, P1–P4 (눈 2×3) | 얼굴 표정이 가장 잘 읽힘. 측면 횡스크롤 + 4방향 모두 무난. 셀 [72–80, 56–64] 필요 |
| 3 | **T4 D-tier 시작점**: H48, head .31, build 1.05, P1–P5 (배) | Dave형 둥근 체형의 기반. 머리 모양 프리셋·밑단 처리·손 크기가 더 필요 (§6 U2b) |

옵션만으로 지금 바로 쓸 수 있는 것: **K1**(SD H36 head .45 + 6색 색조 램프 + brow) — 단, 유채색 외곽은 X1 구현 전에는 스타일 `outline` 한 색(짙은 보라 갈색)으로만.

## 5. 옵션만으로 안 되는 것

| 항목 | 왜 옵션으로 안 되나 |
|---|---|
| 정면·후면 팔 위치, 몸통 테이퍼 | `szL`, 몸통 polygon, 먼 팔 그리는 순서가 상수 |
| 팔다리·손·신발 굵기 | 반지름이 H 비례 상수 |
| 앞머리·옆머리·삐침·머리 볼륨, 정면 긴 머리 | cap 1개 + hairLen 캡슐 고정. `drawHead`는 pxa 스펙에서 못 씀 (모듈만 가능) |
| 눈 크기·하이라이트 | `eh` 상수, faceMarks 폭 1 |
| 얼굴 평면 처리, FaceOptions | face 파트 flat 불가, pxa는 face를 bool로만 받음 |
| 작은 캐릭터 selout | createFigure 옵션이 createBiped에서 막힘 |
| 재질별 외곽선 색 | figure kit은 외곽선 한 색 (+ selout 시 파트 최암색) |
| 둥근 배·어깨 좁은 체형 | build는 어깨·엉덩이 같은 배율 |
| 정면 공격·정면 걷기 | 손·발 목표에 옆(z) 성분이 없음 |

## 6. 코드 변경 제안 (영향 / 노력 순)

### 6.1 upstream figure kit (D-19: 별도 `upstream-patch:` 커밋 + `UPSTREAM.md` 기록, 전부 opt-in, 기본값이면 출력 동일)

| ID | 파일:함수 | 내용 (프로토타입에서 쓴 값) | 기대 효과 | 크기 |
|---|---|---|---|---|
| P1 | `anim/body.js` createBiped `build()` | `|turn| ≤ 0.34`(정면·후면)일 때 팔 z = `sw·arms`(0.8: 몸통 옆면에 겹침), 먼 팔도 몸통 **뒤에** 그리기, 허리 `taper`(0.1–0.15), 가슴 타원 높이 ×`chestH`(1.3) | 상자+막대 → 어깨·팔·허리가 있는 정면/후면. 가장 큰 개선 | 약 12줄 |
| P2a | 같은 함수, 머리 블록 | 정면(front > 0.2)에서 hairLen을 **머리보다 먼저**, z = ±0.55 hu 두 갈래로 | 긴 머리가 얼굴을 가리지 않음 (S0 문제 해결). 남은 일: 몸통보다 먼저 그리기 | 약 8줄 |
| P2b | 같은 함수, 머리 블록 | `fringe`(앞머리 타원, solid 1.25, 정면일수록 크게), 정면 전용 옆머리 2개(front > 0.85), `capScale`(볼륨 ×1.1), `tufts`(삐침 캡슐 2–3개) | 모자 머리 → 머리카락. 정면 인상이 가장 크게 바뀜 | 약 20줄 |
| P3 | 같은 함수, 반지름 상수 | `limbs` 배율 (rArm·rLeg·rHand·rShoe; SD ×1.4–1.5, 일반 ×1.2–1.3), 필요하면 `hands`·`shoes` 별도 | 막대 팔 → 손발 덩어리. thin/far dim 규칙은 반지름에서 자동 계산되므로 그대로 동작 | 약 4줄 |
| P4 | 같은 함수 `faceMarks()`, 눈 높이 | `eye: [w, h]`(S-tier 1×2, H40 2×3), `glint`(동공 위 1 px 흰색) | 얼굴이 비어 보이는 문제 해결. FM 용량 8 안에서 처리 | 약 8줄 |
| P5 | 같은 함수, 몸통 블록 | `belly`(허리 앞쪽 타원, 몸통 같은 파트) + `chestW`(어깨 폭 배율) | Dave형 둥근 체형. build 하나로는 냉장고가 됨 | 약 6줄 |
| P6 | 같은 함수, `createFigure` 호출 | `selout` 옵션 전달 (+ face 파트 `flat` 옵션: FaceOptions.flat) | 작은 캐릭터 셀아웃, 정면 얼굴 "수염 띠" 제거 | 2–3줄 |
| P7 | 같은 함수, 손·발 목표 | `hands` 옆 성분(z) 또는 정면 전용 공격·걷기 처리 (팔 흔들기 → 손 높이, 보폭 → 발 들기·무릎) | 정면 공격·정면 걷기 가독성 | 20–40줄, 설계 필요 |

P1–P6 합계 약 60–70줄, 한 파일(`body.js`) 안. 프로토타입은 모두 이 범위에서 동작을 확인했다 (P7은 미시험).

### 6.2 pxa (우리 코드)

| ID | 파일:함수 | 내용 | 기대 효과 | 크기 |
|---|---|---|---|---|
| X1 | `scripts/lib/render.mjs` renderCell 뒤 후처리 | 실루엣 외곽 픽셀을 인접 재질 램프의 **최암 단계**(이미 팔레트에 있는 색)로, 광원 반대쪽·발밑은 잉크 유지 (셀아웃). 프로토타입은 혼합색을 써서 팔레트 게이트를 깨므로 **램프 색으로 스냅** 필요 | 스티커 느낌 감소, D-tier 외곽선 기준 충족 | 40–60줄 + 골든 갱신 |
| X2 | `spec.mjs` + 스키마 | 스타일 ramp에 색조 이동 생성(`base` 한 색 + `hueShift`/`steps`) 또는 예제 램프만 교체 | 가장 싼 큰 개선. 예제 교체만이면 코드 0줄 | 0줄 (예제) / 40줄 (생성기) |
| X3 | `gates.mjs` lone-px | 8-이웃 기준 또는 외곽선 제외 | 거짓 경고 제거 (실제 0.9–1.4 %) | 약 5줄 + 테스트 |
| X4 | `spec.mjs` PRESETS·OPTIONS | 프리셋 `stardew`(S-tier)·`dave`(D-tier) 추가, P1–P6 옵션 화이트리스트, face 객체 허용 | 사용자는 `proportion` 한 줄로 선택 | 20–30줄 + 05 계약 갱신 |
| X5 | `render.mjs` keys | 공격 키에 view별 덮어쓰기(`views.front.hands`) | P7 없이 정면 공격 일부 보완 | 20줄 |

## 7. 적용 옵션

| 옵션 | 범위 | 효과 | 노력 | 위험 |
|---|---|---|---|---|
| **A** pxa만 | X2(예제 램프 교체) + X3 + X4 일부(비율 프리셋) + 스타일 잉크 색 | 색감 개선, 거짓 경고 제거. 상자 몸통·막대 팔·모자 머리·점 눈은 남음 (K1/T1 수준) | 0.5–1일 | 낮음. 예제 골든 해시 변경 |
| **B** A + upstream 소형 묶음 (권장) | A + P1 P2a P2b P3 P4 P6 (opt-in) + X4 옵션 노출 + X1 | T2/K4 수준. 같은 28 px에서 게임 스프라이트로 읽힘 | 2–3일 (패치 1일, pxa 노출·골든·문서 1–2일) | 중. upstream 동기화 시 패치 충돌 가능(한 파일·국소), 기본값 끄면 기존 출력 불변 |
| **C** B + 형태 확장 | B + P5 체형, 머리 모양 프리셋 라이브러리(drawHead 기반 3–5종), P7 정면 동작 | D-tier 방향 (T4 이상). 캐릭터 다양성 확보 | 1–2주 | 중–상. 프리셋 디자인은 사람 눈 판정 반복 필요 |

## 8. Gap · 다음 단계

- 미검증: P7(정면 공격·걷기) 프로토타입 없음. X1을 팔레트 스냅 방식으로 만든 결과 미확인 (프로토타입은 혼합색). 프로토타입은 대기·걷기만, 공격·피격·달리기 포즈 미확인. GPU 경로 미확인 (CPU와 픽셀 동일하다는 V-07 전제).
- 판정은 4× 확대 육안 기준. 1×/2× 인게임 배율 확인은 사용자 판정 필요 (임시 폴더에 2× 시트 있음).
- 13 §6의 Dave 실측이 나오면 D-tier 수치(H, head) 재조정.
- 결정 요청: A / B / C 중 선택, 1순위 후보(T2 S-tier vs K4 중간형)를 예제 기본으로 할지.

## 9. 결과 (2026-12-07, D-22 범위 B 적용)

| 항목 | 결과 |
|---|---|
| upstream 패치 | `1ec5dac` `upstream-patch: body.js opt-in character quality options (P1–P6)` — `body.js` 한 파일 + `UPSTREAM.md` "Local patches". 옵션 `arms taper chestW chestH belly limbs handSize shoeSize fringe tufts capScale hairSides eyeW eyeH glint selout`, `face.flat`. 시제품 대비 추가: belly가 있으면 밑단 띠가 배 아래 가장자리를 따름 (T4의 "밑단 띠" 해결), 정면 눈 너비는 흰자 반대쪽으로 늘어남, 일반 눈 경로·눈썹도 eyeW 반영 |
| 기본값 불변 증명 | 패치 없이 옵션을 안 쓰면 바이트 동일: ① pxa 골든 hero·wolf 픽셀 해시 그대로 (engineHash만 변경) ② 임시 스크립트로 옵션 11종 × view 6 × 포즈 7 + createStates 16 = **478 렌더**를 `d6ed15e` 엔진 사본과 비교, 차이 0 (음성 대조: `arms`만 켜면 154개 다름) |
| pxa | 색조 이동 ramp `{ base, steps, hueShift }` (`color.mjs`, OKLCH), `outlineMode` `colour`/`selective` 후처리 (ramp 색만 씀 → 팔레트 게이트 통과), 프리셋 `stardew`/`dave` (sd·normal 유지), 품질 옵션 화이트리스트·범위 검사, `face` 객체, lone-px 8-이웃, `pxa init --update-engine`. 계약 `05` §12.2 E-33~E-38 |
| 예제 | 폴더 이름 유지(`examples/sd-hero`, 참조 보존). hero → 스타일 `seaside`(dave, 셀 80×72, pivot 36,70, 스프라이트 이름 56개 그대로), 새 `farmer`(스타일 `farm`, stardew, 40×40, idle·walk 3 view 36프레임), wolf는 `meadow` 그대로 (픽셀 해시 불변) |
| 게이트 | 3개 에셋 13/13. 팔레트 hero 57/64 (플래시 색 포함, seaside 예산 64), farmer 23/40, wolf 19/48. lone-px(8-이웃) hero 0.99 %, farmer 0.34 %, wolf 1.61 % (경고) |
| 미리보기 | `spikes/s3/previews/final-dave-4x.png` (hero: 측면 대기·걷기 2, 정면 대기·걷기, 후면 대기·걷기 / 공격 측면 3·정면, 피격 측면·정면), `final-stardew-4x.png` (farmer: 측면 대기·걷기 3, 정면 대기·걷기, 후면 대기·걷기). 4×, 합계 약 20 KB |
| 육안 판정 (작업자, 4×) | 정면·측면·후면 모두 사람으로 읽힘: 팔이 몸통 옆에 붙고 손 덩어리가 보임, 앞머리·삐침으로 모자 머리 해소, 정면 얼굴 안 가림, 눈 보임 (dave 2×3 + 하이라이트, stardew 1×2). 반복 2회: ① belt + 배에서 하반신 전체가 어두운 띠 → 프리셋에서 belt 제거 + 밑단 띠를 배 가장자리로 ② hem 0.22 시도는 원피스처럼 보여 기각 |
| Unity | 사용자 테스트 프로젝트 워크스페이스 hero를 dave로 전환, `init --update-engine` 후 `build --all`. 스프라이트 62개 fileID 변화 0 (rect 80×72로 갱신), wolf fileID 동일, clip GUID 10개 동일, `Smoke.unity`·`Hero.controller` 바이트 동일 (참조 idle__side__0·walk__side__3 유지). Console `[PXA]` 오류·경고 0. EditMode 63/63 |

남은 약점 (다음 단계 후보):

- 정면 공격·정면 걷기 (P7 미구현): 정면 공격은 손이 얼굴 앞에서 위아래로만 움직임.
- dave 손이 큰 갈색 덩어리처럼 보이는 프레임이 있음 (손 그림자 단계). 손 모양·손가락 없음.
- 머리 모양은 한 종류 (cap + fringe + tufts). 머리 모양 프리셋(범위 C)은 미적용.
- 큰 H에서 upstream `belt` 띠가 0.12 H로 두꺼움 (패치하지 않음, 프리셋에서 끔).
- quadruped dave 프리셋 `L 36`은 시각 검증 안 함. hero 6프레임 idle(Unity 프로젝트)은 `frame-unique` 경고 1건.
- 1×/2× 인게임 배율 판정과 Dave 실측 기반 수치 조정은 사용자 판정 필요. GPU 경로 미확인.

## 10. 결과 2 — 품질 목표 다듬기 (2026-12-07, D-24, `15_QUALITY_BAR.md`)

| 항목 | 결과 |
|---|---|
| 사용자 피드백 | ① 다리가 너무 짧음 ② "데이브급"은 도트 품질이지 데이브 체형이 아님, 배는 기본 끔 ③ 예제 캐릭터 여러 명 + 모든 애니메이션을 Unity 씬에서 한 번에 ④ 품질 목표를 먼저 정하고 그 기준으로 다듬기 |
| upstream 패치 2 (P7–P15) | `body.js`: `legLen`(엉덩이 높이), `ponytail`, `skirt`, `hat` 역할 + `hatShape`(cap·helmet·pointy), `topFinish`(금속), `handTone`(손 밝게), `persp`(정면 걷기·달리기에서 먼 발이 들림), 포즈 `handZ`(정면 손 깊이) · `trail`(머리·치맛단 1프레임 지연), 눈 px가 피부 밖으로 안 나감, `arms`일 때 `J.sz`. 전부 opt-in: `defaults.test.mjs`가 옵션 11종 × view 6 × 포즈 7 + createStates 8 = 74 렌더 묶음을 `d6ed15e` 원본 엔진과 비교 (차이 0, 음성 대조: 기본 `legLen` 0.47 → 0.471이면 실패). 별도 스크립트 478 렌더도 차이 0 |
| 등급·비율 분리 | 스타일 `tier` hi/lo + `proportion` chibi/stylized/normal, 기본 hi + stylized. `sd`·`normal`(tier 없음)·`stardew`·`dave`는 경고와 함께 읽음. 어떤 프리셋도 배를 켜지 않음. hi stylized: H 48, head 0.28, legLen 0.56 → 다리/키 0.41 (이전 dave 0.33) |
| 품질 리포트 | `build` 리포트·콘솔에 Q1–Q10 (경고). 옵션 조합 경고(효과 없는 조합). 수치는 `15` §7 |
| 리뷰 수정 | 기본값 골든(legacy 에셋) + upstream 비교 테스트, check-public 악성 병합(어느 부모에도 없는 내용) 검출과 임시 git 저장소 테스트, `--update-engine` 원자적 교체(`.pxa-old`, 실패 시 복구, 템플릿 `.gitignore`에 `.pxa/*.pxa-*`), 눈 클리핑·경고, 극단 색 hueRamp 밝기 단조, 작은 ramp의 selective 밝은 쪽 단계, rampOf 정렬 순서, 엔진 버전 `0.2.0+pxa.2`와 고정 엔진 README의 패치 목록 |
| 로스터 | hero(검사), knight(기사), mage(마법사), villager(마을 여성), merchant(상인, 배 옵션), farmer(lo), wolf, toad(createPlan), legacy(회귀용). 미리보기 `spikes/s3/previews/roster-*.png` (6장, 약 150 KB) |
| Unity | 테스트 프로젝트에 로스터 8개 추가·재빌드. hero·wolf 기존 스프라이트 fileID 79개·.meta GUID 17개 변화 0 (hero idle 6·hurt 4 유지). 쇼케이스 메뉴: 8시트 106 clip. EditMode 72/72, Console 오류 0 (경고는 테스트 fixture의 의도된 메시지) |

남은 약점: villager Q5 1.3 %(붉은 머리 외곽선 계단), merchant·wolf Q6(작은 재질은 3단계), Q9 세 쌍이 0.849로 경계, wolf는 측면만, mage 정면 걷기는 로브가 다리를 가려 약함, 손가락 없음, 사람의 1×/2× 판정 미실시.


## 11. 결과 3 — 독립 리뷰 수정 (2026-12-07, 옵션 A: 이전 워크스페이스는 이전 동작 그대로)

| 항목 | 결과 |
|---|---|
| tier·proportion 둘 다 없는 스타일 (HIGH) | 이전 기본값 `sd`(ink 외곽선, 이전 프리셋)로 읽고 폐기 경고. 새 템플릿은 `tier`·`proportion`을 명시. `legacy.test.mjs`: `1ec5dac`(D-24 이전) 코드를 git worktree로 돌려 만든 스프라이트별 RGBA 해시(`fixtures/legacy-upstream.json`, 4 에셋: meadow sd + proportion 없는 스타일, hero·wolf)와 현재 코드 출력이 같음 |
| legacy 칼 (MED) | handZ가 없는(NaN) legacy 스타일은 이전 z=0 칼 경로. 위 골든이 검증 (음성 대조: 경로를 끄면 실패) |
| check-public 악성 병합 오탐 (MED) | 병합 커밋을 `git merge-tree --write-tree p1 p2`의 자동 병합 결과와 비교해 다를 때만 지적. 테스트: 패치된 파일에 upstream이 다른 줄을 바꾼 깨끗한 자동 병합은 통과, 충돌을 손으로 푼 병합·병합 안 편집은 지적 |
| Q1 정의 | 가랑이(엉덩이 − 다리 반지름) / 발바닥~머리카락 꼭대기. 이전 프리셋은 새 정의로 0.31–0.33 → 기준은 그대로, 프리셋 legLen 상향 (hi 0.66/0.64/0.64, lo 0.68/0.64/0.58). 결과 `15` §7 |
| Q9 | view별 stand 0프레임, 같은 view끼리만, 동률은 작은 id, 전체 빌드에서만 측정 (부분 빌드는 "not measured" 또는 이전 값 `measured: false`) |
| upstream 패치 3 (P16) | 크기 지정 눈(`eyeW`/`eyeH`)의 모든 px를 `skinAt`으로 자름(열 → 행, 피부 px가 없으면 눈 끔), glint가 있으면 흰자를 glint 옆으로, 관절 `J.legR`. 기본 출력 동일 (`defaults.test` 478 렌더 차이 0). 엔진 버전 `0.2.0+pxa.3` |
| hueRamp | 8비트 반올림 뒤 단계가 겹치거나 뒤집히면 바깥쪽 단계를 밝기 방향으로 밀어냄. 순흑·순백처럼 여지가 없으면 `rampProblem`이 이름을 대고 스타일 경고. 시드 고정 퍼즈 테스트 6000색 × 7단계 (음성 대조: 밀어내기를 끄면 54개 실패) |
| `--update-engine` | 시작 시 `.pxa/engine`이 없고 `.pxa-old`가 있으면 먼저 복구, 첫 rename 실패도 PxaError("현재 엔진 그대로"), 실패 메시지가 실제 상태(복구됨 / `.pxa-old`에 있음 / 이전 엔진 없음)를 말함 |
| 음성 테스트 | legLen 0.47 → Q1 미달, 눈 1×2 → hi Q3 미달, handTone 0 → Q4 미달, Q9 순서 무관·동률·같은 view·부분 빌드 |
| 값싼 항목 | villager Q5 (외곽선 1 px 계단 정리 + 흰자 이동, 1.3 % → 0.7 %), merchant Q6 (머리 면적), wolf Q6 (`snout 1.4`), hero idle 중복 프레임 경고 (숨쉬기 `[-1,0,1,2,1,0]` + 깜박임 5, 6프레임·이름 유지) |
| Unity | ArtSource/pxa 재고정(`+pxa.3`)·재빌드 8/8. 스프라이트 이름·fileID·GUID 변화 0, 픽셀은 의도대로 바뀜 (다리 길이·외곽선 정리: farmer 66/66, hero 96/96, knight 87/87, mage 84/84, merchant 84/84, villager 84/84, wolf 20/20, toad 26/60). EditMode 72/72, 쇼케이스 8시트 106 clip |

남은 약점: Q9 최댓값 0.786은 키 차이로 벌린 값(체형이 비슷한 인간형의 한계), wolf는 측면만, 손가락 없음, 사람의 1×/2× 판정 미실시. 쇼케이스 메뉴가 1920×1080에서 "Too large for 1x"(축소 표시)를 알림 — 이전 실행과 비교하지 않음 (knight 셀 88×84 확대가 원인일 수 있음).

## 12. 결과 4 — 애니메이션 2차 (2026-12-07, D-26 접근 B, `17_ANIMATION_REFERENCE.md`)

목표: 사용자 피드백 "부드럽고 퀄리티 좋은" — 상용 생성 서비스보다 움직임이 매끄럽고 캐릭터 품질이 높게. 측정은 `17` §3 도구와 같은 정의, 결과 `17` §4.4, 기준 `15` §3·§8.

| 항목 | 결과 |
|---|---|
| 공격 (Gap 1) | 키 필드 `smear`: 한 프레임 전 칼끝 → 현재 칼끝을 어깨 중심 호(화면 평면, 위로 도는 쪽)로 잇는 초승달, 칼 램프의 밝은 3단계, 가운데가 칼끝보다 14 % 부풂. `smear < 1`은 두 프레임 전부터 끊어진 가는 꼬리. 정면·후면은 몸 뒤('back' 레이어)에 그려 얼굴을 가리지 않음. 칼은 실제 손(팔 길이로 잘린 위치)에서 시작. hero·knight: 예비 120 ms → 타격(스미어) 80 → 꼬리 80 → 보유 120 → 회수 2 → 오버슈트 (7프레임 0.64 s). 맨손 적 텔레그래프 280 ms, wolf·toad 250 ms. 스미어 폭 0.93–0.99 × 몸 키 |
| 걷기 (Gap 2–5) | 12f @ 12 fps = 1.0 s (lo 8f @ 8). 새 opt-in 옵션(upstream P17) `walkBob` 2, `headLag`/`hairLag` 1(머리·앞머리·옆머리·뒷머리가 한 프레임 늦게), `swingFront`(정면·후면 손 상하), `sway`(들린 다리 쪽 어깨 1 px 내려감), hi는 걸음마다 고개 끄덕임(`nod` ±0.045). 머리 잔차 0.00–0.02 → 0.15–0.22 |
| 대기 (Gap 7) | `motion.durs` (stand/walk/run/climb 프레임별 tick): hero 400/200/200/400/200/200 ms, 4프레임 300/200/300/200 ms |
| 달리기 (Gap 11) | run `air` (hi 4 px, lo 2 px): 발이 바뀌는 사이 몸 전체가 뜸. 측면 bob 4 → 5 px, 0.62 s |
| 외곽선 (Gap 6) | `outlineMode: "material"` 추가 (고리 없음, 안쪽 톤 / 빛 반대쪽 한 단계 어둡게, 밝기비 0.89–1.08). 밝은 배경에서 가장자리가 묻혀 hi 기본값은 `selective` 유지 (`spikes/s3/previews/pass2-outline-selective-vs-material.png`) |
| 리포트 | Q11 걷기(주기·bob·보폭), Q12 스미어 폭, Q13 머리 변화 (`motion.mjs`, 미달 = 경고). 테스트 `motion.test.mjs` (합성 프레임 지표, 통과·미달 음성 대조, 예제 로스터, 스펙 검증, material 외곽선) |
| upstream 패치 4 (P17) | `body.js` `walkBob` `headLag` `hairLag` `swingFront` `sway`, 전부 opt-in. 기본 출력 동일 (`defaults.test` 통과). 엔진 버전 `0.2.0+pxa.4` |
| 이름 안정성 | 프레임은 추가만: hero walk 8 → 12(각 view `__8`–`__11` 추가), attack 6 → 7(`__6` 추가). 모든 기존 스프라이트 이름 유지 (hero 96 → 111, knight 87 → 102, mage·villager·merchant 84 → 99, farmer 66 → 72) |
| Unity | ArtSource/pxa 재고정(`+pxa.4`, 다른 작업의 미커밋 `gfx/` 변경을 빼고 HEAD + P17로 고정)·재빌드 8/8. 기존 fileID·GUID 변화 0 (새 스프라이트만 추가), clip 시간 = manifest dur (hero attack 120/80/80/120/80/80/80 ms). EditMode 72/72, 쇼케이스 8시트 106 clip, Console 오류·경고 없음 |
| 미리보기 | `spikes/s3/previews/pass2-walk-before-after.{png,gif}`, `pass2-attack-before-after.{png,gif}`, `pass2-run-idle.{png,gif}`, `pass2-roster-attack-3x.png`, `pass2-roster-walk-dark-3x.png`, `pass2-outline-selective-vs-material.png` |

남은 약점: 측면 걷기 무릎 상시 굽힘·보폭 상한 0.49 H(레퍼런스 0.47–0.64의 아래쪽), 내부 주름·하이라이트 이동 없음(Gap 8), 달리기 명암 깜빡임(Gap 10), hero 걷기 bob 3 px(목표 2, `headLag` 1 px 포함), 정면 스미어가 머리 위쪽 일부와 겹침, wolf 정면·후면 view 없음(4족 플랜 미지원, 이번 범위 밖), 사람 눈 판정(1×/2×) 미실시.

## 13. 결과 5 — 애니메이션 3차 (2026-12-07, 2차 육안 리뷰 지적 대응, `17` §4.5)

지적: 측면 걷기가 웅크린 살금걸음(무릎 상시 굽힘, 몸통·머리 앞으로), 정면 걷기 약함, 달리기 셔츠 음영 깜빡임, 옷 주름 고정, 정면 스미어가 머리 꼭대기와 겹침.

| 항목 | 결과 |
|---|---|
| 측면 걷기 자세 | `upright` (upstream P20): 다리 뼈를 엉덩이-발목 거리에 맞춰 서 있을 때 곧게, 접지 순간 두 다리 곧게, 무릎은 지나가는 다리만. 엉덩이가 bob을 정수 px로 따라 내려가고, 뒷발은 passing에서 뒤꿈치가 듦(최대 0.05 H). 측면 다리 뿌리 대칭(±0.02 H, 좌우 엉덩이 높이 차 제거), 팔은 어깨에서 거의 곧게. 몸통 기울기 0–1 px, 머리가 엉덩이 위. 보폭 기본 0.19 H(`motion.stride`) → 접지 보폭 0.50–0.57 H. hero·knight bob 3 → **2 px**, 발 들림 2 → 4 px |
| 고개 끄덕임 | 위상이 접지 bob과 겹쳐 bob 3 px의 원인 → 접지 직후 아래로(±0.015). 머리 변화 0.10–0.15 (기준 0.08–0.31) |
| 정면·후면 걷기 | `swingFront` 1 → 1.6 (lo 1.4, 들린 발 반대쪽 손이 아래로), `tilt` 1 (들린 발 쪽 어깨 위·엉덩이 아래, `sway` 대체), 발 들림 4 → 5 px, 몸통 상하 2 px |
| 달리기 | 다리: tier에서 createStates 웅크림 0.3배 (다리 조금 더 폄, 차이 작음). 음영: `steadyShade` (figure 파트 옵션 `formThrough`) → 몸통 셀 프레임 간 톤 변화 0.43 → 0.36. 남은 변화는 팔이 몸통의 밝은 면을 가리는 기하학적 차이 |
| 옷 주름 | `poseFolds` (hi): 앞으로 흔든 팔의 어깨 → 반대 엉덩이 당김 주름 + 밝은 능선, 앞 무릎 쪽 밑단 빛. 프레임당 10–35 px. 내부 비율 측면 0.61, 정면 0.80 (목표 약 0.5 이상, 이미 충족) |
| 정면 스미어 | 정면·후면에서 머리 위 기둥에 닿는 쪽 호를 버리고 칼 쪽만: 머리와 겹침 0, 정면 스미어는 짧아짐 |
| upstream 패치 P20 | `body.js` `upright` `tilt` `steadyShade` `poseFolds` (`swingFront` 0..2), `figure.js` 파트 옵션 `formThrough`. 전부 opt-in, 기본 출력 동일 (`defaults.test`). P18·P19는 M3 렌더러 패치 번호라 P20 |
| 테스트 | `motion.test.mjs` +3: 스펙 검증(`motion.stride` 걷기만, 새 옵션 타입), `upright` 엉덩이 정수 px·발 접지, `formThrough`가 팔 아래 톤 변화를 30 % 이상 줄임. Node 95/95, check-public PASS (깨끗한 worktree) |
| 이름 안정성 | 프레임 수 변화 없음 → 스프라이트 이름·fileID·GUID 변화 0 (Unity 8시트 비교) |
| Unity | ArtSource/pxa를 HEAD 엔진(P16–P20 + P18·P19, `+pxa.7`)으로 재고정, 캐릭터 8개 재빌드 (픽셀은 깨끗한 빌드와 동일), harbour 장면 재빌드 확인. EditMode 82/82, 쇼케이스 8시트 106 clip |
| 미리보기 | `spikes/s3/previews/pass3-walk-before-after.{png,gif}`, `pass3-run-before-after.{png,gif}`, `pass3-attack-front.{png,gif}` |

남은 약점: merchant Q6 미달 (곧은 다리에서 leather 4단계가 2 % 미만), 달리기 다리 뻗음은 createStates 발 목표가 정해 변화가 작음(upstream states.js 수정 필요), 달리기 음영 변화 0.36 (팔이 덮는 가장자리), 정면 스미어가 짧은 초승달로 읽힘, 사람 눈 판정 미실시.

## 14. 결과 6 — 애니메이션 4차 (2026-12-07, `17` §4.6)

| 항목 | 결과 |
|---|---|
| 달리기 다리 | upstream P21 createStates `runReach` (tier 사용): 차는 다리 곧게 뒤로, 앞발이 착지 전 앞·아래로. 측면 보폭 0.61 → 0.71 H (knight 0.70, farmer 0.68) |
| 측면 걷기 4–8프레임 | 엉덩이는 이미 2 px(= bob). 굽어 보인 원인은 뒤로 흔든 팔 소매가 등에 만든 혹 → `upright` 측면 걷기에서 어깨를 척추 쪽으로. 몸통 상하 1.25 → 0.98 px |
| merchant Q6 | `poseFolds` 무릎 빛 추가로 leather 3/5 → 4/5 (기준 그대로). 다리 굵기·키·ramp 단계 변경은 효과 없음 |
| 달리기 음영 잔여 0.36 | 싼 방법 없음, 그대로 (gap) |
| upstream 패치 P21 | `states.js` `runReach`, `body.js` 측면 걷기 어깨·무릎 빛. opt-in, 기본 출력 동일 (`defaults.test`, createStates 포즈 포함) |
| 테스트 | `motion.test.mjs` +3: `runReach` (0이면 upstream과 같음, 차고 나간 발이 뒤·아래, 착지 전 발이 앞·아래), 측면 걷기 어깨 간격, merchant Q6 |
| 미리보기 | `spikes/s3/previews/pass4-walk-side-before-after`, `pass4-run-before-after`, `pass4-merchant-walk` |

## 15. 결과 7 — 픽셀 밀도 tier `hd` (2026-12-08, D-29 = 밀도 스파이크 옵션 B, 주인공만)

배경: 사용자 요청 "도트를 더 촘촘하게, 데이브 더 다이버급으로 PixelLab·Retro Diffusion을 넘게". 밀도 스파이크(같은 날, 저장소 밖 측정)에서
레퍼런스는 색이 적고(7–18) 클러스터가 크며(평균 32–61 px), 데이브 인게임 NPC는 960×540 내부 해상도에서 약 80 px였다. 항구 장면 `scale.figure`는
640×360에서 64 px라 64 px가 같은 화면 비율이고, 지금 48 px 캐릭터(그린 키 50 px)는 장면에 비해 작다. 사용자는 옵션 B를 골랐다:
64 px tier + 디테일 패스 + 더 굵은 음영(재질당 단계 축소) + 손발 실루엣. 이번 단계는 **주인공만**, 로스터는 사용자 시각 판정 뒤.

| 항목 | 내용 |
|---|---|
| tier `hd` | `spec.mjs` 프리셋: hi 체형 그대로 + H 64, eyes 3×4 + glint, handSize 1.2, handTone 2, walkBob 3, `handShape: "mitt"`, `shoeShape: "boot"` (normal 비율 H 70, eyeH 3). 스타일 기본: `base` 램프 4단(hue-shift), 외곽선 selective. hi와 같은 걷기 끄덕임·2차 모션(끄덕임 진폭 0.03, hi 0.015: 4단 램프는 같은 각도에서 톤이 덜 바뀜, Q13) |
| upstream P22 | `body.js` `handShape` 'mitt' (팔 방향으로 놓인 손바닥 + 앞쪽 엄지, 맨 팔뚝이 손목으로 가늘어짐), `shoeShape` 'boot' (뒤꿈치, 낮은 앞코, 모서리가 각진 평평한 밑창; 정면에서는 밑창이 넓게). 기본값이면 출력 동일 (`defaults.test`). 커밋 `70e6046`, 고정 엔진 `0.2.0+pxa.9` |
| 디테일 패스 | `skills/pxa/scripts/lib/detail.mjs` (hd만, `R.build()` 뒤 그리드 재톤 → 표시 목록 재생성, 엔진 변경 없음, 모든 색은 스타일 램프 단계). 눈(속눈썹 줄·홍채·동공·흰자·하이라이트), 눈썹, 코 그림자·코끝, 입, 귀(측면), 머리 뭉치 틈(4단 램프에서는 밝은 줄 없음), V 칼라, 벨트(0.12 H 무늬 띠를 몇 px로 줄이고 그 열의 옷 톤으로 되돌림)·버클(정면·후면만), 압박 주름, 금속 판·리벳·광택, 소매 끝, 손목 선·손가락 틈(팔 경계에서 잰 거리로 손을 찾음), 무릎 주름·바지 밑단, 밑창·앞코·끈, 모서리 AA, 스스로 만든 외톨이 px 되돌림. 의도한 1 px 강조 수를 프레임마다 보고 (`frame.accents`, Q5) |
| 품질 기준 | hd만: Q3 눈·Q4 손 덩어리·Q11 bob의 px 크기를 기준 높이 48 px에 대한 비율로 (round(px × H / 48), 최소 1; 64 px에서 눈·손 3×3, bob 1–4). hi·lo·legacy는 어느 키에서나 표의 px 그대로 (회귀 비교: 예제 9개의 리포트 quality·gates·manifest(엔진 버전 제외) 동일). hd: Q6 3–4단, Q5는 디테일 패스가 의도한 1 px 강조(눈 하이라이트·리벳·코끝) 비율만큼 허용하되 상한 0.5 %, palette 게이트는 피격 섬광 색을 따로 셈(`flash`) |
| 예제 | `examples/sd-hero/styles/seaside_hd.json` (seaside와 같은 base 색, 4단, gold 3단), `assets/hero64` (hero와 같은 몸·램프·무기·애니메이션, 셀 108×108, pivot 48,105). clip 이름·프레임 수가 hero와 같아 hero를 나중에 hd로 옮겨도 스프라이트 이름 유지 |

측정 (`examples/sd-hero`, hero = hi 48 px 그대로, hero64 = hd):

| 지표 | hero (hi) | hero64 (hd) |
|---|---|---|
| 그린 키 (정면 idle) | 51 px | 68 px (장면 `scale.figure` 64 px 기준 1.06배) |
| T0/T1 게이트 | 전부 통과 | 전부 통과 |
| palette (예산 64) | 56 | 29 + 섬광 23 (합쳐도 52) |
| Q1 다리 · Q2 머리 | 0.38 · 0.277 | 0.378 · 0.277 |
| Q3 눈 (기준) | 2×3+광 (≥ 2×2) | 3×4+광 (≥ 3×3) |
| Q4 손 평균 단계 | 2.62 / 1.30 / 3.22 | 2.29 / 1.42 / 2.58 (3×3 블록) |
| Q5 외톨이 | 0.4 % (≤ 1 %) | 0.55 % (≤ 1 % + 강조 0.07 %, 상한 0.5 %) |
| Q6 재질 단계 | 4–6/5–6 | 3–4/4, 색조 이동 34–37° |
| Q7 색 (섬광 제외) | 32 (≤ 32) | 29 |
| Q11 주기 · bob · 보폭 · 발 들림 | 1.0 s · 2 px · 0.52 H · 3 px | 1.0 s · 3 px (≤ 4) · 0.51 H · 5 px |
| Q12 스미어 · Q13 머리 변화 | 0.95 H · 0.14 | 0.94 H · 0.10 |
| idle 프레임당 색 · 평균 클러스터 (정면/측면/후면) | 25/25/22 · 6.2/5.8/7.1 px | 24/22/18 · 8.3/9.8/11.5 px |
| 렌더 (111프레임 1회) | 0.36 s | 0.7–0.8 s (빌드는 결정론 검사로 2회) |

걷기·달리기 매끄러움 (렌더 프레임, 프레임 간 최대 이동): 측면 걷기 발 6 px = 0.09 H (hero 4 px = 0.08 H), 머리 꼭대기 2 px (hero 1 px; 접지 직후
한 프레임에 2 px 내려감, walkBob 3), 정면 걷기 발 0.03 H, 측면 달리기 발 0.16 H (hero 0.16 H). 키 대비 이동은 hero와 같아 12프레임을 유지했다
(16프레임은 측면 머리 2 px 낙하를 1.5 px 수준으로 줄이는 효과뿐이고 스프라이트 이름이 hero와 달라진다). walkBob 2는 Q13 미달(0.06)이라 3을 쓴다.

육안 (작업자, 3×·4×, 항구 장면 1:1): 정면 얼굴(눈·눈썹·코·입), 벨트·버클, 손(손목과 손바닥 구분), 부츠 밑창이 48 px보다 분명하다. 장면에서
키가 통·상자·가로등과 맞는다. 남은 점: 측면 몸통이 크게 밝은 덩어리(4단 램프의 밝은 단계가 넓음), 눈이 반쯤 감긴 인상(속눈썹 줄 + 홍채),
측면 귀 고리, 손가락은 1 px 틈만 있음, 장면 조명과 무관한 평면 조명(캐릭터 공통 gap). 사용자 판정 대기.

로스터로 넓힐 때 (사용자 판정 뒤): 인간형 4명(knight·mage·villager·merchant)을 hd 스타일로 옮기고 셀을 64/48배로 → 캐릭터마다 금속 판(knight),
로브·치마 단(mage·villager), 모자, 배(merchant)에 디테일 패스 규칙 점검 + Q 지표·육안 1회. hero는 `style`만 바꾸면 이름 유지(골든 재생성, Unity
스프라이트 fileID 유지). farmer(lo)·wolf·toad는 대상 아님 (4족·plan용 hd 프리셋은 L 45·H 14만 있고 디테일 패스 없음). 추정 2–3일 + 사용자 검토 1회.
