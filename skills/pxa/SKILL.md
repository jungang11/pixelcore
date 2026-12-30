---
name: pxa
description: Create and review original 2D pixel art with Node. Trace a pose sheet into animated sprites, edit text frames, rig characters, or build effects, props and backgrounds. PNG sheets and JSON work with or without Unity. Independent project based on pixelcore (MIT).
metadata:
  version: "0.2.0"
---

# PXA 인물 한 쪽 안내

| 지금 할 수 있는 일 | 먼저 쓸 방법 |
|---|---|
| Codex·ChatGPT에서 새 인물을 만든다 | **pxa guide → image_gen에 밑그림 PNG와 prompt.txt를 함께 전달 → trace --sheet → build** 순서로 먼저 시도한다. |
| 이미지 도구가 없거나 직접 그린다 | **sprite**. 아래 human32 또는 human48 글자 프레임을 복사해 수정한다. |
| 여러 인물에 같은 관절 동작을 적용하거나 장비를 관절에 붙인다 | **character**. 아래 뼈대 절차를 따른다. |

남의 그림과 게임 캡처는 입력 금지다. 직접 그리거나 이번 작업용으로 생성한 자세 그림만 trace로 받는다.
ID는 영문 소문자로 시작하고 숫자와 단일 밑줄을 쓴다(fisher_boy). 생성된 PNG와 manifest는 수정하지 않는다.

Node 22 이상과 저장소 전체를 쓴다. 새 프로젝트는 [원작 0.4.0 + PXA 패치](references/pixelcore-04.md)를 쓰고 기존 고정본은 유지한다. 인물에는 브라우저와 Unity가 필요 없다. 저장소 루트에서 아래 명령을 실행한다. 이미 작업공간이 있으면 init을 건너뛰고 work를 그 경로로 바꾼다.
```sh
node skills/pxa/scripts/pxa.mjs init work
```

로컬 모델로 설정만 받으려면 `node skills/pxa/scripts/pxa.mjs ask "도끼 든 나무꾼, 걷기와 도끼질" --url http://127.0.0.1:11434 -C work`로 guide를 대신한다.

## 참조 그림을 받는 생성기
쓰는 도구에 맞는 파일 하나만 읽는다. 요청문은 영어와 한국어 중 하나를 고른다.

| 도구 | 안내 |
|---|---|
| 채팅·코딩 | [ChatGPT·Codex](references/generators/chatgpt-codex.md) · [Gemini](references/generators/gemini.md) · [Claude·로컬 LLM](references/generators/claude-and-local-llm.md) |
| 직접 실행 | [ComfyUI](references/generators/comfyui.md) · [그림 도구](references/generators/hand-drawn.md) |
```sh
node skills/pxa/scripts/pxa.mjs guide scout --character "an original gardener" --tool "a steel shovel" -C work
node skills/pxa/scripts/pxa.mjs trace scout --sheet result.png --guide build/scout.guide.json -C work
```
한국어 인물·도구 설명은 AI가 영어로 옮겨 두 옵션에 넣는다. 로컬 모델에는 영어 요청문을 권한다.
첫 명령의 PNG와 prompt.txt를 생성기에 넣고 결과를 work/result.png로 저장한 뒤 둘째 명령과 build를 실행한다.
idle·walk·run·tool·slash·hurt·talk 중 6~8장을 권한다. --view side|front|back, --proportion big|normal|small,
--tool-shape rod|blade|head|long(기본은 도구 이름으로 추정), --body stout(배가 나온 체형), --ground "#ff00ff", --cols 4로 조절한다. 세 시점은 다른 이름으로 만들고 --sheet와 --guide에 같은 순서로 쉼표로 잇는다.


## 참조 그림 없이 자세 요청하기
> [인물·체격·옷·대표색]의 독창적인 도트 게임용 자세 시트 한 장. 특정 게임이나 작가를 따라 하지 마세요.
> 모두 오른쪽을 보는 전신 옆모습, 같은 머리와 키·도구 길이·광원. 배경은 옷에 없는 단색 한 가지.
> 3행 4열, 왼쪽 위부터 가로 순서. 같은 크기 칸 안에 한 자세씩, 머리·발·도구 사이와 외곽에 넉넉한 빈 공간.
> 대기 2장(호흡 전후), 걷기 6장(왼발 착지·통과·밀기, 오른발 착지·통과·밀기),
> 도구 사용 4장(예비·들기·타격·여운). 글자·칸선·효과선·바닥 그림자 없음.

공격 4장(당기기·진입·타격·회수), 대화 2장(입 닫기·말하기)으로 바꿔도 된다. 칸 수와 명령을 함께 바꾼다. 그림을 work/poses.png에 놓고 다음을 실행한다. --sheet와 look --out 상대 경로는 작업공간 기준이다.
```sh
node skills/pxa/scripts/pxa.mjs trace scout --sheet poses.png --actions idle:2,walk:6,tool:4 -C work
node skills/pxa/scripts/pxa.mjs build scout -C work
```
한 동작이 한 행이면 --actions idle,walk,attack,talk처럼 쓴다. 첫 동작은 직립이다. 기본 키 48px, 등급 hi, 피부 기준색 #ffc398이다. 필요하면 --height 32 --skin "#ad6749"를 붙인다.
assets/scout/trace.json에 배경·크기·순서가, asset.json에 클립과 셀이, frames/에 실제 픽셀이 생긴다. 새 시트는 `frames/walk.side.txt`처럼 동작과 시점을 함께 쓴다. 예전 `walk.txt`는 side로 읽는다.
재추출은 먼저 `trace scout --no-write -C work`로 손본 파일을 본다. 팔레트 교체 전에는 --palette도 붙인다. 기존 파일은 보존된다. --only walk.side로 한 동작을 다시 뽑고, 수동 변경을 덮어쓸 때만 --accept를 추가한다.

