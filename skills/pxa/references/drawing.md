# Drawing a character of game quality

For tier `hd` bipeds. You write a spec; the rig moves it. The px that carry the character (head, hat, hair, cape, armour
plates, apron, beard) you place by hand as rows of characters (`body.patches`, format in `spec.md`). Model to copy from:
`examples/sd-hero/assets/adventurer` with style `adventure_hd`.

## What decides the quality, in order

1. **Silhouette.** Fill the figure with black: is it still clear who this is? One big readable shape per character (a hat,
   a cape, a hammer, a round belly), different from every other character of the cast.
2. **Attitude.** Nobody stands like a post. `idle` has `motion.pose`: feet apart (`feet`), weight on one leg, hands doing
   something that belongs to the person, a slight `bow` or `nod`. Width / height of a standing person is about 0.5 to 0.7.
3. **Layers.** At least three materials that overlap (shirt, vest, apron; tunic, belt, cloak), with a dark px line where one
   lies on the other. Asymmetry: a pouch on one side, a rolled sleeve, a strap across.
4. **Head.** About 20 x 20 px for an adult of 70 px. Hair or hat in 3 or 4 clumps with one light band, not noise. Side face:
   forehead, nose px one step out, chin. The eye is 2 px wide and 3 high: dark, with one light px.
5. **Shading.** Light from the upper left, clusters of px instead of single ones, each material in 3 or 4 steps. Folds run
   along the pull of the cloth. No pillow shading (a dark rim all round), no banding (parallel stripes one px wide).
6. Frames come last. Eight good run frames look smoother than twenty stiff ones.

## From a picture

직접 그리거나 이번 작업용으로 생성한 자세 그림만 trace로 받는다. 남의 그림이나 게임 캡처는 넣지 않는다. 아래 표에서 `pxa`는 `node <skills>/pxa/scripts/pxa.mjs`의 줄임말이다. `<work>`는 게임 밖의 새 임시 폴더, `<id>`는 전용 스타일을 쓸 새 이름이다.

### 밑그림으로 위치 고정

`pxa guide scout --actions walk:4,tool:4 --view side --ground "#ff00ff" -C <work>`는 build 안에 밑그림 PNG, 요청문과 칸 정보를 만든다.
생성 결과를 작업공간에 둔 뒤 `pxa trace scout --sheet result.png --guide build/scout.guide.json -C <work>`를 쓴다.
기본은 걷기 4장과 도구 4장이다. 24장까지 가능하다. 열 수는 전체 장수를 나누는 값으로 지정한다.
자세는 왼쪽 위부터 행 순서다. 옆모습은 오른쪽을 향한다. 머리 크기는 big, normal, small 중 고른다.
시점마다 이름을 달리해 생성한다. 여러 시점의 칸 수와 동작 순서는 같아야 한다.
반환 시 배경을 다시 측정한다. 가장 큰 덩어리의 0.2% 미만인 얼룩을 무시하고 칸 밖에 나온 연결된 도구도 함께 가져온다.
실제로 겹친 도구나 발은 복원할 수 없다. Touching 경고가 나오면 표시한 위치를 확인하고 여백을 늘리거나 마스크로 떼어 낸다.
생성기가 순서를 바꾼 경우 --guide 대신 --boxes와 --actions를 직접 준다.

### 테두리와 도구 확인

새 시트는 배경 경계 3픽셀 이내에서 안쪽 색과 배경색을 섞어 설명할 수 있는 점을 찾아 안쪽 색으로 되돌린다.
`Edge spill`의 후보 수, 보정 수와 애매한 점 수는 원화 기준 추정치다. 알파·외부 마스크·exact는 보정하지 않는다.
원래 옷색이 변하면 trace.json에서 despill을 false로 두고 다시 비교한다.
natural은 고채도 색의 채도를 제한한다. 새 기본값은 32색, 가까운 단계의 병합 거리 twin은 0.032다.
이미 만든 시트는 같은 값을 직접 지정하고 팔레트를 다시 뽑아야 바뀐다. 아래 미리보기 순서를 따른다.
tool·hoe·attack·slash는 가장 넓은 자세와 비교해 폭이 85% 미만이면서 면적이 88% 미만이거나 색이 10% 넘게 사라진 경우를 표시한다. 색이 35% 넘게 사라진 경우도 표시한다.
도구가 세워지거나 가려진 경우에도 경고가 나올 수 있다. 전부 빠지면 비교 기준이 없어 잡지 못할 수 있다.

### 새 설정과 재추출

