# 벽돌과 유리병에 빛 비춰 보기

왼쪽부터 **기본 색 → 왼쪽 위에서 비춘 모습 → 오른쪽 위에서 비춘 모습**이다.
가운데 병의 밝은 면과 벽돌의 밝은 모서리가 어느 쪽으로 옮겨 가는지 보자.

![같은 선반에서 빛이 오는 쪽으로 병과 벽돌의 밝은 면이 바뀐다](compare.png)

노멀 맵은 픽셀마다 표면이 향하는 쪽을 색으로 기록한 그림이다.
빌드할 때 이 그림을 추가해도 원래 색 PNG는 그대로다.
[비교 스크립트](compare.mjs)가 그 색을 왼쪽에 놓고, 두 방향에서 빛을 비췄을 때의 밝기를 계산해 옆에 붙인다.
이 예제는 112×72 장면을 3배로 보여 준다. Unity의 조명과 그림자까지 재현하지는 않는다.

## 직접 만들기

Node.js 22 이상과 Chrome을 준비한다. 저장소 루트에서 PowerShell로 실행한다.
Chrome 경로가 다르면 첫 줄을 바꾼다.

```powershell
$env:CHROME = "$env:ProgramFiles/Google/Chrome/Application/chrome.exe"
$env:PX_GPU = "vulkan"
$work = Join-Path $env:TEMP ("pxa-" + [guid]::NewGuid())
node skills/pxa/scripts/pxa.mjs init $work
Write-Host "작업 폴더 $work"
Copy-Item examples/relief/shelf "$work/assets/" -Recurse
node skills/pxa/scripts/pxa.mjs build shelf -C $work
node examples/relief/compare.mjs $work
Invoke-Item "$work/build/compare.png"
```

## 높이로 노멀 만들기

복사한 `$work/assets/shelf/main.js`의 import 목록에 `formHeight`를 더한다.
`bricks`에서 `formBevel(block)`을 아래 식으로 바꾼다. `"normal": ["bricks", "surface"]`는 유지한다.

```js
formHeight(formFlat(), { height: (u, v) => 2 * Math.sin(u * 0.8), depth: 0 })
```

가로 좌표에 따라 높이가 바뀌어 세로 골이 생긴다. `depth: 0`은 층 순서를 유지한다.
높이 배열에서 읽을 때는 양옆과 위아래도 조회하므로 범위 밖 좌표는 가장 가까운 끝 칸으로 맞춘다.

```powershell
node skills/pxa/scripts/pxa.mjs build shelf -C $work
node examples/relief/compare.mjs $work
```

`$work/build/compare.png`에서 좌우 조명에 따라 벽의 밝은 줄이 옮겨 가는지 본다.

## 한 층만 고르거나 끄기

출력된 `$work/assets/shelf/asset.json`에서 `"normal": ["bricks", "surface"],` 줄을 고치고 **build**만 다시 실행한다.

- 줄을 지우면 기본값인 꺼짐으로 돌아간다. `[]`나 `false`는 쓸 수 없다.
- `"normal": ["surface"],`로 바꾸면 선반과 병만 선택한다. 벽돌만 고르려면 `["bricks"]`를 쓴다.
- [다른 장면](../../skills/pxa/references/scenes-props.md)에서는 빌드 결과의 `layers[].id` 중 정적 층과 움직이는 물체를 하나 이상 중복 없이 고른다. 분할된 층은 분할 후 이름을 쓴다. 효과와 조명 변화는 고를 수 없다.

`$work/build/out/shelf/`에서 `shelf.pxa.json`을 열면 각 색 그림의 `textures[].normal`에 노멀 파일명과 SHA-256이 들어 있다.

| 층 | 색 그림 | 선택했을 때 추가되는 그림 |
|---|---|---|
| 벽돌 | `shelf__bricks.png` | `shelf__bricks__normal.png` |
| 선반과 병 | `shelf__surface.png` | `shelf__surface__normal.png` |

선택을 풀면 JSON에서 연결이 사라진다. 기존 노멀 PNG와 비교 그림은 남으니 현재 설정은 JSON으로 확인한다.
비교 스크립트는 두 층을 모두 선택했을 때만 쓴다. 처음 상태로 다시 해 보려면 위 명령을 처음부터 실행해 새 폴더를 만든다.

## Unity에서 확인하기

[Unity 연결 안내](../../skills/pxa/references/unity.md)에 따라 패키지를 설치하고 `$work/build/out/shelf` 폴더째 `Assets` 아래에 복사한다.
URP 2D 씬에 생성된 프리팹을 놓고 두 SpriteRenderer의 Material을 `Sprite-Lit-Default`로 바꾼다.
Spot Light 2D를 병 왼쪽에서 오른쪽으로 옮겨 본다. 변화가 없으면 아래를 확인한다.

1. 광원의 범위가 선반에 닿는지, **Target Sorting Layers**에 두 렌더러의 **Sorting Layer**가 포함됐는지 본다.
2. **Normal Map Quality**를 **Accurate**로 설정한다. 색 스프라이트의 보조 텍스처 `_NormalMap`에 해당 층의 노멀 PNG가 연결됐는지 본다.
3. 위아래가 뒤집혀 보이면 녹색 채널을 다시 뒤집지 않았는지 확인한다. 이 출력은 빨강이 오른쪽(+X), 초록이 위쪽(+Y)이다.

이 장면은 고정 엔진 `0.3.0+pxa.9`를 쓴다. [0.4.0 선택 기능](../../skills/pxa/references/pixelcore-04.md)은 단발 불·연기 효과와 원작 장면 미리보기에 설명돼 있다.

[예제 라이선스(MIT)](../LICENSE) · [원작 고지](../../LICENSE)
