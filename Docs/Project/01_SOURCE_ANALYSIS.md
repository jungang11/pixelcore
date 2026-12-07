# 01. 원본 프로젝트 분석 (Phase 0)

- 작성일: 2026-12-07 · 대상: upstream `xikhar/pixelcore` 0.2.0 (`d6ed15e`, 2026-12-06)
- 표기: **[V]** 코드/실행으로 확인 · **[I]** 추론 · 경로는 `skills/pixelcore/` 기준 (명시 없으면)
- 실행 검증 상세는 `02_VERIFICATION_LOG.md` (V-xx)

---

## 0. 한 줄 요약

pixelcore는 "**에이전트가 코드로 픽셀 아트 장면을 만들게 하는 방법론(Skill) + 의존성 없는 WebGL2 엔진 + Node 검수 도구**"다. 스프라이트 시트를 만드는 도구가 아니고 오히려 금지한다(법칙 2). 하지만 엔진 내부는 Unity 에셋 생성기로 쓰기에 좋은 성질을 갖고 있다.
- 결정론적이다.
- 캐릭터는 고정 루트의 사각형 목록으로 그려지고, Node에서 픽셀 단위로 동일하게 다시 그릴 수 있다 [V-07].
- G-buffer에 정확한 depth 바이트가 있어 알파를 만들 수 있다 [V-05].

---

## 1. 저장소 구조와 규모

```text
README.md / CHANGELOG.md / LICENSE(MIT, © 2026 Shikhar) / .gitignore
skills/pixelcore/                ← 설치 단위 (Agent Skill 폴더 전체)
  SKILL.md                       238줄, 진입점: 6개 primitive family, 10개 법칙, 워크플로, 예산 시계
  references/*.md                16개, 약 890 KB (characters 131 KB, light 134 KB, scenes 117 KB …)
  assets/engine/                 146개 ES 모듈, 약 55k줄, 의존성 0 (WebGL2 + Web Audio)
  assets/pages/                  산출물 종류별 첫 페이지: still / loop / game / character / ui
  assets/starter/                index.html + main.js + DECISIONS.md (회색 데모)
  assets/gallery/                source / made-with-engine / generated (PNG·GIF·MP4, 약 12 MB)
  scripts/*.mjs + lib/*.mjs      Node 도구 약 17.7k줄 (harness, shot, record, round, refkit …)
```

| 엔진 디렉터리 | 파일 | 줄 수 | 역할 |
|---|---|---|---|
| gfx/ (+passes, shaders) | 32 | 15.4k | 디퍼드 2D 라이팅, G-buffer, GI, 그림자, 블룸, 팔레트 LUT, 디버그 뷰 |
| paint/ | 33 | 9.3k | shape / form / material, paintSurface, 레시피, 소품, 배경 페인터 |
| anim/ | 22 | 7.9k | 리그, 바디 플랜(biped/quadruped/plan), 걸음, 상태 머신, 시트 |
| live/ | 12 | 5.3k | 흔들림, 매달림, 생물, painted part/warp |
| phys/ | 9 | 4.0k | 타일맵(충돌), 플랫포머, 파티클 |
| world/ | 8 | 3.9k | bakeScene, 레이어 스택, 카메라, blockout |
| audio/ | 8 | 3.2k | 합성 음원, 시퀀서 |
| ui/ | 3 | 2.1k | UI 키트, 비트맵 폰트, CPU UI 버퍼(uimock) |
| core/, app/, fxkit/ | 17 | 4.6k | 루프(1/60 s 고정 tick), RNG, 스케일, 앱/페이지 계약 |

Git 상태 [V]:
- 커밋은 2개(0.1.0, 0.2.0)뿐이고 원본 저자 이력은 단일 squash 형태다.
- remote는 `origin`(사용자 fork)과 `upstream`(xikhar)이다.
- `.gitattributes`가 없고 `core.autocrlf=true`라서 작업 트리가 CRLF다.

---

## 2. SKILL.md와 지침 체계

- **6개 family** (SKILL.md:27-36): PLANE · SHAPE · FORM · MATERIAL · LIGHT OPERATOR · MOTION OPERATOR.
- **10개 법칙** (SKILL.md:38-49). Unity 에셋 관점에서 중요한 것:

| 법칙 | 내용 | Unity 에셋 관점 |
|---|---|---|
| 1 | 아트 1px = 내부 1px, 정수 배율 | 그대로 유지 (Point filter, PPU 정수) |
| **2** | **스프라이트 시트·미리 그린 비트맵 금지** | **충돌.** 의도는 "생성은 절차적으로"이며, 그 의도를 지키면서 "출력은 시트로"라고 재정의해야 함 |
| 3 | 빛은 계산하고 칠하지 않음 (figure kit은 예외) | 캐릭터는 명암이 albedo에 칠해져 있음 → 굽힌 조명 스프라이트 |
| 9 | 정수 px 이동, 고정 1/60 tick, 루프는 시간의 순수 함수 | 애니메이션 메타데이터의 신뢰 근거 |
| 10 | 크기는 프레임 비율, 결정론적(seed RNG) | 재현성 근거 |

**산출물 종류(kind)** 는 still / loop / film / game / character / ui이고, 종류별 읽기 경로가 있다 (`ref.mjs --route`). 경로 크기: still 49.5 KB, loop 61.7 KB, game 66.5 KB, character 39.5 KB, ui 9.1 KB [V].

### 2.1 고정 작업시간·강제 검수 정책 [V] (`scripts/round.mjs`, `lib/clock.mjs`)

| 정책 | 동작 | 근거 |
|---|---|---|
| 예산 시계 | `.t0` 파일에 시작 시각과 예산을 기록한다. 기본 45분(still/ui/character), 90분(loop/film/game) | clock.mjs:36-45, kind.mjs:72-74 |
| 자동 시계 | 시계 없이 `round.mjs`를 호출하면 시계가 조용히 생성된다 | round.mjs:2469-2474 |
| **인계 거부** | 80% 이전 `--handover`는 **열린 항목이 없어도 REFUSED** (exit 2) | round.mjs:2388-2399 |
| 레버 무한 재개방 | 모든 레버를 소진해도 "멈출 이유가 아니다". 한계에 가까운 레버를 다시 연다 | round.mjs:857-882, 967 |
| 라운드 속도 제한 | 120초 안에 노트 3단어 미만이면 거부, 60초 미만 간격 4연속이면 거부 | round.mjs:2532-2548 |
| 필수 노트·틱 | 라운드마다 `--note` 3개, 측정 불가 항목은 `--tick` | round.mjs:1420-1517, 2346-2357 |
| 지시문 | "Use the whole budget", "the budget is the user's" | SKILL.md:150, process.md:29 |
| 우회 | `--handover --early "why"`, `--force`(속도 제한만), `--done <lever> --na` | round.mjs:2385, 2534 |

**평가**:
- 예산은 상한이 아니라 **소진해야 하는 하한**이다. 25%에서 품질 기준을 통과한 스프라이트도 80%까지 라운드를 반복하게 된다.
- 라운드마다 9개 뷰, 크롭, 시트 이미지를 읽어야 해서 토큰 소모가 크다 [I].
- 에셋 파이프라인에서는 이 정책을 쓰지 않는다. 대신 **게이트 통과 시 종료**하는 방식을 쓴다 (`03` §5, `04` §7).

---

## 3. 렌더링 엔진 구조와 실행 흐름 [V]

### 3.1 프레임 패스 순서 (`gfx/renderer.js:_frame` 1903-2080)

| # | 패스 | 출력 (채널 의미) |
|---|---|---|
| 1 | gbuffer | gAlbedo RGBA8 (rgb=sRGB albedo, a=occluder) · **gAux RGBA8 (r=z 바이트: 0 빈칸, 255 하늘 / g=emissive / b,a=normal x,y)** · gMat RG8 · DEPTH24 |
| 2 | extract | 플레이 평면 발광 + occluder (2D 라이트 장면) |
| 3 | sun / gi / shafts | 그림자, 전역조명(HDR), 빛줄기 |
| 4 | composite | HDR 선형 조명색 + 플래그 (안개는 z > Z_BEHIND에만) |
| 5 | fx | 가산/블렌드 월드 프리미티브 (**depth를 쓰지 않음**) |
| 6 | bloom | 1/2, 1/4, 1/8 피라미드 |
| 7 | grade + palette snap | final RGBA8. **a = 스크롤 클래스 인덱스이며 알파가 아님** (lut.glsl.js:132) |
| 8 | ui | 팔레트 스냅 이후 그리는 UI (조명을 받지 않음) |
| 9 | present | 정수 배율 레터박스. 출력 알파는 1.0 고정 (present.js:75) |