`--sheet`는 새 이름만 받는다. 경로는 -C로 정한 작업공간 기준이고 입력을 에셋 폴더로 복사한다.
배경은 `background: "flood"`일 때만 새 방식으로 분리한다. 기존 설정에는 이 값을 임의로 추가하지 않는다.
명시한 mask PNG, 투명도가 있는 그림의 알파, 테두리에서 시작한 색 채움 순으로 우선한다.
불투명한 그림의 갇힌 배경이나 그림자를 지운 곳은 [왼쪽, 위, 폭, 높이]로 출력한다.
배경과 같은 단색 의상도 모양에 따라 지워질 수 있다. 모호하면 [외부 마스크](extras.md)를 쓴다.
`sheets[].grid`는 "행x열", `boxes`는 [[x,y,w,h], …]다. 한 칸에 떨어진 조각도 포함한다.
사물은 가장 큰 높이에 맞춘다. 작은 씨앗과 큰 작물은 한 배율로 처리하므로 1배 도트는 exact를 권한다.
`--exact`는 이진 알파와 불투명 색 256개까지 받는다. 색 보정·배경 추정·크기 변경 없이 칸을 보존하고
출력 셀에 빈 테두리를 붙인다. 투명 칸의 보이지 않는 RGB는 보존하지 않는다. 자동 분할 대신 기본 한 칸이다.
키와 발 위치는 첫 장이 기준이다. 걷기·달리기는 stride로 표시한다.
발과 하체 중앙의 변화가 다르거나 도구 동작에서 발이 2px 이내로 움직이면 자세 변화 후보로 표시한다.
이때는 자동으로 shift 수정을 권하지 않는다. 발 중심은 최하단 불투명 칸의 평균이므로 지면에 닿은 도구도 포함한다.
몸통은 상단에서 32~62% 높이의 색 분포를 본다. 팔이나 소품이 가릴 때도 수치가 달라진다.
`--no-write`는 새로 추출할 결과를 예측한다. 편집한 프레임은 hashes와 비교한다.
`--only walk`는 모든 시점, `--only walk.front`는 앞모습만 바꾼다. 새 설정의 전체 색을 교체할 때는
`--palette --no-write`로 먼저 바뀔 글자와 색을 보고, 원본을 보관한 뒤 `--palette --force --accept`로 다시 뽑는다.

### 시트 한 장으로 시작하는 순서

먼저 [한 쪽 안내](../SKILL.md)를 따른다. 새 인물은 작업공간에 poses.png를 두고
`pxa trace scout --sheet poses.png --actions idle:2,walk:6,tool:4 -C <work>` 다음에
`pxa build scout -C <work>`로 출력한다. 아래는 직접 설정할 때만 필요하다.

| 순서 | 실행과 설정 | 볼 그림 수 |
|---|---|---|
| 1. 준비 | `pxa init <work>` 후 `<work>/assets/<id>/`를 만들고 `poses.png`와 아래 `trace.json`을 넣는다. 원화에서 직립 키와 피부색을 한 번 잰다. | 원화 1장 |
| 2. 변환 | `pxa trace <id> -C <work>`로 글자 프레임과 색을 만든다. `standing`은 직립 자세의 머리끝부터 발끝까지 잰 값, `height`는 게임에서의 키다. 자세마다 키를 바꾸지 않는다. | 0장 |
| 3. 검사 | `pxa check <id> -C <work>`의 게이트와 S1~S11을 읽는다. 눈 후보 수와 첫 미검출, 색 침범 위치를 확인한다. 각 지표에서 가장 나쁜 장의 좌표와 측정값은 `--json`으로 본다. | 0장 |
| 4. 판정 | 아래 두 `look` 명령으로 실제 크기에서 자세와 소품을 보고, 확대본에서 얼굴·장화·지목된 장과 직전 장을 확인한다. `--frames`에는 실제 클립과 번호를 넣는다. | 비교판 2장 |
| 5. 출력 | `pxa build <id> -C <work>` 후 `<work>/build/out/<id>/`의 색상·법선 PNG와 manifest를 확인한다. 작업공간에 Unity 출력 설정이 있으면 그 경로로 쓰므로 먼저 확인한다. | 0장 |

첫 자세가 대기, 다음 여덟 자세가 걷기인 예다. 실제 시트에 맞춰 `from`과 `count`를 바꾼다. 번호는 맨 위 줄 왼쪽이 0이고 한 줄 안에서 오른쪽으로 증가한다.

