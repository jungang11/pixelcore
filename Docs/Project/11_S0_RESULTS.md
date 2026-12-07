# 11. S0 표현 범위 스파이크 결과

- 작성일: 2026-12-07 · 범위: `06` §8 S0 (표현 범위·일관성·편집성의 최소 충분 근거)
- upstream 무수정, 커밋 없음. 코드: `spikes/s0/`, 대표 산출물: `spikes/s0/previews/` (약 400 KB)
- 환경: Windows 11, Node 24.17, Chrome 158(vulkan), ffmpeg 8.0

## 0. 요약

| 결론 | 근거 |
|---|---|
| **CPU 경로(Node, 브라우저 없음)로 biped·quadruped·createPlan·아이템·UI·타일 생성 가능** | 6개 시트 전 게이트 통과, quadruped·plan도 GPU albedo 대비 마스크 0 / 색 0 |
| 일관성(고정 셀·edge pivot·고정 unit·애니메이션별 새 리그)은 규칙대로 지키면 성립 | 결정론·순서 격리·발 행·루프 이음매 전부 통과. 리그 공유 시 순서 의존 재현(6/10 애니메이션) |
| 편집성: 팔레트 변형은 마스크 동일·색만 변경, 외형 변형은 같은 셀·pivot에서 동작 | 팔레트 변형 마스크 차이 0, 색 차이 6242 px |
| 품질 약점: 정면 공격, 사중보행 정면/후면, 반투명(블룸·접촉 그림자) | §4 |
| `05` 수정 필요 9건 | §5 |

## 1. 재실행

```sh
node Docs/Project/spikes/s0/s0.mjs <outDir> [--gif]          # 사례 A, B, D, E (CPU) + s0-report.json
# 사례 B GPU 비교 + C: new-project.mjs <tmp> --size 96x64 → gpu-page.js를 main.js로, rigs.mjs를 옆에 복사
#   shot.mjs index.html --out shots/<n>.png --view final,depth,albedo --t 0 --strict --params who=quad|plan|prop[&bg=wall][&bloom=0]
node Docs/Project/spikes/s0/gpu-analyze.mjs <tmp>/shots <outDir>
```

| 파일 | 내용 |
|---|---|
| `spikes/s0/s0.mjs` | 렌더·시트 패킹(행=애니메이션, 열=프레임, padding 1)·1×/4× 체커·GIF·게이트 |
| `spikes/s0/rigs.mjs` | 리그 팩토리 (CPU 스크립트와 GPU 페이지가 공유, import 없음) |
| `spikes/s0/gpu-page.js`, `gpu-analyze.mjs` | GPU 캡처 페이지와 비교·depth-key 분석 |
| `spikes/s0/previews/` | 대표 이미지 16개 + `s0-report.json`, `gpu-report.json` |

## 2. 사례별 산출물과 게이트

게이트: alpha(0/255만), fits(셀 밖·1px 테두리에 불투명 없음), ground(stand/walk의 최저 불투명 행 = pivot.y−1), seam(t=T 프레임 = 0프레임), det(두 번 렌더 RGBA 해시 동일), order(애니메이션별 새 리그 + 섞은 순서 → 동일).

| 시트 | 셀 / pivot | 행 (프레임) | 색 | alpha | fits | ground | seam | det | order | 1회 렌더 |
|---|---|---|---|---|---|---|---|---|---|---|
| `a_cute` | 60×48 / [26,46] | idle·walk × front/side/back, attack_side(6), attack_front(5), hurt_side(4), hurt_front(4) | 43 | OK | OK | OK | OK | OK | OK | 54 ms |
| `a_cute_pal` (팔레트 변형) | 동일 | 동일 | 43 | OK | OK | OK | OK | OK | OK | 22 ms |
| `a_cute_shape` (H 34, head 0.30, build 1.25) | 동일 | 동일 | 45 | OK | OK | OK | OK | OK | OK | 30 ms |
| `b_knight_4dir` | 48×56 / [24,54] | idle_front, walk front/back/side/side_l (8) | 21 | OK | OK | OK | OK | OK | OK | 32 ms |
| `b_wolf` (createQuadruped) | 64×40 / [32,38] | idle_side(4), walk side/front/back (8) | 9 | OK | OK | OK | OK | OK | OK | 15 ms |
| `b_walker_plan` (createPlan) | 64×48 / [32,46] | idle_side(4), walk_side(8) | 11 | OK | OK | OK | OK | OK | OK | 11 ms |

