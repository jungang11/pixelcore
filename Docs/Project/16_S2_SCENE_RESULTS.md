# 16. S2 결과: 살아있는 장면 배경 분해 스파이크

- 작성일: 2026-12-07 · 상태: **완료 (판정: F26 가능, 조건 5개) + S2b 후속 완료 (Unity 재조립, 갤러리 품질 시험)**
- 범위: `06` §S2, `03` §8.4 F26. upstream과 제품 코드는 고치지 않았다. 장면 페이지의 URL 파라미터(`only=`, `hide=`, `lampI=`)와 오프라인 Node 도구만 사용했다.
- 스파이크 소스: `Docs/Project/spikes/s2/`
  - `scene/`: v1 장면 (480×270). `scene640/`: S2b 장면 (640×360, §10)
  - `tools/`: `capture.mjs`, `decompose.mjs`(`S2_MODE=over` 추가), `sheet.mjs`, `flatmap.mjs`, `regions.mjs`, `unitycmp.mjs`
  - `unity/`: Unity 스파이크 소스 사본 (`PxaS2SpriteBlend.shader`, `S2Player.cs`, `S2Builder.cs`). 원본은 테스트 프로젝트 `Assets/__PxaS2__/`
  - `data/`: `scene.manifest.json`, `metrics.json` (v1), `metrics640_{mixed,over}.json`, `unity_compare_{over,mixed}.json`, `unity_capture.txt`, `scene640_over.unity.json`
  - `previews/`
- 일회성 코드이며 M3/M5 구현의 기준이 아니다.
- **구현 (M3, 2026-12-07)**: `pxa build <scene>` (`skills/pxa/scripts/lib/scene*.mjs`), 계약 `05` §13, Unity `07` §11,
  예제 `examples/scenes` (이 스파이크의 640×360 항구). §7의 1(layer id 뷰)·4(레이어별 렌더 마스크)는 upstream 패치
  P18·P19 (`UPSTREAM.md`)로 들어갔다. 같은 장면의 재조립 오차는 0.866 % (스파이크 0.87 %).

### S2b 요약 (§9, §10)

| 항목 | 결과 |
|---|---|
| 갤러리 장면 원본 | **repo에 없다.** `made-with-engine/`에는 PNG·MP4·GIF만 있고 페이지 소스(main.js)가 없다. depth·light 뷰를 다시 렌더할 수 없으므로 clocktower 분해는 불가능하다 |
| 대신 한 것 | 항구 장면을 640×360으로 올리고 look 라운드 8회. 일반 look 지표 **10/10 PASS** (v1은 4 FAIL). clocktower 기준 대역으로는 15개 중 6개 FAIL (v1은 12개) |
| 640×360 분해 | over 방식(전부 알파): px **0.87 %** 다름, 8 넘는 차이는 0.005 %. 메모리 44 MB, 통짜 166 MB (3.8배) |
| Unity 재조립 | URP 17.3, 2D Renderer, **Linear** 색공간.<br>over 방식은 Node 재조립과 **바이트 단위로 동일**하다 (640×360과 1080p 모두, PixelPerfect 3배 블록 100 % 균일).<br>add·multiply 레이어는 Linear 블렌드 때문에 엔진과 **8 %** 달라진다 |
| D-25 영향 | fx를 A(가산 차분)로 정했지만, Linear 프로젝트에서는 오차가 8 %다. **fx 출력 방식의 재결정을 권한다** (§9.4 대안 표) |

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
  - 가산·곱셈 블렌드를 gamma에서 할지 linear에서 할지. Node 측정은 8비트 sRGB였다. → S2b에서 답함: 기본은 over (§9.4)
  - 가려진 px를 채운 영역을 manifest에 기록할지.

## 9. Unity 재조립 (S2b)

### 9.1 환경과 구성

