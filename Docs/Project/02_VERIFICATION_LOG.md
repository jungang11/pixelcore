# 02. 실측 검증 기록 (Phase 0)

- 작성일: 2026-12-07
- 대상: upstream `xikhar/pixelcore` 0.2.0 (`d6ed15e`), 원본 코드 무수정
- 환경: Windows 11 Pro, Node.js 24.17.0, Chrome 158, ffmpeg 8.0, NVIDIA 데스크톱 GPU (하드웨어 WebGL2)
- 모든 실험은 저장소 밖 임시 폴더에서 실행. 재현용 스크립트는 `Docs/Project/poc/`에 보존 (개인 경로 없음)

> 이 문서는 **직접 실행해서 확인한 사실**만 적는다. 코드를 읽고 추론한 내용은 `01_SOURCE_ANALYSIS.md`에서 [I]로 표시한다.

## 요약

| ID | 검증 항목 | 결과 | 설계 영향 |
|---|---|---|---|
| V-01 | selftest 기본 실행 (Windows) | **FAIL**: Chrome 자동 탐색 실패 | CLI 래퍼에서 Windows Chrome 탐색 필요 |
| V-02 | selftest (`CHROME` 지정) | PASS (15/15) | 기본 인프라 동작 확인 |
| V-03 | 실제 엔진 페이지 렌더 (Windows 기본 GPU 경로) | **FAIL**: `[gl] link failed for composite` | Windows 기본 GPU 모드 사용 불가 → 백엔드 강제 필요 |
| V-04 | GPU 백엔드별 동작 | vulkan OK, swiftshader OK, gl FAIL, default/auto FAIL | Windows 기본값 = vulkan, 실패 시 swiftshader |
| V-05 | 하늘 배경 + depth 뷰로 알파 추출 (캐릭터) | 성공, 가장자리 이진 마스크 | GPU 경로 투명 배경 = depth-key 채택 |
| V-06 | 배경 번짐(bleed) 검사 (캐릭터) | 하늘/벽 배경 간 피사체 픽셀 차이 0/555 | sheetEnv 조명에서 배경 오염 없음 |
| V-07 | Node CPU 래스터화 vs GPU albedo (캐릭터) | 마스크 차이 0, 색 차이 0 / 555 px, 프레임당 약 6 ms | **캐릭터는 브라우저 없이 생성 가능** |
| V-08 | 조명 소품 depth-key + 배경 번짐 | 1048 px 중 차이 0, normal 뷰에 실제 법선 존재 | 조명 소품 = GPU 경로 |
| V-09 | GPU 백엔드 간 결정론 (vulkan vs swiftshader) | 12프레임 sha1 전부 일치, 정지 화면도 바이트 동일 | 같은 기기 내 백엔드 독립 결정론 확인 |
| V-10 | 루프 이음매 (t=0 vs t=T) | 바이트 동일 | loop 메타데이터 신뢰 가능 |
| V-11 | 캡처 PNG 알파 | 항상 255 (불투명) | 알파는 직접 만들어야 함 |
| V-12 | 캐릭터 final vs albedo 차이 | 79/555 px, 채널 최대 4 차이 | CPU(albedo)와 GPU(final)는 미세하게 다름 → 한 에셋 안에서는 경로를 섞지 않음 |
| V-13 | `record.mjs --box` 프레임 시퀀스 | f_00000.png…, record.json(sha1, crop) 생성 | 단, crop이 클립마다 다름 → 고정 셀은 직접 구현 |
| V-14 | `shot --at --box` 박스 | 순간마다 박스 크기가 달라짐 | 박스로 자르면 pivot이 흔들림 → 셀 기준으로 잘라야 함 |
| V-15 | 캐릭터 normal 뷰 | 전 픽셀 (128,128,127) = 평면 | 캐릭터는 Unity 2D Light용 normal map을 줄 수 없음 |
| V-16 | (Phase 3) 리그를 y=44에 그렸을 때 최저 불투명 행 | 44 → 발이 기준 행 *안에* 그려짐 | pivot을 가장자리 좌표로 정의 (`05` §1) |
| V-17 | (Phase 3) `createStates(R).pose('idle', k)`, k=0, .25, .5, .75 | 4프레임 해시 동일. `pose('slide')`는 예외 | idle은 `pose.breath`를 직접 구동 (`05` §4.2) |
| V-18 | (Phase 3) `H` 미지정 biped를 48² vs 128² 프레임 단위로 | 키 6px vs 11px | 전역 프레임 단위 고정 필요 (`05` §3 `unit`) |

## 상세

### V-01 / V-02 selftest
```text
node skills/pixelcore/scripts/selftest.mjs
  FAIL  Chrome/Chromium not found: install it or set CHROME=/path/to/chrome
CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe" node .../selftest.mjs
  selftest: PASS (0 failed, 0 warning(s))
  WebGL2 via ANGLE (... Direct3D11 ...), EXT_color_buffer_float, rAF 59.9 fps,
  page contract: __px.capture final/depth decoded (320x180), time(t) is reproducible
```
- 원인 (코드): `harness.mjs:43-52`에 macOS/Linux 경로와 확장자 없는 이름만 있음.
- 주의: selftest의 WebGL2 테스트 페이지는 D3D11에서 통과했지만, **실제 엔진 셰이더는 D3D11에서 실패한다** (V-03). selftest만 보면 Windows가 정상으로 보인다.

