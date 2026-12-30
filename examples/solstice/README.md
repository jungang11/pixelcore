# 동지 관측소

![노을과 천문대](solstice.gif)

원작 pixelcore 0.4.0 + PXA 패치로 코드만으로 그린 480×270 배경이다. 그림 파일을 입력으로 쓰지 않는다. 첫 화면은 좌우 48 px씩 스크롤할 수 있고 열기구·새 떼·물의 반짝임·굴뚝 연기가 4초마다 반복된다.

## 빌드

Node 22 이상과 Chrome 또는 Edge가 필요하다. 저장소 루트의 PowerShell에서 새 작업 폴더를 쓴다.

```powershell
node skills/pxa/scripts/pxa.mjs init work04
Copy-Item examples/solstice work04/assets/solstice -Recurse
$env:PX_GPU = 'vulkan'
node skills/pxa/scripts/pxa.mjs build solstice -C work04
node skills/pxa/scripts/pxa.mjs preview solstice -C work04
```

브라우저나 GPU를 찾지 못하면 `node skills/pxa/scripts/pxa.mjs doctor`로 확인한다. 기존 0.3 작업 폴더에서는 [새 프로젝트를 따로 만든다](../../skills/pxa/references/pixelcore-04.md). 출력은 `work04/build/out/solstice/`에 있다. 미리보기 GIF는 FFmpeg가 있을 때 생성된다. 이 페이지의 GIF는 48프레임의 층을 중앙에서 좌우 3 px씩 움직여 합치고 두 배로 확대했다.

## 그리는 순서

1. [main.js](main.js)의 여섯 고정층이 하늘, 산, 호수, 능선, 관측소와 앞 숲을 나눈다. `createMasonry`로 보수한 돌벽을 만들고 돔의 자오선을 따라 틈을 낸다. 경통은 원통 단면에서 밝기와 노멀을 계산한다. [망원경 수정 전후](../../skills/pxa/references/scenes-props.md#물건이-배경에-붙인-것처럼-보일-때)를 참고한다.
2. 계단에는 `light: { ramp: true }`를 주고 벽과 단풍에는 각각의 색상표를 지정한다. 등불 3개와 창문 5개의 광원이 이 표면을 비춘다. `createLobes`와 `rise`로 만든 연기는 경로를 따라 퍼진다.
3. [asset.json](asset.json)의 이동 요소 네 개를 각자 캡처한다. 10개 층에 노멀을 붙이고 광원별 발광 영역과 위치를 내보낸다. 하늘과 일부 작은 형상은 평면 노멀이다.

## 조명을 끌 때의 한계

`halo: "runtime"`은 후광을 런타임에 맡긴다. Unity의 `PxaSceneLight`에서 개별 광원과 발광을 제어해도 이미 색에 구운 음영은 남는다. 조명 없는 색까지 필요하면 장면의 광원을 끈 상태로 별도 빌드한다. 이 예제는 파일과 매니페스트까지 확인했으며 Unity에서 가져오기와 재생은 아직 확인하지 않았다.

Unity의 기본 프리팹은 구운 색 그대로 보인다(Unlit). 벽·계단·단풍이 등불에 반응하게 하려면 `surface` 렌더러의 재질을 `Sprite-Lit-Default`로, 광원의 **Normal Map Quality**를 **Accurate**로 바꾼다. 발광 세기는 0.3 안팎에서 시작한다. 4까지 올리면 창문이 하얗게 날아간다. Unity 6000.3.5f2에서 층 10개, 노멀, 이동 요소, 광원 8개와 양 끝 스크롤을 확인했다.