| 항목 | 값 |
|---|---|
| 프로젝트 | 사용자 테스트 프로젝트 `PixelCoreUnity` (Unity MCP 인스턴스 `PixelCoreUnity@b21f117d`). git 밖이다 |
| 렌더 파이프라인 | URP 17.3.0, **2D Renderer** (`Renderer2D.asset`).<br>품질 단계 Very Low(활성), 파이프라인 HDR 지원, 카메라는 HDR·MSAA 끔 |
| 색공간 | **Linear**. ProjectSettings와 패키지는 바꾸지 않았다 |
| 스파이크 폴더 | `Assets/__PxaS2__/` 아래에만 만들었다.<br>`SceneOver/`(over 레이어, 이 씬이 씀), `Scene/`(mixed 레이어), `Shaders/`, `Scripts/`, `Editor/`, `Materials/`, `S2.unity`, `Captures~/`(Unity가 import하지 않는 폴더) |
| 셰이더 | URP 17.3에 있는 스프라이트 셰이더는 `2D/Sprite-Unlit-Default`, `Sprite-Lit-Default`, `Mesh2D-*`, `Sprite-Mask`뿐이다. **가산·곱셈 스프라이트 셰이더는 없다**.<br>스파이크 셰이더 `PxaS2/SpriteBlend`: `Blend [_Src] [_Dst]`, LightMode 태그 없음(2D Renderer가 `SRPDefaultUnlit` 패스로 그림), 알파 0.5에서 clip.<br>머티리얼: `S2_Alpha`, `S2_Add`, `S2_Multiply` |
| 필요한 import 설정 | Sprite(Single), PPU 1, pivot 왼쪽 위, FullRect 메시, **Point 필터, 비압축, mipmap 없음, sRGB 켬**, Clamp, NPOT None, **최대 크기 8192**.<br>시트가 1839×2580까지 커서 기본 2048이면 축소된다 |
| 씬 `S2.unity` | `Main Camera`: 직교, 크기 180, `PixelPerfectCamera`(assetsPPU 1, 기준 640×360).<br>`S2` 루트: `S2Player`와 레이어 SpriteRenderer 19개. z 내림차순으로 `sortingOrder`를 주었고, 정적 레이어는 import한 스프라이트다.<br>시트 레이어는 `S2Player`가 로드할 때 `Sprite.Create`로 셀을 만들고, 프레임마다 `frames[f·fps/30]`와 `offsets`를 적용한다.<br>패럴랙스는 카메라 이동량 × (1 − parallax)로 적용한다 |
| 캡처 | 편집기 메뉴 `PXA S2/3 Capture`로 `Camera.Render`를 RT에 그리고 읽어 온다.<br>프레임: 0, 37, 60, 90, 121, 150, 179.<br>해상도: 640×360, 그리고 1920×1080 (= 1080p Game view, PixelPerfect 3배). 1080p는 3배 nearest로 줄여 비교했다.<br>Game view 스크린샷(편집 모드와 플레이 모드)도 육안으로 같은 그림이었다 (수치 비교는 RT 캡처로만 했다). 플레이 모드에서 Console 오류·경고 0 |

### 9.2 결과

| 레이어 방식 | 출력 대상 | vs 엔진 (px 다름 / >8 / 최대) | vs Node 재조립 | 1080p 3×3 블록 균일 |
|---|---|---|---|---|
| **over** (전부 알파) | sRGB RT 640×360 | **0.87 % / 0.006 % / 117** | **0 px (바이트 동일)** | — |
| over | sRGB RT 1920×1080 | 0.87 % / 0.006 % / 117 | 0 px | **100 %** |
| over | 비sRGB RT + 셰이더 sRGB 출력 | 0.87 % / 0.006 % / 117 | 0 px | 100 % |
| mixed (add·multiply) | sRGB RT (Linear 블렌드) | **8.02 % / 4.83 % / 135** | 7.17 % | 100 % |
| mixed | 비sRGB RT + 셰이더 sRGB 출력 | 72 % (그림 깨짐) | 76 % | 75.6 % |

- 미리보기: `previews/s2b_unity_check.png`.
  - 위: 엔진 f60과 Unity 1080p(over).
  - 아래: over 차이 ×8, mixed 차이 ×8.
- **알파 레이어는 Linear에서도 정확하다.** sRGB 텍스처를 linear로 풀고 sRGB 타깃에 다시 인코딩하는 8비트 왕복이 손실 없다.
- over 방식에 남은 0.87 %는 Unity가 아니라 분해 자체의 오차다. 바퀴 효과 중 문턱(|Δ| ≥ 6) 아래의 GI가 프레임당 1982 px, 최대 5. Node 재조립과 같은 값이다.
- **add·multiply는 Linear에서 틀어진다.** 블렌드가 linear 값에서 일어나는데, 엔진의 가산 차분은 sRGB 8비트 값의 차이다. 그래서 빛줄기, 가로등 안개, bloom이 약해지고 바퀴 그림자의 곱셈도 어긋난다.
- 비sRGB 타깃으로 sRGB 값 블렌드를 흉내 낸 경로는 mixed에서 그림이 깨졌다. 시트 텍스처 전체가 타일처럼 나왔다. 원인은 조사하지 않았다 (gap). 같은 경로에서 over는 정상이었다.
- 편집기 CPU 시간 `Camera.Render`: 0.46–0.61 ms/프레임 (GPU 시간 아님).
- 1080p는 모든 3×3 블록이 단색이다. PixelPerfect 3배 정수 확대가 정확하다는 뜻이다.

