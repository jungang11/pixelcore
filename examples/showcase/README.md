# 구름 위의 항구

비행선 수리공이 구름 위 부두를 달려 태엽 딱정벌레를 향해 렌치를 가로로 휘두르고, 올려치고, 내려찍습니다. 동료 조종사는 날아올라 자리를 피합니다.

## 다시 빌드하기

Node.js 22 이상에서 이 폴더를 저장소 루트의 새 폴더 `skyport`로 복사한 뒤 저장소 루트에서 실행하세요. 이미지 생성 도구와 생성 원본은 필요 없습니다.

```sh
node skills/pxa/scripts/pxa.mjs init skyport
node skills/pxa/scripts/pxa.mjs build mechanic -C skyport
node skills/pxa/scripts/pxa.mjs build pilot -C skyport
node skills/pxa/scripts/pxa.mjs build beetle -C skyport
node skills/pxa/scripts/pxa.mjs build parts -C skyport
```

`skyport/build/out/`에 색상·법선 PNG와 JSON이 생깁니다. `assets/`의 각 폴더에서 `asset.json`은 재생 순서와 속도, `frames/`는 한 글자당 한 픽셀을 정합니다. 색은 `styles/`에서 바꿉니다.

## 제작 과정

- GPT-6.3 Astra (high)로 작업하며 Codex의 이미지 생성 도구로 5장을 만들었습니다. 이미지 생성 모델의 세부 버전은 도구에서 확인할 수 없었습니다.
- 수리공의 이동과 공격 두 장은 배율을 맞춰 합쳤습니다. 보스 한 장은 오른쪽을 향하게 뒤집고, 조종사와 아이템 한 장은 둘로 나눴습니다. 배경색을 걷어 내고 PXA `trace`로 글자 프레임을 얻었습니다.
- 달리기의 발 순서와 높이, 공격의 뒷발 기준점, 렌치와 장비의 외곽선, 보스 눈의 청록색을 조정했습니다. [부두 배경](harbor.png)은 생성 그림을 480×270으로 줄이고 디더링 없이 64색으로 제한했습니다.
- [GIF](../../skills/pxa/showcase.gif)와 [모음 그림](../../skills/pxa/showcase.png)은 빌드한 시트로 따로 합성했습니다. GIF에서는 보스를 왼쪽으로 뒤집고 타격 궤적·불꽃·먼지와 이동 타이밍을 더했습니다. 위 명령의 출력 범위는 네 에셋의 시트와 JSON입니다.