부가 측정

| 항목 | 결과 |
|---|---|
| 첫 시도 48×48 셀 (사례 A) | **fits FAIL**: attack_side 2·3프레임에서 칼끝이 셀 밖 2–10 px → 60×48로 확대. 게이트가 실제로 잡아냄 |
| 리그 공유 시 순서 의존 (정보용) | a_cute: idle·walk 6행 해시가 순서에 따라 달라짐 (attack/hurt가 남긴 hands·bow·lean). wolf 3행, plan 1행. knight는 0 (stand/walk만) |
| 팔레트 변형 vs 기본 | 마스크 차이 0, 색 차이 6242 px → 같은 레이아웃·타이밍에서 색만 교체 |
| idle 중복 프레임 | breath −1..1 삼각파 4프레임 → 고유 3개(정면), 후면 2개 (호흡이 0.5 이상에서만 1px 상승) |
| 좌향 직접 그림 vs 우향 좌우반전 (knight walk 8프레임) | 마스크: 반전본을 **1px 이동하면 차이 0**, 이동 없으면 82–112 px. 색: 202–221 px 차이 (광원이 반전되지 않음) |
| B: CPU vs GPU albedo+depth (walk stride 0.25) | wolf 653 px, plan 726 px 모두 **마스크 차이 0, 색 차이 0**. GPU final 재캡처 바이트 동일 |
| C: 조명 소품 depth-key (barrel + 발광 램프 + 캐릭터) | 불투명 910 px, 하늘/벽 배경 간 피사체 차이 0/910 |
| C: depth-key가 버리는 것 | 블룸 켬: 피사체 밖 281 px (램프 후광), 블룸 끔: 9 px (캐릭터 접촉 그림자) |
| C: 블룸이 피사체에 남기는 것 | 피사체 가장자리 17 px 색 변화 (후광의 안쪽 절반만 남음) |
| D: 9-slice 재구성 (24² 패널을 80×56으로 늘려 실제 80×56 렌더와 비교) | window(장식 있음): border 6 → 차이 0, border 2·3 → 185·226. 장식 없음: border 2 → 0, border 1 → 256 |
| D: UI 알파 | 패널은 fillAlpha 1로 바꾸면 0/255. **drawButton의 그림자 줄(ink, alpha 0.6) 88 px가 반투명** |
| D: 아이콘 | 칼(createFigure, metal finish) 32×32 12색, 물약(PixelBuf + propOutline) 16×16 6색, 모두 0/255 |
| E: 타일 32×32 2×2 이음매 (줄눈 마스크 vs 64×64 직접 샘플) | createPanels(16×8, offset 0.5, jitter 0): **차이 0**. createMasonry(jitter 4): 474 px (x 방향 주기 없음) |

## 3. 유형별 CPU/GPU 적합성

| 유형 | 경로 | 판정 | 근거 |
|---|---|---|---|
| biped | CPU | **VERIFIED** | V-07 (GPU와 픽셀 동일) + 4개 시트 전 게이트 통과, 3 view, 공격·피격 |
| quadruped | CPU | **VERIFIED** (측면) · 정면/후면 품질 PARTIAL | GPU albedo 대비 0/0 (653 px). 정면/후면은 몸통이 끝에서 본 좁은 실루엣 |
| createPlan | CPU | **VERIFIED** | GPU albedo 대비 0/0 (726 px), 게이트 통과 |
| tiny (drawTiny) | CPU | NOT VERIFIED | S0에서 실행하지 않음 |
| UI (panel, button, text) | CPU | **VERIFIED** (알파 예외 1건) | createUiBuffer에 Node 렌더, 9-slice border 측정. 버튼 그림자 줄 반투명 |
| 아이템·비조명 소품 | CPU | **VERIFIED** | figure kit(칼), PixelBuf 프롭 키트(물약) → RGBA |
| 조명 소품 | GPU | **VERIFIED** (불투명 부분) · 발광/블룸 PARTIAL | depth-key 910 px, 번짐 0. 후광은 잘림 |
| 배경 | GPU | NOT VERIFIED | S0 범위에서 만들지 않음 (M5 예정) |
| 타일 | CPU | PARTIAL | createPanels 계열만 이음매 없음. masonry/planks는 주기 없음 |
| FX (블룸, 접촉 그림자, 반투명) | — | NOT VERIFIED (분류만) | 아래 분류표 |