### V-03 / V-04 Windows GPU 백엔드
```text
new-project.mjs charproj --kind character --size 320x180
shot.mjs index.html --out shots/first.png --t 0 --strict
  [pageerror] Uncaught Error: [gl] link failed for composite:   (info log 비어 있음)
--gpu gl       -> compile failed for layer.fs
--gpu vulkan   -> OK (hardware WebGL2), 0 errors
--gpu swiftshader -> OK (software WebGL2), 12.4 s
--gpu default / auto -> link failed for composite
```
- `auto`는 "WebGL2 컨텍스트를 못 만들 때만" SwiftShader로 내려간다 (`harness.mjs:947-952`). 컨텍스트는 생기고 셰이더 링크만 실패하므로 fallback이 일어나지 않는다.
- 원인은 미규명 (ANGLE D3D11 셰이더 변환 한계 추정, **가설**). 다른 GPU/드라이버에서의 재현 여부는 미검증.

### V-05 / V-06 depth-key 알파 (캐릭터)
- 페이지: `poc/gpu-figure-page.js` (64×64, 배경 레이어 없음 = 하늘만, `sheetEnv`)
- depth 뷰 히스토그램: 하늘 `0` 3541 px, 캐릭터 `158/159` 555 px
- `poc/depth-key-alpha.mjs`로 RGBA 생성: 불투명 555 px, 색 17개, 알파 0/255만 존재
- 같은 장면에 회색 벽(`?bg=wall`, z=WALL)을 칠해 다시 캡처: 피사체 555 px의 RGB가 전부 동일 → 배경색이 피사체에 번지지 않음 (이 조명 환경 한정)
- 상류 문서도 같은 방법을 권장: `references/formats.md:307-308` "There is no alpha output: … keep the backdrop to sky only and shoot `--view final,depth`"

### V-07 Node CPU 래스터화 (핵심 발견)
- `poc/cpu-biped.mjs`: `createBiped` → `R.build()` → `R.draw({ batch: {style(){}, rect}, fx: null }, 32, 58)`를 `ui/uimock.js`의 `createUiBuffer`(투명 RGBA8 소프트웨어 버퍼)에 그림
- 결과: GPU `albedo` 뷰 대비 **마스크 차이 0, 색 차이 0** (555 px). 첫 프레임 5.7–5.9 ms (빌드 포함)
- 의미: 캐릭터 스프라이트는 Chrome/WebGL 없이 Node만으로 픽셀 단위 동일하게 만들 수 있다. 알파는 그리기 자체에서 나온다.

### V-08 조명 소품 (GPU 경로)
- 페이지: `poc/gpu-prop-page.js` (`paintSurface` + `formRound` 원통/구, `materialOf`, `sheetEnv`)
- depth-key 결과: 불투명 1048 px, 색 8개; 하늘/벽 배경 간 피사체 픽셀 차이 0
- normal 뷰: 원통/구의 밴드별 법선이 실제로 기록됨 → 소품은 Unity 2D Lit용 normal map 추출 가능 (G 채널 반전 필요, `01` 문서 참고)
- albedo는 평평한 중간톤 (빛은 엔진이 계산) → 조명 결과를 원하면 GPU `final` 필요

### V-09 / V-10 결정론과 루프
```text
record.mjs index.html --out out/walkA --seconds 1 --fps 12                 (vulkan, 3.0 s)
record.mjs index.html --out out/walkB --seconds 1 --fps 12 --gpu swiftshader (13.9 s)
  -> record.json sha1[] 12개 모두 일치
shot --t 0  vs  shot --t 1 (루프 T=1)  -> cmp 동일
```
- 한 기기 안에서 하드웨어/소프트웨어 백엔드 간 바이트 동일. **다른 기기·macOS(Metal)와의 일치는 미검증.**

### V-11 ~ V-15 출력 형식 관찰
- 모든 캡처 PNG: 알파 255 고정 (`gl.js` `alpha:false`, `present.js` alpha 1.0)
- 캐릭터 `final`과 `albedo`: 79/555 px가 채널 최대 4 차이 (팔레트 스냅·조명 영향)
- `record.mjs --box figure:walk-1`: `cropped every frame to 48x68 at 19,107 (box … over the clip + margin)` → 클립 단위 합집합 크롭. 애니메이션마다 크롭이 달라지면 pivot 정렬이 깨진다.
- `shot --at … --box`: 순간마다 박스(타이트 바운드)가 달라 크롭 배율이 변함 (육안 확인)
- 캐릭터 normal 뷰: 단일 색 (128,128,127) → 법선 없음 (SKILL.md 법칙 3 예외와 일치)

## 성능 관찰
| 작업 | 시간 |
|---|---|
| `shot.mjs` 1회 (Chrome 기동 포함, vulkan) | 2.6–5.0 s |
| `shot.mjs` 1회 (swiftshader) | 12.4 s |
| `record.mjs` 12프레임 64×64 (vulkan / swiftshader) | 3.0 s / 13.9 s |
| CPU 캐릭터 1프레임 (Node) | 약 6 ms |

→ GPU 경로는 Chrome 기동 비용이 크다. 대량 생성 시 **브라우저 세션 1개를 재사용**해야 한다.

## 검증하지 못한 것 (gap)
- macOS / Linux 실행, Apple Silicon(Metal) 결과와 Windows 결과의 바이트 일치
- 다른 Windows GPU(Intel/AMD)에서 D3D11 실패 재현 여부와 근본 원인
- 사중보행(createQuadruped), createPlan, UI 키트의 CPU 래스터화 (biped만 확인)
- 배경(parallax) 레이어별 분리 캡처
- Unity 쪽 전부 (이번 세션 범위 밖: Phase 5)
- `bloom`/`rim`/`shafts`를 켠 환경에서의 depth-key 가장자리 품질