### 9.3 over 방식 분해 (640×360)

over 방식(`S2_MODE=over`, `tools/decompose.mjs`):
- bloom은 정적 레이어에 굽는다.
- fx(rays, haze, beacon, glints)와 바퀴가 바꾼 px는 **엔진의 최종 스냅 색**을 알파 시트로 낸다.

| 방식 | px 다름 / >8 / 최대 | 메모리 (RGBA8) | PNG |
|---|---|---|---|
| mixed, 그림자 창 x ≥ 293 | 1.58 % / 0.074 % / 117 | 47.5 MB | 0.81 MB |
| mixed, 그림자 창 전폭 | 1.53 % / 0.036 % / 117 | 64.1 MB | 0.88 MB |
| **over, 전폭** | **0.87 % / 0.005 % / 117** | **44.2 MB** | **0.76 MB** |
| 통짜 180프레임 | — | 165.9 MB | 18.3 MB |

- 640×360에서는 문 등불이 바퀴 오른쪽에 있어서 바퀴 그림자가 왼쪽(집 쪽)으로도 떨어진다. 그래서 그림자 창을 전폭으로 넓혀야 했다.
- 가장 큰 항목은 바퀴 효과 시트다: 612×257 × 30셀 = 18.9 MB.
  - 프레임별 dirty rect로 자르면 크게 줄어든다 (미측정).

### 9.4 D-25 fx 결정 재검토 (사용자 선택 필요)

| 대안 | Linear 프로젝트 오차 | 장점 | 단점 |
|---|---|---|---|
| A. 가산 차분 (D-25 현재) | 8 % (빛줄기·bloom 약해짐) | fx를 런타임에 페이드·색조 조절 가능, fx와 배경의 패럴랙스가 독립 | Gamma 색공간 프로젝트(ProjectSettings 변경)나 sRGB 블렌드 경로가 필요하다. 후자는 이번에 실패 |
| **B. over (최종 색 덮기)** | **0 % (Node와 동일)** | 색공간과 무관, 팔레트 스냅 색 그대로, 메모리 최소 | fx 시트에 뒤 배경이 구워진다. fx와 그 뒤 레이어의 패럴랙스가 같아야 한다 (이 장면은 rays와 sky 0.05, haze와 play 1로 같았다). 런타임 페이드 불가 |
| C. 혼합 | 굽는 것은 B, 런타임 효과만 Unity 쪽 add (Light2D, 포스트 bloom) | 상호작용 효과는 Unity에 맡김 | 엔진 룩과 Unity 효과의 이음새 |

권장은 B다. 굽는 레이어는 모두 over로 내고, `blend`가 add/multiply인 레이어는 manifest에 남기되 Gamma 프로젝트용 옵션으로 둔다.

§8 계약의 열린 문제 "가산·곱셈 블렌드를 gamma에서 할지 linear에서 할지"에 대한 답: **기본은 over**.

## 10. 갤러리 품질 시험 (S2b)

### 10.1 갤러리 장면 원본

- `skills/pixelcore/assets/gallery/made-with-engine/`에 있는 파일: `clocktower-interior-dusk.png`, `@2x.png`, `-loop.mp4`, `-loop.gif`, 그리고 glasshouse의 같은 네 파일.
- `references/gallery.md`는 이 장면들을 "made with the engine by an agent"라고만 적고 소스 경로를 주지 않는다.
- repo 전체에서 `clocktower`가 나오는 곳은 문서뿐이다.
- 결론: **페이지 소스가 없어서 clocktower를 분해할 수 없다.** 분해에는 depth 뷰, 레이어별 렌더, 아이템 토글이 필요하다. 원본은 upstream 작성자에게 요청하거나 같은 brief로 다시 만들어야 한다.

### 10.2 항구 장면 개선 (640×360, look 라운드)