반투명 요소 분류 (해결하지 않음)

| 요소 | 어디서 생김 | depth-key 결과 | 분류 |
|---|---|---|---|
| 접촉 그림자 | `R.draw`의 `r.fx` (GPU만; CPU는 fx=null이라 안 그림) | 9 px 전부 버려짐 | 별도 스프라이트 출력 대상 (`05` §4.1 `shadow`, P1) |
| 블룸 후광 | GPU 후처리 | 피사체 밖 281 px 버려짐, 안쪽 17 px 남음 | 에셋에서는 끄고 Unity(2D Light/URP Bloom)에서 재현 |
| UI 버튼 그림자 줄 | `drawButton` alpha 0.6 | (CPU) 88 px 반투명 | 불투명으로 그리거나 UI만 alpha 게이트 예외 |
| UI 패널 기본 배경 | 기본 테마 fillAlpha 0.94 | (CPU) 반투명 | 테마에서 1로 강제 |

## 4. 품질 관찰과 한계 (육안, 4× 미리보기 기준)

| 항목 | 관찰 |
|---|---|
| 귀여운 캐릭터 (H 30, head 0.36, face) | 정면·측면·후면 모두 읽힘. `hairLen > 0`이면 **정면에서 머리카락이 얼굴을 덮음** → 0으로 고정 (figureViews도 잡지 못함) |
| idle | 1px 호흡 + 눈 깜빡임 1프레임. 1×에서 움직임이 매우 작음 |
| walk | 측면 좋음. 정면·후면은 다리 교차와 팔 흔들림만으로 읽힘 (탑다운용 최소 수준) |
| attack_side | 예비동작(뒤로 젖힘·웅크림) → 찌르기 → 유지 → 마무리가 읽힘. 칼은 attack에서만 표시 (걷기에서 칼끝이 바닥을 뚫음: ground 게이트가 잡음) |
| attack_front | **약함**: 칼이 카메라 방향으로 단축되어 작은 십자로 보임. 정면 공격은 별도 포즈 설계나 3/4 view 필요 |
| hurt | 흰색 플래시 1프레임 + 뒤로 젖힘 + 1–2px 넉백이 읽힘. 플래시를 시트에 굽는 방식 vs Unity 셰이더 방식은 결정 필요 |
| 판타지 인간형 (H 40) | 측면 양호. 정면은 상의가 넓은 블록처럼 보임. `over`(태바드)는 정면에서 평판처럼 보여 제외 |
| 늑대 | 측면 양호(9색). 정면/후면은 세로로 선 막대 같은 실루엣 → 탑다운 몬스터에는 부족 |
| createPlan 워커 | 덩어리감 좋음. 0.5배 축소 시 보폭이 작아 걷기가 약하게 읽힘 (halfStride를 크게 줘야 함) |
| 조명 소품 (GPU) | 원통 판자 명암·램프 발광 양호. 키잉 후 후광이 잘려 램프가 단순한 원으로 남음 |
| UI | 패널·버튼·텍스트 모두 깔끔. 장식 모서리는 24px 미만 패널에서 사라짐 (크기 의존) |
| 타일 | 단순한 벽돌판. 이음매 없음은 확인했으나 "그림 같은" 석재 질감(jitter, 패치 톤)은 주기와 양립하지 않음 |

## 5. `05_DATA_CONTRACTS.md` 변경 필요 사항