- 시점별 PNG는 같은 순서로 준비한다. 왼쪽을 향하면 먼저 좌우 반전한다. 대각선은 지원하지 않는다.
- 수가 다르면 build/scout.side.boxes.png에서 번호와 경계를 본다. --grid 3x4는 3행 4열이다.
  붙은 자세나 떨어진 도구는 --boxes "0,0,64,80;64,0,64,80"처럼 왼쪽·위·폭·높이를 순서대로 지정한다.
- 알파가 있으면 알파, 없으면 바깥에서 이어진 배경을 쓴다. 마스크가 있으면 --mask mask.png로 우선한다.
- 사물은 --kind object를 쓴다. 원본 1배 도트의 색과 칸을 보존하려면 --exact를 붙이고 격자를 지정한다.
- Edge spill은 테두리의 배경 혼합 후보, missing tool은 폭이나 색이 줄어든 자세다. 아랫줄의 손과 도구를 확인한다.
- trace와 build의 전체 수치는 --verbose로 본다. height는 키, foot dx는 첫 장 대비 발 중심 이동, torso는 몸통 색 분포 차이, unique는 해당 동작 한 장에만 나온 색의 면적 비율이다. 걷는 발과 숙이는 몸의 의도한 변화는 남긴다.
```sh
node skills/pxa/scripts/pxa.mjs trace guard --sheet s.png,f.png,b.png --view side,front,back --actions idle:2,walk:6 -C work
node skills/pxa/scripts/pxa.mjs trace crop --sheet crop.png --kind object --exact --grid 1x4 --actions grow:4 --ppu 16 --tier lo -C work
```

## 코드나 글자로 직접 그리기
코드로 1배 PNG를 이미 그렸다면 위의 --exact를 쓴다. 글자 배열은 sprite다. 작은 보석 예시 두 파일은 다음과 같다.

`assets/gem/asset.json`
```json
{"schema":1,"type":"sprite","id":"gem","style":"starter","cell":[8,8],"pivot":[4,6],"keys":{"a":"steel:3"},"animations":[{"name":"idle","fps":1}]}
```
`assets/gem/frames/idle.txt`에서 keys의 a는 steel의 0부터 센 3단계다. 첫 줄은 `@ 번호 at x y`다.
```text
@ 0 at -2 -4
.##.
#aa#
#aa#
.##.
```

인물 틀은 다음처럼 복사한다.
```sh
node skills/pxa/scripts/pxa.mjs new --from human48 scout -C work
node skills/pxa/scripts/pxa.mjs build scout -C work
```
32px이면 human32로 바꾼다. 대기 2장, 보행 8장, 도구 5장 중 4번째가 타격이다.
assets/scout/frames/*.txt에서 한 글자가 한 칸이다. 점은 투명, #은 외곽이다.
@ 0 at -7 -32는 발 기준 왼쪽 7칸, 위 32칸에서 첫 줄을 시작한다. 아래로 한 줄씩 쓴다.
모자 abc, 머리 def, 피부 ghi, 상의 jklm, 바지 nop, 장화와 자루 qrs, 쇠 tuv, 목도리 wxy.
스타일의 `"steel":{"keys":["#223344","#ddeeff"],"steps":4}`는 두 기준색 사이를 4단계로 만든다. 에셋의 `"keys":{"a":"steel:3"}`은 마지막 색이다.
styles/trail.json의 ramps에서 바꿀 색을 고른다. 공유 스타일은 복제한 뒤 id와 asset.json의 style을 함께 바꾼다.
모든 프레임을 셀 안쪽에 한 칸 여유로 넣고 발바닥은 pivot[1] - 1에 맞춘다. durs 단위는 1/fps초다.

뼈대를 쓸 때는 new character scout 또는 new --from knight scout로 시작한다. rig scout --anchor head로 관절을 본다.
body.patches는 biped + tier hd에서만 된다. show는 문자열 하나다. 함께 보일 패치마다 같은 when을 쓴다.

## 결과 확인
- build 뒤에 같은 검사를 반복하지 않는다. build가 출력하는 build/scout.sample.png 한 장에서 1배·4배를 본다. 일반 출력은 build/out/scout/이다.
- 게이트 실패는 출력을 막는다. 첫 실패의 fix부터 고친다. quality MISS는 권장 사항으로 출력을 막지 않는다.
- check는 검사 보고서만 쓴다. 같은 문제는 두 번까지 수정한 뒤 남은 약점을 알리고 사용자에게 최종 판단을 맡긴다.
- 출력 이름과 시점은 참조가 생긴 뒤 바꾸지 않는다. 충돌 시 원본을 확인하고 무작정 --force를 쓰지 않는다.
- 임의 난수·시간 의존 코드와 upstream round.mjs를 쓰지 않는다. 엔진 변경 전에는 engine update로 비교한다.
```sh
node skills/pxa/scripts/pxa.mjs look scout --frames walk.side.2,tool.side.2 --scale 4 --out build/detail.png -C work
```
[그림 세부 조정](references/drawing.md) · [규격과 뼈대](references/spec.md) · [게이트](references/gates.md)
[이펙트·물건](references/vfx.md) · [배경·소품과 GPU](references/scenes-props.md) · [Unity 연결](references/unity.md)
[벽돌과 병에 좌우 조명 비춰 보기](../../examples/relief/README.md)
[선택 설치·외부 마스크](references/extras.md) · [환경·종료 코드](references/troubleshooting.md) · 명령 전체는 node skills/pxa/scripts/pxa.mjs --help
