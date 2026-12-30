# WORK_LOG

새 항목을 위에 추가한다. 날짜는 절대 날짜로 쓴다.

## 2026-12-30 동지 관측소 GIF의 카메라 고정

- 층 분리를 보이려고 GIF에서 카메라를 좌우로 3px 흔들어 건물과 산까지 움직여 보였다. 카메라를 고정해 열기구·새·물빛·연기만 움직이게 다시 만들었다(관측소·산·앞풀 변화 0%). 장면 원본은 바꾸지 않았다. 스크롤은 별도 그림으로 보인다.

## 2026-12-30 (61) — 첫 프로젝트의 0.4 고정과 동지 관측소

- [D-45](09_RISKS_AND_DECISIONS.md)에 따라 새 프로젝트에 원작 0.4.0 + PXA 패치를 고정한다. 기존 0.3은 유지한다. 고정본을 바꾸려면 `init --engine 0.4 --update-engine`을 쓴다. 원작은 수정하지 않았다. CPU 전용 첫 인물 빌드와 Vulkan 진단을 확인했다.
- [동지 관측소](../../examples/solstice/README.md)는 계단과 벽, 단풍에 빛을 비춘다. 10개 층과 노멀 10개, 광원 8개와 개별 발광 8개, 48프레임의 재합성 차이 0%, 게이트 11/11. [망원경 전후 비교와 점검표](../../skills/pxa/references/scenes-props.md#물건이-배경에-붙인-것처럼-보일-때)를 추가했다. 동지 관측소의 Unity 가져오기는 미확인이다.
- 0.3 기존 예제 6종에서 PNG와 매니페스트 22개가 변경 전과 바이트 단위로 일치했다. 0.4 공개 캐릭터 15종은 기존 RGBA 골든과 일치했다. CLI와 Unity의 새 오류 및 경고를 영어로 통일했다.
- 전체 시험 229개 중 228개가 통과했다. 유일하게 실패한 UPM 패키지에서 원작 PNG 도구가 누락돼 복사 규칙을 고쳤다. 이후 패키지·작업공간 시험 4/4, CLI·환경 14/14, 시작 예제 6/6, 저장소·Unity 샘플 17/17 및 배포본 Vulkan 진단을 통과했다.
- 2026-12-30 공개 Firelight 샘플에 PXA 노멀을 입힌 벽과 바닥, 화로와 비교 버튼을 추가하고 Unity 샘플 사본을 갱신했다. 격리한 Unity 6000.3.5f2에서 EditMode 152/152, 실제 Play 버튼과 패키지 관리자 Import는 미확인.

## 2026-12-30 (60) — 첫 물건 만들기와 움직이는 배경 점검

- [물건 안내](../../skills/pxa/references/vfx.md)에 기본 스타일로 그리는 펜던트를 넣었다. 스타일이 없으면 선택 가능한 이름을 보여 준다. 소품에 노멀을 요청하면 물건으로 다시 그리는 법을 안내한다.
- 빌드가 쓸 첫 GPU 설정이 실패하면 `doctor`도 실패한다. 작동하는 대체 설정을 찾으면 셸에 맞는 명령을 보여 준다.
- [선반의 높이 입력](../../examples/relief/README.md)과 [사각형 한 개를 분리하는 방법](../../skills/pxa/references/scenes-props.md)을 추가했다. 그림 중심을 맞춘 뒤 안쪽은 그대로인데 테두리만 변하면 경고한다. 안쪽이 16픽셀 미만이거나 빈 프레임이 있으면 제외한다. 의도한 효과는 해당 이동 요소의 `warnEdgeOnly`를 `false`로 둔다.
- 공개본 `93aa02d`를 새로 받아 이번 변경만 적용했다. 기본 펜던트 13/13, 높이를 바꾼 선반과 사각형을 추가한 선반 각각 10/10을 통과했다. Chrome Vulkan에서 공개 장면 7개 모두 경고가 없었다. 항구와 작업장은 각각 180프레임이다. 인물 한 개와 소품 두 개를 포함해 출력 100개와 미리보기 14개가 변경 전과 바이트까지 같았다. 보고서 10개는 시간만 달랐다.
- Windows에서 전체 Node 시험을 한 번 실행했다. 기존 골든을 포함해 228/228 통과, 건너뜀 0건이다. `check-public` 지적은 0건이다. 다른 운영체제의 셸 안내는 문자열만 검사했다.

## 2026-12-30 (59) — 선택한 장면 층의 노멀 맵과 정지 메뉴 입력

- [D-44](09_RISKS_AND_DECISIONS.md)에 따라 장면 스키마와 캡처·분해·패킹, Unity 가져오기와 시험을 갱신했다. [벽돌과 유리병 예제](../../examples/relief/README.md)는 표면 방향에 따른 밝기를 계산한 그림이다. 장면은 `normal`에 출력 ID 배열을 쓰고, 물건(`object`)은 기존 `true`를 쓴다. 소품(`prop`)은 지원하지 않는다. 원작 0.4.0과 고정 엔진 0.3.0+pxa.9는 변경하지 않았다.
- Playground에서 일시정지와 재개 프레임의 점프·공격·대시·구르기 입력을 비운다. `tools/unity-sample.mjs`로 기존 공개 프로젝트의 임시 사본에서 컨트롤러 한 파일만 갱신했다. 990개 대조 차이 0건, 샘플 시험 5/5.
- Node 시험은 장면·물건·스키마 31/31, 빌드와 골든 11/11, 효과·증분 빌드·저장소 24/24, Chrome Vulkan 장면 5/5 통과. `backdrop`·`barrel`·`mage`의 기본 파일 14개가 일치했고 보고서 3개는 소요 시간만 달랐다. 선반은 두 층·한 층·해제 각각 10/10, 재합성 차이 0%, 색과 비교 그림 일치.
- Unity 6000.3.5f2의 장면 가져오기 격리 시험 3/3에서 최초 연결, 다시 가져오기, 해제와 fileID 보존을 확인했다. 공개 샘플에서 직접 메뉴를 조작하는 시험은 남았다.
- 다음에는 선택 효과 `matter04`의 소멸 구간에 남는 점을 다시 본다. 이번에는 끝부분에만 보여 효과를 바꾸지 않았다.

## 2026-12-29 (58) — 구름 위의 항구 배경과 효과 합성

- 0.4.0 브랜치를 병합하고 부두 깃발에 구름이 비치던 투명 픽셀 27개를 메웠다. 정지 배경을 빼고 여덟 겹의 배경과 PXA 효과 다섯 종을 6초 동안 합성했다.
- [합성 스크립트와 실행 방법](../../examples/showcase/scene/README.md)을 추가했다. 예제 복사본에서 아홉 시트가 모두 13/13을 통과했고, 첫 장과 6초 시점의 픽셀이 같다. GIF는 960×540, 30ms 간격 200장이다.

## 2026-12-29 (57) — 구름 위의 항구 전신 자세 재제작

- 첫 판을 참조해 14장을 생성했다. 수리공 68장과 딱정벌레 27장을 전신 자세에서 변환하고 조종사는 두 번째 판을 유지했다.
- 두 번째 판의 30ms 시간표와 타격 시점에 PXA 효과 시트를 합성했다. 공개 검사의 기본 크기 제한은 `skills/pxa/showcase.gif` 한 파일만 8MiB로 조정했다.

## 2026-12-29 (56) — 구름 위의 항구 동작과 딱정벌레 개선

- [예제](../../examples/showcase/README.md)의 딱정벌레를 부위별로 다시 그려 39장으로 늘렸다. 수리공은 공격 연결과 회피를 포함해 78장, 조종사는 이륙과 착지를 포함해 29장이다.
- 이미지 추가 생성 없이 첫 화면 GIF와 모음 그림을 교체했다. GIF는 960×540, 30ms 간격 160장이다. 배경과 이펙트의 PXA 전환은 이번 작업에서 제외했다.

## 2026-12-29 (55) — 원작 0.4.0 합치기

- `skills/pixelcore/`를 0.4.0(`d136d71`) 원본과 똑같이 맞췄다. 패치한 0.3.0 엔진 146개 파일은 `skills/pxa/engine-0.3/`에 그대로 보존했다. 고정 버전과 해시(`0.3.0+pxa.9`)가 같아 기존 작업 공간은 바뀌지 않는다.
- 선택 기능으로 0.4.0의 물질 계산을 쓰는 불과 연기 시트(`matter04`)를 추가했다. 점이 흩어져 보이는 편이라 다듬을 예정이다.
- 확인: CPU 테스트 218개, GPU 장면 검사 5개 통과. 대표 에셋 6종의 출력 19개가 작업 전후로 같다.
- 0.4.0 엔진으로 PXA의 레이어 분리 장면을 만드는 일은 보류했다. 레이어 번호와 마스크 기능(P18·P19)을 새 렌더러에 맞춰 다시 만들어야 한다.

**다음:** 첫 화면 대표 장면의 배경과 이펙트를 우리 도구로 만든 것으로 바꾼다.

## 2026-12-29 (54) — 구름 위의 항구

- 첫 화면을 수리공의 렌치 3연타 GIF와 동작·아이템 모음으로 교체하고 기존 두 예시는 모델 설명과 함께 아래로 옮겼다.
- 생성 이미지 5장으로 만든 [예제](../../examples/showcase/README.md)를 새 폴더에서 빌드했다. 수리공·조종사·딱정벌레·아이템 모두 게이트 13/13을 통과했다.

## 2026-12-29 (53) — 저작권자 표기 확정, 원작 0.4.0 가져오기 계획

- 새 코드의 저작권자는 `jungang11`로 확정했다(D-08). 라이선스 파일 4개의 빈칸을 채우고 `NOTICE.md`의 "수정 없음" 표기를 실제 상태(엔진 파일 6개와 README 수정)로 바로잡았다. 원작 MIT 고지는 그대로다.
- 원작 0.4.0(`d136d71`, 2026-12-27)을 가상 병합으로 확인했다. 우리가 고친 파일 7개 중 5개가 충돌하고 `anim/body.js`는 원작에서 삭제됐다. 우리가 추가한 파일과 겹치는 경로는 없다. 라이선스는 같은 MIT다.
- 저장소 첫 화면을 `.github/README.md`(한국어판 `README.ko.md`)로 만들었다. GitHub가 최상위 README보다 먼저 보여 주므로 원작 README를 더 고치지 않아도 된다.
- 가져오는 방식은 D-40이다. 아직 병합하지 않았다. 0.4.0을 실행해 본 결과도 아직 없다.

**다음:** 별도 브랜치에서 (1) 패치된 0.3.0 엔진을 PXA 전용 폴더로 옮기고 기존 결과가 바이트 단위로 같은지 확인 (2) `skills/pixelcore/`를 0.4.0 원본으로 맞춤 (3) 날씨·연기·물 효과와 `preview.mjs`를 PXA에 연결 (4) 검사를 통과하면 합치고 푸시.

## 2026-12-29 (52) — 행별 요청문과 생성 시트 검사

- `guide`는 기본으로 걷기 4장과 도구 4장을 그린다. 인물과 도구 옵션을 넣으면 각 행의 자세와 손을 설명하는 영문 요청문이 완성된다. 로컬 모델에서 사용한 두 시드와 한국어 목록식 요청의 비교는 [ComfyUI 안내](../../skills/pxa/references/generators/comfyui.md)에 기록했다.
- `extras comfy --tries 3`은 서버와 밑그림을 재사용한다. 칸별 인물 수·노란 막대색·줄지은 글자 후보를 검사한다. 밑그림을 지정한 trace도 새 에셋을 쓰기 전에 같은 검사를 한다.
- 다섯 인물 모두 시드 21 첫 장에서 자동 검사와 빌드 게이트 13개를 통과했다. 도구를 세워 폭이 줄어도 면적·색이 유지되면 누락으로 경고하지 않는다. 도구 끝 모양과 손잡이의 일관성은 직접 확인한다. 발과 하체가 다르게 움직일 때는 이동량과 함께 자세 변화 후보임을 알린다.

## 2026-12-29 (51) — 실제 자세 시트의 테두리와 도구, 생성기 안내

- 새 시트는 가장자리 색이 배경과 인접한 안쪽 색의 혼합으로 설명되는 경우에만 보정한다. 보정 후보·처리 수·애매한 수를 출력한다. 높은 채도의 증폭을 줄이고 12색을 넘는 경사를 나눈다. 기존 설정은 새 선택지를 명시하지 않으면 이전 처리를 따른다.
- 밑그림의 코를 없애고 목을 줄였다. 노란 막대와 두 손을 크게 그렸다. 머리 크기와 체형(`--body stout`)을 독립적으로 고른다. 도구가 사라진 후보는 같은 클립의 최대 폭과 대표 색을 기준으로 알린다. 세 시트의 도구 동작 중 검토할 아홉 장이 표시됐다. 세워 든 도구도 경고가 날 수 있다.
- [영어 시작 안내](../../skills/pxa/README.md)와 [한국어 시작 안내](../../skills/pxa/README.ko.md), [도구별 문서](../../skills/pxa/references/generators/README.md)를 추가했다. 최상위 README 링크는 UPSTREAM의 별도 패치 P24로 분리한다.
- ComfyUI 주소 연결과 로컬 설치 실행을 추가했다. 가짜 서버로 업로드, 자세 참조, 결과 저장, 메모리 부족과 종료 처리를 확인했다. 모델은 내려받지 않는다. 실제 생성기 측정은 기존 작업 절차에 해당한다. Unity 편집기는 실행하지 않았다.

## 2026-12-29 (50) — 한 쪽 인물 제작, 시트 시작과 밑그림

- [인물 안내](../../skills/pxa/SKILL.md)에 그림을 준비할 수 있을 때와 없을 때의 시작 명령을 모았다. D-36에 따라 직접 그리거나 이번 작업용으로 생성한 자세 그림만 받는다. 글자 프레임은 human32·human48을 복제한다.
- `guide`는 세 시점, 세 머리 크기와 일곱 동작의 중립 자세를 PNG·요청문·칸 정보로 만든다. `trace --sheet`는 시점별 클립과 글자 프레임을 만들고 밑그림이 있으면 같은 칸 순서를 쓴다. 겹친 도구와 발은 원본 확인이 필요하다.
- 새 설정만 마스크·알파·경계 채움, 사물 모드와 색 보존을 사용한다. 재추출 전 수동 변경과 색 교체를 확인한다. build는 1배와 4배 견본을 남긴다. show와 when 오타, draw의 좌표와 외딴 픽셀 정리, look의 출력 경로와 품질 조언을 정리했다.
- [선택 설치](../../skills/pxa/references/extras.md)는 사용자 전용 폴더에 한정한다. 기본 설치는 Node만 사용한다. 임시 CPU 설치 한 번으로 단순 그라데이션을 비교한 결과 기본 분리의 전경 IoU는 1, matte는 약 0.9996이었다. 시험용 환경은 제거했다.
- Node 일반 검사 199건, GPU 검사 5건, 밑그림 추가 검사 3건 통과. 골든 값과 기존 예제 입력은 수정하지 않았다. Unity는 실행하지 않았다.

## 2026-12-29 (49) — 재질 경계와 눈 크기 검사, 시점별 자세 변환

- `pixelArt`에서 갈색과 진홍 경사를 분리했다. 외곽은 안쪽 재질과 명도를 참고한다. 눈 주위 피부를 복원한 뒤 시점에 따라 한 눈 또는 두 눈을 찍고 뒷모습은 생략한다. 고정 팔레트의 머리색 범위, 주근깨와 기존 접지 보존을 선택할 수 있다. 구르는 시트는 `turnHair`에 머리색을 주면 네 방향으로 눈을 찾는다. 기본 변환과 법선 계산은 유지했다.
- [검사 규격](../../skills/pxa/references/spec.md#스프라이트-검사)에 갈색 외곽의 진홍 침범(S10), 눈 주위 먹색 크기(S11)를 추가했다. 회전 자세에서 손가락을 눈으로 오인한 사례로 하단 탐색을 추가했다. 다시 시험한 직립 보행에서 팔이 얼굴로 잡혀 대기·걷기·달리기는 이미 찾은 상단 후보를 유지했다. 가려진 얼굴과 작은 붉은 장식은 직접 본다.
- [시트 한 장으로 시작하는 순서](../../skills/pxa/references/drawing.md#시트-한-장으로-시작하는-순서)에 준비·변환·검사·확대·출력 명령을 적고 임시 폴더에서 실행했다. 좌우를 섞은 비교와 진단 결과를 대조했다. 재조립한 입력, 색상·법선 PNG, 재생 길이와 접지 위치를 확인했다.
- 합성 테스트 6건을 더해 총 9건이 됐다. 렌더 코드 변경 중 증분 검사에 실패한 뒤 코드를 고정하고 전체를 다시 돌렸다. 마지막 보행 검사 수정 후에도 Node 일반 186/186, 헤드리스 Chrome Vulkan 5/5 통과, 생략 0건을 확인했다. 골든 세 종류의 파일과 값은 그대로다. Unity 실기 검증은 하지 않았다.

## 2026-12-29 (48) — 자세 시트의 눈·명암 보존과 문제 위치 검사

- [공개 화면 6종과 검토 기준](20_SPRITE_REVIEW.md)을 정리했다. 압축 화면의 명도 관찰과 제작 목표를 구분했다. [그림에서 시작하기](../../skills/pxa/references/drawing.md#from-a-picture)와 [스프라이트 규격](../../skills/pxa/references/spec.md#sprite)을 추가했다.
- `trace.json`의 `pixelArt: true`에서만 약한 녹색을 유지하고 가까운 색을 묶는다. 윗면과 왼쪽에 빛을 남기고 고립점과 한 칸 돌기를 정리한 다음 원화에서 찾은 눈을 복원한다. `poses[].steadyHead`는 눈을 기준으로 반복 동작의 대표 머리를 고른다. 몸 전체를 높이에 따라 일괄 감광하는 실험은 옷과 팔다리 경계가 흐려져 제외했다.
- `check`와 `build`의 sprite 진단 S1~S9가 외곽·명도·면적·상단 변화의 최악 프레임과 셀 좌표를 알려 준다. 게이트와 출력 규격, 법선 계산은 유지했다. 두 비공개 시험 대상에서 동일한 옆모습 클립으로 비교하고 좌우를 섞은 대표 12쌍을 판정했다. 작업자 본인의 비교이며 독립 평가가 아니다.
- 합성 시트와 위치 진단 테스트 3건을 추가했다. Node 일반 180/180, 헤드리스 Chrome Vulkan 5/5 통과. 기본·초기 HD·이펙트 골든은 갱신하지 않았다. 임시 빌드의 시트·법선·manifest와 실제 입력의 메모리 렌더 결과를 대조했다. Unity 실기 검증은 하지 않았다.
- 다음 검토에서는 전용 시점 원화, 손과 도구가 겹치는 부분, 실제 조명에서의 외곽을 우선한다.

## 2026-12-29 (47) — 법선 맵 출력 보호와 trace 공유 스타일 보호

- 법선 맵을 세 번째 출력과 증분 기록에 포함했다. 법선이 빠진 옛 기록은 다시 검사하고, 없어진 파일은 복원한다. 직접 수정한 법선은 `--force`, 소유 기록이 없는 파일은 `--adopt` 또는 `--force`로만 덮어쓴다. 법선 출력을 끄면 이전 파일을 남기고 경고한다.
- `trace`는 기존 스타일을 보존할 수 없으면 쓰기 전에 충돌로 중단한다. 도움말에 `--palette`를 추가했고, 명시적으로 팔레트를 재산출하면 공유 에셋과 스타일 확인에 실패한 에셋을 경고한다.
- `sprite.test.mjs` 신규 10건은 수정 전 임시 사본에서 2건 통과·8건 실패, 수정 후 10건 통과. Node 전체 25개 파일을 나눠 실행해 일반 177/177, 헤드리스 Chrome Vulkan GPU 5/5 통과(생략 0). 기본·초기 HD·이펙트 골든 3종은 갱신 없이 통과하고 파일 해시도 유지됐다. 공유 스타일 확인 오류 처리와 충돌 보고서 보존 범위를 보완한 뒤 신규 10건을 다시 확인했다. Unity는 실행하지 않았다.

## 2026-12-24 (46) — 그림에서 도트로: `pxa trace`, 자산 종류 `sprite`, 법선 맵
- `pxa trace <id>`: 단색 배경의 자세 시트를 잘라 팔레트와 실제 픽셀 격자에 맞춘 글자 프레임으로 옮긴다. 높이 기준 `floor`(row, own, 숫자), 여러 동작이 나눠 쓰는 `pool`.
- 자산 종류 `sprite`(`sprite.schema.json`): 글자 프레임이 원본. `view`(side, front, back), 한 장으로 숨 쉬는 `breathe`.
- 빌드가 `__normal.png`를 함께 내고 Unity 임포터가 `_NormalMap`으로 잇는다. 조명은 `PxaForm.Use`.
- 확인: 82프레임 인물 하나를 조립해 게이트 13/13, Unity 컴파일 오류 없음.
- EditMode 전체 159/159 통과 (2026-12-29).
- 남음: 참고 문서 갱신(`drawing.md`의 "From a picture" 포함). 테스트와 증분 빌드 출력 목록은 (47)에서 처리.
- 공개 범위 결정: D-43.

## 2026-12-24 (45) — 플레이 테스트 버그: 공중 베기 연타로 내려오지 않음

- 신고 (플레이 테스터): 점프한 채 공격을 계속 누르면 떠 있는다. 원인: 공중 베기마다 몸을 띄우는 속도(2.2)가 다시 들어감
- 수정: `PxaActionRules.AirLift`(띄우기는 한 번 뛸 때 첫 베기만), `AirBlows` = 2(한 번 뛰는 동안 두 번), 베기 하나가 끝나야 다음 베기. 테스트 `AirSlash_KeptGoing_DoesNotHoldTheHeroUp`. 실측: 연타해도 0.68초에 착지 (보통 점프 약 0.64초)
- `PxaFollowCamera.shakeScale`: 화면 흔들림을 끌 수 있음

## 2026-12-24 (44) — 등장인물 다시 그리기, 이펙트, PXA Studio, 게임 한 편으로 검증

- 요청 (사용자): 샘플 인물을 주인공 수준으로, 이펙트 구상 · 설계 · 적용, 저장소 정리 커밋, pixelcore ↔ Unity 흐름을 쓰기 쉽게 (AI 사용 전제), 그다음 던전을 탐험하는 정통 판타지 왕도물로 이야기 · 시나리오 · 레벨까지 실제 게임처럼. 대사 UI는 uGUI, 담백하게. 필요하면 상위 모델 사용 가능
- **인물:** 마을 사람 8명을 글자 도트로 다시 그리고, 게임용 적 3종과 우두머리 2명, 주인공을 그린 뒤 별도 검수의 지적으로 한 번씩 더 고침. 저렴한 모델 분담 실측은 D-38
- **이펙트:** 새 종류 `vfx` · `object` (`19_VFX.md`). 9묶음, 색의 뜻 통일, 칼 궤적은 몸 시트에서 분리 (셀 148×124 → 108×100)
- **흐름:** `status` · `examples` · `new --from` · `watch` · `look` · `rig` · `agents`, Unity 창 **PXA > Studio** (저장하면 빌드. 실측: 저장 뒤 약 4초에 Unity 반영), 배포용 묶음 `tools/pack-upm.mjs`
- **게임으로 검증:** 테스트 프로젝트에서 시작부터 결말까지 있는 짧은 게임을 만들었다 (맵 9장, 장면 82개, 새 그림 53종). 플레이 테스트 반응을 보고 공개 여부를 정하므로 이 저장소에는 넣지 않는다 (D-42)
- 게임 코드는 상위 모델의 독립 리뷰(22건)를 반영했고, 새 게임부터 결말까지 혼자 해 보는 자동 플레이로 확인했다. 진행이 막히는 버그 2건을 이 두 방법으로 찾음
- 저장소: `Docs/Project/README.md`의 지난 상태 기록을 `HISTORY.md`로 옮김. 첫 hd 인물 8명은 테스트 자료로 보존
- 검증: Unity EditMode 158/158, Node 테스트 24개 파일 통과 (배경 GPU 테스트 포함), `check-public` PASS, 배경 · 소품 11개를 다시 빌드해 그림이 그대로인 것 확인. 게임은 자동 플레이로 확인했고 사람이 해 본 확인은 아직 없음
- gap: 게임패드 실기, macOS, 주인공 정면 · 후면 공격 그림, 공격 순간의 얼굴 앞 칼날
- 다음: 플레이 테스트 반응을 보고 난이도 · 속도 · 대사 조정, 게임 공개 여부 결정. 이어서 배포 준비 (`18_DISTRIBUTION.md`)

## 2026-12-23 (43) — 액션: 점프 · 공중제비 · 대시 · 구르기 · 3연속 베기 · 공중 베기 · 멈춤 · 방향 전환 (주인공 `adventurer` 정식 등록)

- 요청 (사용자): "구르기 점프 등 여러 조작 다 넣으면서 애니메이션/이미지도 다", 산나비 · Katana ZERO · Dead Cells 느낌, 다 끝나면 push
- 그림: 동작 16종 347프레임 (뷰 합계). 새 도트: 웅크린 몸, 떨어질 때 솟는 망토, 대시 망토, 찌르기 섬광. 새 스펙: `spin` (Scale2x 확대 뒤 회전 → 새 색 없음, 땅에 다시 앉힘), `show` + 조각 `when` / `unless`, `sweep`, `feetUp`, run `bow`, 망토 `root` · `wave`. 땅 아래로 천이 내려가지 않음. 게이트 13/13, Q1–Q13 통과
- 예제로 등록: `examples/sd-hero/assets/adventurer`, `styles/adventure_hd`. 기존 14개 골든 변화 0줄
- Unity 샘플: `PxaActionController` (입력 예약 0.16초, 타격 뒤 다음 동작으로 취소, 타격 멈춤, 화면 흔들림, 잔상, 불꽃, 짧게 누르면 낮은 점프, 높이 뜨면 장애물 통과), `PxaHitTarget`, `PxaActionSetup`, `PxaFootDust.Puff`, `PxaFollowCamera.Shake`, 규칙은 패키지 `PxaActionRules` + EditMode 테스트 5개. 마을 빌더 기본 주인공 = `adventurer` (없으면 hero64), 시작점 옆 나무통 2개
- 조작: Space · J/왼쪽 클릭 · K/오른쪽 클릭 · L/Ctrl. 게임패드 배치 있음 (실기 미확인)
- 실측: Play에서 모든 동작을 순서대로 실행 (테스트 프로젝트 `ActionCheck`), 12가지 동작 모두 나옴, 타격 4, Console 에러 0, 끝난 뒤 조작 복귀
- `unity-sample/` 갱신 (805파일, 8.0 MiB), 문서 `spec.md` · `unity.md`
- gap: 키보드 · 게임패드로 사람이 직접 조작한 확인은 아직. 정면 · 후면은 점프 · 대시 · 구르기를 옆모습으로 재생. 정면 베기는 옆보다 단순함. 적 · 체력 · 효과음 없음. 시트 2385×3751 (대부분 여백, Sprite Atlas 미적용). 나무통은 항구 빛으로 구워 아침 마을에서 조금 붉음
- 다음: 기사 · 마법사 · NPC를 같은 방식으로 (저렴한 모델 분담 시험)

## 2026-12-23 (42) — 부드러움: 자동 중간 프레임, 늦게 따라오는 망토, 프레임 비용 실측 (브랜치 `pilot/pixel-patches`)

- 사용자: 시범 2 좋음, 성인 비율 확정 ("지금 비율은 좋아. 유명게임느낌"), 목표 느낌은 산나비 · Katana ZERO, 프레임을 늘리든 트릭을 쓰든 더 부드럽게, AI 토큰은 효율적으로
- 레퍼런스 실측: CC0 (LuizMelo 10종) 달리기는 모두 8프레임, 공격 4–9, 대기 4–10 → **부드러움은 장수보다 가감속 · 잔상 · 2차 움직임**. 산나비 · Katana ZERO의 프레임 수는 공개 자료에서 찾지 못함
- 구현 (모두 opt-in, 기존 골든 그대로): 키 `tween` · `ease` (`tween.mjs`, 뼈대가 중간 프레임을 그림), 망토 `stream`이 목의 지난 궤적을 0.24초까지 늦게 따라가고 숙이면 등에 얹힘, `hides` (망토 뒤로 팔꿈치가 나오지 않음), 조각과 닿은 외톨이 픽셀 정리
- `adventurer`: 대기 6 → 12, 걷기 12 → 16, 달리기 8 → 12, 공격 8 → 16, 피격 4 → 9 프레임, 합계 111 → 192. 게이트 13/13, Q1–Q13 모두 통과 (Q5 · Q7 해결)
- 비용: 192프레임 빌드 3.3초. 시트 RGBA 17.1 MB, 투명 여백을 뺀 실제 그림 2.3 MB → 메모리는 여백이 대부분 (Sprite Atlas 촘촘한 묶기로 줄일 수 있음, 아직 안 함). AI가 쓴 도트 약 6천 글자 대 192프레임을 직접 찍을 때 약 67만 글자 (45 × 78 기준, 약 100배)
- Unity: `VillageNewHero.unity`에 J / 마우스 왼쪽 공격 (테스트 프로젝트 전용), Play에서 공격 · 달리기 촬영, Console 에러 0 (`previews/adventurer_unity_*.png`), 전후 비교 `previews/adventurer_before_after.gif`
- 검증: CPU 테스트 153/153
- gap: 동작 사이 전환 (멈춤 미끄러짐, 방향 전환), 점프 · 구르기 · 연속 공격 없음. 정면 · 후면 공격은 눈으로 자세히 보지 않음. Sprite Atlas 미적용

## 2026-12-23 (41) — C 캐릭터 품질 시범 1 · 2 (브랜치 `pilot/pixel-patches`, 사용자 판정 대기)

- 시범 1 (`hero_drawn`): 글자 격자 도트 조각 `body.patches` (머리, 스카프)를 hd 뼈대에 얹음. 사용자: "아래쪽이 나은데 퀄리티가 더 많이 올라와야"
- 레퍼런스: 공식 상점 스크린샷 (데이브, Katana ZERO, Blasphemous, Eastward, Owlboy, Dead Cells)은 보기만 함. CC0 캐릭터 팩 (LuizMelo 10종 등)은 저장소 밖 테스트 프로젝트 `ArtSource/references/`. 복사한 픽셀 없음
- 같은 도트 배율로 놓고 잰 차이: 폭/키 레퍼런스 0.6–1.1 (사람형 대기) 대 우리 0.36, 가장자리/안쪽 밝기 0.85–1.5 대 0.55, 머리 비율 1/5–1/7 대 1/3, 겹친 옷 · 비대칭 자세 없음. 색 수와 음영 단계는 이미 비슷함 → **음영이 아니라 디자인 · 자세 · 외곽선이 원인**
- 시범 2 (`adventurer`): 비율 `normal`, 외곽선 `material`, 장갑 · 부츠 (`hands`, `greaves`), 새 머리, 망토 (`stream`: 달리면 뒤로 날림), 어깨 덮개, 찬 칼 (`when: "sheathed"`), 넓은 검날과 가드 (`weapon.width`), 서 있는 자세 (`motion.pose`: 손 · 발 위치). 폭/키 0.53, 가장자리 0.87. 게이트 13/13, 빌드 1.6초
- 새 필드는 모두 opt-in: CPU 테스트 151/151, 기존 골든 그대로
- Unity: 테스트 프로젝트에 별도 씬 `VillageNewHero.unity` (기존 Village는 그대로), 화면 `spikes/s5/previews/adventurer_unity.png`
- gap: Q5 외톨이 픽셀 1.2 % (기준 1 %), Q7 색 33 (기준 32), 앞으로 숙이는 공격에서 옷이 망토 뒤로 몇 px 보임, 정면은 아직 옆모습보다 단순함, 달리기 · 공격은 시트로만 확인 (Unity에서 움직임은 사람이 확인). 새 필드 전용 테스트는 채택 뒤 추가

## 2026-12-23 (40) — 원본 pixelcore 0.3.0 병합, `unity-sample/`, 배포 방향 (D-33–D-35)

- 요청 (사용자): 원본 업데이트를 우리 작업을 잃지 않고 가져오기, 방향 점검, B → 환경 정리 → C → A 순서로 진행 (승인), 나중에 다른 사람이 설치해 어떤 AI로든 도트 게임을 만들게
- **병합 (f244f0c)**: 원본 3커밋 (`8c77ab4`). 두 파일 (`body.js`, `renderer.js`)에서 같은 자리에 양쪽이 추가해 충돌 → 손으로 풀면 `check-public`이 거부하므로, 우리 블록 두 개를 먼저 옮기는 `upstream-patch:` 커밋 (2ee8caf, bdbbe8d, 이동만) 뒤 자동 병합. 절차는 `UPSTREAM.md` "Sync procedure"에 추가
- 그림 변화 없음: `pxa engine update` 비교 25/25 같은 픽셀 (Vulkan), 골든은 엔진 버전 · integrity만 바뀜, 기본 옵션 렌더 74세트도 0.3.0 원본과 같음. 작업용 프로젝트 재빌드: PNG 103개 바이트 동일, GUID 전부 유지
- D3D11 (Windows 기본): 0.2.0은 셰이더 링크 실패, 0.3.0은 성공하지만 backdrop 하나에 약 2분 (Vulkan 약 6초), 텍스처 6장 중 1장이 Vulkan 결과와 다름 → `PX_GPU=vulkan` 유지
- 수정 (a951f9d): 엔진 폴더 교체가 `EPERM`으로 실패하던 것 (하루 두 번 재현, 막 복사한 파일을 Windows가 잡고 있음) → `renameRetry`로 약 5초 재시도 + 테스트
- **`unity-sample/` (eacfc04)**: 깨끗한 Unity 프로젝트 (732파일, 7.2 MiB). `tools/unity-sample.mjs`가 허용 목록만 복사 → Library · 유료 에셋 · MCP는 들어올 수 없음. 스펙 = examples, 샘플 코드 = `Samples~`임을 테스트가 지킴. 임시 사본을 batchmode로 열어 Village · Playground 누락 스크립트 · 참조 0, 컴파일 에러 0
- 작업용 프로젝트 Village.unity에서 검증용 `VillageTour` 제거 (사용자 승인): Play하면 바로 조작
- 검증: Node 전체 (CPU 146 + GPU 5 + 샘플 3), EditMode 137/137, check-public PASS
- gap: 샘플을 짧은 경로의 새 clone에서 사람이 열어 Play하지는 않음 (긴 임시 경로에서는 Unity 2D Tooling 패키지 파일이 260자 한도로 임포트 실패, 우리 파일은 정상). 원본 0.3.0의 새 기능 (조명 전환, 여러 층 그림자, 빛줄기)은 아직 쓰지 않음
- 다음: C 시범 (브랜치 `pilot/pixel-patches`, 사용자 판정 대기)

## 2026-12-09 (39) — M6c 다듬기 3차: (38)의 남은 약점 + Unity 늘어진 빛

- 사용자 "다 끝나면 push까지 해줘" (이 라운드 끝 push 승인). 지난 에이전트 3개는 worktree를 지워 재개 불가 → 새 에이전트 3개 (워크트리가 7364345에서 시작하는 문제: 셋 다 작업 전 main으로 fast-forward 확인)
- 맵 1 (c81a8a4): 교회 오른쪽 언덕에 안개 덩어리 두 겹 (`mistLobes` 범위 · 밀도 · 크기 · 그늘 옵션, 기존 깊이별 색 그대로, 해 반대 옆면 라벤더 띠), 굴뚝 연기를 `smokeWisp` (겹치는 2 px+ 원, 해 반대쪽으로 휨, 외톨이 픽셀 제거), 본당 지붕 슬레이트 얼룩 줄이고 용마루 · 밝은 띠 두 줄
- 맵 3 (62e08b6): 고사목을 아래로 굵어지는 줄기 · 비스듬히 부러진 꼭대기 · 처지는 2 px 가지 · 회갈색 (전에는 하늘과 같은 명도라 은색 막대), 중경 고사목도 초록 아님. 초지 길을 걷는 면 한 층에서 풀에 묻혀 끝나게 (중경 층의 길 삭제 → parallax 이음매 없음), 둔덕 윗줄 디더로 풀 명도 단차 완화. 고사목 전용 새 색은 팔레트 스냅으로 목책 · 집 1.5만 px를 끌어가서 기존 통나무 색 사용
- NPC (d714417): elder 혹을 코트 톤 (밝은 하이라이트 없음), 정면 · 후면에서 상체 전체가 같은 척추 높이를 따라 움직여 두 어깨가 둥글게 같이 올라감, innkeeper `softJaw` (opt-in: 턱 어두운 점 제거), 머그 2 px 고리 손잡이. 다른 12개 에셋 바이트 동일
- Unity (442136c): 씬 빛의 `aspect`(높이/너비)를 import가 무시해 여관 빛이 원판으로 나왔음. URP 점 Light2D는 transform scale을 무시 (`Light2D.GetMatrix`) → PXA가 단 Light2D는 aspect ≠ 1이면 Freeform 캡슐 (긴 축으로 얇은 핵 + falloff = 짧은 반축), 1이면 Point로 되돌림 (같은 컴포넌트). 사용자가 직접 단 Light2D는 타입 유지. 테스트 asmdef에 `Unity.RenderPipelines.Universal.2D.Runtime` 참조 추가 (Light2D 형식). 투어에 지도 2 되돌아온 직후 촬영 (`80_back_*`) → 여관 창 아래 벤치 · 문턱에 낮고 넓은 빛 확인 (`village_market_unity_inn.png`)
- 검증: node 150/150, EditMode 137/137, check-public · unity-meta PASS, Unity 투어 맵 1 → 2 → 3 → 2 Console 0
- 해석: 맵 2 해가 카메라에 따라 골목 안팎으로 움직이는 것은 하늘 층 parallax 0.05의 정상 동작 (먼 해) → 수정 안 함
- gap (작음): elder 정면 둥근 어깨가 숄더 패드처럼 넓어 보일 수 있음, innkeeper 측면 얼굴 좁음 · 정면 각진 인상, 머그 손잡이 1배율에서 작음, 맵 1 오른쪽 끝 안개 몇 개 뾰족 · 연기 아래쪽 수직, 맵 3 고사목이 목책과 같은 갈색 · 가지 리듬 규칙적, 길 끝 풀포기 1배율에서 안 보임

## 2026-12-09 (38) — M6c 다듬기 2차: (37)의 약점 해결

- 사용자 "약점들 다 해결해보자" (+ push · 임시 폴더 정리 승인 → 7364345 push 완료). (37) 에이전트 4개를 다시 써서 각자 2차
- 맵 1 (7a3fa74): 교회 탑을 본당보다 한 단계 어둡게 (하늘 대비), 좁은 종루 · 2단 버트레스 · 띠와 란셋, 가는 원뿔 첨탑 끝 y 93 (카메라 위 경계 90 안), 본당을 바실리카 단면 (측랑 · 클리어스토리), 이웃 처마 4~8 px 낮춤. 발치 안개 → `mistLobes` (폭 · 높이 다른 덩어리, x 밀도 노이즈, 집 몇 채가 처마까지 잠김). 깊이별 안개색: 목표 파스텔에서 `airRamps`로 칠할 색을 역산해 연무를 거쳐도 복숭아 · 라벤더가 남음. 풍차 날개 격자 · 천 · 캡, 먼 집 2 px 창 · 문 · 굴뚝 · 등불 · 연기. 1 px 점이 사라지는 원인은 미확정 (팔레트 스냅 · despeckle 아님, GPU 깊이 노멀 재구성 추정) → 표식을 2 px 이상으로
- 맵 2 (27ca696): 대장간 빛 반경 64 → 36 (원이 작업 공간 안에서 끝남), 문 밖 빛은 `doorSpill` 사다리꼴 (디더, 앞으로 옅어짐) → Unity 캡처에서 벽의 원판 테두리 사라짐 (확인). 여관 위층 얼룩 원인 = 발광 픽셀 GI (`gi.emissiveGain` 1.6, 빛 아님) → 0, 창 빛은 `windowGlow`로 직접. `lights.reach` 80 (inn 빛이 뒷마을 층에 붙지 않게). 재받이 비대칭 + 석탄 양동이 · 부지깽이, 해 금빛 테두리 · 빛 띠
- 맵 3 (8b79d05): 안개 윗선을 큰 파도로 (골짜기에서 차오름) + 떨어진 안개 줄, 초지 끝선 오르내림 · 풀포기 · 낡은 울타리 · 밟힌 길, 아치 밑 반사를 뒤집힌 아치 + 끊긴 물결, 가문비를 그루마다 (어린 나무 · 고목 · 고사목 · 기운 나무), 오두막 용마루 통나무 캡
- NPC (249d38a): 공용 lib opt-in 옵션 `hunch` (등 위쪽 굽힘 · 어깨 올림 · 머리 내림, body 도형 전체를 같은 변형으로; 후면 혹 파트 `hump`), `hemFall` (긴 코트 뒷자락이 아래로), `bun`, `weapon.hold: "mug"`, 지팡이 손을 지팡이 위 고정점으로 (0.51–0.60). elder: 정면 · 측면 · 후면 모두 머리 4 px 이상 내려가고 목이 가려짐, 허리 굽힘 0.4 → 0.12. innkeeper: 번 머리, 앞치마 끈 위 작은 배, 나무 머그 → villager와 실루엣 구분 (`npc_village_innkeeper_vs_villager.png`). 다른 12개 에셋 바이트 동일
- Unity: 재빌드 Console 0, 투어 맵 1 (촌장 앞까지 가서 촬영 단계 추가, 촌장이 굽은 채 지팡이를 짚고 봄) → 2 → 3 → 2 통과. 화면 `village_*_unity_*.png` 갱신
- 검증: node 테스트 149/149, EditMode 136/136, check-public · unity-meta PASS
- gap: 촌장 후면 혹이 밝아 자루처럼 보일 수 있음, 촌장 정면 어깨 윤곽 각짐, 여관 주인 얼굴 턱 그림자, 머그 손잡이 없음, 맵 1 오른쪽 언덕 안개 둑이 적음, 맵 2 여관 빛은 Unity Light2D가 둥글게 (aspect 미지원), 맵 3 고사목이 1배율에서 은색 막대 · 초지 길이 두 층에 걸쳐 parallax 이음매, 해 위치가 하늘 parallax로 골목 안팎으로 움직임

## 2026-12-09 (37) — M6c 다듬기: 맵 3개 · NPC 2명, 뒷배경 전체 폭 (`scroll.layers "full"`)

- 사용자 지시 "다 해줘" + "배경이 잘린 부분도 채워라, 제일 뒷배경은 화면 전체 크기에 맞게": 에이전트 4개 병렬 (맵 1 · 2 · 3, NPC), 통합 · Unity 확인은 직접
- 뒷배경 잘림 원인: 스크롤 장면은 정적 층마다 카메라가 닿는 열만 남겨 (`cropForScroll`) 하늘이 1742 중 692 px. Unity 씬 뷰 · 넓은 화면에서 하늘 · 먼 산이 중간에서 끊김. 페이지는 원래 전체 폭을 칠하고 있었음. 새 옵션 `scroll.layers: "full"` (f69936c): 자르지 않고 모든 층을 bake 폭으로, 새 게이트 `page-cover` (층마다 칠한 열이 양 끝에 닿아야 함; 안쪽 틈은 허용). 기본 `"reach"` = 기존 출력 그대로. 테스트 `pageEnds`, 문서 `scenes-props.md` · `gates.md`. 마을 맵 3개 모두 `"full"` → Unity 씬 뷰에서 하늘 · 먼 층이 맵 전체를 덮음 (확인)
- 맵 1 `village_square` (dd544ab): 교회 탑을 가늘게 · 첨탑 · 시계 · 모서리 소첨탑, 놀이층 꼭대기 y ≥ 98 (480 카메라 위 경계 90 안), 뒷마을 집 모양 · 높이 · 색 섞기 + 풍차 · 건초더미, 안개 5겹 (윗선 굽이침, 복숭아 · 라벤더, 디더 가장자리), 호수처럼 보이던 언덕 띠 제거. 게이트 12/12, 팔레트 187/256
- 맵 2 `village_market` (daa753b): 화덕 불꽃 주황 · 노랑 (가장 밝은 #ffcc78 2 px), 숯 4단. 동심원 띠 원인 = 이 에셋이 엔진 빛 `dither 0` · `wobble 0`으로 꺼서 매끄러운 감쇠가 팔레트에 6~8 고리로 구워짐 (Unity 아님) → `lights.levels 4` · `wobble 0.5` · `dither 0.02`, 반경 forge 80→64 · inn 70→56 · innwin 60→50. 골목 900–1054로 넓혀 먼 마을 · 첨탑 · 해가 보임, 집 앞면 7가지 문법 (붙은 두 집이 같은 문법 없음), 간판 5개, 늦은 오후 구름 3층 · 해. 게이트 12/12, 팔레트 179/256
- 맵 3 `village_gate` (8512c61, 3478fc1): 안개를 언덕보다 몇 단계만 밝게 · 윗선 출렁 · 끝이 안개 위로, 돌다리 아치 안 천장 돌 · 먼 출구 · 물 반사 · 쐐기돌 · 개울이 아치에서 배수구로, 망루 지붕 y 80→98 (성문 116), 가문비 단 폭 · 처짐 · 부러진 가지, 박공 이음선 → hip 지붕 · 용마루, 횃불 빛도 맵 2와 같은 4단 (고리 없음). 게이트 12/12, 팔레트 187/256
- NPC (0346094): 공용 lib에 켜는 에셋만 쓰는 옵션 3개 — `body.options.stoop` (엉덩이 기준 상체 굽힘), `skirtSwing` (옆모습 치마 밑단이 다리를 따라), `body.weapon.hold: "staff"` (앞손 지팡이, 걸음에 맞춰 짚음). elder stoop 0.4 · 보폭 0.13 · 지팡이 어깨 높이. innkeeper 치마가 허리 앞치마 끈에서 시작 · 무릎 아래 · 걸음에 따라 열림 (`belly` 제거). 다른 12개 에셋 출력 바이트 동일 (golden에서 두 항목만 바뀜). 게이트 13/13
- Unity: Village 빌더 맵 3 `glowIntensity` 1.6 (횃불이 하얗게 날아가지 않게, 맵 2와 같음). 재빌드 Console 0, 투어 맵 1 → 2 → 3 (되튕김 없음, 기사가 봄) → 2 (대장장이가 봄) 통과. 화면 `spikes/m6/previews/village_*_unity_*.png` 갱신
- 검증: node 테스트 148/148, EditMode 136/136, check-public · unity-meta PASS
- gap: 대장간 빛 웅덩이 바깥 단계가 벽에 원판 가장자리로 보임 (고리 6~8 → 1), 엘더 굽힘은 옆모습에서만 보임 (정면 · 뒤는 머리 1 px), 여관 주인 정면 실루엣이 villager와 비슷해짐, 맵 1 교회가 시안보다 낮음, 맵 3 안개 윗선이 1배율에서 조금 수평, Game 뷰 Gizmos가 켜져 있으면 Light2D 아이콘 (횃불 · 화덕 가운데 흰 전구, 맵 원점의 Global Light 지구본)이 투어 캡처에 찍힘 (불꽃 그림은 주황 · 노랑, 빌드에는 없음)

## 2026-12-08 (36) — M6c 3부: 맵 3 마을 출구 (흐린 날), 맵 1 ↔ 2 ↔ 3 이동 실측

- 시안: 22:45 이미지 한도 리셋 뒤 `agy`로 두 장 (흐린 날 · 노을). 노을은 맵 2 (뜨거운 오후)와 같은 주황 계열이라 흐린 날을 고름 (사용자 지시 "다 나오면 그대로 바로 진행")
- 맵 3 `examples/scenes/assets/village_gate` (fcb6c86): 같은 틀 (view 640 + `scroll.x` 1000, 걷는 면 1642 px, 층 6개 같은 parallax, 길 y 306–340). 슬레이트 · 회녹색, 따뜻한 색은 횃불뿐. 왼쪽부터 맵 2에서 오는 열린 길 · 오두막 · 돌 · 판자 집 · 장작 창고 · 통나무 목책 (건초 수레 · 창 걸이 · 게시판으로 반복을 끊음) · 망루 650–738 · 성문 826–954 (문짝을 벽 쪽으로 젖혀 둠, 통로로 바깥 풍경) · 기사 자리 1020 · 이끼 낀 아치 돌다리 · 개울 (길 뒤, 길 밑 배수구) 1120–1332 · 마법사 자리 1390 · 가문비 숲 (길이 숲으로 계속). 구름 3단, 성문 바깥 원경을 낮게 비워 안개 낀 언덕이 보이게. `lights` halo runtime: torch_tower · torch_gate_l · torch_gate_r (불꽃 심은 2 px, 가장 밝은 색 #ffcc78 — 맵 2 하얀 불꽃 교훈). 게이트 11/11, recompose 0.000 %, 팔레트 179/256, 장면 테스트 42/42. 미리보기 `spikes/m6/previews/village_gate_*.png`
- Unity: Village 빌더 맵 3 `walkBandPx` (308, 340) (맵 1 · 2와 같은 길). 재빌드 → 맵 3개 · NPC 8명, Console 0
- 실측 (VillageTour, 마지막 맵에서 첫 NPC까지 걸어가 찍는 단계 추가): 맵 1 → 2 → 3 (도착 x −23.36, 1 s 서 있어도 되튕김 없음) → 기사 앞 (기사가 주인공을 봄) → 다리 · 마법사 (마법사가 주인공을 봄, 지나간 기사는 원래 방향으로) → 왼쪽 끝 → 맵 2 오른쪽 spawn (23.37) → 대장장이가 주인공을 봄. 화면 `spikes/m6/previews/village_gate_unity_knight.png` · `village_gate_unity_bridge.png`. EditMode 136/136, unity-meta · check-public PASS
- gap: 언덕 발치 안개 띠가 밝고 평평해 호수처럼 읽힘, 돌다리 아치 안이 평평한 어둠 · 길과 나란해 개울 관계는 연출로만, 측면 시점이라 성문은 길 뒤에 선 문틀 (앞 기둥 없음), 망루 지붕 꼭대기가 480 카메라 위 경계에 걸림 · 오른쪽 큰 가문비가 화면 위로 잘림, 가문비 단 무늬가 조금 규칙적. 맵 3 오른쪽 끝은 출구 없음 (길만 숲으로 이어짐). PlayMode 자동 테스트 없음 (VillageTour는 테스트 프로젝트 검증 훅)

## 2026-12-08 (35) — M6c 2부: 맵 2 시장 (늦은 오후), 맵 1 ↔ 2 이동 실측

- 맵 2 `examples/scenes/assets/village_market` (e762aa3): 맵 1과 같은 틀 (view 640 + `scroll.x` 1000, 걷는 면 1640 px, 층 6개 같은 parallax, 길 y 306–340) · 다른 시간대 (테라코타 · 황토, 낮고 뜨거운 해, 짙은 갈색 그늘). 왼쪽부터 맵 1에서 오는 열린 길 · 집 · 대장간 (열린 화덕 · 모루 · 굴뚝 연기, 대장장이 자리 map x 330) · 줄무늬 차양 상점 4채 (상인 820) · 여관 (불 켜진 문 · 창 · 맥주잔 간판, 여관 주인 1280) · 오른쪽 끝 열린 길 (맵 3으로). `lights` halo runtime: forge · inn · innwin. 게이트 11/11, recompose 0.000 %, 팔레트 163/256. 미리보기 `spikes/m6/previews/village_market_*.png`
- Unity: 패키지 .meta GUID를 결정적 값으로 다시 씀 (`tools/unity-meta.mjs`, 1b72d67; 테스트 프로젝트 샘플 사본도 같게). Village 빌더가 맵을 만들 때 이전 맵을 먼저 끄고, 시작 맵을 켜기 전에 나머지를 끔 (Global Light 2D 두 개 경고, 꺼진 오브젝트 안에서 `Light2D.lightType`을 바꾸면 URP가 NullReferenceException) → 재빌드 Console 0
- 실측 (VillageTour, 막히면 위아래로 비켜 걷게 고침): 맵 1 시작 → 오른쪽 끝 → 맵 2 왼쪽 spawn (x −23.36) → 1 s 서 있어도 되튕김 없음 → 왼쪽 끝 → 맵 1 오른쪽 spawn (23.38). 맵 2 도착 화면 `spikes/m6/previews/village_market_unity_arrive.png` (대장장이, 화덕 빛이 주인공에 닿음, 맵마다 Global Light 색)
- 후속 (493db65): 주인공 Collider에 마찰 0 재질 (`PxaNoFriction`, 재질 없는 Collider에만) — 서 있는 NPC 모서리에 비켜 걷다 붙던 문제. Village 빌더 `MapDef.glowIntensity` (맵별 glow 세기, 시장 1.6). 투어로 주인공이 마을 사람 · 아이를 돌아 촌장 앞까지 감 (촌장이 주인공을 봄)
- gap: 화덕 불꽃이 Bloom으로 하얗게 날아가 띠처럼 보임, 화덕 · 여관 빛 감쇠에 동심원 띠, 가운데 골목 시야가 좁아 먼 층이 거의 가려짐, 집 앞면 패널 문법 반복, 하늘 단조. 맵 3 아직 없음 (맵 2 오른쪽 출구 없음)

## 2026-12-08 (34) — M6c RPG 시작 마을 1부: 시안, 맵 1 (아침 광장), 마을 NPC 4명, Unity 맵 이동 · NPC

- 요청 (사용자, 2026-12-08): 용사의 모험 RPG 초입 마을. 시안 이미지 → 그 시안대로 넓은 도트 배경 약 3맵 + 맵 이동 + 서 있는 NPC, 한 세계로 일관되게
- 시안 도구: Gemini CLI 개인 로그인은 종료됨 ("This client is no longer supported for Gemini Code Assist for individuals", 0.72.1에서 확인) → Antigravity CLI `agy` (구글 로그인, API 키 없음) headless `-p`로 image-generator 사용. 이미지 한도 약 6장 뒤 429 (약 4시간 40분 뒤 풀림). 시안은 테스트 프로젝트 `ArtSource/concepts/village/` (저장소 밖)
- 첫 6장이 서로 비슷함 (사용자 지적: 같은 시간대 · 화풍을 모든 장에 강제했고 첫 장을 참고 이미지로 따라 함) → 맵마다 시간대 · 색 · 분위기를 다르게, 장마다 빈 폴더에서 생성, 테두리 나무 · 울타리 틀 금지. 고른 것: 맵 1 이른 아침 (푸른 안개, 파스텔), 맵 2 늦은 오후 시장 (주황 차양). 맵 3 (출구)은 한도가 풀린 뒤 생성
- 맵 1 `examples/scenes/assets/village_square` (b31daf5): 정적 스크롤 장면, view 640×360 + `scroll.x` 1000 (bake 1742, 걷는 면 1640 px ≈ 480 카메라 3.4화면), 층 sky 0.05 · far 0.25 · hills 0.4375 · village 0.6875 · surface 1 · fore 1.1, `scale.figure` 64. 왼쪽부터 주인공 집 (문 = 시작점, map x 165) · 텃밭 · 고목 · 우물 · 광장 · 이웃집 · 종탑 교회 · 이정표, 오른쪽 끝 길이 열림 (맵 2로). 게이트 11/11, recompose 0.000 %, 팔레트 153/256. plan.json 없음 (배치 편집기 대상 아님, 배치 상수는 main.js). 미리보기 `spikes/m6/previews/village_square_*.png`
- 마을 NPC (0dc741f): elder (58 px, 로브 + 코트 · 흰 수염 · 지팡이 = `weapon` wood), child (47 px), blacksmith (65 px, 가죽 앞치마 · 수염), innkeeper (58 px, 종 모양 드레스 · linen 앞치마 · 모자). hd, 셀 108 · pivot 48,105, idle 4 · walk 12, front/side/back. pxa `detail.mjs`에 `beard` 역할 (`beardLen`)과 `over` 앞판 천 음영, `spec.mjs` 경고 2개. 기존 에셋 출력 바이트 동일 (golden), Q9 실루엣 최대 0.815. 미리보기 `spikes/m6/previews/npc_village_*.png`
- Unity (801318a, f2a61f4): 패키지 `PxaMapRules` (출구 영역 · 무장 규칙 · 걷는 면 폭 · px→world · NPC 알아채기 타원 · 바라보는 방향) + EditMode 7개. 샘플 `PxaMap` (걷는 영역 · 카메라 범위 · spawn · exit), `PxaMapSwitcher` (출구 → 페이드 → 맵 교체 → spawn · 방향 → 카메라 즉시 이동 → 페이드 인, 도착한 맵의 출구는 밖에 한 번 선 뒤 무장), `PxaNpc` (idle, 가까우면 옆으로 돌아봄, 떠나면 1.5 s 뒤 원래 방향), `PxaPlayerController.Face`, 메뉴 PXA > Playground > Create/Rebuild Village Scene (`Assets/__PxaDemo__/Village.unity`, 한 Unity 씬에 맵 전부, 하나만 켬 → Build Settings 변경 없음, 맵마다 Global Light 2D 색, 없는 맵 · 캐릭터는 경고 후 건너뜀)
- 실측: harbour + backdrop 임시 마을 (`Assets/__PxaDemo__/Editor/VillageCheck.cs` · `VillageTour.cs`, 추적 안 함): 오른쪽 끝 → backdrop 왼쪽 spawn (x −13.25 = 걷는 영역 + 40 px), 되돌아가면 harbour 오른쪽 spawn (8.00), 도착 직후 되튕김 없음, villager가 주인공 쪽을 봄. 두 Global Light 동시 켜짐 경고 → 다른 맵을 먼저 끄도록 고침, 이후 Console 0. 실제 맵 1 + NPC 3명 (elder · child · villager): 주인공이 집 문 앞에서 시작, elder가 돌아봄 (`spikes/m6/previews/village_square_unity_npcs.png`)
- 검증: EditMode 136/136, Node 147/147 (NPC 작업 브랜치), 장면 관련 42개 · check-public PASS (맵 1 작업 브랜치)
- gap: 맵 2 · 3 아직 없음 (맵 1 출구 0개). 맵 1: 480 카메라에서 첨탑 끝이 잘림 (시안의 높은 탑을 택함), 중경 집들이 균일, 안개가 시안보다 옅음. elder 굽은 자세 없음, 지팡이는 짧음, innkeeper 치마가 망토처럼도 읽힘. PlayMode 자동 테스트 없음 (검증 메뉴로만)

## 2026-12-08 (33) — F20 장면 배치 편집기 (PXA > Scene Layout Editor), hero64 재빌드 확인

- 먼저 hero64 (`seaside_hd` 입력 변경) 워크스페이스 재빌드: png 바이트 동일, manifest integrity만 갱신. GUID 17 · fileID 111 유지 (잃음 0), Playground.unity GUID 참조 61개 중 없는 것 0, 재임포트 뒤 Console 0
- 무엇 (D-32): 열린 씬의 PXA 장면 prefab 인스턴스에 그 장면 `plan.json` 항목(shape box · outline, `light.lamps[n]`)을 Scene 뷰 핸들과 숫자 칸으로 보여 주고, 옮기고(가운데 사각형) 크기를 바꾸고(오른쪽 아래 점), 장면 px 정수로 스냅, Undo/Redo, `●`/제목 `*` 미저장 표시. Apply = 디스크가 읽을 때와 같은지 확인 → 바뀐 숫자 토큰만 바꿔 쓰기 → 백그라운드 `node pxa.mjs build <id> --json` (워크스페이스에서, Node · pxa.mjs · 환경 변수는 EditorPrefs) → 재임포트. 게이트 실패 · exit 4 · 취소는 창과 Console에 표시, 실패 뒤 "이전 plan.json 복원"
- 파일: 패키지 `Editor/Layout/` `PxaPlanDocument` (토큰 위치를 기억하는 plan 리더 · 최소 변경 writer, `regions` 동기화, baseline 텍스트), `PxaLayoutTarget` (인스턴스 → manifest → 워크스페이스: Unity 프로젝트 아래에서 `unity.assetsRoot` + `outDir`이 manifest 폴더인 `pxa.project.json`; 편집 가능 id 감지; px ↔ world + 밴드 parallax 오프셋), `PxaLayoutWindow` · `PxaLayoutSession` (Undo), `PxaCliRun` (비동기 프로세스, 스트림 EOF까지 대기, 취소 = 프로세스 트리 종료). Node: 스펙 `layout` `{ editable?, groups?, notes? }` (스키마), sourceHash · lightHash에서 제외 (`scene.test.mjs`). harbour `layout.groups` = 가로등 + 등 + 램프 빛, 방앗간 + 지붕
- 편집 가능 감지 (harbour, 스크립트에서 자동): mill, wheel, lamppost, lantern, lighthouse, headland, millroof, light.lamps.0. 읽기 전용: sky, sea, houses, quay, post, beam, crates ("edit via the scene script (AI-assisted)")
- 실측 (harbour, 편집기 API를 부르는 검증 메뉴 `Assets/__PxaDemo__/Editor/LayoutEditorCheck.cs`, 추적 안 함):

| 단계 | 결과 |
|---|---|
| 가로등 묶음 +20 px → Apply | plan.json 3줄만 바뀜 (lamppost x 0.295→0.327, lantern x 0.286→0.317, lamp x 0.301→0.333), `updated`, 바뀐 출력 7개 (prefab, manifest, haze, surface_back, surface_front, wheel, wheel_light), manifest 빛 lamp [193,151]→[213,151] |
| Playground 캡처 | 가로등 · 등 · 후광 · 안개 · 빛이 함께 20 px 오른쪽 (`spikes/m6/previews/layout_editor_lamp_move.png`, 왼쪽 전 / 오른쪽 후) |
| −20 px → Apply | plan.json 원본과 바이트 동일, 출력 26개 sha256 전과 동일, 다음 CLI build `up to date` |
| 같은 +20 두 번 | 출력 해시 같음 (결정적) |
| 디스크에서 바뀐 plan.json | Apply 거부, 파일 그대로 |
| 손 편집 출력 (gull1.png에 바이트 추가) | exit 4, 창에 오류 · hint 표시, 출력 안 씀 → 복원 → "이전 plan.json 복원" → 원본 |
| 빌드 중 취소 | node와 Chrome 트리 종료 (남은 프로세스 0), 출력 그대로, 복원으로 원본 |

- 찾아 고친 것 (실측 중): 되돌리기를 Apply 두 번에 나눠 하면 램프 x가 0.302로 돌아옴 (같은 193 px, 출력 PNG 같음, manifest integrity만 다름) → 창이 첫 Apply 전 텍스트(baseline)를 기억, 그 px로 돌아온 값은 원래 글자 그대로 (도메인 리로드 뒤에도 유지). Mono `WaitForExit`가 비동기 출력 읽기를 기다리지 않아 exit 4 결과 JSON이 비어 있던 것 → 두 스트림 EOF까지 기다림. 빌드가 끝날 때 GUILayout Layout/Repaint 불일치 오류 → 창이 Layout 이벤트마다 보이는 상태를 고정
- 독립 검토 (읽기 전용, high 3 · medium 3 · low 다수) 반영: 빌드 중 도메인 리로드 잠금 · Play 모드 막기 · 세션/루트 직렬화 (미저장 편집이 리로드를 넘김), 끝난 프로세스에 `WaitForExit()` 없음 (자식이 파이프를 쥐면 멈춤), 취소 = `taskkill /T`, 빌드 시작 실패 뒤 plan 다시 읽기, Rebuild가 복원 지점을 덮지 않음, 숫자 칸은 Enter에서 적용 (DelayedIntField), 빌드 중 편집 막기, 제목 `*` 갱신, plan `size`가 장면과 다르면 장면 px 사용, 스크립트 감지에서 주석 제외 · plan에 없는 id 조용히 무시, 쓰기는 임시 파일 + 교체, `scene.mjs` 주석 위치
- 검증: EditMode 129/129 (+ 새 `PxaLayoutTests` 15개: 바이트 동일 · 최소 diff · Apply 두 번 되돌리기 · CRLF · regions · outline 이동/크기 · 점 · px 변환 · 외부 변경 · 감지 · 묶음 · env), Node 전체 292/293 + 단독 재실행 scene-gpu 5/5, scene/schema 13/13, check-public · unity-meta PASS, Console 오류 · 경고 0 (의도한 exit 4 시험 경고 제외)
- gap: Scene 뷰 손 드래그는 사람이 직접 해 보지 않음 (핸들 코드는 API와 같은 Move/Resize를 부름, 스크린샷은 핸들 표시만). 스크롤 장면 (`scroll.x`)은 페이지 폭이 달라 px 변환을 확인하지 않음. `pxa` 명령이 PATH에 있는 경우(cmd.exe 경유)는 실행하지 않음 (pxa.mjs 경로 설정으로만). 빌드 중 Undo는 막지 않음 (끝나면 다시 읽음). Node 전체 스위트(293)는 Unity 빌드와 동시에 돌려 `scene-gpu` 1개 실패 (GPU 경합) → 단독 재실행 5/5 통과

## 2026-12-08 (32) — Unity: hd 로스터 재생성, 참조 안정성 실측, 쇼케이스 다시 만들기

- 대상: knight·mage·villager·merchant (tier hd 전환, 144e35e). Unity 테스트 프로젝트 워크스페이스에 `styles/seaside_hd.json` (`detail`, `armor`, `linen`)·4개 `asset.json`을 저장소 예제와 같게 맞추고 `pxa build` → 4개 `updated`, 게이트 13/13씩. 셀 88×84 → 118×112 (knight), 80×80 → 108×108 (나머지), pivot ×4/3
- 빌드 전 기록 → 재임포트 뒤 비교 (meta·씬·controller 전수 스캔):

| 항목 | 전 | 후 |
|---|---|---|
| 에셋 파일 GUID (png·manifest·clip 15개씩) | 68 | 68 유지, 잃음 0 |
| 스프라이트 fileID (`nameFileIdTable`) | 399 (knight 102, 나머지 99) | 399 유지, 잃음 0, 새 스프라이트 0 |
| spriteID + internalID | 399 | 399 유지 |
| 이 4개를 참조하는 파일 | Showcase.unity (60) + 쇼케이스 controller 60개 | 같은 참조 집합 (쇼케이스 재생성 뒤에도), 풀리지 않는 참조 0 / 519 |
| Showcase.unity 없는 GUID | 0 | 0 |

- 다른 씬(Playground·Harbour·S2 등)은 이 4개를 참조하지 않음. 발 위치: idle·walk·run 프레임의 가장 낮은 불투명 행 − pivot 행 분포가 hero64와 같음 (−1 / 0, 음수는 달리기 공중 프레임)
- 쇼케이스 (PXA > Create Showcase Scene, 저장): 15 시트 127 clip은 회색 + 어두운 블록으로는 1920×1080에 1x가 안 됨 (축소 표시) → `PxaShowcase`: 1x가 안 되면 어두운 대비 블록을 빼고 회색 격자만으로 정수 배율을 찾음 (`Report.DarkOmitted`, 로그에 적음; 축소 로그에 배율 표시). 결과 5 셀/줄 · 3 열 · **1x**, 잘린 것 없음. 미리보기 `spikes/m6/previews/showcase_hd_roster.png` (1920×1080 Game view, Play)
- 검증: EditMode 114/114 (새 `Build_LeavesTheDarkBlockOut_WhenOnlyTheGreyGridFitsAt1x`), 재임포트·쇼케이스 생성·Play Console 오류·경고 0 (EditMode 음성 테스트의 예상 경고만), check-public·unity-meta PASS
- gap: hero64도 `seaside_hd`를 쓰므로 워크스페이스에서 입력이 바뀜 (저장소 골든은 픽셀 같음, integrity만) — Playground를 그대로 두라는 지시로 다시 빌드하지 않음. 쇼케이스 1x는 1920×1080에서 작게 보임 (자세히 보려면 PXA > Showcase Zoom 2x). 어두운 배경 대비 확인은 빠짐 (Game view가 더 크면 돌아옴)

 — 기사 판금 갑옷, 마을 여성 앞치마 (`14` §15.3)

- 검토 (2026-12-08): knight가 4×·부두에서 회색 후드티로 읽힘 → 금속으로 읽히게, villager에 앞치마. main 병합은 조정자가 (이 브랜치에서 커밋만)
- `seaside_hd`에 명시 4키 `armor` 램프(차가운 그늘 · 중간 · 밝은 판 · 따뜻한 반사광)와 `linen`. 새 biped ramp 역할 `hands`(건틀릿) · `greaves`(정강이 판) · `apron` — tier hd 디테일 패스 전용, 다른 tier는 경고
- knight: 흉갑 면·능선·테, 견갑(돔 + 끊김선), 커프, 건틀릿, 정강이 판(신발에서 BFS), 투구(구 음영 · 능선 · 홈 있는 테 · 보호대), 반사광은 관절 기준 2 px로 고정 (모든 idle·walk 프레임 ±1 px). villager: 앞 판 · 허리 끈 · 뒤 매듭과 꼬리, 측면은 허리–밑단 앞 끝 선을 따름
- 측정: knight Q6 armor 3/4 175°, Q7 23, Q5 0.7 % (기준 1 %), idle 클러스터 10.9 / 11.3 / 16.2; villager Q7 21, linen 3/4 36°. 두 캐릭터 게이트·Q1–Q13 통과, Q9 그대로 (0.682 / 0.797). 표는 `14` §15.3, 기준 변경 없음
- 독립 검토 (읽기 전용, medium 4 · low 3) 반영: 보호대 명암 반전, 측면 앞치마 흔들림, 전부 어두운 건틀릿을 Q4가 못 잡음(슬롯 매핑), 달리기 정강이 판 누락, 견갑 반사광 과다, 경고·문구. 수정 중 찾은 것: 건틀릿 색을 디테일 패스 안에서 바꾸면 첫 프레임 build가 피부색으로 엔진 정리를 해 idle 측면 seam 실패 → 리그 생성 직후 한 번 (`detailColors`). 재검토 (회귀 없음, 6개 중 3개 완전) 반영: 정면 볼 보호대 실루엣 칸, 측면 앞치마 앞 가장자리 보간·고정 폭, 짧은 다리 정강이 판, 견갑 반사광 이웃
- 테스트: `hd.test.mjs` "hd armour and apron", "… in motion". 골든: knight·villager 픽셀, hero64·mage·merchant integrity만
- 검증: Node 전체 (CHROME + `PX_GPU=vulkan`), check-public. Unity 실행 안 함 (gap)
- 사용자 확인 필요: armor 색(차가운 청회색 + 따뜻한 반사광), 앞치마 색(linen), knight 외톨이 px 여유 감소(0.68 %, 기준 1 %)

## 2026-12-08 (30) — 로스터를 tier hd로 (knight·mage·villager·merchant, `14` §15.2)

- 사용자 결정 (2026-12-08): 다듬은 hd 주인공 승인 → 휴머노이드 로스터를 제자리에서 hd로. hero(48 px)·hero64는 그대로, farmer(lo)·wolf·toad는 범위 밖
- 변환: 네 asset의 style `seaside` → `seaside_hd`, cell·pivot·H × 4/3 (knight 118×112·H 72, 나머지 108×108, villager H 60, merchant H 59, mage 프리셋 64). clip 이름·프레임 수·view 그대로 → Unity 스프라이트 이름·clip GUID 유지 (knight 102, 나머지 99 프레임)
- 디테일 패스 (`detail.mjs`, 몸 옵션별): metal 상의 = 행마다 다시 칠한 흉갑(정면 능선은 목–허리 선), 판 위 벨트·버클, 허리 아래 faulds(lame·리벳), 반짝임, 팔 축에 수직인 원기둥 소매 → 4단 램프에서 번지던 어두운 반사 띠 제거. 투구 가장자리·반짝임, 투구 위 머리는 투구 색(hair 파트 유지 → Q1 키 그대로). 고깔모자 띠(액센트 램프), 모자 그림자. 상인 배 = 공 음영. 치마·로브 밑단 트림
- 디테일 색: style 필드 `detail: { white, accent }` (스키마·`loadStyle`). 없는 램프 이름 오류(`Object.hasOwn`), tier hd인데 없으면 경고 + 이전 이름 대체, 다른 tier의 `detail`은 경고. `seaside_hd`: `hair_white`·`gold`
- 측정 (전 hi 48 → 후 hd): 키 knight 57 → 76, mage 60 → 80, villager 48 → 64, merchant 47 → 63 px. idle 평균 클러스터 정면 7.1 → 13.2 / 6.2 → 10.9 / 5.8 → 8.6 / 5.5 → 9.1. 네 명 모두 게이트 전부·Q1–Q13 통과. Q9는 이제 hd 휴머노이드 5명끼리 (최댓값 0.797 villager–merchant, 기준 ≤ 0.85; 이전엔 hd가 hero64뿐이라 측정 안 됨). 표는 `14` §15.2, 기준 변경 없음(`15`에 메모)
- 독립 검토 (읽기 전용 에이전트, high 0 · medium 3 · low 7) 반영: 금속 재채색이 기사 벨트를 지우던 것, 배 공이 벨트를 지우던 것(잠재), 투구 위 머리를 hat 파트로 바꿔 Q1 키가 줄던 것(0.451 → 0.374 복귀), 그 변환의 1–3행 규칙(열 단위로), 배 윗가장자리 하드 엣지, 손이 가린 밑단 열, ramp 이름 상속 통과, 남은 "(tier hi)" 문구·테스트 제목. 남김: 굽힌 팔 금속 소매의 단일 축, 테스트의 빛 방향 가정(왼쪽 위)
- 테스트: `hd.test.mjs` "hd roster"(갑옷 얼룩·흉갑 명암·투구 위 머리 색·Q1 키·벨트·모자 띠·밑단·배·배+벨트), "hd style.detail"(대체 경로 3종·오류 2종), `quality.test.mjs` hd 5명 Q 전부 + Q9 상대가 hd. 골든: 네 캐릭터 픽셀·크기 갱신, hero64는 integrity만(픽셀 동일), 나머지 5개 동일
- 검증: Node 전체 (CHROME + `PX_GPU=vulkan`) 통과, check-public PASS. Unity 실행 안 함 (gap: 재임포트 뒤 스프라이트 fileID·clip 확인은 Unity 쪽 작업에서)
- 사용자 확인 필요: 기사 강철 램프가 밝은 3단계로 갑옷이 전체로 옅음(램프 교체는 색 결정), 투구는 평평한 돔·맨손, 상인 배 윗경계 약간, 마을 여성 앞치마 없음(밑단만)

## 2026-12-08 (29) — fore 상자를 나무 상자로 (사용자 피드백)

- 사용자 결정 (2026-12-08): (28)의 안개 세기·fore 기둥 색·바퀴 받침·볼라드 자리는 그대로. fore 상자는 대각 반짝임 선 때문에 유리 진열장처럼 보임 → 나무 상자로
- harbour `paintFore` 상자: 대각 밝은 선(WOOD[2] 점) 제거. 판 면 WOOD[1] (전 WOOD[0]), 판 이음 WOOD[0] (전 남색 HEAD[0]), 판을 따라 옅은 결(WOOD[0] 점, 해시), 뚜껑 WOOD[2] + 위 WOOD[3] 테, 모서리 각목 WOOD[2] + 위 끝 나뭇결(WOOD[1]), 대각 버팀 = 각목과 같은 WOOD[2] 4 px 널 + 아래 그림자 WOOD[0], 램프 쪽 오른쪽 테 WOOD[3]. 기존 팔레트 항목만
- 미리보기 `spikes/m6/previews/playground_layout_fore_crates_wood.png` (Playground 왼쪽 끝, ×3, 왼쪽 = 전 / 오른쪽 = 후)
- 검증: Unity 워크스페이스 harbour·소품 게이트 10/10, 재조립 평균 0.877 %, GPU 포함 scene·scene-lights·prop·incremental 39/39, EditMode 113/113, 플레이 Console 오류·경고 0, 왼쪽 끝 글로우 끈 프레임 4×4 블록 불균일 0.327 % (전과 같음, 주인공), check-public PASS. 씬은 검증 훅 없이 다시 빌드

## 2026-12-08 (28) — harbour·Playground 배치 다듬기 (사용자 "배경은 아주 좋다, 위치가 안 맞는 부분 조정", D-31)

- 화면 점검: 480×270 ×4 추적 카메라 왼쪽 끝 / 가운데 / 오른쪽 끝 + 걷기·달리기 투어 (검증 훅 `PlaygroundShots`), harbour 설계 화면 640×360. 원칙 "조정하되 다시 디자인하지 않는다"
- 고친 것 (전 → 후, 미리보기 `spikes/m6/previews/`, 왼쪽 = 전 / 오른쪽 = 후):

| 항목 | 무엇이 틀렸나 | 바꾼 것 | 미리보기 |
|---|---|---|---|
| 세로 위치 | 카메라가 장면 아래 끝(y 225)에 쉬는데 parallax 기준점은 장면 가운데(0,0) → 집 14 px·바다 25·먼 산 34·하늘 43 px 가라앉고 fore 아래 약 5 px 틈 | 빌더: parallax origin = (0, 카메라 시작 높이) | `playground_layout_vertical_rest` (위 = 전) |
| 램프 안개 | 기둥 오른쪽 약 5 px에 단단한 세로 기둥(두 번째 가로등처럼 보임) | plume 짧은 원뿔 (갓 아래 4 → 64 px, 반지름 6 → 26, fade 1, 3단계·디더 0.6) | `playground_layout_haze` |
| fore (parallax 1.1) | 기둥·상자가 #000 가까운 평면 사각형, 왼쪽 끝에서 8 px 안쪽으로 밀림 | 기존 팔레트 항목만으로: 기둥(HEAD 결·쇠띠 3개·램프 쪽 끊긴 WOOD 테), 상자 3개(널 이음·뚜껑·모서리 각목·대각 버팀). 런타임 `PxaForegroundEdges` + `PxaSceneParallax.ShiftRest`: 가장자리에 닿는 앞 레이어는 그쪽 카메라 끝에서 구운 자리 | `playground_layout_fore_left_limit` |
| 바퀴 옆 "빵" | 장면에 그린 볼라드(282, 287): 콜라이더 없음(통과), 그림자 방향이 소품과 다름 | main.js에서 제거, 볼라드 소품을 그 자리(`light.at` [284, 290])로 — 방앗간 벽 앞(470, 296)에서는 밝은 벽에 묻혀 주황으로 보였음 | `playground_layout_bollard` |
| 소품 빛 | `light.from` 소품이 halo runtime 장면에서도 엔진 bloom으로 구워질 수 있음, halo 변경에 다시 빌드 안 됨 | prop.mjs: halo runtime 장면이면 bloom·breath 끔 + `halo=runtime`, sourceHash에 표시. 배럴·상자·볼라드 다시 굽기: 같은 자리에서 0 px 차이(소품 페이지에 bloom이 효과 없었음), 볼라드는 새 자리 빛 | — |
| 물레방아 | 바퀴 축을 받치는 것이 없음 | 축 보(허브 → 방앗간 벽, WOOD 널), 수로에 선 기둥 2개 + 가로 버팀, 벽 베어링 판 (바퀴 뒤 z, occ 0) | `playground_layout_wheel_support` |
| 등대 | 곶 윤곽 위로 3–7 px 떠 있음 | plan.json 등대 h 0.09 → 0.112 | `harbour_layout_lighthouse` (설계 화면 ×5; Playground에서는 모든 카메라 위치에서 화면 밖) |

- 괜찮아서 둔 것: 굴뚝 연기 ↔ 굴뚝(같은 mid 밴드), 등대 불 ↔ 등대(같은 far 밴드), 가로등 밑동은 부두 갓돌 위, 방앗간 문 아래 = 부두 면, 집 밑 ↔ 부두 뒤 끝(세로 수정 뒤 맞음), 위 보·갈고리(Playground에서 안 보임)
- 사용자 미적 판단: 안개 원뿔의 세기(지금 은은함), fore 기둥 색(HEAD 남보라 계열), 바퀴 받침 모양, 볼라드 새 자리, 가운데 카메라에서 fore가 8 px 더 일찍 빠짐(D-31 (2) 대가)
- harbour 빌드: 게이트 통과, 재조립 평균 0.877 % (전 1.04 %), 설계 화면 frame 0에서 고친 곳 밖은 0 px 차이 (전역 팔레트 스냅이 배경을 바꾸지 않음; 쓰인 색 130 → 135: 새로 쓰인 11색·안 쓰이게 된 6색은 고친 곳의 음영 단계)
- 서브픽셀: 4×4 블록 불균일 글로우 끈 프레임 0.27 / 0.33 / 0.44 % (전과 같은 값, 전부 Light2D 받는 주인공, 허용 8에서 0 %), 글로우 켠 프레임 6.2–7.3 % (전 7.4–8.1 %, Bloom 주변)
- 독립 검토 (읽기 전용 에이전트, high 0 · medium 4 · low 6 · nit 6) 반영: `PxaForegroundEdges` 실행 순서(`DefaultExecutionOrder(10)`, useStartAsOrigin 뒤), 카메라 끝을 follow와 같은 clamp·스냅으로 계산하고 움직일 수 없는 축은 건너뜀, "sprite" 자식(글로우·꺼진 렌더러 제외) bounds에서 이미 적용된 오프셋을 빼고 판정, 같은 밴드의 장면 빛도 함께 이동, `ShiftRest` 설명(플레이 모드용, 재임포트가 표를 바꿈), 05 `lightHash` 문장(halo runtime은 다시 빌드), scenes-props 문구, 안 쓰는 `inkPost` import, haze notes, halo 소품 테스트(`prop.test`), ShiftRest 테스트가 "끝에서 구운 자리"를 직접 확인. 반영 뒤 투어 다시 찍음: 모든 프레임 이전 투어와 0 px 차이
- (26)의 gap "`light.from` 소품이 halo 변경에 다시 빌드되지 않음" 해소 (D-31 (4))
- 검증: EditMode 113/113 (새 `Parallax_ShiftRest_MovesOneLayerOnly`), Node 전체 142/142, GPU scene·prop·incremental·scene-lights 30/30 + prop 9/9 (CHROME, PX_GPU=vulkan), Unity 워크스페이스 harbour·barrel·crate·bollard 게이트 10/10씩, 플레이 Console 오류·경고 0 (EditMode 음성 테스트의 예상 경고만), check-public·unity-meta PASS. 장면 골든: harbour는 해시 골든이 없음 (GPU 테스트가 게이트·manifest·변경 없는 재빌드를 검사), 다른 예제 출력 변화 없음. 씬은 검증 훅 없이 다시 빌드
- gap: 등대는 Playground 어느 카메라 위치에서도 화면 밖이라 설계 화면으로만 확인, PlayMode 자동 테스트 없음 (투어는 `Assets/__PxaDemo__/PlaygroundShots.cs`, 저장소 밖), `PxaForegroundEdges`는 샘플이라 패키지 EditMode 테스트로 컴파일·검사되지 않음 (Unity 프로젝트에서 컴파일·플레이 확인)

## 2026-12-08 (27) — Playground 걷기 속도 1.4배, frameLocked 기본 끔 (사용자 결정)

- 사용자 플레이 피드백 (2026-12-08): "아주 좋다, 걷기가 느리다", frameLocked는 끔 선호 → 샘플·씬 기본 `frameLocked` 끔 (옵션 유지), D-30 (4)·(6)
- `PxaPlayerController`: 이동 속도와 클립이 그려진 속도를 분리. `walkSpeed` 1.75 u/s (1.25의 1.4배), `runSpeed` 4, `walkClipSpeed` 1.25, `runClipSpeed` 4, `matchAnimationSpeed` (켬: 재생 속도 = 속도 / 클립 속도 → 걷기 1.4배). 생성 클립·Animator는 그대로 (PlayableGraph 재생 속도만)
- 측정 (1920×1080 Game view, frameLocked 끔): 몸 속도 걷기 1.750 u/s, 스프라이트 교체 16.83 /s (12 × 1.4) → 걷기 주기 0.71 s (전 1.0 s); 달리기 4.000 u/s, 13.15 /s 그대로. 달리기/걷기 2.29배 (≥ 1.8)
- 발 미끄러짐 (끔 상태 전 → 후): 프레임 안 걷기 평균 3.13 / 최대 4.0 px → 2.97–3.13 / 4.0 px (프레임이 짧아져 보폭과 같이 줄지 않고 같은 값: 보폭 일치), 프레임 사이 평균 |.| 0.43–0.47 → 0.45–0.50 px; 달리기 8.9 / 10 px 그대로. 떨림 반전 0 유지
- 검증: EditMode 112/112, Console 오류·경고 0, 소품 막힘(배럴) 확인, check-public·unity-meta PASS. 씬은 검증 훅 없이 다시 빌드 (`walkSpeed` 1.75, `frameLocked` 0)

## 2026-12-08 (26) — M6b 추적 카메라 기본값, 빛을 따르는 fx (D-30), 떨림·발 미끄러짐 수정

- 사용자 피드백 (2026-12-08): 480×270 ×4 추적 카메라가 좋다, 가로등 후광이 카메라 이동 때 램프에서 떨어진다 → 추적 카메라를 기본으로 하고 원인에서 고친다 (D-30, `09`)
- 원인: harbour 후광은 엔진 bloom으로 sky·sea 밴드(parallax 0.05·0.4375)에 구워졌고, 램프 안개·불티 fx `haze`는 E-66으로 sea 밴드(0.4375), 램프는 surface_front(1)
- pxa: 스펙 fx `follows: "<빛 id>"` (opt-in, `lights` 필요). 그 fx는 빛의 parallax(manifest `light`)를 쓰고 기본 모드 `add-linear` = `srgb8(lin(최종) − lin(뒤))`를 저장, 재조립 `srgb8(lin(뒤) + lin(a))` (Unity Linear 가산과 같음). `over`와 함께면 경고, 없는 빛은 사용 오류, scene-pack 검사(`light`는 lights[]에, blend 3종). 쓰지 않는 장면은 코드 경로가 그대로(기본 출력 바이트 동일). 계약 `05` §13.1·§13.6·E-66·E-81, `scenes-props.md`
- harbour 예제: `lights.halo: "runtime"`, `haze` `follows: "lamp"` → haze parallax [1, 1], blend add-linear. 게이트 10/10, 재조립 평균 1.04 % / 최대 1.08 %
- Unity 패키지: `Runtime/Materials/PxaSpriteAdd.mat` (PXA/Sprite Glow, `_Intensity` 1), Import가 add-linear 요소에 배정(사용자 재질은 유지, over로 돌아가면 unlit로), Gamma 프로젝트 경고. `PxaCharacterMotion.SnapFollow` (스냅한 목표 − 스냅한 차이). package.json에 `com.unity.modules.physics2d`
- 샘플: `PxaFollowCamera`가 SnapFollow 뒤 clamp·스냅, 기본 view 480×270. `PxaPlayerController.frameLocked` (기본 켬): 스프라이트가 애니메이션 프레임이 바뀔 때만 몸을 따라잡음. `PxaYSort`는 플레이 모드만 (`ExecuteAlways` 제거, 빌더가 시작 순서를 씀 → 편집 모드·프리팹 override 없음). 주인공 조명은 Playground 선택, 패키지 기본은 끔 (D-28)
- 측정 (1920×1080 Game view 최종 이미지, 검증 훅 `PlaygroundShots`, 전 = 이전 카메라·연속 이동·구운 후광):

| 항목 | 전 | 후 |
|---|---|---|
| 후광 중심 − 램프 유리 x (왼쪽 끝 / 가운데 / 오른쪽 끝, game px) | −57.9 / 0.5 / 50.1 | 0.0 / 0.6 / −0.3 (y는 −2.2..−3.2 일정: 글로우가 램프 갓까지 포함) |
| 연속 이동 중 주인공 화면 x 반전 (걷기 / 달리기) | 128 / 142 (화면 x 6..8, 22..27) | 0 / 0 (frameLocked 끔) |
| 프레임 안 발 미끄러짐 (걷기 / 달리기, 평균 / 최대 px) | 3.13 / 4.0, 9.18 / 10.0 | 0 / 0, 0 / 0 (frameLocked) |
| 프레임 사이 발 이동 평균 \|.\| (걷기 / 달리기) | 0.43 / 1.08 | 0.46 / 0.97 |

- frameLocked 대가: 카메라가 매끄럽게 움직이는 동안 주인공은 프레임마다 한 걸음씩 나아가므로 화면 x가 톱니(걷기 3..8, 반전 76 / 155 단계) — 발이 땅에 붙는 고전 방식. Playground 기본 켬, 끄면 화면 고정·발 미끄러짐
- 서브픽셀: 4×4 블록 불균일 = 글로우 끈 프레임 0.27–0.44 %, 전부 주인공(Light2D 감쇠가 화면 px마다 계산, 차이 ≤ 2 단위, 허용 2에서 0 %), 글로우 켠 프레임은 Bloom 주변 추가 (1.0–1.3 %). 지오메트리는 정수 px
- 독립 검토 (읽기 전용 에이전트, high 0 · medium 4 · low 8 · nit 3) 반영: palette 게이트가 add fx 하나로 장면 전체를 건너뛰던 것을 가산 텍스처만 빼게 (harbour 정적 레이어 다시 검사), add-linear → over 되돌리기를 URP 없는 프로젝트에서도, 사용자 재질이 가산이 아니거나 PxaSpriteAdd가 없으면 경고, `followLights`를 스크롤 자르기 뒤로, manifest 검사 blend 기본 over·`light`는 fx만, "Use Unlit Sprite Material" 메뉴가 PXA 가산 재질을 건너뜀, 테스트 Linear 가정·SnapFollow 테스트를 변하는 lag·음수 좌표로, 카메라 offset을 따로 스냅. 남김: frameLocked 톱니(문서화, 결정 대기), Unity가 manifest `light`로 fx를 빛 켜기/끄기에 묶지 않음(후속), 순간이동 뒤 카메라는 `SnapToTarget` 호출 필요(문서화), 발 먼지 위치(접지 프레임이 바뀌는 순간 잠금 위치 = 몸 위치라 차이 없음)
- 검증: EditMode 112/112 (add-linear 재질 테스트, SnapFollow 테스트), Node scene·scene-lights·schema·pack 30/30, repo·pack·cli 26/26, GPU scene 5개 (첫 실행 4/5: lights 테스트가 follows 이전 가정 → 갱신 뒤 harbour 2개 다시 실행 2/2; lights 테스트는 follows 반영: haze만 add-linear·lamp parallax, 나머지 레이어·PNG는 lights 없는 빌드와 같음), check-public PASS, unity-meta PASS, Console(플레이 투어·검토 반영 뒤 플레이) 오류·경고 0, 소품 막힘(배럴) 확인
- 미리보기 `spikes/m6/previews/`: `playground_halo_before_after` (위 = 전, 아래 = 후; 왼쪽 끝 / 가운데 / 오른쪽 끝 램프 crop), `playground_follow_camera_limits`, `playground_follow_walk_past_lamp`, `playground_follow_run`
- 부수 효과: Unity 테스트 프로젝트 `Packages/packages-lock.json`의 우리 패키지 dependencies에 physics2d가 자동 추가 (manifest는 그대로, 모듈은 이미 켜져 있음)
- gap: `light.from: "harbour"` 소품은 lightHash가 lights를 빼므로 다시 빌드되지 않음(엔진 bloom으로 구운 그대로), harbour를 쓰는 다른 데모 씬은 이제 후광을 글로우 + Bloom에 의존 (Bloom 없으면 후광 없음), 왼쪽 끝에서 `fore`(parallax 1.1)가 8 px 안쪽으로 밀려 그 뒤 장면이 보임 (빈 곳은 아님), PlayMode 자동 테스트 없음

## 2026-12-08 (25) — M6a 플레이그라운드: hero64가 항구를 걷는 플레이 가능한 씬

- Unity 테스트 프로젝트 워크스페이스: `pxa engine status` → 17개 전부 같은 픽셀, `engine update --accept`로 `0.2.0+pxa.9` 재고정. `seaside_hd`·`hero64` 추가 후 `build --all` 18/18 (hero64 게이트 13/13, Q 전부 통과). harbour는 빛 3·글로우 3 그대로
- 넓은 harbour 스크롤 굽기는 안 함: harbour 페이지가 640×360에 고정 배치라 다시 배치해야 함. 카메라 = 장면 크기 (640×360 ×3 = 1920×1080, 이동 없음)
- 패키지 런타임 `PxaCharacterMotion` (순수 규칙: 8방향 → 보기·좌우 반전, 걸음, 속도·재생 속도, 걷는 영역 clamp·가장자리에서 서기, 카메라 clamp·스냅, 정렬 순서, 접지 위상 매핑·발걸음 교차) + EditMode 테스트
- 샘플 `Samples~/Playground` (package.json `samples`): `PxaPlayerController` (Rigidbody2D, Input System/레거시, 걷기 1.25 u/s·달리기 4 u/s = 시트 측정, 깊이 × 0.7, 6 s 뒤 카메라 보기, 스프라이트 자식 픽셀 스냅), `PxaCharacterAnimation` (생성 clip을 참조만, PlayableGraph, 걷기 ↔ 달리기 위상 유지, flipX, 발걸음 이벤트), `PxaYSort`, `PxaFollowCamera`, `PxaBlobShadow`, `PxaFootDust`, 에디터 메뉴 PXA > Playground (Create / Rebuild). `tools/unity-meta.mjs`가 `Samples~/<샘플>/` 안에도 고정 .meta를 씀
- 씬 `Assets/__PxaDemo__/Playground.unity` (메뉴로 생성): Actors SortingGroup 175 (부두 160·바퀴 빛 170 위, fore 180 아래), 소품 3개는 `light.at` 위치에 footprint 콜라이더, HDR + Glow Bloom 볼륨 (D-27/D-28), Light2D는 이 씬 인스턴스에서만 켬 (`light2DScale` 0.6) + Global Light 2D (#9C8FB5, 0.9)
- 주인공 조명: Sprite-Lit. 같은 프레임 A/B에서 다른 픽셀은 주인공 영역뿐(장면·소품 0 px 차이), lit이 황혼 장면에 녹아들고 unlit은 스티커처럼 떠 보여 lit 유지 (`litHero` 끄면 원본 색)
- 플레이 확인 (1920×1080 카메라 렌더, 검증 훅 `Assets/__PxaDemo__/PlaygroundShots.cs`): 3×3 블록 불균일 0 % (픽셀 정확; 앞선 0.02–0.04 %는 Game view의 Light2D 아이콘), 볼라드 뒤 y 288은 가려지고 앞 y 314는 앞에 그려짐, fore가 왼쪽 끝 주인공 등을 가림, 후면 걷기·카메라 보기 정상. 접지 발 이동 걷기 평균 0.07 px/프레임 (±1), 달리기 정상 구간 −0.25 px/프레임 (전환 프레임 제외)
- 화면 비평으로 고친 것: 걷는 영역 왼쪽 20 → 96 px (기둥 뒤로 사라짐), 오른쪽 620 → 612 (화면 밖), 달리기 3.85 → 4 u/s, 그림자 28×6 → 30×8·알파 0.6/0.3 (prop 그림자와 같게), 가장자리에서 제자리 걷기 → 서기
- 480×270 ×4 추적 카메라 옵션 시험: 픽셀은 정확하지만 harbour의 가로등 후광·안개가 다른 패럴랙스 대역에 있어 카메라가 움직이면 가로등과 어긋남 → 기본값 아님 (스크롤 굽기 장면 필요)
- 독립 검토 (읽기 전용 에이전트, high 0 · medium 4 · low 8) 반영: Pixel Perfect Camera crop `Windowbox` (정수배가 아닌 창에서 장면 밖이 보이던 문제), 소품에 막히면 제자리 걷기 대신 서기 (`PxaCharacterMotion.Blocked`/`WithoutBlocked` + 테스트, 물리 스텝의 실제 이동으로 판정; 발 콜라이더를 capsule → box로 바꿔 둥근 끝이 소품을 돌아 미끄러지지 않게), 같은 이름 clip 중복 시 예외 대신 경고, 먼지 pivot 정수 px, URP 없을 때 재질 null 방지, 입력 백엔드 없을 때 경고, 사용자 AnimatorController 무시 경고, 두 걸음이 clip을 공유할 때 contact. 남김: `PxaYSort`([ExecuteAlways])가 편집 모드에서 프리팹 인스턴스 override를 만듦, 추적 카메라 모드의 ±1 px 상대 떨림, 발걸음 판정 엣지 (한 프레임에 두 contact, 정지 출발 첫 걸음), package.json에 physics2d 모듈 의존성 미표기
- 검증: EditMode 111/111 (기존 95 + 새 `PxaCharacterMotionTests` 16 케이스), 플레이 투어 19장 3×3 블록 불균일 0 % (Light2D 아이콘 숨김 뒤), 480×270 4×4 블록 0 %, 볼라드 앞뒤·fore 가림·후면·카메라 보기·소품에 막혀 서기(`Idle`) 확인, Console(필터 없이) 오류·경고 0 (MCP 브리지 로그만), `unity-meta --check` PASS, `check-public` PASS, `repo.test` 9/9
- 미리보기 `spikes/m6/previews/`: `playground_idle_lamp`, `playground_bollard_behind_front`, `playground_run`, `playground_hero_lit_vs_unlit` (모두 1920×1080 카메라 렌더 또는 그 crop)
- gap: PlayMode 자동 테스트 없음 (검증 훅 `Assets/__PxaDemo__/PlaygroundShots.cs`는 테스트 프로젝트에만, 씬에서는 제거), 주인공 그림자는 런타임 타원 (pxa 생성 아님), 유지되는 걷기 프레임 안에서 접지 발이 최대 약 3 px 미끄러졌다 프레임 전환에 되돌아옴 (프레임 고정 이동 옵션 미구현), 프로젝트 `runInBackground` 꺼짐 (Editor 비포커스 시 Play 정지; 훅에서만 런타임으로 켬), 실제 키보드·게임패드 수동 조작 미확인 (scripted 입력으로만 확인)

## 2026-12-08 (24) — hd 주인공 다듬기 1회 (사용자 결정 "옵션 1", `14` §15.1)

- 눈: 윗눈꺼풀 선 + 그 아래 4행의 열린 눈(흰자·동공·하이라이트), 눈썹은 피부 한 행 위, 깜박임에도 눈썹 유지. hd 프리셋 `fringe` 0.26 (눈썹 자리)
- 측면·후면 몸통 형태 전환 패스: 좁은 밝은 띠(가슴에서 3 px → 허리 1 px), 몸 톤, 팔 옆·먼 쪽 그림자, 어깨 위 빛, 벨트 위 밑면. 벨트는 몸통 축에 수직인 기울어진 띠(달리기 숙임)
- 손: handSize 1.35, 엄지(밝게) + 주름, 관절 행, 손가락 사이, 어두운 손바닥·끝. 공격: 주먹 안의 칼자루·칼날 칸을 손가락으로 덮음
- 머리: 뭉치 5개, 틈은 빛 쪽만, 1–2 px 조각 합침
- 지표: 게이트·Q1–Q13 전부 통과 (Q4 손 단계 1.64 / 1.18 / 2.05, Q13 0.12), 다른 예제 골든 동일, hero64 골든만 갱신
- 독립 리뷰 반영: 측면·후면 주름 하이라이트 제한, 머리 정리가 AA를 되돌리지 않게, 정리 반복을 수렴까지, 그늘 쪽 엄지, 테스트를 위치 기반으로 (HEAD에서 실패 확인)
- 미리보기: 저장소 밖 B2 시트·GIF·전후 비교(4×, 8× 근접)·항구 2×

## 2026-12-08 (23) — 픽셀 밀도 tier `hd` (D-29, 옵션 B), 주인공만 (`14` §15, `15` §1–§2)

- 배경: 밀도 스파이크(저장소 밖 측정: 레퍼런스 색 7–18·평균 클러스터 32–61 px, 데이브 인게임 NPC 약 80 px @ 960×540, 항구 `scale.figure` 64 px @ 640×360) 후 사용자가 옵션 B 선택. 별도 worktree에서 진행 (메인 작업 트리 미변경, Unity 미사용)
- tier `hd`: hi 체형 + H 64, 4단 램프, 3×4 눈, handTone 2, walkBob 3, 끄덕임 0.03, 손 `mitt`·신발 `boot`. 디테일 패스 `skills/pxa/scripts/lib/detail.mjs` (얼굴·머리 뭉치·칼라·벨트/버클·손목/손가락·무릎/밑단·밑창/앞코·모서리 AA, 그리드 재톤 → 표시 목록 재생성, 엔진 변경 없음)
- upstream P22 (`41057dd`): `body.js` `handShape` 'mitt', `shoeShape` 'boot', opt-in, `defaults.test` 동일. 고정 엔진 `0.2.0+pxa.9`
- 품질 기준 (hd만): Q3·Q4 px와 Q11 bob을 48 px 기준 비율로 (hi·lo·legacy 불변), Q6 3–4단, Q5에 디테일 패스의 의도된 1 px 강조 허용 (상한 0.5 %), hd palette 게이트는 섬광 색을 따로 셈 (`flash`). `walkBob` 1..4
- 예제 `styles/seaside_hd`, `assets/hero64` (hero와 같은 clip·프레임 수). hero64: 게이트 전부, Q1–Q13 전부 통과 (Q9는 hd에 비교 대상 없음). palette 29 + 섬광 23 / 64, Q7 29, 평균 클러스터 정면 6.2 → 8.3 px, 측면 5.8 → 9.8, 후면 7.1 → 11.5
- 매끄러움: 키 대비 프레임 간 이동이 hero와 같아 걷기 12프레임 유지 (측면 머리 접지 낙하 2 px는 gap)
- 회귀: 이전 커밋(fb1f309) 코드와 예제 9개를 각각 빌드해 비교: manifest(엔진 버전·해시 제외)·리포트 quality·gates 동일. 골든 픽셀 9개 동일, 엔진 해시·integrity만 갱신, hero64 추가
- 독립 검토 (읽기 전용 에이전트, 15건) 반영: px 비율 기준을 hd에만 (hi 56 px+·lo 33 px+에서 기준이 바뀌는 문제), 벨트·주름·금속 판 행이 걷기 bob·웅크림·숨쉬기를 따라가게 (자세의 목 위치에서 몸통 좌표 계산, 테스트: 3 px 웅크림에 버클 3 px), Q5 강조를 전용 표시(눈 하이라이트·리벳·코끝)만 세고 상한 0.5 %, 왼쪽 보기 측면 얼굴 기준열, 후면 신발 끈 제거, 램프 밖 톤 셀 건너뜀, 짧은 skin 램프 경계, 깜박임 프레임 눈썹 유지, 1 px 눈 glint 생략, 빈 프레임 accents 0, palette `flash`에 팔레트 밖 색 제외, hd에서 `brow`·`face: false` 경고. 남김: 디테일 색을 `hair_white`·`gold` 램프 이름으로 찾음 (스타일 의존), 왼쪽 보기 hd 행 테스트 없음
- 검증: Node 131/131 (GPU 포함, 490 s), check-public PASS
- 미리보기·시트·GIF는 저장소 밖 (사용자 판정용). gap: Unity Import·EditMode 미실행 (Unity 사용 안 함), 캐릭터 평면 조명(장면 빛 미반영), 측면 몸통 밝은 덩어리·눈 인상·손가락 1 px 틈, 로스터 미전환

## 2026-12-08 (22) — M5a 마무리: 재생성 회귀 실행, D-28 남은 결정 기록

- `tools/unity-regress.mjs --assets hero,backdrop` (scratch = OS 임시 폴더 기본값, M5a 코드 포함): **PASS** 117.7 s
  (복사 7.6 · Baseline 52.3 · 빌드 8.4 · Verify 49.0). 스프라이트 1,998개 fileID 유지 (0 사라짐), 생성 에셋 190개 GUID 유지,
  참조 5,799개 중 깨진 것 0. 재빌드 "up to date" 0.4 s
- `--negative` 대조 실행: Verify가 의도대로 실패 (18 스프라이트 사라짐, 참조 49개 깨짐) → 실행기 PASS 114.2 s
- `--assets ...,harbour`는 실행기가 거부 (회귀가 장면을 `scroll.x`로 바꾸는데 harbour는 scroll 없음). harbour 빛 객체의
  재빌드 안정성은 EditMode 테스트(빛 9개)로만 확인 → gap
- D-28 남은 결정 (사용자, 2026-12-08, 다른 세션에서 전달): Light2D 기본 끔 유지, 글로우 값 유지, workshop 시계판 발광 유지
- 남은 gap: `cli.test` "init → new → build"가 GPU 포함 병렬 실행에서 1회 실패한 원인 미확인 (단독 통과)

## 2026-12-08 (21) — M5a 장면 빛: 빛 위치·글로우 export, Unity 런타임 빛·글로우 (D-28, `05` §13.6, `07` §13)

- 사용자 선택 B (2026-12-08): 빛 위치를 내보내 Unity가 런타임 빛과 글로우 전용 레이어를 자동 배치
- Node: 장면 스펙 `lights` (true 또는 {halo baked|runtime, glow, reach}). 페이지의 모든 `renderer.addLight`를 가로채
  `lights[]` (id = 빛 이름, 장면 px, 밴드, linear+sRGB 색, 세기, 반경, 종류, 루프 변화 runs), 엔진 `emissive` 뷰로
  발광 px만 `glow[]` (요소별 + 빛별 PNG). `halo: runtime`은 엔진 bloom 끄고 굽기 + `halo=runtime` URL 인자.
  미리보기 `build/<id>.lights.png`. upstream 패치 없음 (엔진 `0.2.0+pxa.8` 그대로), manifest schema 1 그대로
- 바이트 동일: HEAD 코드 vs 새 코드, harbour·workshop·backdrop 30 fps 전체 빌드 → 50개 파일 0 바이트 차이. lights 켬:
  harbour·workshop의 `layers[]`·레이어 PNG 동일, 추가 키는 `halo`·`lights`·`glow`뿐. halo runtime: 정적 px 0.37 % 변화
- 예제 harbour (빛 lamp·door·window, 글로우 404 px)·workshop (빛 8, 글로우 12,552 px — 뒤에서 비친 시계판 포함) 켬
- Unity: `Lights/<id>` (`PxaSceneLight`, 패럴랙스 `rest` 필드로 밴드를 따름), 요소 아래 `glow`/`glow__<빛>` (셰이더
  `PXA/Sprite Glow` 가산 HDR), 루프 변화 빛은 clip 커브, 사라진 것은 비활성. 테스트 프로젝트 렌더러 = URP 2D Renderer
  → Point Light2D를 붙이되 프리팹에서는 끔 (`PxaSceneLights.light2D` 런타임 옵트인). 런타임 API `SetLightsOn`,
  `SetIntensityScale`, `Get(id)`, `SetLightOn`, 깜빡임. Assets > Create > PXA > Glow Bloom Profile (threshold 1.5)
- 발견·수정: Light2D를 켠 채 붙이자 `HarbourProps.unity` 소품(Sprite-Lit-Default)이 어둡게 물들었다 (URP 2D, Global
  Light 2D 없음) → 프리팹에서 끄고 옵트인으로. 고친 뒤 소품 원래 모습 확인
- 확인: 빛 끔 `Harbour.unity` (HDR 끔) = CLI 재조립 프레임 0 (0 px 차이). HDR 켬 + Bloom: 76 % px 최대 1단위 (D-27).
  `HarbourLights.unity` 재생: 켬/끔 차이는 램프·벽등·마을 창 주변, 발광체 40 px 밖은 최대 5/255. 스크린샷
  `spikes/m5/previews/` (off/on, 확대 crop, flicker)
- 검증: Node 리뷰 반영 전 135/135 (비GPU 130 + GPU 5, GPU 468 s), 반영 후 전체 136개 중 135 통과 — `cli.test` "init → new → build" 1개가 GPU 포함 병렬 실행에서 2 s 만에 실패 (오류 내용 못 남김), 단독·파일 단위 재실행은 통과 (8/8). 새 GPU 테스트: 빛·글로우 px = 요소 px·layers 동일·halo runtime. EditMode 95/95 (빛 9개), check-public PASS, unity-meta PASS
  (shader·material 메타 지원 추가), Console 오류 0 (경고는 테스트가 일부러 만든 것)
- 독립 리뷰 (읽기 전용 서브에이전트) → 반영:
  - (high) 같은 이름의 사용자 `Lights`·`glow` 객체를 끄거나 바꾸던 문제: PXA 소유 판별 추가 (`Lights`는 `PxaSceneLights`가 있을 때만,
    글로우는 빛 목록 또는 PXA 글로우 머티리얼일 때만, 아니면 경고만). EditMode 테스트 추가
  - 꺼진 빛 객체의 글로우·Light2D가 남던 문제 (`PxaSceneLight.OnDisable`), Auto 글로우가 Bloom 없는 HDR 카메라에서도 켜지던
    문제 (Post Processing + 활성 Bloom 조건 추가), 반경·세기 기본값을 엔진 규칙(64 × 단위, num)으로, 48자 이름 + `_2` 잘라 붙임,
    이름 없는 빛 경고를 첫 프레임 밖에서도, 스크롤 크롭 뒤 글로우 px 재계산·빈 글로우·빠진 밴드 처리, clip 정리에서 빛 경로는
    PXA 커브만, 글로우 sorting layer를 요소에서 복사, C# manifest 검사 보강, URP 없는 프로젝트에서 Light2D 단언 조건부
  - 장면 `lights`가 그 빛으로 굽는 소품의 해시를 바꾸던 문제: 소품은 `lightHash`(lights 뺀 장면 해시)를 쓴다.
    테스트 프로젝트에서 barrel·crate·bollard 재빌드 결과 `unchanged`
  - 남긴 것 (의심, 미확인): 카메라를 움직이는 페이지의 빛 좌표, 엔진 MAX_LIGHTS 초과 빛, 이름 없는 빛의 순서 밀림(경고는 남),
    처음 만들 때 글로우 머티리얼 로드 실패
- gap: `tools/unity-regress.mjs`는 실행하지 못함 (지정된 scratch 폴더를 세션 도중 더 쓸 수 없게 되어, 다른 곳에 복사본을 만들지 않음).
  Light2D + lit 캐릭터 모습, 움직이는 빛의 위치 애니메이션, workshop 스크린샷 없음. 카메라 직접 렌더 캡처에는 Bloom이
  빠져 게임 뷰 캡처(기즈모 때문에 씬 인스턴스에서 Light2D를 잠시 지우고, 저장 안 함)로 찍음

## 2026-12-07 (20) — M4 반복 제작 편의: 증분 빌드·engine status/update·재생성 회귀 실행기·스킬 문서 (`05` §7·§8.1, `06` M4, `07` §12)

- 증분 빌드: 입력 키(sourceHash·고정 엔진 해시·pxa 스크립트 해시·defaults·출력 폴더)와 출력 sha256이 지난 성공 빌드와 같으면 `up to date` (렌더 없음). 기록 `.pxa/cache/build/<id>.json`, manifest 계약 변경 없음. 캐릭터·소품·장면 공통, `light.from` 소품은 장면 변경 시 재빌드. `--rebuild` 추가, `--force`·`check`·`--no-write`는 항상 렌더. 엔진 해시를 프로세스에 캐시해 manifest에 옛 engineHash를 쓰던 문제 수정 (build마다 다시 검사)
- 덮어쓰기 안전: 손수정 출력은 건너뛰지 않고 exit 4, 지운 출력은 `updated` (테스트)
- no-op `--all`: sd-hero 9 캐릭터 0.6–0.8 s, scenes 9 에셋 0.63–0.71 s (전체 빌드 289 s)
- `pxa engine status` / `pxa engine update [<id>…] [--accept]`: 스킬 엔진을 임시 복사본에 고정해 빌드, 스프라이트·텍스처별 픽셀 비교, `--accept`만 재고정 (= `init --update-engine`)
- 재생성 회귀 `tools/unity-regress.mjs` + `tools/unity-regress/` (C# Baseline/Verify): 테스트 프로젝트가 Editor에 열려 있어(`Temp/UnityLockfile`) scratch 복사본에서 실행, 패키지 경로는 복사본에서만 이 저장소로. 결과 PASS 81 s (복사 5.6 · Baseline 35.1 · 빌드 7.2 · Verify 32.5), 첫 실행 315 s (Library 임포트). 스프라이트 1990 fileID·생성 에셋 182 GUID 유지, 참조 5776개 미해결 0, 사용자 커브·씬 오브젝트·프리팹 인스턴스 자식 유지. `--negative`(idle 이름 변경) 대조는 깨진 참조를 잡아 Verify 실패 → 대조 PASS. 첫 실행에서 프리팹 인스턴스 참조(`fileID 100100000`) 해석 누락을 찾아 테스트 수정
- 문서: `skills/pxa/SKILL.md` 에이전트 흐름 재작성, references `scenes-props`·`unity`·`troubleshooting` 신규, `spec`(증분)·`gates`(소품·장면·상태). 문서의 명령·플래그는 임시 워크스페이스에서 실행해 확인
- 작은 공백: 반투명 그림자 EditMode fixture `PxaPropShadowTests` (barrel, 테스트 2개). 장면 캡처 단축은 보류 (raw readback 프레임당 약 27 ms 절약, 하지만 PNG 경로와 픽셀이 달라 출력이 바뀜)
- 검증: Node 126/126 → 리뷰 반영 후 127/127 (GPU 포함, 397 s), check-public PASS, unity-meta PASS, EditMode 86/86 (MCP, 패키지 C#은 그 뒤 변경 없음), Console 오류 0, 회귀 실행 PASS + 대조 PASS, 리뷰 반영 후 회귀 다시 PASS (78.4 s)
- 독립 리뷰 (읽기 전용 서브에이전트, 결론 미제공) 10건 + 의심 4건 → 반영:
  - (high) 회귀 실행기 경로 가드: scratch와 원본이 어느 쪽으로든 겹치면 거부 (Windows 대소문자·realpath), `--workspace`는 프로젝트 안 폴더만 (Assets 등 제외), 모든 삭제는 복사본 안에서만, 기존 `<scratch>/project`는 표식 파일 `.pxa-regress-copy`가 있을 때만 재사용, 워크스페이스 출력 폴더가 복사본 Assets 안인지 확인. 가짜 프로젝트로 6가지 경우 거부 확인
  - 두 번째 빌드가 `up to date`가 아니면 실패 처리, 워크스페이스 루트의 `build/`·`.pxa/cache`만 복사 제외
  - 증분: 기록 뒤 실패한 빌드·check가 있으면 다시 렌더 (리포트가 출력과 맞게), 렌더 뒤 입력 키를 다시 계산해 렌더 중 스펙이 바뀌면 기록하지 않음, 건너뛸 때도 엔진 해시 불일치 경고 (테스트 추가)
  - Q9 측정 안내 `build --all --rebuild` (코드 힌트·spec.md), `engine status`가 고정본 손수정을 따로 표시, `engine update <id> --accept`는 그 id만 확인함을 문서화, `-nographics`에서 그림자 테스트가 GPU 읽기를 못 함을 문서화
  - 이 가드를 시험하다 실수로 만든 폴더 2개: scratch를 원본 프로젝트의 상위 폴더로 준 시험이 (가드 추가 전 경로라) `<work folder>`의 상위 폴더에 `project/`(복사본 32 MB)와 `plan.json`을 만들었고, 잘못된 상대 경로 시험이 드라이브 루트에 `SRC/`(가짜 데이터)를 만들었다. 원본 프로젝트는 변경 없음. 삭제는 사용자 승인 대기
- gap: GPU 백엔드·브라우저 변경은 입력이 아님 (`--rebuild`), 장면 렌더 시간 그대로, 회귀 실행은 수동 (CI 없음), macOS·Linux Editor 탐색 미확인

## 2026-12-07 (19) — M3 4부: 장면의 빛으로 굽는 소품·접지 그림자·크기 힌트 (`05` §14.4·E-78~E-80, `07` §11.7)

- 조정자 지시(권장안 채택, 사용자 결정 불필요)로 3부의 소품 차이 3가지와 크기 문제를 고침
- (a) `light.from: "<scene>"`: pxa가 장면 페이지를 한 번 열어 LightEnv·팔레트·등불을 읽고(같은 장면·엔진은 프로세스당 1회), 소품 페이지가 장면 크기 프레임에 셀을 `light.at − pivot`에 두고 렌더한 뒤 잘라 낸다. ppu = 장면, 장면 sourceHash가 소품 hash에 들어감. 단독 기본값 그대로: lamp·sign·plant PNG 바이트 동일
- 밝기: 셀 크기 페이지에서는 같은 자갈이 장면 바닥보다 약 1.7배 밝았다. 원인은 occ (장면의 단단한 면은 등불이 가까운 쪽만 받음) → 모듈은 `occ: api.occ`로 칠한다
- (b) 외곽선: `outline` `style`|`none`, 장면 빛 기본 none. 모듈은 `api.outline(L, color)`를 부른다 (6개 예제 전환)
- (c) 접지 그림자 `shadow` {sprite|baked}: 발 밑 타원, 가장 어두운 팔레트 색, 알파 0.6/0.3, over (D-27). sprite = 시트의 `<id>__shadow` (clip 없음, `texture.alpha` soft). Unity는 C# 변경 없이 SortingGroup 안에서 그림자 order 0, 소품 1
- (d) 크기: 장면 `scale.figure`(항구 64 px) + 소품 `height`(m) → 게이트 `scale` ±12 %. 통 0.95 m (36 px), 상자 0.8 m (30 px), 계류주 0.8 m (29 px)로 다시 그림. 계류주는 검은 주철·타르 밧줄로 어둡게 (등불에 바램)
- Unity: 7개 재빌드·Import, `HarbourProps.unity` 재구성(SortingGroup, shadow 자식, 새 위치), 전후 비교 `spikes/m3/previews/harbour_props_before_after.png`
- 독립 리뷰 (읽기 전용 서브에이전트) 반영: 등불의 soft·gi·important를 잃던 것 → `addLight`를 한 프레임 가로채 읽음(upstream 패치 없이), 그림자 + pivot 생략 시 기본 pivot을 올림, 셀이 장면보다 크면 스펙 오류, 장면 페이지 오류에 장면 id, 미리보기 GIF에서 그림자 행 제외, 빈 그림자일 때 행 맞춤, 기본 해 방향을 엔진 값으로, alpha 최대 0.95, 문서(§5 manifest 필드, §13.1 `scale`, E 행 순서, 주의 사항)
- 검증: Node 119/119 (GPU 포함), check-public PASS, unity-meta OK, EditMode 84/84 (리뷰 수정 전; C# 변경 없음, 수정 후 PNG 바이트 동일), Console `[PXA]` 오류 0 (의도된 음성 테스트 경고만)
- gap: 굽힌 빛이라 `at`에서만 맞음 (옮기면 재빌드), 바닥 GI·장면 물체 그림자 없음, Unity fixture에 "clip 없는 스프라이트 + soft + light/shadow 키" 없음 (실제 Import로만 확인), 사람 눈 판정 미실시, Unity 테스트 프로젝트의 예전 `workshop__surface_back/front`는 삭제하지 않음 (조정자가 사용자에게 문의 중)

## 2026-12-07 (18) — M3 3부: 스크롤용 넓은 굽기·workshop 밀도·항구 + 소품 씬 (`05` §13.5, `07` §11.5–11.6, `16` §13.2)

- 넓은 굽기: 장면 `scroll: { x }` (카메라 이동 px). 굽기 폭 = 뷰 + margin(최대 parallax, x), 레이어마다 뷰 + margin(p, x)로 잘라 냄, margin = 2·ceil((ceil(|p|·x) + 2)/2). 페이지는 `?width=`로 폭을 받는다. manifest `size` = 굽기 폭, `view`, `scroll`. Unity 코드 변경 없음. 게이트 `scroll-cover` (T0): 이동 끝까지 9곳에서 빈 px 0, 정지 때 뷰 옆에 닿는 요소의 띠가 끝까지 남아야 함. 굽기 폭 > maxTextureSize면 스펙 오류. 미리보기 `build/<id>.scroll.png`. E-76·E-77
- backdrop `scroll.x` 320 → 994×360. Unity (HarbourProps 씬에 잠시 놓고 찍은 뒤 지움): ±160 px 빈 곳 없음, 256 px(선언 밖)는 끝이 보임 (음성 대조). 언덕이 W − 120에서 끝나게 일부러 바꾼 사본은 게이트가 잡음
- workshop 밀도 (r20–r42): 큰 탑시계 판, 깊이가 다른 톱니 6개 (테·허브·이 음영, 그늘 속 톱니), 쉬는 톱니, 파이프·사슬·다락·사다리·찬장, 앞 틀 (기둥·버팀대·사슬·바닥 띠·모루·모서리 바퀴), 램프 후광, 빛줄기 속 먼지. clocktower 대역 **FAIL 3 → 1** (luma p50 0.155, 대역 아래 0.001), 값 구조 washed → ok. depth 동률 경고 0. 22 요소, 재조립 0.597 %, 62.4 MB, 게이트 10/10
- 항구 + 소품: 새 씬 `Assets/__PxaScene__/HarbourProps.unity` (harbour + barrel·crate·bollard). 정렬·빛 방향 맞음. 소품의 해질녘 grade 없음, 외곽선, 접지 그림자 없음은 사용자 결정 대기
- 독립 리뷰 (읽기 전용 서브에이전트) 반영: scroll-cover가 하늘 뒤에 숨은 레이어 끝을 못 잡던 것 → 요소별 검사 + 단위 테스트(짧은 중간 레이어, 가장자리 아래로 내려가는 실루엣), backdrop 길·풀 구도를 넓은 굽기의 가운데로, 홀수 x에서 대칭 이동, Unity와 같은 반올림(짝수 쪽), 굽기 폭 상한, 문서 `bakeScene` 예, GPU 테스트에 gear6·fore 폭 검사
- 검증: Node 117/117 (GPU 포함), check-public PASS, unity-meta OK, EditMode 84/84 (리뷰 수정 전; Unity C# 변경 없음), Console `[PXA]` 오류·경고 0
- gap: luma p50 FAIL 1, 후광을 정적 레이어에 굽혀서 고정 카메라에서만 맞음, 이동체가 있는 스크롤 장면 미시험, 소품 차이 3개 결정 대기, Unity 테스트 프로젝트에 예전 `workshop__surface_back/front` 텍스처가 남음 (오브젝트 비활성, 삭제는 승인 필요), 사람 눈 판정 미실시
- 근거 `spikes/m3/` (previews: backdrop_scroll_sheet, backdrop_scroll_unity, workshop_density_vs_gallery, workshop_density_unity, harbour_props_unity; data: workshop_density_look.txt)

## 2026-12-07 (17) — M3 2부: 소품·정적 배경·장면 미리보기·실내 장면 workshop (`05` §13.4·§14, `07` §11.4, `16` §13)

- 소품 `prop`: pxa 자체 페이지(`scripts/page/prop-page.js`) + 에셋의 그리기 모듈 `prop.js`, depth 키 알파, 스타일 `light`의 고정 key, 루프 애니메이션, 게이트 8개 → `pxa-sheet` (Unity 시트 Import 그대로). 예제 6개 (항구 스타일 `harbour`): barrel·crate·bollard 1장, lamp flicker 8, sign swing 12, plant sway 16, 각 2–3 s. E-70~E-73
- 정적 배경: `loop` 없는 장면 = 1프레임, movers·fx 거부. Unity는 clip·controller·Animator 없이 패럴랙스만 (`PxaSceneImport.cs`). 예제 `backdrop` 6 레이어, 재조립 0.000 %, 1.8 MB. E-74
- `pxa preview <scene>`: 재조립 프레임 8장 + 요소 띠 (`build/<id>.preview.png`), 루프 GIF, recompose 이미지 (`scene-preview.mjs`). E-75
- workshop (640×360, 6 s / 30 fps): brief → plan (plan-check 깨끗함) → look 라운드 r0–r14. 갤러리 clocktower 대역 **FAIL 3/15** (flat 18.9, contrast 0.117, 중간 평면 57.1 %; 항구는 6). 19 요소, 재조립 0.125 %, 46.2 MB, 약 70 s, 게이트 10/10. 교훈: point light는 play 레이어만 비춘다 → 실내 벽은 surface에, 어두운 그늘 램프를 늘리면 중간색으로 스냅
- Unity(테스트 프로젝트): 8개 빌드·Import (소품 시트·clip, backdrop Animator 0, workshop 프리팹·clip·controller). 새 씬 `Assets/__PxaScene__/Workshop.unity` (Pixel Perfect 640×360, 1920×1080 = 3배). 플레이에서 카메라 x 0·+1·+2·−2 단위 캡처: 레이어가 계수대로 이동, 남은 불일치 1.2–1.5 %는 모두 가림 해제, 이음매 없음. 뷰 크기 굽기라 가장자리에 하늘 레이어가 드러남 (gap)
- 테스트: Node `prop.test.mjs` 7개 (소품 스펙·예제 로드·depth 키·게이트·정적 장면·미리보기 배치) + GPU 2개 (예제 소품·backdrop 빌드·재빌드 unchanged·미리보기, workshop 5 fps·애니메이션 미리보기). EditMode 2개 (정적 배경, 애니메이션 → 정적 전환)
- 독립 리뷰 (읽기 전용 서브에이전트, 결론 미제공) 반영: 장면이 정적으로 바뀌면 PXA Animator 제거 + 테스트, 소품 폴더 전체(하위 폴더)를 해시·금지 호출 검사, 스타일을 `loadStyle`로 검사, 모듈 `env`가 key 방향을 못 바꾸게, 램프 없는 소품의 palette 게이트를 경고로, `pxa preview <scene>`이 빌드 게이트 실패를 보고, 소품 manifest에 `generator.gpu`, 테스트 경로 정규식
- 검증: Node 116/116 (GPU 4 포함), EditMode 84/84, check-public PASS, unity-meta PASS, Console `[PXA]` 오류·경고 0 (음성 테스트 제외). 소품 PNG는 리뷰 수정 전후 바이트 동일 (manifest만 갱신)
- gap: workshop FAIL 3 남음 (flat·contrast·중간 평면, 구조 판정 "washed"), 뷰 크기 굽기라 스크롤 시 가장자리 노출, 톱니 판 px 56915개가 톱니 depth와 같아 뒤로 보냄(경고), 사람 눈 판정 미실시, 소품을 실제 항구 장면 위에 올린 Unity 화면 확인 없음
- 근거 `spikes/m3/` (previews: workshop_vs_gallery, workshop_loop.gif, props, backdrop_static, workshop_unity_parallax; data: workshop_look.txt, workshop_parallax.txt)

## 2026-12-07 (16) — S3 애니메이션 4차: 달리기 다리 뻗음·걷기 몸통 수직·merchant Q6 (`14` §14, `17` §4.6)

- 달리기: upstream P21 createStates `runReach` (tier): 차는 다리 곧게 뒤로, 앞발이 착지 전 앞·아래로. 측면 보폭 0.61 → 0.71 H
- 측면 걷기 4–8프레임: 엉덩이는 이미 2 px. 원인은 뒤로 흔든 소매가 등에 만든 혹 → `upright` 측면 걷기 어깨를 척추 쪽으로. 몸통 상하 1.25 → 0.98 px
- merchant Q6: `poseFolds` 무릎 빛으로 leather 3/5 → 4/5, 기준 그대로. hi 5명·lo farmer Q1–Q13 전부 통과
- 달리기 음영 잔여 0.36: 싼 방법 없음 (gap)
- 커밋: `298c255` upstream-patch P21 (states.js·body.js), 이어 feat pass 4. golden은 `298c255` 위 깨끗한 worktree에서 재생성
- Unity: 워크스페이스 엔진 `+pxa.8`로 재고정, 캐릭터 8개 재빌드, harbour 재빌드 확인, fileID·GUID 변화 0, 최종 재빌드 후 EditMode 82/82 통과, Showcase 재생성 (8 시트, 106 클립)
- 검증: 깨끗한 worktree (HEAD `298c255` + pass 4 파일)에서 golden 재생성 (캐릭터 픽셀 변경), Node 107/107, check-public PASS, unity-meta PASS, defaults.test 바이트 동일. gap: 달리기 음영 잔여 0.36
- 미리보기 `spikes/s3/previews/pass4-{walk-side-before-after,run-before-after,merchant-walk}.{png,gif}`

## 2026-12-07 (15) — S3 애니메이션 3차: 곧은 걷기 자세·정면 걷기·달리기 음영·옷 주름 (`14` §13, `17` §4.5)

- 측면 걷기: upstream P20 `upright` (곧은 다리, 접지 순간 곧게, 무릎은 지나가는 다리만, 엉덩이가 bob을 정수 px로, 뒤꿈치 들림), 보폭 `motion.stride` 기본 0.19 H, 고개 끄덕임을 접지 직후 아래로. hero·knight bob 3 → 2 px, 접지 보폭 0.50–0.57 H, 발 들림 4 px, 몸통 기울기 0–1 px
- 정면·후면: `swingFront` 1.6 (lo 1.4), `tilt` 1 (반대 기울기, `sway` 대체), 발 들림 5 px, 몸통 상하 2 px
- 달리기: `steadyShade` (figure 파트 옵션 `formThrough`) → 몸통 톤 변화 0.43 → 0.36, tier 달리기 웅크림 0.3배 (다리 변화 작음)
- 옷: `poseFolds` (hi) 당김 주름·능선·밑단 빛, 프레임당 10–35 px. 정면·후면 스미어가 머리 위를 지나지 않음 (칼 쪽 호만)
- 커밋: `1092ee2` upstream-patch P20 (body.js·figure.js), 이어 M3 `9a22ef4`·`836feff`·`32bb564`가 그 위에 올라옴 → 3차 feat 커밋은 `32bb564` 위에서, golden은 그 위에서 재생성 (엔진 해시만 변경, 캐릭터 픽셀은 P20 변경분)
- 검증: Node 전체 (깨끗한 worktree, HEAD + 3차 파일), check-public, defaults.test 바이트 동일, legacy·wolf·toad golden 픽셀 그대로. Unity: 워크스페이스 엔진 HEAD로 재고정 (`+pxa.7`), 캐릭터 8개 재빌드, fileID·GUID 변화 0, EditMode 82/82, 쇼케이스 8시트 106 clip
- 미리보기 `spikes/s3/previews/pass3-{walk-before-after,run-before-after,attack-front}.{png,gif}`
- gap: merchant Q6 미달 (곧은 다리에서 leather 4단계 2 % 미만), 달리기 다리 뻗음은 createStates 발 목표 수정 필요(upstream states.js), 달리기 음영 남은 변화 0.36, 정면 스미어가 짧아짐, 사람 눈 판정 미실시

## 2026-12-07 (14) — M3 장면 에셋 1부: 분해된 살아있는 배경 (`05` §13, `07` §11)

- `pxa build <scene>`: GPU 렌더 → 정적 레이어(이동체 앞뒤 `_back`/`_front`) · 이동체 시트 · 빛 변화 시트(`<mover>_light`) · fx(over) 분해, `pxa-scene` manifest (이름 기반 스프라이트 id, integrity), 게이트 10개 (seam, recompose ≤ 2 %, palette, texture-size, memory ≤ 64 MB 등). 코드 `skills/pxa/scripts/lib/scene*.mjs`, 스키마 `scene.schema.json`. E-60~E-68
- upstream 패치 P18 (`'layer'` id 뷰) · P19 (`setRenderMask`: 일부 레이어만, 조명은 전체 장면) — opt-in, 기본 렌더 8개 뷰 × 3시각 바이트 동일 (`scene-gpu.test.mjs`). 엔진 `0.2.0+pxa.6`
- 예제 `examples/scenes` 항구 640×360, 6 s / 30 fps: 19 요소, 재조립 0.866 % px 다름 (>8: 0.005 %), 42.7 MB (통짜 158.2 MB), 빌드 약 140 s (렌더 125 s, 캡처 3151회)
- Unity: 텍스처 Import + 프리팹(root Animator·`PxaSceneParallax` → 요소 → `sprite`) · loop clip · controller 자동 생성·제자리 갱신, 사라진 요소 비활성. 런타임 어셈블리 `PixelcoreUnity.Pxa.Runtime` 신설. 메뉴 Reimport PXA Scenes. 장면 동기화는 postprocess 안에서 바로 (delayCall은 포커스 없는 편집기에서 실행되지 않았다)
- 쇼케이스: 라벨 `<anim> / <view>`, 그린 px 기준 상자, 열 균형 분할 → 1920×1080에서 8시트 106 clip **1x** (이전 "Too large for 1x")
- Unity(테스트 프로젝트): `Assets/__PxaScene__/Harbour.unity` (Pixel Perfect 640×360 ×3). 플레이 스크린샷 = Node 재조립과 바이트 동일, 엔진과 0.860 % (HDR·MSAA 켠 기본 카메라는 1 단위 차이 14.5 % px → 끔). 스펙 변경 재빌드 2회: GUID·nameFileIdTable·프리팹 fileID 99개·씬 참조 12개 변화 0. 워크스페이스 엔진 재고정 (`pxa.6`)
- 독립 리뷰 (읽기 전용 서브에이전트, 결론 미제공) 반영: 장면 서버 `%5C` 경로 탈출 차단 + 테스트, 스펙 `module`이 페이지 스크립트로 쓰이게, C# manifest 배열 길이 검사·import 콜백에 예외 안 던짐, 새 프리팹은 preview 씬에서 생성 (열린 씬 미변경, 테스트), GPU 테스트 skip 경로, 셀 중복 제거를 바이트 비교로, `renderMasked` VAO 해제, controller 문서 정정, names-unique 안내
- 검증: Node 101/101 (GPU 포함), EditMode 82/82, unity-meta --check PASS, check-public (임시 worktree) PASS
- gap: 카메라 이동 중 패럴랙스 화면 비교 없음, 소품·배경 한 장 템플릿(M3 2부), Gamma 색공간 미확인, 빌드 시간, `pxa preview <scene>` 미지원, 레이어와 z 바이트가 같은 batch 이동체의 분류(리뷰 추정, 재조립 게이트가 잡음), 테스트 프로젝트는 리뷰 수정(`renderMasked` VAO 한 줄) 전 엔진으로 고정

## 2026-12-07 (13) — S3 애니메이션 2차: 부드러움 + 데이브급 디테일 (D-26 접근 B, `17`)

- 공격: 키 필드 `smear` (칼끝 궤적 초승달, 칼 램프 밝은 3단계, 정면·후면은 몸 뒤), 칼은 실제 손에서 시작. hero·knight 7프레임 (예비 120 ms · 스미어 · 꼬리 · 보유 120 ms · 회수 · 오버슈트), 적 텔레그래프 250–280 ms. 스미어 폭 0.93–0.99 × 몸 키
- 걷기 12f @ 12 fps = 1.0 s (lo 8f @ 8), upstream 패치 P17 (`walkBob` `headLag` `hairLag` `swingFront` `sway`, opt-in, 엔진 `0.2.0+pxa.4`), hi 걸음마다 고개 끄덕임. 머리 잔차 0.00–0.02 → 0.15–0.22, 정면 "제자리 발 구르기" 해소
- 대기 극점 보유 (`motion.durs`, 400/200/200/400/200/200 ms), 달리기 `air` (측면 체공 4 px), `outlineMode: "material"` 옵션 (밝은 배경에서 묻혀 hi 기본값은 `selective` 유지)
- 빌드 리포트 Q11–Q13 (걷기 주기·bob·보폭, 스미어 폭, 머리 변화; `motion.mjs`), `motion.test.mjs` 5개 (음성 대조 포함). 측정 `17` §4.4, 기준 `15` §3·§8, 결과 `14` §12, E-50~E-56
- hero 등 스프라이트 이름은 추가만 (walk `__8`–`__11`, attack `__6`). Unity(테스트 프로젝트): HEAD + P17 엔진으로 재고정(다른 작업의 미커밋 `gfx/` 제외)·재빌드 8/8, 기존 fileID·GUID 변화 0, EditMode 72/72, 쇼케이스 8시트 106 clip, Console 오류·경고 0
- 미리보기 `spikes/s3/previews/pass2-*` (전후 비교 걷기·공격 GIF 포함, 9개 약 0.6 MB)
- gap: 측면 걷기 무릎 굽힘·보폭 0.49 H, 주름·하이라이트 이동 없음, 달리기 명암 깜빡임, wolf 정면·후면, hero bob 3 px(목표 2), 정면 스미어가 머리 위쪽과 일부 겹침, 사람의 1×/2× 판정

## 2026-12-07 (12) — S3 독립 리뷰 수정 (옵션 A: 이전 워크스페이스는 이전 동작)

- legacy: tier·proportion 둘 다 없는 스타일 = 이전 `sd` + 경고, legacy 칼은 이전 z=0 경로. `legacy.test.mjs`가 `1ec5dac` 코드(git worktree)로 만든 해시 fixture와 비교 (음성 대조 실패 확인)
- check-public: 병합 커밋을 `git merge-tree --write-tree` 자동 병합과 비교 (깨끗한 자동 병합 통과 / 손으로 푼 충돌 지적 fixture)
- Q1 정의 변경(가랑이 / 머리카락 포함 키) → 프리셋 legLen 상향, 기준 불변. Q9: view별 stand 0프레임·같은 view·동률 id·`--all`에서만. 결과 `15` §7: 인간형 5·farmer·wolf·toad 전부 Q1–Q10 통과, Q9 최대 0.786
- upstream 패치 P16 (`body.js` 눈 px 전부 피부로 클리핑, glint 옆 흰자, `J.legR`), 엔진 `0.2.0+pxa.3`, UPSTREAM.md에 P1–P6 사용자 출력 변화 명시
- hueRamp 반올림 뒤 밀어내기 + `rampProblem` 경고 + 시드 퍼즈 테스트, 외곽선 1 px 계단 정리, `swapIn` 끊긴 교체 복구·정확한 메시지, 음성 테스트(Q1/Q3/Q4/Q9)
- 값싼 항목: villager Q5, merchant·wolf Q6, hero idle 중복 프레임 경고 → 해결 (이름·fileID 유지). 상세 `14` §11, E-45~E-49
- Unity(테스트 프로젝트): 재고정·재빌드 8/8, 이름·fileID·GUID 변화 0, 픽셀은 의도대로 변경(다리·외곽선), EditMode 72/72, Console 오류 0, 쇼케이스 8시트 106 clip
- 검증 (커밋 `2093016` upstream-patch 후): Node 87/87, check-public PASS (악성 병합·깨끗한 자동 병합 fixture 포함), unity-meta --check PASS
- gap: 사람의 1×/2× 판정, wolf 측면만, 쇼케이스 1920×1080 "Too large for 1x", GPU 경로

## 2026-12-07 (11) — S3 품질 목표 다듬기: 등급·비율 분리, 로스터 (D-24, `15`)

- upstream 패치 2 (`body.js` P7–P15, 별도 `upstream-patch:` 커밋, `UPSTREAM.md` "Local patches"): legLen, ponytail, skirt, hat/hatShape, topFinish, handTone, persp, 포즈 handZ·trail, 눈 클리핑, J.sz. 기본값 불변: `defaults.test.mjs`(d6ed15e 원본 엔진 렌더 해시 fixture, 74묶음 차이 0) + 478 렌더 스크립트 차이 0
- pxa: `tier` hi/lo × `proportion` chibi/stylized/normal (기본 hi+stylized, 이전 값 경고, 배는 옵션만), Q1–Q10 리포트(경고), 옵션 조합 경고, 정면 공격 `handsZ`, run 3방향, plan 키, hi 2차 모션. 계약 `05` §12.3 E-39~E-44, `spec.md`
- 리뷰 수정: legacy 기본값 골든, check-public 악성 병합 검출 + 임시 git 저장소 테스트, `--update-engine` 원자적 교체·복구, hueRamp 극단 색 단조, 작은 ramp selective, rampOf 정렬, 엔진 버전 `0.2.0+pxa.2` + 고정 엔진 README 패치 목록, 템플릿 hi/stylized
- 예제 로스터 9개 (hero·knight·mage·villager·merchant hi, farmer lo, wolf, toad(createPlan), legacy). 측정 `15` §7, 결과 `14` §10, 미리보기 `spikes/s3/previews/roster-*.png` (6장 약 150 KB)
- Unity(테스트 프로젝트): 로스터 8개 추가, hero·wolf 기존 fileID 79개·GUID 17개 변화 0, 쇼케이스 메뉴 8시트 106 clip, EditMode 72/72, Console 오류 0
- 검증 (커밋 `a2cf099` upstream-patch, `dc0178c` feat 후): Node 81/81, check-public PASS, unity-meta --check PASS
- gap: villager Q5 1.3 %, merchant·wolf Q6, Q9 세 쌍 0.849, wolf 측면만, 사람의 1×/2× 판정, GPU 경로

## 2026-12-07 (10) — Unity Showcase 씬 도구

- `Editor/PxaShowcase.cs`: PXA > Create Showcase Scene / Showcase Fit to View / Showcase Zoom 1x·2x·4x. 모든 PXA 시트의 clip을 셀 격자(회색 + 어두운 배경)로 배치, clip별 controller 재사용(경로·GUID 고정), 재빌드는 루트만 교체·씬 GUID 유지. 배치는 Game view에 맞춰 줄바꿈·열 수·어두운 블록 위치를 골라 정수 배율 최대, 1x도 안 되면 축소. 런타임 스크립트 없음. 상세 `07` §10
- 테스트: EditMode 72/72 (새 9: fixture 격자·라벨·겹침 없음, 재빌드 멱등(오브젝트 수·controller GUID·바이트), 시트 0개, 로드된 씬 저장·GUID, 화면 안에 다 들어옴 5개 뷰(1920×1080·1920×1200·1080×1920 1시트, 1920×1080·1280×720 8시트)). unity-meta --check PASS, check-public PASS (HEAD + 이 변경만 둔 임시 worktree; 작업 트리 전체는 다른 작업의 미커밋 `body.js` 때문에 FAIL)
- 수동(테스트 프로젝트): 메뉴 실행 → hero·wolf 13 clip, 1920×1080에서 4셀/줄·어두운 블록 오른쪽·2x, 스크린샷에서 잘림 없음. Play에서 normalizedTime 증가(비루프 재시작 확인), Console 오류·경고 0(MCP 브리지 메시지만). 재빌드 2회 후 controller 13개·씬·Backdrop GUID와 controller 바이트 동일
- gap: 8개 로스터 실물(다른 에이전트 작업 대기, 8× fixture로 1920×1080 1x 확인), 2D Pixel Perfect 패키지(legacy) 경로, 제거된 clip의 controller는 지우지 않음, 씬 파일은 재빌드마다 fileID가 바뀜

## 2026-12-07 (9) — S3 캐릭터 품질 적용 (D-22 범위 B)

- upstream 패치 `1ec5dac` (`body.js` opt-in 옵션 P1–P6, `UPSTREAM.md` "Local patches"). 기본값 바이트 동일: pxa 골든 픽셀 해시 + 478 렌더 비교 차이 0
- pxa: 색조 이동 ramp `base`, `outlineMode` colour/selective 후처리, 프리셋 `stardew`/`dave`, 품질 옵션 노출·검사, lone-px 8-이웃, `init --update-engine`. 계약 `05` §12.2 E-33~E-38, `spec.md`
- 예제: hero → dave(`seaside`, 80×72), 새 farmer(stardew, `farm`), wolf 그대로. 미리보기 `spikes/s3/previews/final-*.png`, 결과·약점 `14` §9
- check-public: upstream 변경은 "Local patches"에 해시로 적힌 `upstream-patch:` 커밋만 허용 (미등록 파일·미커밋 변경·미등록 커밋·섞인 커밋 검출)
- 테스트: Node 71/71, check-public PASS, unity-meta --check PASS. Unity(테스트 프로젝트): hero dave 재빌드 후 fileID·clip GUID·씬·controller 변화 0, Console `[PXA]` 0, EditMode 63/63
- gap: P7(정면 공격·걷기), 머리 모양 프리셋, 1×/2× 육안 판정, quadruped dave 프리셋 미검증, Unity 패키지 fixture(`Fixtures~/hero`)는 이전 sd hero 그대로

## 2026-12-07 (8) — M2 독립 리뷰 18건 반영 (커밋 전)

- 결정 기록: `07` §10.5 M-11~M-24, `05` §12 E-32. 회귀 테스트를 먼저 쓰고 수정
- clip 식별: `.anim` userData에 자기 GUID + 마지막 바인딩 경로, 라벨 `pxa.asset.<id>` 추가. 복사본은 무시(덮어쓰지 않음, 원본 삭제를 권하지 않는 경고), 정규 경로 우선, PNG 삭제·재추가 시 같은 clip 인수, 못 불러온 clip은 지연 재시도, `" 1.anim"`은 만들지 않음. 사용자 sprite 커브(다른 경로) 유지, 무변경 재Import는 바이트 동일
- 안정성: 시트별 try/catch → 경고, 숫자 TryParse(무한대 거부), 루프 가드(강제 재Import가 실패하면 세션당 1회 경고 후 중단), ImportVersion 변경 시 해당 시트만 재Import, Slice on Import 해제, PPU 설정 custom dependency, id = 소문자 hex 32자·0 아님, 파싱·sha256 Import 주기 캐시, 설정 버튼 delayCall
- 숫자 표기: ECMAScript Number::toString을 BigInteger로 정확 구현 (Node 벡터 8개). CLI는 manifest 숫자를 유한·|x| < 1e15로 제한 (`pack.mjs`, 테스트 1개 추가)
- package.json: `com.unity.modules.animation`, `com.unity.modules.imageconversion` 추가, `"unity": "6000.3"` 유지. 07 §1의 "6000.0 최저 지원" 문구를 보장 안 함으로 정정 (D-02)
- 발견: 6000.3에서 `GUIDFromAssetPath`·`GUIDToAssetPath`가 방금 지운 에셋에도 값을 돌려줌 → 파일 존재·역조회로 판정. `AssetDatabase.CopyAsset`은 라벨·userData를 복사하지 않음
- 테스트: Unity EditMode 63/63, Node 62/62, unity-meta --check PASS, check-public PASS
- 수동: Smoke 프로젝트 clip 13개가 메뉴 재Import로 새 식별 정보를 얻음. clip GUID·스프라이트 fileID·씬/controller 참조 변화 0, `Assets/Art/PXA` Console 경고 0
- gap: 병렬 Import 모드(설정 변경이라 미시험), M-19 지연 재시도 자동 테스트 없음, 6000.0, macOS, U2·U11·U12

## 2026-12-07 (7) — M2 Unity Import 코어 (커밋 전, 사용자 검토 대기)

- 패키지 `unity/com.pixelcoreunity.pxa`: JSON·정규 해시(C#), manifest 검증, TextureImporter 설정, 스프라이트 슬라이스(SetSpriteRects → SetNameFileIdPairs → Apply), clip 빌더, 설정·메뉴. 구현 노트·결정 M-01~M-10·U1–U13 상태는 `07` §10. `05` 계약 변경 없음
- S1 필수 수정 반영: manifest 변경 2중 감지(의존성 + userData 내용 키, 이동·이름 변경 후 포함), clip은 라벨로 찾고 제자리 갱신
- 발견·수정: 끝에 닫는 키를 항상 두면 Unity clip이 1프레임 길어짐 (스파이크·07 §4 원문의 결함) → 마지막 `dur` > 1일 때만 (M-01)
- 테스트: Unity EditMode 43/43 (JSON·해시 20, manifest 5, Import 18: 설정, 슬라이스, fileID = hash(id), U5 발 아래 가장자리, clip, 재Import 시 .anim 미변경, 바인딩 경로, 픽셀 변경, 프레임 추가, 삭제 후 재추가, manifest만 변경, 이동·이름 변경 후 변경, stale 2종, 손수정, 잘못된 JSON, manifest 없는 PNG). Node 61/61, unity-meta --check PASS, check-public PASS
- 수동 E2E (사용자 테스트 프로젝트 `<work folder>/PixelCoreUnity`, Unity 6000.3.5f2, URP 2D): `Packages/manifest.json`에 `file:` 참조 + `testables`, 워크스페이스 `ArtSource/pxa` (sd-hero 복사, `pxa init --unity Art/PXA`) → `pxa build --all` → hero 56·wolf 15 스프라이트, clip 10+3 자동 생성. 새 씬 `Assets/__PxaSmoke__/Smoke.unity`(SpriteRenderer idle__side__0 + Animator, 정적 walk__side__3, `Hero.controller` idle/walk). 스펙 변경(`belt: true`, idle 4→6) 후 재빌드: 기존 56개 fileID 변화 0, 신규 6개, clip GUID 13개 동일, 씬 참조 `1230331437`(idle__side__0)·`1807554469`(walk__side__3)과 controller의 clip GUID `24d7d80b…`·`13b52839…` 동일, idle__side clip 6키·1 s. Play에서 idle 재생. 메뉴 재Import 후 .anim 파일 미변경. Console `[PXA]` 오류·경고 0
- gap: U2(육안), U11(M2 패키지 제거 재시험), U12(플레이어 빌드), 6000.0, macOS, 병렬 Import 모드, UI Image, 에셋별 바인딩 경로. 패키지 설치 시 전체 텍스처 1회 재Import(M-10)

## 2026-12-07 (6) — M0+M1 독립 리뷰 20건 수정 (커밋 전)

- 결정 기록: `05` §12.1 E-16~E-31. 본문도 같은 내용으로 고침 (§1 해시, §2 출력 경로, §4.1 pivot, §4.5 모듈, §6 리포트, §7 CLI, §8 쓰기)
- 결정론: 커스텀 모듈은 상대 import만 허용하고 재귀로 검사. 금지어(점·대괄호 형태, `Date()`, `crypto` 난수 포함)는 모든 파일에 적용, 모든 파일을 sourceHash에 포함. 렌더 패스마다 새 모듈 인스턴스 (`?pxa-fresh` + `lib/fresh-hooks.mjs` resolve 훅)
- 해시: integrity·sourceHash = 압축 정규 JSON(JCS 방식) sha256. **manifest의 integrity 값이 바뀜** (픽셀 해시는 그대로). 골든에 integrity 추가
- 안전: 메시지·리포트·`--json` 경로 치환, 손상된 엔진은 exit 3, 손상된 manifest는 exit 4(`--force`만), 에셋별 `write failed`(exit 3) 후 계속, 출력 폴더는 Assets/워크스페이스 안, 숨김 임시 파일 `.<file>.<pid>.tmp`와 SIGINT/SIGTERM 정리
- CLI: `check`·실패 시에도 리포트, GIF `build/<id>.preview.gif`, `new --style` 검사, 잘못된 기존 project 파일은 `init`이 exit 2, Node ≥ 22 확인, `--json` help/version, realpath 기준 진입 판정
- 스펙: `pivot.y` 2..h−1, `motion.parts`(run/climb/states/custom)·`motion.tail`(quadruped stand/walk 외) 오류
- 도구: check-public 자리표시 예외 축소, WSL·UNC·PNG 텍스트 청크 검사, allow 표시는 `skills/pxa/test/`·`tools/`만(info 출력). `tools/unity-meta.mjs`로 Unity 패키지 .meta 5개 생성 (GUID = md5(저장소 상대 경로))
- 테스트 39 → 61 (io, safety, repo 추가; names-unique는 `nameClash` 단위 테스트로 교체; 손으로 칠한 픽셀은 PNG 재인코딩)
- 검증: `node --test skills/pxa/test` 61/61, check-public PASS, 예제 CLI 빌드를 두 폴더에서 두 번 해서 PNG·manifest 바이트 동일, `pxa doctor` PASS (vulkan)
- gap: SIGINT/SIGTERM은 Windows에서 실제 신호 대신 `process.emit`으로 검사. 금지어 검사는 정적이라 문자열 조합 우회는 결정론 게이트에 의존

## 2026-12-07 (5) — M0 + M1 구현 (커밋 전, 사용자 검토 대기)

- M0: `NOTICE.md`, `UPSTREAM.md`(동기 커밋 d6ed15e = pixelcore 0.2.0), `skills/pxa/LICENSE`(MIT, 저작권자 자리표시), `tools/check-public.mjs`(절대 경로·이메일·토큰·로컬 사용자/호스트명·1MiB 초과·upstream 변경 검사, PASS), `skills/pxa` 골격, `unity/com.pixelcoreunity.pxa` 빈 패키지 골격(가칭 ID, Editor asmdef), `pxa doctor`
- M1: 스키마 3종 + 무의존 검증기(오류 경로 표시), CLI `init new build check preview`, CPU 렌더(biped·quadruped·plan·tiny, SD 기본, front/side/back/threeQuarter, drawn l/r), 모션 stand·walk·run·climb·states·keys·custom, 게이트 T0/T1, 패커·manifest(정규 JSON, integrity), 원자적 쓰기·덮어쓰기 보호(exit 4, --adopt, --force)
- 예제 `examples/sd-hero`: hero(56×48, 3 view, idle/walk/attack/hurt, 56프레임) + wolf(quadruped, 15프레임). 전 게이트 통과
- 테스트 `node --test skills/pxa/test` 39/39 (스키마, 레이아웃 393×148, sprite id 리터럴, 이름 규칙, 골든 RGBA 해시, 2회 빌드·다른 폴더 바이트 동일, 행 순서 섞기, pivot, 덮어쓰기 보호, CLI 종료코드, plan/tiny/states/custom, drawn 좌향 = pivot 반전 +1px)
- doctor 실측: 기본 D3D11은 `[gl] link failed for composite`(V-03 재현) → vulkan PASS. 실패 백엔드 뒤 Chrome DevTools 소켓 때문에 프로세스 종료가 약 30초 늦어지는 문제 → doctor는 출력 후 즉시 종료
- 시간(이 PC): 엔진 import 약 0.5초(프로세스당 1회), hero 렌더 약 45 ms + 검증 렌더 25 ms
- `05` 본문에 S0 9건·§10·§11 통합, 구현 결정 E-01~E-15 기록 (`05` §12)
- gap: macOS·Linux 바이트 일치 미확인, Unity 쪽 전부(M2), 패키지 .meta 없음(Unity가 생성), 정면 머리카락이 띠처럼 보임·정면 공격 약함·늑대 실루엣(미적, 사용자 판정 필요), UI·타일 S0 항목(#8, #9) 미구현
- 정리 필요(승인 대기): 세션 도구가 만든 `.omc/` 폴더들(git 무시됨)

## 2026-12-07 (4) — S1 Unity 참조 유지 스파이크

- 6000.3.5f2 batchmode 샌드박스(임시 폴더). 시나리오 a–k를 GUID와 localFileID로 판정 → **U1 확정** (`12_S1_RESULTS.md`)
- 통과: 픽셀 변경, 셀 배치 변경, 프레임 추가, 의도한 삭제(해당 참조만 Missing, 같은 이름 재추가 시 복구), .meta 저장, Library 재구축, 패키지 제거, .meta 없는 복사
- M2 필수 수정 2건: manifest 변경 2중 감지(이동 후 의존성 미동작), clip을 GUID로 찾기(이동 시 clip 중복) → 04 §10.5, 05 §11, 07 §9
- 환경: E: 드라이브 여유 공간 부족(약 7MB)으로 사용자 프로젝트 생성 실패 원인 확인. 폴더 잠금은 Unity.Licensing.Client의 작업 폴더였음
- D-17 SD 비율 기본, D-18 블룸 생성 시 선택 (09 §4.1)

## 2026-12-07 (3) — S0 표현 범위 스파이크

- `spikes/s0/` (CPU 스크립트, 리그 공유 모듈, GPU 페이지·분석) 작성, 대표 산출물 `spikes/s0/out/` → 결과 `11_S0_RESULTS.md`
- CPU 6개 시트(귀여운 캐릭터 기본·팔레트·외형 변형, 4방향 인간형, 늑대, createPlan) 전 게이트 통과. quadruped·plan도 GPU albedo와 픽셀 동일
- 발견: 48² 셀은 공격 시 칼끝 이탈(fits FAIL), `hairLen>0`은 정면 얼굴 가림, flipX는 그린 좌향과 정확히 1px 차이, depth-key는 블룸 후광·접촉 그림자를 버림, UI 버튼 그림자 줄 반투명
- `05` 변경 필요 9건과 미적 질문 6건을 `11` §5, §7에 정리 (05 본문은 아직 미반영, 사용자 결정 대기)

## 2026-12-07 (2) — 결정 확정, 후속 개발 착수

- 사용자 결정 확정 (D-01 Pixelcore for Unity 가칭, D-02 6000.3 기준, D-05, D-08 MIT, D-14 스파이크 우선, D-15 횡스크롤+탑다운) → 09 §4
- 제품 정체성·범위 보완 (범용 2D 파이프라인, core/adapter 계층, P0에 공격·피격·UI·view 최소 포함) → 03 §8, 04 §10, 06 §8
- Phase 0~3 로컬 커밋 05a5fa6
- Unity: Editor 실행 중, 저장소 안 PixelCoreUnity/ 에 프로젝트 생성 중 확인 (사용자 작업으로 추정). 커밋 방지를 위해 .git/info/exclude 에 로컬 등록. Unity MCP 도구는 이 세션에서 사용 불가
- 다음: S0 표현 범위 스파이크(CPU 유형별 적합성) → S1 Unity 샌드박스

## 2026-12-07 — Phase 0~3: 분석·요구사항·설계·계획 검토

**범위**: 분석과 설계만. upstream 코드 무수정, Unity 프로젝트 미생성, 커밋·push 없음.

**수행**
- 저장소 상태: `main` = upstream 0.2.0 (`d6ed15e`), remote `origin`(fork), `upstream`(xikhar)
- 원본 분석: 영역별 병렬 분석 4건 (렌더 파이프라인·알파 / 스크립트·OS / 캐릭터·애니메이션 / 작업 정책·검수)
- 실측: selftest, Windows GPU 백엔드, depth-key 알파(캐릭터·소품), 배경 번짐, CPU vs GPU 픽셀 비교, 결정론, 루프 이음매 → `02_VERIFICATION_LOG.md`
- 문서 01~09 작성, PoC 스크립트 4개를 `poc/`에 보존 (상대 경로만 사용, 재실행 확인)
- 독립 검토 1회 (판정 REVISE, MAJOR 9 / MINOR 13) → 핵심 3건(pivot 1px, idle 정지 프레임, 전역 단위)을 작성자가 재현 확인 → 05/04/06/07/08/09에 반영, `10_PLAN_REVIEW.md`에 기록
- 사용자 추가 요구(공개 배포 대비)를 `03` §7, `08` 문서에 반영

**핵심 발견**
1. Windows: Chrome 자동 탐색 실패, 기본 GPU(D3D11)에서 엔진 셰이더 링크 실패 → vulkan/swiftshader로 우회 가능
2. 캐릭터는 Node CPU 래스터화 결과가 GPU albedo와 픽셀 동일 → 브라우저 없이 생성 가능
3. GPU 경로 투명 배경은 depth 뷰 키잉으로 깨끗하게 분리됨 (배경 번짐 0)
4. upstream 작업 정책(예산 시계, 80% 전 인계 거부)은 에셋 작업에 부적합 → 게이트 기반으로 대체 설계

**환경 메모**
- 세션 도구가 만든 `.omc/` 폴더: `.git/info/exclude`에 로컬로만 등록 (커밋 대상 아님). 스킬 하위에 생긴 빈 `.omc` 폴더는 제거함
- 실험 산출물은 OS 임시 폴더에만 생성 (저장소 오염 없음)

**다음**: 사용자 결정(D-01~D-16) → S0 화풍 스파이크 + S1 Unity 참조 유지 스파이크 (병렬) → 사용자 판정 → M0 → M1 → M2 → M3