| # | 위치 | 변경 |
|---|---|---|
| 1 | §4.2 `stand` | breath를 −1..1 곡선으로 지정하면 −1과 0이 같은 그림 (0.5 이상에서만 상승, −1.5 미만에서만 하강). **px 단계 기준 시퀀스**로 정의: 예 `[-1.6, 0, 1, 0]` (2px 왕복) 또는 `breathPx` |
| 2 | §4.2 `keys` | P1 → **P0으로 승격**(attack/hurt가 P0). 키 필드 확정: `hands[near u,v, far u,v]`(H 비율, NaN=늘어뜨림), `bow`, `lean`, `crouch`, `nod`, `blink`, `dx`(px 넉백), `parts`(가시성 토글: 무기), `tint`(플래시). 키마다 모든 필드를 기본값으로 리셋 |
| 3 | §4.2 리그 규칙 | "애니메이션마다 새 리그" 유지 (재현: 공유 시 a_cute 6/10행 변경). 리그 위의 사용자 상태(무기 표시 등)도 같은 이유로 애니메이션마다 초기화 |
| 4 | §4.1 `cell` / 게이트 | 셀 크기는 **무기·이펙트 도달 범위 포함** 최대 프레임 기준. `pxa new`가 기본 셀을 제안할 때 attack 키가 있으면 가로 여유 추가. fits-cell은 가장자리 1px + 셀 밖 overflow 둘 다 검사 |
| 5 | §4.2 `body.options` 검증 | `views`에 front가 있으면 `hairLen > 0`, `over` 사용 시 경고 (얼굴 가림, 평판). quadruped의 front/back view는 품질 경고 |
| 6 | §1 `pivot x`, §4.2 `facing.flip` | 측정: 좌향 직접 그림 = 우향 반전 + **정확히 1px 이동**(마스크 차이 0), 색은 광원 때문에 약 210 px 차이. 선택지는 아래 표 (D-16 결정 필요) |
| 7 | §5.1 `border` | window 스타일(장식 있음) border = `[6,6,6,6]`, 장식 없음 = `[2,2,2,2]` (재구성 차이 0으로 확인). 패널 장식은 24px 미만에서 사라지므로 9-slice 원본은 24×24 이상으로 렌더 |
| 8 | §3 style / UI | UI 테마 `fillAlpha`는 1로 강제. `drawButton`의 반투명 그림자 줄 처리(불투명 대체 또는 UI 한정 alpha 예외)를 명시. 버튼 press 상태는 1px 아래로 그려지므로 상태 셀 높이 = h + 1 |
| 9 | §4.1 `type: tile` (P2) | 이음매 없는 타일은 **주기 있는 패턴만** 허용 (createPanels, jitter 0, 타일 크기 = 주기의 배수, 톤은 타일 안 인덱스로 결정). masonry/planks는 주기가 없어 거부 또는 경고 |

flip 1px 선택지 (#6)

| 옵션 | 내용 | 장점 | 단점 |
|---|---|---|---|
| A | `flip: drawn` 기본 (좌우 모두 출력) | 픽셀·광원 모두 정확 | 시트 2배, 광원 방향이 좌우로 바뀜 |
| B | `flip: unity` + Unity pivot x = (pivot.x + 0.5)/w | flipX 결과가 그린 좌향과 마스크 일치 | pivot이 반 픽셀 → 픽셀 퍼펙트 카메라에서 0.5px 오프셋 |
| C | `flip: unity` + 컨트롤러가 반전 시 1px 보정 | 시트 1벌, pivot 정수 | 게임 코드 의존, 잊으면 1px 흔들림 |

## 6. 검증하지 못한 것 (gap)

- drawTiny, 배경 한 장, FX 에셋, 다른 OS·GPU에서의 바이트 일치
- Unity 쪽 전부 (특히 flipX가 pivot 기준으로 반전되는지 → S1에서 확인)
- 비대칭 셀(pivot [26,46] in 60 wide)과 flipX 조합
- GIF는 생성만 확인 (`a_cute.gif`, `b_knight_4dir.gif`), 프레임 타이밍은 시트 확인용 고정 8 fps

## 7. 사용자 확인이 필요한 미적 방향 질문

1. 귀여운 캐릭터의 머리 비율: 현재 0.36 (H 30)은 "작은 사람"에 가깝다. 더 치비(0.45+, 큰 눈)를 원하는가? 엔진 권장 범위는 0.3–0.36이라 그 이상은 `drawHead` 커스텀이 필요하다.
2. 정면(탑다운) 공격 연출: 정면 단축된 무기를 감수할지, 3/4 view(`threeQuarter`)를 탑다운 기본 view로 쓸지.
3. 피격 플래시: 시트에 흰 프레임으로 굽기 vs Unity 셰이더로 처리.
4. 사중보행 몬스터의 탑다운 정면/후면: 현재 품질로 충분한지, 탑다운은 측면+반전만 쓸지.
5. 조명 소품의 발광·블룸: 에셋에는 굽지 않고 Unity 2D Light/Bloom으로 재현하는 방향에 동의하는지.
6. 타일 화풍: 규칙적 판재·벽돌(이음매 보장) 수준으로 충분한지, 자연석 질감 타일이 필요한지 (필요하면 주기 있는 노이즈를 별도 구현).
