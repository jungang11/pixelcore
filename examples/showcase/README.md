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

`skyport/build/out/`에 색상·법선 PNG와 JSON이 생깁니다. 인물과 아이템의 `asset.json`은 재생 순서와 속도, `frames/`는 한 글자당 한 픽셀을 정합니다. 색은 `styles/`에서 바꿉니다.

[장면 합성 안내](scene/README.md)를 따라가면 배경과 효과를 포함한 6초 분량의 PNG 200장을 Node.js로 만들 수 있습니다. [첫 화면 GIF](../../skills/pxa/showcase.gif)는 FFmpeg로 2배 확대하고 인코딩했습니다. [동작과 아이템 모음](../../skills/pxa/showcase.png)은 별도로 배치했습니다.

## 제작 과정

첫 판은 GPT-6.3 Astra (high)로 작업하며 Codex의 이미지 생성 도구로 5장을 만들었습니다. 이미지 모델의 세부 버전은 확인할 수 없었습니다. 자세와 아이템 시트를 PXA `trace`로 변환했습니다.

세 번째 판에서는 첫 판을 참조해 Codex 이미지 생성으로 14장을 더 만들었습니다. 수리공과 딱정벌레는 녹색 바탕에서 전신 자세를 분리하고 크기와 색을 맞춘 뒤 PXA `trace --exact`로 글자 프레임을 추출했습니다. 생성 원본 없이 아래 동작을 빌드할 수 있습니다.

| 에셋 | 동작별 장수 | 수정한 부분 |
|---|---|---|
| 수리공 | 대기 8 · 출발 8 · 달리기 8 + 중간 자세 8 · 가로치기 8 · 올려치기 8 · 내려찍기 8 · 복귀 4 · 회피 8 | 얼굴의 눈과 렌치 외곽선을 손보고 발 위치와 착지 순서를 조정했습니다. |
| 딱정벌레 | 대기 8 · 걷기 8 · 내려찍기 8 · 피격 3 | 등딱지와 톱니를 기준으로 자세를 정렬했습니다. 대기와 걷기에서 톱니와 태엽 손잡이의 회전을 따로 처리했습니다. |
| 조종사 | 대기 8 · 이륙 6 · 비행 8 · 착지 7 | 첫 판의 머리에 날개, 발과 목도리를 그려 붙인 두 번째 판의 동작을 유지했습니다. |
| 아이템 | 단일 자세 8종 | 첫 판의 글자 프레임을 유지했습니다. |

배경은 별도로 생성한 소재 3장을 여덟 겹으로 분리해 PXA로 변환했습니다. 하늘 위에서 구름과 비행선을 움직이고 pixelcore 0.4.0의 조명 계산을 비행선과 부두에 적용했습니다. 부두 깃발의 투명한 점은 글자 프레임에서 메웠습니다.

GIF에서는 딱정벌레를 좌우 반전하고 달리기의 `run`과 `stride`를 30ms마다 번갈아 보여 줍니다. 렌치 궤적, 불꽃, 내려찍기 충격, 먼지, 증기는 PXA로 만든 효과 시트 다섯 장을 사용합니다.
