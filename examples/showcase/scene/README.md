# 구름 위의 항구 합성용 레이어

저장소 루트에서 Node.js 22 이상으로 실행한다. 생성 그림이나 브라우저가 필요 없다. 원작 0.4.0의 `gfx/shade.js`에서 `lightModel`과 `shownHex`를 호출해 구름의 밝고 어두운 면, 깊이에 따른 대기색과 부두 윗면의 햇빛·그림자 색을 계산한다. 구름의 높이와 가림, 부두의 그림자 위치는 장면 코드에서 구한다. P18·P19 없이 앞뒤를 별도로 그리는 CPU 장면이다.

## 배경과 시트 만들기

아래 PowerShell 명령에서 `$out`은 새 폴더다. 원본 소스의 상대 경로를 유지하려면 장면 스크립트는 저장소에서 실행한다.

```powershell
$out = Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString())
node examples/showcase/scene/harbor.mjs "$out/layers"
Copy-Item examples/showcase "$out/work" -Recurse
node skills/pxa/scripts/pxa.mjs init "$out/work"
node skills/pxa/scripts/pxa.mjs build fx_wrench fx_metal fx_slam fx_dust fx_steam -C "$out/work"
```

`harbor.mjs`에 `--still`을 덧붙이면 첫 장만 만든다. `effects.mjs`는 에셋 입력을 다시 만드는 도구다. `node examples/showcase/scene/effects.mjs "$out/source"`로 빈 경로에 `assets/fx_*/asset.json`을 생성한다. 이미 있는 파일에 덮어쓰지 않는다. 빌드에는 예제의 `styles/parts.json`이 필요하다. 연기와 먼지는 타원체를 겹친 높이에서 명암을 얻고, 글자 프레임으로 저장해 PXA의 기존 `draw` 레이어로 만든다.

## 합성 순서

1. 480×270, 왼쪽 위가 (0, 0), 아래로 +y. 20 fps, 50 ms 간격으로 000~119까지 120장, 6초 뒤 000으로 돌아간다. `layers/back-000.png`부터 `back-119.png`까지 한 장씩 원점에 놓는다.
2. 부두 윗면은 y=213~222다. 인물의 발바닥 기준선은 **y=218**이고, 접지 그림자와 인물, 딱정벌레, 이펙트를 이 순서로 넣는다. 960×540으로 보여 줄 때는 합성한 뒤 최근접 이웃으로 2배 확대한다.
3. `layers/front.png`를 원점에 덮는다. y=223부터 나무 옆면, 기둥, 사슬과 깃발이 인물 앞을 가린다. `layers/full-000.png` 등은 인물을 넣기 전의 확인용 합성본이다.

## 타격과 증기

`work/build/out/<id>/<id>.png`의 칸은 옆의 `<id>.pxa.json`에서 `animations[].frames[].sprite`를 `sprites[].name`에 연결해 `rect`대로 자른다. 각 칸의 왼쪽 위를 **장면 기준점에서 아래 표의 피벗을 뺀 좌표**에 둔다. 모든 클립은 오른쪽을 바라보고 20 fps로 한 번 재생한다. 첫 장에 큰 모양이 나오므로 접촉 시점에 첫 장을 맞춘다.

| 시트 | 클립 | 프레임 | 길이 | 피벗 (px) | 장면 기준점 |
|---|---|---:|---:|---|---|
| fx_wrench | sweep | 8 | 400 ms | 70,70 | 가로 휘두르기 손목 |
| fx_wrench | lift | 8 | 400 ms | 70,70 | 올려치기 손목 |
| fx_wrench | slam | 8 | 400 ms | 70,70 | 내려찍기 손목 |
| fx_metal | hit | 8 | 400 ms | 62,62 | 렌치와 금속이 닿은 곳 |
| fx_slam | impact | 10 | 500 ms | 84,64 | 렌치가 부두에 닿은 점, y=218 |
| fx_dust | run | 8 | 400 ms | 61,34 | 발을 뗀 자리, y=218 |
| fx_steam | vent | 12 | 600 ms | 44,108 | 등껍질 배기구 |

궤적과 증기는 해당 물체를 따라 움직인다. 달리기 먼지와 내려찍기 충격은 시작 위치에 둔다. 반대 방향은 잘라낸 칸을 좌우 반전하고 피벗 x를 칸 너비에서 뺀다.
