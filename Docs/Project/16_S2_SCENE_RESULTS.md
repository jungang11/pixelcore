# 16. S2 결과: 살아있는 장면 배경 분해 스파이크

- 작성일: 2026-12-07 · 상태: **완료 (판정: F26 가능, 조건 5개)**
- 범위: `06` §S2, `03` §8.4 F26. upstream과 제품 코드는 고치지 않았다. 장면 페이지의 URL 파라미터(`only=`, `hide=`, `lampI=`)와 오프라인 Node 도구만 사용했다.
- 스파이크 소스: `Docs/Project/spikes/s2/`
  - `scene/`: `main.js`, `index.html`, `brief.json`, `plan.json`
  - `tools/`: `capture.mjs`, `decompose.mjs`, `sheet.mjs`
  - `data/`: `scene.manifest.json`, `metrics.json`
  - `previews/`
- 일회성 코드이며 M3/M5 구현의 기준이 아니다.

## 1. 핵심 결과

| 항목 | 결과 |
|---|---|
| 판정 | **F26 가능.** 정적 레이어 7장, 가산 bloom 1장, 움직이는 시트 9개, fx 시트 4개로 나눴다. Node에서 다시 조립한 결과는 180프레임 평균 **0.97 % px가 다르고, 차이가 8을 넘는 px는 0.26 %** 다 (평균 절대차 0.03/255) |
| 조건 (없으면 깨짐) | 이 중 하나라도 빠지면 깨진다.<br>(1) 시간으로 변하는 조명 `lights.breath`를 0으로 둔다.<br>(2) 요소마다 고유한 z 대역을 쓴다.<br>(3) 움직이는 물체가 정적 레이어에 주는 빛 변화는 별도 multiply/add 시트로 뺀다. 빼지 않으면 6.3 % 다름.<br>(4) fx는 depth에 쓰지 않으므로 켜고 끄며 차분한다.<br>(5) 계단 회전은 tick 정수로 맞춘다 |
| 메모리 (RGBA8) | 분해 29.1 MB, 통짜 180프레임 93.3 MB (**3.2배 절감**). 바퀴 그림자·빛 시트 15.7 MB를 줄이면 약 7배 (§5) |
| 디스크 (PNG) | 분해 0.49 MB, 통짜 9.2 MB |
| 렌더 시간 (Vulkan, RTX 3070) | GPU 패스 **0.91 ms/프레임** (bench: base .20, gi .62, sun .05, bloom .03).<br>캡처 실측 52 ms/프레임: seek 6.5 ms에 final+depth 리드백과 PNG 인코딩 22.7 ms/뷰를 더한 값.<br>분해용 캡처 전체(18 run, 약 1,300 캡처)는 약 1분, 오프라인 분해와 재조립은 6초 |
| 루프 | `record --check`에서 SEAM OK (t=T가 t=0과 바이트 동일), CADENCE OK (6프레임 계단) |
| 갤러리 대비 품질 | **미달.** `look` 10개 중 4개가 FAIL이다 (표 아래). 원인은 분해가 아니라 장면 저작이다 (§2.2) |

`look` FAIL 4개 지표의 비교:

| 지표 | 이 장면 | 갤러리 기준 장면 |
|---|---|---|
| 평평한 면적 (flat share) | 33 % | 7–14 % |
| 국소 대비 (local contrast) | 0.076 | 0.17–0.36 |
| 최대 단색 영역 | 12.2 % | 0.8–3.0 % |
| 고립 픽셀 (isolated) | 3.1 | 2.1–2.9 |

볼 이미지 (`Docs/Project/spikes/s2/previews/`):

| 파일 | 내용 |
|---|---|
| `s2_side_by_side.gif` | 왼쪽 엔진, 오른쪽 재조립. 6프레임마다 1장, 5 fps |
| `s2_recompose_check.png` | f60 엔진과 재조립, 루프 전체의 최대 오차 위치, 차이 ×8 |
| `s2_layers.png` | 정적 레이어 7장(체커 배경), bloom ×4, fx f0 ×2 |
| `s2_wheel.png` | 바퀴 30단계 시트, 바퀴가 정적 장면에 주는 빛 변화 (빨강은 어두워짐, 초록은 밝아짐) |
| `s2_views.png` | final, albedo, light, depth |