| 라운드 | 바꾼 것 | isolated | flat | contrast | largest |
|---|---|---|---|---|---|
| 기준 (일반 대역) | | ≤ 2.5 | ≤ 22 | ≥ 0.11 | ≤ 2.5 |
| r0 | v1 장면을 640×360으로 (plan 다시 생성) | 2.58 | 39.6 | 0.068 | 12.34 |
| r1 | 그늘진 자갈 색을 팔레트에 추가, 구름 띠 3개, 바다 띠를 촘촘히 | 2.50 | 24.7 | 0.071 | 8.45 |
| r2 | 청색 시간대: 주변광·하늘·바다를 어둡게, 가로등 2.2, 방앗간 문 등불 추가 | 2.71 | 23.7 | 0.097 | 7.10 |
| r3 | 하늘 꼭대기와 잉크를 더 어둡게, 안개를 줄임, 줄눈을 얇게, light dither 0 | 2.67 | 21.6 | 0.103 | 3.09 |
| r4 | 등불 반경을 키움, 자갈 조약돌 2–3 px, 곶에 clumps 패턴 | 2.76 | 20.4 | 0.122 | 2.91 |
| r5 | 앞 능선 추가, 구름 덮개, 바다 줄무늬를 줄임, 하늘 seam 2 | 2.01 | 20.1 | 0.122 | 3.17 |
| r6 | 곶을 unlit 실루엣으로, `airRamps(HEAD/SEA)` 추가 | 2.02 | 18.8 | 0.122 | 2.57 |
| **r7** | 앞 능선 z를 .885로 (공기가 덜 낌) | **2.01** | **18.8** | **0.122** | **2.37** |

- r7: 일반 look **10/10 PASS**. 루프 검사도 SEAM OK와 CADENCE OK다. 팔레트는 245색으로 한도 256에 가깝다.
- 갤러리 clocktower 대역(`look --ref`)으로는 15개 중 **6개 FAIL**이다 (v1은 12개).

| 지표 | 이 장면 | clocktower 대역 |
|---|---|---|
| flat | 18.8 | ≤ 17.8 |
| contrast | 0.122 | ≥ 0.137 |
| 어두운 평면 | 15.8 % | 29.9–45.2 % |
| 중간 평면 | 64.4 % | 37.8–55.9 % |
| 진검정 | 7.4 % | ≤ 0.5 % |
| 색상 엔트로피 | 3.51 | 2.1–3.07 |

- 남은 차이는 실내 장면과 실외 장면의 명암 구조 차이다. 실외는 어둠이 적고, 진검정은 잉크 전경에서 나온다.
- 미리보기:
  - `previews/s2b_gallery_compare.png`: 갤러리 clocktower, v2, v1을 각자 원래 크기로
  - `previews/s2b_gallery_vs_harbour.gif`: 갤러리 GIF와 이 장면, 둘 다 640×360. 18프레임마다 1장