```json
{
  "height": 64, "colours": 24, "ground": "#00b140",
  "pixelArt": true, "skin": "#efb484",
  "sheets": [{
    "file": "poses.png", "standing": 256, "view": "side",
    "poses": [
      { "name": "idle", "from": 0, "count": 1, "loop": true },
      { "name": "walk", "from": 1, "count": 8, "fps": 10, "loop": true, "floor": "own", "steadyHead": true }
    ]
  }]
}
```

```sh
node <skills>/pxa/scripts/pxa.mjs look <id> --frames idle.side.0,walk.side.0,walk.side.2 --scale 1 --out size.png -C <work>
node <skills>/pxa/scripts/pxa.mjs look <id> --frames idle.side.0,walk.side.1,walk.side.2 --scale 4 --out detail.png -C <work>
```

- 첫 통과 기준으로 원화 1장과 결과 2장을 본다. 시트가 있으면 도구 안에서 모델을 호출하지 않는다. 배경과 인물 색이 겹치거나 손과 얼굴이 원화부터 붙었다면 시트부터 고친다.
- `steadyHead`는 시선과 표정이 일정한 작은 머리의 보행에만 쓴다. 큰 왕관이나 투구, 팔·무기가 머리를 지나가는 자세에는 끈다. 뒷모습은 별도 시트에 `view: "back"`을 지정한다. 여러 시점의 클립은 `pool: true`로 프레임을 만든 뒤 `asset.json`에 `file`과 `view`를 지정한다. [규격](spec.md#sprite)을 참고한다.
- 구르거나 쓰러지는 옆모습 시트는 원화에서 머리카락의 중간색을 하나 집어 `sheets[].turnHair`에 넣는다. 예를 들어 `"turnHair": "#6b4735"`로 지정하면 얼굴이 아래에 있거나 옆으로 누워도 이마 방향을 찾는다. 머리와 손이 붙은 장은 확대판에서 눈이 손에 찍히지 않았는지 확인한다.
- 쓰던 인물은 사본에서 전용 스타일 여부를 먼저 확인한다. 이전 기본 변환과 같은 원화·키·정렬 설정이라면 `lockFeet: true`로 접지와 중심을 보존할 수 있다. 설정을 바꾼 뒤 `pxa trace <id> --force -C <work>`는 기존 색을 유지하고 생성 대상 글자 파일을 다시 쓴다. 색까지 재추출하려면 사본에만 `--palette`를 함께 쓴다. 직접 정한 경사가 사라질 수 있다.
- 수치만으로 채택하지 않는다. 같은 동작의 좌우를 섞어 실제 크기에서 손·발·고유 표식을 먼저 판정한다. 확대본의 잘린 위치와 검사 좌표는 다르다. [공개 화면에서 정한 비교 기준](../../../Docs/Project/20_SPRITE_REVIEW.md)을 참고한다.

## Steps

```sh
P="node <skills>/pxa/scripts/pxa.mjs"
$P rig <id> --view side --anchor head     # the bare figure as text, ruler counted from the joint
$P look <id> --frames idle.side.0,idle.front.0,idle.back.0 --scale 6      # judge the px
$P look <id> adventurer --frames idle.side.0,idle.front.0                 # size and style next to the model
$P look <id> --frames walk.side.*         # a motion, frame by frame
$P build <id>                             # gates and Q1–Q13
```

1. Set `body.options`, `ramps`, `H` (adult 66 to 74, child about 48, stooped elder about 60) and look at the bare figure.
2. `rig` for each view and joint you draw at. `at` is the top left px of the drawing from that joint.
3. Draw the head first (side, front, back), then the big shape, then small layers. Look after each one at scale 6.
4. Pose the idle, then check walk and run: does cloth follow, does a drawing leave the body, does a hand vanish?
5. Key motions (attack, talk, …): `tween` and `ease` do the in-betweens. A blow = slow wind-up, 2-unit strike, hold, recovery.

## Mistakes seen before

- A drawing that covers the hands or the weapon: leave `armNear` and `handNear` out of `over`.
- Rows of unequal length, or a letter missing in `keys`: the build says which row.
- Front and back views forgotten: a game turns the character round. Draw all three.
- The same head on two people. Change skull, hair line, brow, nose and jaw, not only the colour.
- Eyes far apart or on the edge of the face in the front view: 5 to 6 px between the inner edges, one row below the middle.
- A skirt or robe as one flat triangle: break it with 2 to 4 long folds of different length and a hem that is not straight.
- Pure noise as texture. If you cannot say what a px shows, take it out.