## 2. 장면

### 2.1 구성

| 항목 | 내용 |
|---|---|
| 주제 | 황혼의 항구 부두, 수차(물레방아) 방앗간. 480×270, 6초 루프, 팔레트 199색 |
| 평면 | sky(그라디언트, 구름 띠 2개), far(곶과 등대), sea(반짝이는 수면), mid(집 6채, 불 켜진 창, 굴뚝), play(방앗간 석벽과 슬레이트 지붕, 자갈 부두, 웅덩이, 볼라드, 가로등), fore(잉크 기둥, 들보, 상자) |
| 빛 | 등 뒤 키라이트(방위 165°, 고도 14°, #ffc48a), 차가운 주변광, 가로등 점광원(#ffb066, 반경 150 px), 창문 빛, GI(emissive gain 2.5), bloom |
| 빛줄기·안개 | 하늘 빛줄기 2개(plume, add, 알파 호흡), 가로등 안개(plume, wrap 이동, 먼지) |
| 회전 장치 | 수차: 패들 16개, 바큇살 8개, `createPart` 사전 회전 240각.<br>8회 대칭이라 루프당 1/8 회전이며, 30단계에 단계당 6프레임이다.<br>가로등 빛을 가려 방앗간 벽과 부두에 **움직이는 그림자**를 만든다 (분해의 핵심 난제) |
| 주변 생명 | 굴뚝 연기 3개(`createPuffs`), 갈매기 3마리(날갯짓 3포즈, 타원 궤도), 등대 점멸, 수면 반짝임(`createPerspPlane`) |
| 저작 절차 | `refkit plan` 검사 통과("nothing missing, nothing contradictory").<br>look 라운드 v01–v06에서 final/albedo/light를 비교했다. `round.mjs`는 쓰지 않았다 |

### 2.2 look 라운드에서 고친 것

| 라운드 | 문제 | 수정 |
|---|---|---|
| v01 | plan 검사에서 원경이 화면의 1.9 %, 중경이 3.7 %만 보임 | 바다와 곶을 왼쪽, 방앗간을 오른쪽에 두는 배치로 바꿈 |
| v02 | 방앗간 `formRelief` 얼룩이 곰팡이처럼 보임 | `formBevel`에 courses 패턴 |
| v03 | 블록 모서리에 밝은 L자 테두리 | env rim이 이음매 depth 단차에서 켜졌음. `mergeEnv(env, KEY)`가 `rim.gain 0`을 덮어써서 바깥에서 다시 0으로 둠 |
| v03 | 방앗간 위 따뜻한 원반 | mid의 `areasFromEmitters`를 제거 |
| v04 | 웅덩이 반사가 쐐기 모양으로 보임 | gloss를 .6으로, 자갈 gloss를 .2로 낮춤 |
| v06 | 부두가 한 색(#343442)으로 뭉침 (화면의 12 %) | 부두용 혼합 램프를 넣어 봤으나 지표 변화가 없어 되돌렸다. **미해결.** 그늘진 부두는 light 값의 범위가 좁고 스냅되면 한 색이 된다 (`s2_views.png`의 albedo에는 자갈이 보임) |

## 3. 분해 방법

depth 뷰의 회색 값은 `g = round(255·(1−z))`이다. 요소마다 고유한 z를 주었고 대역 표로 나눈다.

| 대역 | 회색 | z | 출력 |
|---|---|---|---|
| sky | 0–8 | 1.0 | 정적 |
| far | 9–32 | .92 | 정적 |
| sea | 33–56 | .83 | 정적 |
| mid | 57–79 | .72 | 정적 |
| smoke | 80–90 | .68 | 시트 (연기 3개) |
| gull | 91–100 | .62 | 시트 (갈매기 3마리) |
| play-back (방앗간 벽·지붕·축) | 101–118 | .58–.57 | 정적 |
| wheel | 119–134 | .50 | 시트 |
| play-front (가로등·볼라드·부두) | 135–199 | .47–.40 | 정적 |
| fore | 200–255 | .14 | 정적 |

| 출력 | 방법 |
|---|---|
| 정적 레이어 | **혼합 방식.** 보이는 px는 정적 렌더(움직이는 요소를 모두 숨기고 bloom을 끈 렌더)를 depth 대역으로 잘라 온다. 다른 레이어에 가려진 px는 그 레이어만 굽은 렌더(`only=L`)로 채운다 (패럴랙스용) |
| play 평면 | 바퀴 대역을 사이에 두고 back과 front로 나눴다 (바퀴가 그 사이에 들어감) |
| bloom | 정적 렌더의 bloom on − off. 가산 |
| 바퀴 | 30단계, 단계마다 바퀴 대역을 bbox 123×104로 자름. 빛은 구워진 채다 |
| 바퀴 그림자·빛 | 바퀴만 켠 렌더를 정적 렌더와 비교했다.<br>방앗간 쪽(x ≥ 220)에서 \|Δ\| ≥ 6인 px만 두 시트로 뺐다: multiply 시트(비율 = 켬/끔)와 add 시트(밝아진 양). 영역은 260×214, 30단계 |
| 연기·갈매기 | 개체마다 셀 크기를 고정하고(연기 22×43, 갈매기 9×3) 프레임마다 위치 offset을 둔다. 같은 셀은 합쳤다 (갈매기는 고유 셀 6개, 연기는 180개) |
| fx (rays, haze, beacon, glints) | 해당 fx만 켠 렌더 − 정적 렌더. rays·haze·beacon은 가산, glints는 알파.<br>대안 1: **교체**. fx가 바꾼 px를 스냅된 색 그대로 덮는다.<br>대안 2: **rays 1장 × 불투명도 곡선**. 0.82–1.15 |
| manifest | `data/scene.manifest.json`: 레이어마다 `z`, `parallax`(sky .05, far .25, sea .5, mid .75, play 1, fore 1.1), `blend`(alpha/add/multiply), `rect`, `cell`, `fps`, `frames`(고유 셀 인덱스 열), `offsets` |

### 3.1 depth-key와 단독 렌더 비교 (정적 레이어)

| 레이어 | 보이는 px | 가려져서 채운 px | 단독 렌더가 정적 렌더와 다른 px | 최대 차 |
|---|---|---|---|---|
| sky / far / sea / mid / fore | 41k / 5.7k / 9.9k / 17.6k / 8.2k | 88k / 2.2k / 16k / 18k / 0 | **0 %** | 0 |
| play-back | 20.4k | 0 | **14.6 %** | 63 |
| play-front | 26.6k | 3.0k | **4.5 %** | 25 |

- 빛을 받지 않거나 스스로 빛나는 평면은 두 방법 모두 정확하다.
- 빛을 받는 play 평면은 다르다. 단독으로 구우면 다른 레이어가 주는 빛(GI 반사, 가림)이 빠져 색이 바뀐다. 원인은 GI로 **추정**하며 분리 검증하지 않았다.
- 결론: **보이는 px는 depth-key, 가려진 px만 단독 렌더**로 채운다. 채운 px는 패럴랙스로 드러날 때만 보이고 오차도 그때만 생긴다.

## 4. 재조립 측정 (Node, 8비트 sRGB, over/add/multiply)

| 구성 | 프레임 | px 다름 평균 / 최대 | >8 다름 | 평균 절대차 | 최대 |
|---|---|---|---|---|---|
| **기본 분해** | 180 | **0.97 % / 1.38 %** | **0.26 %** | 0.032 | 120 |
| fx를 교체로 | 36 | 0.49 % / 0.54 % | 0.22 % | 0.027 | 120 |
| rays 1장 × 불투명도 | 36 | 4.16 % / 4.28 % | 0.50 % | 0.103 | 120 |
| bloom 레이어 없음 | 36 | 1.49 % / 1.88 % | 0.88 % | 0.141 | 158 |
| 바퀴 그림자·빛 시트 없음 | 36 | 6.26 % / 6.72 % | 5.16 % | 0.703 | 120 |
| 정적 레이어만 (움직임 없음) | 36 | 13.7 % | 12.7 % | 2.40 | 187 |

- 오차가 남는 곳(루프 전체 최대값 기준 px 수): sky 1518 (빛줄기), front 410 (가로등 안개, 부두 갓돌), mid 324, sea 254, back 42, wheel 44, far 38.
- 가장 큰 오차(120)는 가로등 안개가 밝은 랜턴 위에 가산될 때다 (`s2_recompose_check.png` 왼쪽 아래).
- 바퀴 그림자 시트에서 버린 변화(x < 220 또는 \|Δ\| < 6)는 프레임당 291 px, 최대 22. 바퀴 반사광의 GI가 장면 전체에 아주 약하게 퍼진 것이다.
- 연기와 갈매기는 정적 레이어를 바꾸지 않는다 (0 px). 빛을 가리지 않게 만들었기 때문이다.

### 4.1 깜빡이는 등불을 가산 레이어로 낼 수 있는가

방법: 등불 레이어 = 켬(1.5) − 끔. 예측값 = 끔 + k·레이어로 두고, 실제 렌더(1.1, 1.9)와 비교했다.

| 비교 | px 다름 | >8 | 최대 |
|---|---|---|---|
| 예측 1.1 vs 실제 1.1 | 4.18 % | 2.05 % | 31 |
| 예측 1.9 vs 실제 1.9 | 4.31 % | 2.38 % | 33 |
| (참고) 바꾸지 않음: 1.5 vs 실제 1.1 | 2.40 % | 1.98 % | 35 |

- **선형 가산은 실패**다. 예측한 결과가 아예 바꾸지 않은 것보다 나을 게 없다.
- 이유는 세 가지다. litClamp 포화, 팔레트 스냅, 그리고 등불을 켜면 오히려 어두워지는 채널이 3022개 있다 (스냅 때문).
- 밝기가 변하는 빛은 밝기 단계별로 미리 구운 시트로 내야 한다 (§7 C).

## 5. 메모리 (RGBA8, GPU 비압축)

| 묶음 | 원시 | PNG |
|---|---|---|
| 정적 7장 + bloom (480×270 전면) | 4.15 MB | 36 KB |
| 바퀴 시트 30셀 | 1.67 MB | 172 KB |
| 바퀴 그림자 multiply / 빛 add (각 30 × 260×214) | 7.86 + 7.86 MB | 113 + 53 KB |
| 연기 3 (180셀씩) | 2.71 MB | 44 KB |
| 갈매기 3 | ≈0 | 1 KB |
| fx rays 23셀 / haze 180셀 / glints / beacon | 1.87 / 2.73 / 0.22 / 0 MB | 19 / 44 / 1 / 0 KB |
| **합계** | **29.1 MB** | **0.49 MB** |
| 통짜 180프레임 (30 fps) / 15 fps | 93.3 / 46.7 MB | 9.2 MB |
| 같은 장면을 640×360으로 (`03` §8.4 기준) | 통짜 166 MB, 분해 약 52 MB (면적 비례 추정) | |

줄일 여지:
- 그림자 시트를 단일 채널 R8로 쓰면 7.86 → 2.0 MB.
- 셀을 프레임별 bbox로 자르면 더 준다.
- 바퀴 빛 add 시트는 효과가 작다. 빼면 오차가 +0.1 %p 정도로 추정되며 측정하지 않았다.
- rays는 1장 × 곡선으로 1.87 → 0.07 MB.
- 이 정도를 적용하면 약 13 MB로, 통짜 대비 약 7배다.

## 6. 깨지는 것 (실측)

| # | 현상 | 크기 | 원인 |
|---|---|---|---|
| B1 | 바퀴가 가로등 빛을 가려 정적 벽과 부두에 움직이는 그림자 | 프레임당 7164 px. 이 시트가 없으면 6.3 % 다름 | 움직이는 물체의 그림자와 GI가 정적 레이어에 구워짐 |
| B2 | "정적" 장면이 시간에 따라 변함 | 0.71 % px, 최대 Δ24 | `lights.breath`(기본값이 0이 아님)가 시간으로 조명을 흔듦 |
| B3 | 가산 fx와 팔레트 스냅이 맞지 않음 | 가산 차분에서 음수 채널이 rays 85k, haze 37k (180프레임 합). 교체 방식이면 오차가 절반 | fx를 더한 색이 다시 팔레트로 스냅되므로 "배경 + 가산 = 결과"가 성립하지 않음 |
| B4 | 등불 밝기를 선형으로 바꿀 수 없음 | §4.1 | 스냅과 litClamp |
| B5 | fx가 depth를 쓰지 않음 | rays, haze, beacon, glints를 depth-key로 못 나눔 | 엔진 설계 (fx 패스) |
| B6 | 평면에 묶인 아이템이 평면의 z를 받음 | 연기(`plane: P_MID`)가 mid 대역에 섞였다. 평면을 빼고 고유 z를 주어 해결했다 (평면의 공기 원근을 잃음) | `createPuffs({ plane })` |
| B7 | 계단 회전이 경계 프레임에서 한 단계 늦음 | f36에서 단계 6이 아니라 5. `1.2/6·30 = 5.999…` | `floor(cycle(t)·k)`에 float 시간. `round(t/STEP)` tick 정수로 고쳐 해결 |
| B8 | 단독 렌더에서 빛을 받는 평면의 색이 다름 | play-back 14.6 %, 최대 63 | 다른 레이어가 주는 GI와 가림. 원인 추정 |
| B9 | bloom | 정적 bloom은 레이어 1장으로 해결 (없으면 +0.5 %p). 움직이는 것의 bloom은 그 시트와 fx 차분에 구워짐 | Unity 쪽 bloom을 따로 쓰면 이중 적용 |
| B10 | 디더 | 이 장면은 grade dither 0, light dither .02로 정적. 시간 디더를 켜면 정적 레이어가 깨진다 (B2와 같은 종류) | 미측정 |
| B11 | 갤러리 품질 미달 | §1 look 4 FAIL | 장면 저작(부두 평탄, 대비 낮음). 분해와 무관 |

## 7. 제안 (영향 순)

| 순위 | 제안 | 해결 | 종류 | 비용 |
|---|---|---|---|---|
| 1 | **item/layer ID 뷰.** `capture('id')`처럼 px마다 어느 레이어·아이템이 그렸는지 기록한다. fx에도 ID를 쓴다 | B5, B6. 손으로 하던 z 대역 관리가 필요 없어짐 | upstream 패치 (뷰 1개 추가) | 중 |
| 2 | **정적 굽기 계약.** `periodicEnv`와 별도로 시간 의존 조명(breath, wobble, 시간 디더)을 끄는 `env.static` 프리셋, 또는 그 변화를 별도 레이어로 출력 | B2, B10 | PXA 쪽 env 규칙. upstream 패치 불필요 | 소 |
| 3 | **움직이는 물체의 빛 영향 시트**(multiply + add)를 PXA 표준 출력으로 한다. 임계값, 영역, R8 단일 채널 | B1 | PXA 도구 | 소 |
| 4 | **레이어별 렌더 마스크.** `__px.set({ mask: ['wheel'] })`로 그 아이템만 렌더하되, 빛·그림자는 장면 전체로 계산한다 | B8. 단독 렌더의 GI 결합 문제 없이 가려진 px를 채움 | upstream 패치 (stage 필터) | 중 |
| 5 | **스냅 전 가산 출력.** fx/bloom 패스를 팔레트 스냅 전에 따로 읽어서 낸다 | B3, B4. Unity에서 다시 스냅하려면 LUT 셰이더가 필요하고, 아니면 스냅 없이 쓴다 | upstream 패치 + Unity 셰이더 | 대 |
| 6 | **계단 시간은 tick 정수로.** `cycle()`에 floor할 때 쓸 tick 헬퍼 | B7 | upstream 문서 메모 또는 PXA 규칙 | 소 |
| 7 | 평면에 묶인 아이템에 `z` 오프셋 옵션 (평면의 공기 원근은 유지) | B6 | upstream 패치 (작음) | 소 |

주요 결정 3개는 대안을 두고 사용자 선택을 기다린다.

**정적 레이어 분리 방법**

| 대안 | 정확도 | 가려진 px | 비용 |
|---|---|---|---|
| A. depth-key만 | 보이는 px 정확 | 없음 (패럴랙스 불가) | 렌더 1회 |
| **B. depth-key + 단독 렌더로 채움 (이번)** | 보이는 px 정확, 가려진 px는 근사 | 있음 | 렌더가 레이어 수+1회 |
| C. 렌더 마스크 패치 (제안 4) | 모두 정확 | 있음 | upstream 패치 |

**fx 출력 방식**

| 대안 | 오차 | 패럴랙스 | 메모리 |
|---|---|---|---|
| **A. 가산 차분 (이번 기본)** | 0.97 % | 됨 | 중 |
| B. 교체 (스냅 색 덮기) | 0.49 % | 배경이 구워져서 fx 뒤 레이어는 패럴랙스 안 됨 | 중 |
| C. 1장 × 불투명도 곡선 (호흡만 하는 fx) | 4.2 % (>8은 0.5 %) | 됨 | 최소 |

**밝기가 변하는 빛**

| 대안 | 정확도 | 비용 |
|---|---|---|
| A. 선형 가산 | 실패 (§4.1) | 최소 |
| **B. 밝기 N단계를 미리 굽기 (영향 영역 시트)** | 단계에서 정확 | N × 영역 |
| C. Unity Light2D 실시간 | 엔진 룩이 아님 (`03` §8.4 범위 밖) | 셰이더 작업 |

## 8. `scene` 자산 계약 스케치 (`05` §4–§5 추가용, 미확정)

입력 `assets/<id>/asset.json`:

```json
{ "schema": 1, "id": "harbour_mill", "type": "scene", "size": [480, 270], "module": "main.js",
  "loop": { "seconds": 6, "fps": 30 },
  "static": ["sky", "far", "sea", "mid", "surface:back", "surface:front", "fore"],
  "movers": [ { "id": "wheel", "steps": 30, "light": "shadow" }, { "id": "smoke", "split": "items" }, { "id": "gulls", "split": "items" } ],
  "fx": [ { "id": "rays", "mode": "static-opacity" }, { "id": "haze", "mode": "add" }, { "id": "beacon", "mode": "add" }, { "id": "glints", "mode": "alpha" } ],
  "bloom": "layer" }
```

장면 모듈(페이지)은 다음을 제공해야 한다:
- `only=<layers>`, `hide=<items>` URL 파라미터
- `__px.zbands` (요소별 z)
- 정적 굽기에서 시간 의존 조명이 꺼진 env

이 요구는 제안 1·4가 upstream에 들어가면 사라진다.

출력 `<id>.pxa.json` (`format: "pxa-scene"`):

```json
{
  "format": "pxa-scene", "schema": 1, "lighting": "baked",
  "asset": { "id": "harbour_mill", "type": "scene", "sourceHash": "sha256:…" },
  "generator": { "name": "pxa", "engine": "pixelcore 0.2.0", "renderer": "gpu", "gpu": "vulkan" },
  "size": [480, 270], "ppu": 32, "loop": { "seconds": 6, "fps": 30, "frames": 180 },
  "palette": ["#…"],
  "layers": [
    { "id": "sky", "kind": "static", "file": "harbour_mill__sky.png", "rect": [0, 0, 480, 270],
      "z": 1.0, "order": 0, "parallax": 0.05, "blend": "alpha" },
    { "id": "bloom", "kind": "static", "file": "harbour_mill__bloom.png", "rect": [0, 0, 480, 270],
      "z": 0.0, "order": 90, "parallax": 1, "blend": "add" },
    { "id": "wheel", "kind": "sheet", "file": "harbour_mill__wheel.png", "rect": [226, 106, 123, 104],
      "cell": { "w": 123, "h": 104, "padding": 1 }, "fps": 5, "frames": [0, 1, 2, "…", 29],
      "z": 0.5, "order": 60, "parallax": 1, "blend": "alpha" },
    { "id": "wheel_shadow", "kind": "sheet", "follows": "wheel", "rect": [220, 39, 260, 214], "channels": "r8", "blend": "multiply", "…": "…" },
    { "id": "smoke1", "kind": "sheet", "cell": { "w": 22, "h": 43, "padding": 1 }, "offsets": [[218, 68], "…"], "…": "…" },
    { "id": "rays", "kind": "static", "blend": "add", "opacity": { "fps": 30, "curve": [0.82, "…", 1.15] }, "…": "…" }
  ]
}
```

| 필드 | Unity 대응 |
|---|---|
| `order` | `sortingOrder` |
| `parallax` | 카메라 추종 계수 |
| `blend` | 머티리얼 (`Sprite-Unlit-Default`, 가산, 곱셈) |
| `frames` | 프레임마다의 고유 셀 인덱스. AnimationClip의 sprite 키 (값이 같은 연속 프레임은 `dur`로 합침) |
| `offsets` | localPosition 커브 |

- 시트 규칙은 `05` §5.1–§5.3(셀, padding, y 반전, 결정적 sprite id)을 그대로 따른다.
- 열린 문제:
  - 가산·곱셈 블렌드를 gamma에서 할지 linear에서 할지. Node 측정은 8비트 sRGB였다.
  - 가려진 px를 채운 영역을 manifest에 기록할지.

## 9. 검증하지 못한 것 (gap)

- **Unity 재조립은 하지 않았다.** Node 오프라인 합성만 했다. URP 2D의 가산·곱셈 머티리얼과 linear 색공간 블렌드에서 오차가 달라질 수 있다.
- 장면 1개, 480×270만 했다. 640×360과 갤러리 장면(clocktower, glasshouse) 분해는 하지 않았다.
- play 평면 단독 렌더의 차이(B8)가 GI 때문이라는 것은 분리 검증하지 않았다.
- 바퀴 빛 add 시트를 뺐을 때의 오차는 측정하지 않았다.
- 시간 디더를 켠 경우(B10)는 측정하지 않았다.
- 미리보기 GIF는 ffmpeg 팔레트로 양자화한 것이고 5 fps(6프레임마다)다. 수치는 PNG 원본에서 계산했다.
- 장면 품질은 갤러리에 못 미친다 (§1). 분해 수치는 이 장면 기준이다.

## 10. 재현

1. `node skills/pixelcore/scripts/new-project.mjs <work folder> --kind loop --size 480x270`로 작업 폴더를 만든다.
2. `spikes/s2/scene/*`을 그 폴더에 복사한다.
3. Windows에서는 `CHROME=<chrome.exe 경로>`와 `PX_GPU=vulkan`을 설정한다.
4. `node Docs/Project/spikes/s2/tools/capture.mjs <work folder> <cap>`를 실행한다 (약 1분).
5. `node Docs/Project/spikes/s2/tools/decompose.mjs <cap> <out>`를 실행한다 (약 6초).
   - 출력: `<out>/scene/` (레이어 PNG, 시트, `scene.json`), `<out>/metrics.json`, `<out>/frames/rc_*.png`
- 도구는 upstream `scripts/lib/image.mjs`, `harness.mjs`, `serve.mjs`를 읽기 전용으로 import한다 (`PIXELCORE` 환경변수, 기본값은 이 repo의 `skills/pixelcore`).
- 출력 폴더 이름으로 `out/`은 쓰지 않는다 (upstream `.gitignore`).