- 이 라운드에서 얻은, PXA 팔레트 검사로 옮길 교훈:
  1. **스냅 붕괴.** albedo는 3톤인데 final은 1색이었다 (부두 #343442, 화면의 12 %). 그늘에서 받는 빛 아래의 재질 톤이 팔레트에 없어서다. → 빛 수준별 재질 램프가 필요하다.
  2. **공기 원근 붕괴.** 곶의 HEAD 톤이 모두 한 색(#544158)이 되었다. 하늘 기반 `airRamps(SKY)`만 있었기 때문이다. → 재질마다 그 z에서의 `airRamps`가 필요하다.
  - 제안: "albedo 고유색 수 대비 final 고유색 수"를 영역별로 재는 **snap-collapse 검사**를 PXA look 단계에 추가한다.

## 11. 검증하지 못한 것 (gap)

- 비sRGB 타깃 + 셰이더 sRGB 출력 경로에서 mixed 레이어가 깨진 원인은 조사하지 않았다 (§9.2).
- Unity에서 패럴랙스는 코드만 넣었다. 카메라를 움직여 가려진 px가 드러나는지는 확인하지 않았다. → M3 2부에서 workshop으로 확인 (`07` §11.4).
- Unity GPU 프레임 시간, 텍스처 메모리 실측(Profiler)은 하지 않았다. 메모리는 RGBA8 계산값이다.
- Unity 비교 프레임은 7개다 (0, 37, 60, 90, 121, 150, 179). Node 재조립과 비교한 것은 그중 6의 배수인 4개다.
- 갤러리 장면은 원본이 없어 분해하지 못했다 (§10.1). 640×360 수치는 항구 장면 기준이다.
- play 평면 단독 렌더의 차이(B8)가 GI 때문이라는 것은 분리 검증하지 않았다. 640×360에서는 22 %, 최대 143으로 커졌다 (문 등불).
- 바퀴 빛 add 시트를 뺐을 때의 오차, 시간 디더를 켠 경우(B10)는 측정하지 않았다.
- 미리보기 GIF는 ffmpeg 팔레트로 양자화했다. 수치는 PNG 원본에서 계산했다.

## 12. 재현

1. `node skills/pixelcore/scripts/new-project.mjs <work folder> --kind loop --size 480x270`로 작업 폴더를 만든다. S2b는 `--size 640x360`.
2. `spikes/s2/scene/*`(S2b는 `scene640/*`)을 그 폴더에 복사한다.
3. Windows에서는 `CHROME=<chrome.exe 경로>`와 `PX_GPU=vulkan`을 설정한다.
4. `node Docs/Project/spikes/s2/tools/capture.mjs <work folder> <cap> [--size 640x360]`를 실행한다 (약 1–2분).
5. `node Docs/Project/spikes/s2/tools/decompose.mjs <cap> <out>`를 실행한다 (6–15초).
   - 출력: `<out>/scene/` (레이어 PNG, 시트, `scene.json`), `<out>/metrics.json`, `<out>/frames/rc_*.png`
   - `S2_MODE=over`: 전부 알파 레이어.
   - `S2_SHADOW_X0=0`: 바퀴 효과 창을 전폭으로.
6. Unity:
   1. `unity/*`를 테스트 프로젝트 `Assets/__PxaS2__/{Shaders,Scripts,Editor}`에 둔다.
   2. 레이어와 `s2_unity.json`(`data/scene640_over.unity.json`과 같은 형식)을 `Assets/__PxaS2__/SceneOver/`에 둔다.
   3. 메뉴 `PXA S2/1 Configure Import`, `2 Build Scene`, `3 Capture`를 차례로 실행한다.
   4. `node tools/unitycmp.mjs <Captures~> <cap> <out>/frames`로 비교한다.
- 도구는 upstream `scripts/lib/image.mjs`, `harness.mjs`, `serve.mjs`를 읽기 전용으로 import한다 (`PIXELCORE` 환경변수, 기본값은 이 repo의 `skills/pixelcore`).
- 출력 폴더 이름으로 `out/`은 쓰지 않는다 (upstream `.gitignore`).

## 13. 실내 갤러리 장면 workshop (M3 2부, 2026-12-07)

목표: README 갤러리 `clocktower-interior-dusk` 수준의 실내 장면을 새로 만든다 (참고만, 복사 없음). 시계공의 다락
작업실, 해질녘, 640×360, 6 s / 30 fps. 소스 `examples/scenes/assets/workshop/` (`brief.json` → `refkit plan` →
`plan.json`, plan-check 깨끗함, `main.js`). 방법은 upstream 그대로: plan check, look 라운드, `references/checks.md`.

### 13.1 look 라운드 (`look --ref clocktower-interior-dusk.png`, 15개 대역 지표)

| 라운드 | 바꾼 것 | FAIL |
|---|---|---|
| r0 | 첫 구성: 벽·창·작업대·톱니·괘종시계를 parallax 레이어에 | 6 |
| r2 | 등불이 아무것도 비추지 않음 → 방 전체를 play 레이어(surface, z 0.56)로 (point light는 play 레이어만 비춘다) | 8 |
| r3 | 등불 색 0xffbb78·세기 낮춤 (주황·채도 과다), 창 soft light가 바닥에 만든 회색 원 제거 → 작업대 위 착지 빛 | 5 |
| r4–r6 | 벽에 masonry 레시피 (`createMasonry` + `blockNormal` + `textureStep`, `lights.normal` 0.5), 바닥을 원근 판자 줄로 직접 (formPlane이 가파른 각도에서 한 톤), 빛줄기를 veil plume으로 | 5 → 4 |
| r8 | 어두운 그늘 램프를 여러 개 추가 → 어두운 톤이 중간색으로 스냅 (6 FAIL), 되돌림 | 5 |
| r9–r10 | 벽 촛대 2개·바닥 등 추가, 채움빛·GI를 낮춤, 빛줄기를 넓고 옅게 | 4 |
| r11 | 판자 기본 단계 3, 앞 프레임(잉크)에 결, 등불 1.4 | 3 |
| r12 | 작업대 다리·서랍은 빛을 가리지 않게 (상판만 가림), 괘종 문자판 다시 그림, 수리 중 무브먼트 | 3 |
| **r14** | 들보에 걸린 공구 (줄·망치·코일·톱), 촛대 세기 0.7 | **3** |

최종 (프레임 0, 2 s, 4 s 모두 같음; `spikes/m3/data/workshop_look.txt`):

| 지표 | workshop | clocktower 대역 | |
|---|---|---|---|
| flat | 18.9 | ≤ 17.8 | FAIL |
| local contrast | 0.117 | ≥ 0.137 | FAIL |
| 중간 평면 | 57.1 % | 37.8–55.9 % | FAIL |
| 어두운 평면 | 31.1 % | 29.9–45.2 % | PASS |
| 밝은 평면 | 11.8 % | 11.3–20 % | PASS |
| 진검정 | 0.00 | ≤ 0.5 | PASS |
| 색상 엔트로피 | 2.50 | 2.1–3.07 | PASS |
| dead 8×8 | 11.2 | ≤ 12.9 | PASS |
| 앞 프레임 − 장면 | −0.142 | ≤ −0.085 | PASS |
| luma p50 / sat p50 | 0.189 / 0.534 | 0.156–0.281 / 0.326–0.536 | PASS |
| isolated / largest / palette (일반 대역) | 1.50 / 0.49 / 96색 | ≤ 2.5 / ≤ 2.5 / ≤ 256 | PASS |

- **15개 중 FAIL 3** (목표 ≤ 3 충족). 항구(실외)는 같은 비교에서 6이었다. 기준 이미지 자신도 일반 지표 2개에서 FAIL이다.
- 남은 차이: look의 "value structure" 판정은 OFF (washed): 왼쪽 가운데 어두운 비율 6 % 대 35 %, 가운데 가장자리 밀도
  21.6 대 40.8. clocktower는 어두운 덩어리와 촘촘한 기계 디테일이 더 크다.
- 팔레트(그늘·안개 톤, S2 교훈): 재질 × 빛 수준 램프 (`mixRamps`로 등불 반·심지, 해질녘 빛, 어둑한 채움빛), `shaded()`
  그늘 램프, 그 z의 `airRamps(ROOFS)`, 빛줄기는 `veilTones`(재질 톤에 더함). 어두운 그늘 램프를 더 늘리면 오히려 어두운
  톤이 중간색으로 스냅된다 (r8): 질감은 램프 수가 아니라 구조(벽돌 줄눈, 결, 공구)와 빛 웅덩이에서 나와야 한다.
- 빌드: 19 요소 (하늘, 도시, 방 앞뒤, 톱니 5 × 30 단계 + 빛 변화 시트, 진자, 빛줄기·먼지·촛불 fx, 앞 프레임), 재조립
  0.125 % px 다름 (최대 0.135 %), 46.2 MB (통짜 158.2 MB), 약 70 s. 게이트 10/10. 경고: 톱니 판과 같은 depth의 정적 px
  56915개를 톱니 뒤로 보냄 (재조립 오차에는 영향 없음).
- 빛줄기는 처음에 drift로 흘렀으나 루프 seam(1.9 %)을 깨서 고정 (먼지가 움직임을 맡음).
- 미리보기: `spikes/m3/previews/workshop_vs_gallery.png` (왼쪽 workshop, 오른쪽 clocktower, 둘 다 1×),
  `workshop_loop.gif` (재조립 루프), `props.png`, `backdrop_static.png`, `workshop_unity_parallax.png` (Unity, 카메라 −2·0·+2).


### 13.2 밀도 보강 (M3 3부, 2026-12-07)

조정자 리뷰 (2부 결과 옆 clocktower): 어두운 덩어리·깊은 그늘 틀 부족, 톱니가 납작한 주황 원판, 가운데 오른쪽 빈
벽돌벽, 약하고 흐린 빛 웅덩이, 앞쪽 구조물 없음, 초점이 왼쪽 창 하나. 목표 FAIL 0–1, "washed" 판정 없음.

| 라운드 | 바꾼 것 | FAIL | 값 구조 |
|---|---|---|---|
| r20 | 2부 최종 (기준) | 3 | OFF (washed) |
| r21 | 큰 탑시계 판(뒤에서 빛나는 유리, 쇠 테·시 표시·살·바늘), 톱니판 판자를 시계 앞에서 끊음, 톱니 6번(시계 위 검은 실루엣), 벽의 쉬는 톱니 2개(그늘), 구리 파이프·밸브, 사슬과 추, 다락·난간·사다리, 앞 틀: 두꺼운 기둥 + 버팀대, 앞 사슬, 바닥 띠, 모서리 큰 바퀴. 잉크·벽·나무 램프를 어둡게, toe 낮춤 | 7 (너무 어두움, 진검정 15 %) | ok |
| r22–r24 | 잉크를 진검정 위로, 시계 유리 체크 디더 제거(isolated), 왼쪽 아래 바닥 등 추가, 램프 후광 | 4 | ok |
| r26–r29 | toe 스윕: 0.02 = 너무 밝음(flat 28 %), 0.014 = luma 0.143. **0.016** | 1 | ok |
| r33–r36 | 톱니 몸체 한 단계 어둡게 + 테 안쪽 그늘 턱 + 허브 링, 파이프를 시계 테에서 끊음(원통 relief가 유리보다 가까워짐), 앞 상자를 모루로 | 1 | ok |
| r37–r39 | 후광을 bloom.glow / 'glow' 빛으로 바꿔 봄: 안 보임 → 되돌림 | 1 | ok |
| **r42** | 걸린 등 후광 줄임 (톱니 2가 보이게) | **1** | **ok** |

최종 (`spikes/m3/data/workshop_density_look.txt`, 프레임 0과 3 s 같음):

| 지표 | 2부 | 3부 | clocktower 대역 |
|---|---|---|---|
| flat | 18.9 FAIL | 통과 | ≤ 17.8 |
| local contrast | 0.117 FAIL | 통과 | ≥ 0.137 |
| 중간 평면 | 57.1 % FAIL | 통과 | 37.8–55.9 % |
| luma p50 | 0.189 | 0.155 **FAIL** | 0.156–0.281 |
| 값 구조 | OFF (washed): 어두운 비율 7.0 % 대 20.9 % | **ok**: 14.3 % 대 20.9 %, L p5 18 대 16, 가장자리 밀도 19.7 대 20.3 | |

- **FAIL 1** (luma p50, 대역 아래 0.001): 팔레트 스냅 때문에 중앙값이 한 색에 걸려 바닥·벽 밝기를 바꿔도 움직이지
  않았다 (r41, r32는 다른 지표를 깨뜨림). 조정자 목표 0–1 충족, washed 판정 없음.
- 후광: fx로 그리면 재조립이 3.4–3.9 % (over든 add든). pxa는 fx를 하나씩 다른 항목을 모두 숨기고 잡는데, 후광이 움직이는
  톱니와 빛줄기 위에 겹치기 때문이다. 후광은 시간에 따라 변하지 않으므로 asset.json의 fx에서 빼서 (`hide=` 대상이 아님)
  정적 레이어와 톱니 프레임에 같이 굽히게 했다 → 재조립 0.597 %. 카메라가 고정된 장면에서만 맞는 방법이다 (gap).
- depth 동률 경고 (2부: 56,915 px) 0: 이동체가 쓰는 depth 바이트(톱니 relief 포함 126–136, 진자 120)를 shot의 depth 뷰로
  재고, 괘종 몸통·후드·문·찬장·판자를 그 밖으로 옮겼다. relief가 z를 ±2–3 바이트 움직인다는 것이 핵심.
- 메모리: 먼지를 매 프레임 움직이면 88 MB (> 64). 먼지를 1/5 s 단위로 멈추게 하자 셀이 180 → 30, 62.4 MB.
- 빌드: 22 요소 (하늘, 도시, 방 3조각, 톱니 6 × 30 단계 + 빛 변화 시트 6, 진자, 빛줄기·먼지·촛불 fx, 앞 프레임), 재조립
  0.597 % (최대 0.626 %), 62.4 MB, 약 100 s, 게이트 10/10, 경고 0.
- 미리보기: `spikes/m3/previews/workshop_density_vs_gallery.png`, Unity 플레이 `workshop_density_unity.png`.
- 남은 차이 (눈): 갤러리는 톱니가 더 크고 겹이 더 많으며 바닥이 밝은 판자 띠다. 작업대 아래가 아직 넓고 어둡다.
