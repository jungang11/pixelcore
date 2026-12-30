# 원작 pixelcore 0.4.0 + PXA 패치

## 프로젝트 단위 선택

처음 고정하는 프로젝트는 기본으로 `0.4.0+pxa.9`를 사용한다. [동지 관측소](../../../examples/solstice/README.md)에서 층 분리, 조명, 연기와 노멀을 확인할 수 있다.
새 폴더는 `pxa init work04`로 만든다. 보존본이 필요하면 `--engine 0.3`을 붙인다. 기존 프로젝트는 복사본에서 `pxa init work04 --engine 0.4 --update-engine`으로 전환한 뒤 다시 빌드해 비교한다. 0.3으로 돌아갈 때는 같은 명령에 `--engine 0.3`을 쓴다.
일반 `init`, `engine status`, `engine update`는 프로젝트에 기록한 계열을 유지한다. 고정본 조립에 원작 0.4와 보존본 0.3이 모두 필요하다. [패치 적용 방식](../engine-0.4/README.md)을 참고한다.

## 불과 연기를 투명 시트로 만들기

저장소 루트에서 빈 작업 경로를 지정한다. 아래 PowerShell 예제는 기존 `effects` 스타일을 복사한다.

```powershell
node skills/pxa/scripts/pxa.mjs init work04
Copy-Item examples/vfx/styles/effects.json work04/styles/
New-Item -ItemType Directory work04/assets/fx_burst04
Copy-Item skills/pxa/references/fx_burst04.json work04/assets/fx_burst04/asset.json
node skills/pxa/scripts/pxa.mjs build fx_burst04 -C work04
```

[예제](fx_burst04.json)의 `ignite` 11장과 `smoke` 23장이 `work04/build/out/fx_burst04/`에 PNG 한 장과 기존 VFX 형식의 JSON으로 나온다.
`work04/build/fx_burst04.sample.png`에서 확대해 확인한다.

- `kind: "matter04"`인 레이어만 0.4.0의 `createMatter`로 계산한다. 단발 애니메이션 전용이며 `material`은 `fire` 또는 `smoke`, `radius`는 2~32 px(기본 7)다.
- 불은 36틱, 연기는 152틱의 움직임을 지정한 프레임 수에 맞춰 추출한다. `fps`로 재생 속도를 정한다. `at`은 피벗에서 오른쪽과 위쪽으로 이동할 정수 쌍이다. 위쪽 여백을 충분히 둔다.
- 원작의 입자 위치와 온도를 PXA가 밀도와 함께 읽어 `ramp`로 칠한다. 원작의 화면 조명과 후처리는 포함하지 않는다. 레이어끼리 물질이 섞이지 않는다.
- 이 예제 명령에서 고정 엔진은 `0.4.0+pxa.9`다. 선택 기능은 옆의 `skills/pixelcore/assets/engine`도 사용하고 그 해시를 입력 해시에 포함한다. 그대로 재현하려면 도구와 원작 버전도 함께 고정한다.

## 브라우저 없이 원작 장면 확인하기

저장소 전체가 필요하다. UPM 패키지에는 원작 미리보기 스크립트가 없다.

```sh
node skills/pixelcore/scripts/new-project.mjs chime04 --example chime
node skills/pixelcore/scripts/preview.mjs chime04/main.js --out chime04/look.png
```

Windows, Node 24에서 640×360 한 장을 세 번 저장하는 데 각각 5.11초, 4.99초, 4.89초가 걸렸다. 프로세스 시작부터 종료까지 측정했다.
간접광은 중간 품질로 한 번만 계산하므로 최종 GPU 결과와 차이가 날 수 있다. PXA의 레이어 분리 장면 빌드는 계속 보존본을 사용한다.