- 내부 해상도는 임의 W×H이고, 버퍼는 1px 패딩을 둔다.
- 캔버스는 `alpha:false`, `preserveDrawingBuffer:false`다 (gl.js:26-30).
- **캡처** (`renderer.capture(view)`, renderer.js:2088-2099):
  - 오프스크린 타깃에 그린 뒤 `gl.readPixels`로 **내부 해상도 정확 바이트**를 읽는다.
  - `captureDataURL`은 먼저 `settle()`을 8회 돌려 GI를 수렴시킨다.
  - 페이지에서는 `__px.capture(view)`로 노출된다.

### 3.2 디버그 뷰 (`renderer.js:95-106`, `lut.glsl.js:162-207`)

| 뷰 | 내용 | 에셋 활용 |
|---|---|---|
| albedo | gAlbedo.rgb (정확) | Unity Lit용 base map, CPU 경로 검증 기준 |
| **depth** | 255 − z 바이트 (정확, 하늘=0) | **알파 마스크** [V-05] |
| normal | (aux.b, aux.a, 128). 2D 화면 공간, **y 아래 방향** | Unity normal map (G 반전, B 재구성 필요) [I] |
| emissive | 포화·바닥값 보정된 시각화 (부정확) | 쓰지 않음. 마스크는 gAux.g를 직접 읽어야 함 [I] |
| prelut, light, shadow, sun, fog, bloom … | 진단용 | 검수 |

### 3.3 조명·재질·깊이·팔레트
- **깊이**: 레이어(평면) 스택이며 각 평면이 z 대역을 가진다. z ≥ 0.97은 조명을 받지 않는 하늘이다 (depth.js:61-68). 플레이 평면 상수는 `Z.ACTOR` 0.38, `Z.SURFACE`, `Z.WALL` 등이다.
- **재질**: ramp(어두움→밝음) + uv 패턴 + 마모 + 발광 + 빛 속성(receive, gloss, transl, reflect, unlit) + cast. 페이지당 material 행 32개, 팔레트 256색이 상한이다 (material.js:30).
- **팔레트 스냅**: 모든 조명·블룸·그레이딩 **이후**에 64³ LUT로 가장 가까운 Oklab 색을 고르고 Bayer 디더를 적용한다 (lut.glsl.js:5-13, 115-131). 디더 앵커가 레이어 스크롤 mod 4 [V] → 피사체 위치가 4px 단위로 바뀌면 디더 패턴이 달라진다 [I].
- **조명 연산자**: 키 라이트(방위·고도), 램프, bounce/GI, 캐스트·접촉 그림자, 안개, 빛줄기, 반사, 광택, 블룸. 모두 env(LightEnv) 패치로 켜고 끌 수 있다 (`?env=<json>`, `nopasses=bloom` 등).
- **배경 번짐 가능성**: bloom, shafts, area glow, rim, fx는 하늘·배경에 색을 더하거나 가장자리 색을 바꾼다. 스프라이트를 렌더할 때는 꺼야 한다 [V 코드, I 영향].

---

## 4. 캐릭터와 애니메이션 [V] (`assets/engine/anim/`)

| 항목 | 내용 |
|---|---|
| 바디 플랜 | `createBiped`(stand/walk/sit/ride/kneel), `createQuadruped`(stand/walk/sit/lie/curl), `createPlan`(부품 조립: squat, 다리 여러 개, 기계 등), `drawTiny`(6–14 px) |
| 파라미터 | `H`, `head`, `build`, `hem`, `sleeve`, `belt`, `hair`, `face`, `eyes`, ramp(skin/top/legs/shoes/hair), `outline`, `light`, `parts`, `add()`/`drawHead()` 콜백 (body.js:79-121) |
| 그리기 | 매 프레임 `R.build()`가 sculpt 그리드를 만들고 → 외곽선·명암·정리 → **사각형 표시 목록** → `R.draw(r, x, y)`가 `batch.rect`를 호출 (figure.js:527, rig.js:485) |
| 루트(pivot) | rest 공간 (0,0) = **양발 사이 지면** (figure.js:26). 페이지는 `(C.x, C.floor)`에 그림 |
| 뷰 | `pose.yaw`로 front / 3/4 / side / back을 실제로 그림 (찌그러뜨린 것이 아님). `turnaroundView(i,n)` |
| 좌우 | `turn=-1`은 기하를 미러링한 뒤 **명암을 화면 고정 광원으로 다시 계산**함 → Unity `flipX`를 쓰면 광원 방향이 뒤집힘 |
| 상태 | `POSE_STATES`: idle, run, anticipate, rise, apex, fall, land, climb. 바디 머신: slide, wall, swim, sit. **attack/hurt/death 없음** (훅 제공: `bipedPlan({poses})`, `createKeyLoop`, `motionOf`) |
| 무상태 포즈 설정 | `S.pose(name, k, facing)` (states.js:317-327) → 시트 생성에 적합 |
| 결정론 | Math.random 없음, Node import 안전 (anim/index.js:50-52). 예외: `createClothTail`은 verlet 시뮬레이션 (상태 유지) |
| 크기 하한 | FIGURE_MIN_H: hero 24, actor 14, tiny 6, closeup 80 (readable.js:45-64) |
| 제한 | 부품 31개, 색 254개, 표시 목록 용량 초과분은 `stats().dropped`로 보고 |
| 모델 시트 | `createPoseSheet` + `sheetCell` (sheet.js:45-76): 한 프레임 안에 셀을 나누고 라벨을 붙이는 **검토용 시트**. 게임용 아틀라스 아님 |

**[V-07] 핵심**:
- `R.draw`에 필요한 것은 `batch.style()`과 `batch.rect()`뿐이다.
- `ui/uimock.js`의 `createUiBuffer`(투명 RGBA8 CPU 버퍼)에 그리면 GPU albedo와 **픽셀 단위로 동일**하다.

---

## 5. 소품, 타일, UI, 배경 [V]

| 종류 | 원본 기능 | 에셋화 관점 |
|---|---|---|
| 소품 | `createSprite(w,h)` = PixelBuf, `paintSurface(shape, form, material)`, 레시피, `propOutline/propRim` (paint/prop.js) | albedo는 평평함 → 조명된 모습은 GPU 필요 [V-08]. PixelBuf에 z·normal·emissive 바이트가 있음 |
| 타일 | `phys/tilemap.js`는 **충돌 전용** (8px, SOLID/ONEWAY/SLOPE…). 시각 타일셋·오토타일·이음매 없는 반복 없음. 패턴 지터가 행 해시 기반이라 비주기적 | 신규 개발 필요 (난이도 높음) |
| UI | `ui/ui.js`: 테마, 절차적 패널(9-slice 스타일), 버튼 4상태, 바, 아이콘, 메뉴, 대화창. `font.js`: 7px/5px 비트맵 폰트. `createUiBuffer`로 Node에서 RGBA 렌더 가능 | CPU 경로로 개별 조각 출력 가능 [I, 미실행] |
| 배경 | `bakeScene`이 레이어별 PixelBuf 생성 (Node에서도 동작). 조명·안개·스냅은 GPU에서 적용 | 통째 한 장(불투명)은 기존 still 경로로 가능. 레이어별 분리 캡처는 미검증 |

---

## 6. 출력 방식 [V]

| 출력 | 도구 | 비고 |
|---|---|---|
| PNG (정지) | `shot.mjs --out x.png [--view …] [--scale n] [--t sec] [--step n]` | `__px.capture` readback. 알파 없음. `--json`으로 사실 기록 |
| 프레임 시퀀스 | `record.mjs --out <dir>` (확장자 없음) 또는 `--frames` | `f_00000.png…` + `record.json`(sha1, crop, fps). `--box`/`--crop` 크롭 |
| GIF / MP4 | `record.mjs --gif`, `.mp4` (ffmpeg) | nearest 업스케일. `--pix-fmt yuv444p`. 오디오 가능 |
| 검토 시트 | `refkit.mjs sheet`, `shot --at/--vary` | 라벨이 붙은 contact sheet (#111 배경). 게임용 아님 |
| 단일 HTML | `build-single.mjs` | 모듈을 data URL importmap으로 인라인. file://에서 동작 |

- PNG 인코더(`lib/png.mjs`): RGBA 지원(`{alpha:true}`), tEXt 지원. **인덱스(팔레트) PNG는 쓰지 못함**.
- 결정론 점검: `record --twice`, `record --check`(이음매), `shot --strict`(오류 0).

---

## 7. 자동화·검수 도구 [V]

| 도구 | 역할 | 에셋 파이프라인 재사용 |
|---|---|---|
| harness.mjs | CDP 기반 헤드리스 Chrome 드라이버 (Node 내장 WebSocket) | `launch()`, `Page.eval/capture`. **import 가능** |
| lib/px.mjs | `openPx` (ready 대기, 멈춘 페이지 진단), 오류 집계 | 재사용 |
| serve.mjs | 정적 서버 (`startServer({port:0, root})`는 in-process) | 재사용 (detach 대신 in-process 권장) |
| shot / record | 캡처, 시퀀스, GIF/MP4, 이음매·움직임 측정 | 일부 함수 export됨 (`encodeGif`, `cropFrames` …) |
| refkit | 레퍼런스에서 plan 생성, 팔레트, 시트, 비교, region 검사 | 팔레트 추출 정도 |
| round / look / rigid | 예산 시계, 장면 스타일 지표, 배경 강체 조명 | **에셋 모드에서는 사용하지 않음** |
| node-run | DOM 스텁으로 페이지를 Node에서 실행 (렌더는 null) | CPU 경로 참고 |
| lib/coverage, measure, region | 이음매·cadence·whole-px·lone-px·figure 판독 측정 | 게이트에 일부 재사용 (alpha 비인지 → 보완 필요) |

- 모든 스크립트는 직접 실행될 때만 main을 돈다 → **import해도 부작용 없다**.
- 종료코드: shot/record 3 = 페이지 예외, harness 2 = 페이지 예외 (불일치). JSON 사이드카로 분기하는 편이 안전하다.

---

## 8. 개발 환경·의존성·OS 호환성

| 항목 | 내용 |
|---|---|
| 런타임 | Node ≥ 22 (전역 WebSocket), Chrome/Chromium 필수, ffmpeg 선택 |
| npm 의존성 | **없음** (package.json 없음, node: 내장 모듈만) |
| 원 개발 환경 | macOS, Node 26, Chrome 158, ffmpeg 9 (CHANGELOG:257). **Windows·Linux·Node 22는 미시험이라고 명시** |

### Windows 문제 [V/I]

| 위치 | 문제 | 심각도 |
|---|---|---|
| harness.mjs:43-52, 60-67 | Windows Chrome/Edge 경로·`.exe` 없음 → `CHROME` 필수 [V-01] | 높음 |
| 엔진 셰이더 (ANGLE D3D11) | `composite` 링크 실패, `auto`도 fallback 안 됨 [V-03] | **치명적** (기본 설정으로 렌더 불가) |
| harness.mjs:128-131, 164 | 프로세스 그룹 kill, `ps` 사용 → 고아 Chrome 정리 불완전 [I] | 중간 |
| serve.mjs:256-265 | detached spawn에 `windowsHide` 없음, SIGTERM이 강제 종료 [I] | 낮음 |
| lib/ffmpeg.mjs:18, 46 | 폴백 경로가 POSIX 전용, ffprobe `.exe` 누락 [I] | 낮음 (PATH에 있으면 OK [V]) |
| node-run.mjs:100 | SIGKILL 종료코드 137이 Windows에서 1이 될 가능성 [I] | 낮음 |

- macOS: 원 개발 환경이라 Metal 경로 동작이 기대된다 [I, 미검증].
- Linux: 경로 목록과 `--no-sandbox`(root)를 처리한다. headless 서버의 GPU 부재는 swiftshader로 동작할 것으로 보인다 [I].

---

## 9. 라이선스와 상업적 사용

| 대상 | 상태 | 판단 |
|---|---|---|
| 코드·문서 | MIT, © 2026 Shikhar (LICENSE) | 상업적 사용·수정·재배포 허용. **저작권 고지와 허가 문구를 모든 사본/주요 부분에 포함**해야 함 |
| 엔진으로 생성한 결과물 (게임 에셋) | MIT는 소프트웨어 사본에 대한 조건. 생성물에는 고지 의무가 없음 [I, 일반적 해석] | 게임에 사용 가능. 단 엔진 코드를 게임에 동봉하지 않는 한 고지 불필요 |
| gallery/source | "an earlier side-view game built on this engine"의 실제 프레임 (gallery.md:12) | 저장소 MIT에 포함된다고 볼 수 있으나 원 게임 권리 관계가 불명확 [I] |
| gallery/generated | 이미지 모델(`google/nano-banana-2.1/edit`) 생성물 (gallery.md:14) | AI 생성물의 저작권 귀속·모델 이용약관 불확실 [I] |
| gallery/made-with-engine | 에이전트가 엔진으로 만든 결과 | 비교적 명확하나 원 저장소 자산 |

→ 신규 배포물(Unity 패키지, CLI 번들)에는 **갤러리를 포함하지 않고**, 예제는 자체 생성 결과로 만든다 (`08_OSS_LICENSE_AND_RELEASE.md`).

---

## 10. 현재 구현의 한계와 알려진 이슈

출처: CHANGELOG "Known limits" + 이번 분석.

1. **투명 배경 출력 없음** (formats.md:307), 게임용 시트/아틀라스·pivot 메타데이터 없음.
2. **Windows 기본 GPU 경로 렌더 불가** [V-03], Chrome 자동 탐색 실패 [V-01].
3. 공격·피격·사망 등 액션 포즈가 내장되어 있지 않다 (직접 작성 필요).
4. 캐릭터 normal 정보 없음 [V-15]. 명암이 albedo에 들어 있어 Unity 2D 라이트와 이중 조명이 될 위험이 있다.
5. 시각 타일셋·오토타일 없음.
6. lone-px 기준(1%)이 갤러리 렌더에서도 1.4–2.0%로 걸림 (CHANGELOG:228-231).
7. 교차 기기 결정론 미보증 (원 저자도 단일 macOS에서만 시험).
8. 예산 시계 정책이 빠른 완료를 막음 (§2.1).
9. 검수 지표는 장면 중심이고 알파를 인지하지 못함 (measure/coverage/region에 alpha 처리 0건 [V]).
10. 엔진 버전은 프로젝트별 복사본에 고정된다. 업그레이드는 수동이다 (`engine/` 폴더 교체).

---

## 11. Unity 연동에 활용할 수 있는 기존 코드

| 재사용 대상 | 용도 | 방식 |
|---|---|---|
| `anim/*` (biped/quadruped/plan/states/sheet) | 캐릭터 프레임 생성 | Node에서 직접 import → CPU 래스터 [V-07] |
| `ui/uimock.js createUiBuffer` | 투명 RGBA 소프트웨어 타깃 | 캐릭터·UI CPU 렌더 대상 |
| `ui/ui.js`, `ui/font.js` | UI 조각, 폰트 | CPU 렌더 [I] |
| `paint/*`, `gfx/pixelbuf.js` | 소품·표면 페인팅, z/normal/emissive 바이트 | GPU 또는 CPU(unlit) |
| `gfx/palette.js` (`rampFrom`, `buildPalette`) | 스타일 팔레트 | 스펙 → ramp 변환 |
| `scripts/harness.mjs`, `lib/px.mjs`, `serve.mjs startServer` | GPU 캡처 자동화 | import + Windows 래핑 |
| `__px.capture(view)` | 정확한 내부 해상도 바이트 | depth-key 알파 |
| `lib/png.mjs`, `lib/image.mjs`, `lib/quant.mjs` | PNG 입출력, crop/blit, 팔레트 | 시트 패킹·검증 |
| `lib/coverage.mjs` (seamDelta, cadence, markTracker), `region.mjs figureRead`, `anim/readable.js figureCheck` | 게이트 | 알파 인지 버전으로 감싸서 사용 |
| `record.mjs encodeGif` | 미리보기 GIF | 그대로 |

---

## 12. 유지보수와 upstream 업데이트 대응

- upstream은 짧은 주기로 큰 변경을 낸다 (0.1.0 → 0.2.0이 이틀, 기본값 다수 변경). 엔진 기본값이 바뀌면 같은 스펙도 다른 픽셀이 나온다 (예: 램프 밝기, 그림자 길이).
- 원본의 해법은 **프로젝트별 엔진 복사본 고정**이다 (README "Upgrading"). 같은 전략을 쓴다: 워크스페이스에 엔진을 고정 복사하고, 해시를 기록하고, 업데이트는 명시적 명령으로만 한다.
- **upstream 파일을 수정하지 않으면** `git merge upstream/main`이 충돌 없이 끝난다. 신규 코드는 별도 디렉터리에 두고 upstream 모듈을 import만 한다.
- 업데이트 후 회귀 감지: 고정 샘플 에셋의 골든 해시를 비교한다 (`06` §6).
