# 선택 설치와 외부 마스크

PXA의 시트 분리와 검사는 Node만 쓴다. 원본은 직접 그리거나 이번 작업을 위해 생성한 자세 그림만 쓴다.
먼저 기본 분리를 사용한다. 색이 서로 겹쳐 떨어지지 않는 경우만 아래 경로를 고려한다.

## 외부 프로그램 규약

프로그램에 입력 PNG 경로와 새 출력 PNG 경로를 인자 두 개로 준다. 성공하면 종료 코드 0과 원본 크기의 PNG를 남긴다.
불투명 회색조 이미지에서 128 이상이 전경이고 127 이하는 배경이다. 투명 픽셀이 있으면 알파에 같은 기준을 쓴다.
여러 시점은 같은 순서로 마스크 파일명을 쉼표로 연결한다. 잘못된 크기는 오류다. 마스크는 색을 공급하지 않는다.
PXA는 설정 파일의 명령을 실행하지 않는다. 사용자가 먼저 프로그램을 실행하고 그 출력 경로만 넘긴다.
[ComfyUI 연결](generators/comfyui.md)은 밑그림을 보내 자세 시트를 받는다. 마스크를 만드는 경우에는 위 규약을 쓴다.

```sh
my-mask work/poses.png work/mask.png
node skills/pxa/scripts/pxa.mjs trace scout --sheet poses.png --mask mask.png --actions idle:2,walk:6,tool:4 -C work
```

## matte

일러스트 인물의 전경 마스크를 만드는 CPU용 선택 도구다. 단순한 그라데이션과 작은 픽셀은 기본 분리가 더 정확할 수 있다.
설치와 제거는 --yes가 있어야 실행된다. 모델과 전용 가상 환경은 사용자 홈 아래 `.pxa/extras/matte`에만 둔다.
파이썬 3.11~3.13에 venv와 pip가 필요하다. Windows는 python, macOS와 Linux는 python3를 사용한다.
공개 wheel이 있는 Windows x64, Apple Silicon(macOS 14 이상), Linux x64·arm64가 대상이다.
모델 약 176MB와 플랫폼별 패키지를 합쳐 약 230MB를 받는다. GPU가 필요 없으며 입력 파일은 전송하지 않는다.
기존 파일을 덮어쓰지 않는다. 설치가 중단됐다면 상태를 확인하고 전용 폴더만 remove한 뒤 다시 시도한다.

```sh
node skills/pxa/scripts/pxa.mjs extras list
node skills/pxa/scripts/pxa.mjs extras status
node skills/pxa/scripts/pxa.mjs extras install matte
node skills/pxa/scripts/pxa.mjs extras install matte --yes
node skills/pxa/scripts/pxa.mjs extras run matte poses.png mask.png -C work
node skills/pxa/scripts/pxa.mjs trace scout --sheet poses.png --mask mask.png --actions idle:2,walk:6,tool:4 -C work
node skills/pxa/scripts/pxa.mjs extras remove matte --yes
```

## 출처와 재배포

- [SkyTNT anime-seg 모델 카드](https://huggingface.co/skytnt/anime-seg)와 [고정한 ONNX 가중치](https://huggingface.co/skytnt/anime-seg/blob/493cb60893f47441b26ec4fb9a306bce9e342982/isnetis.onnx)는 [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) 조건으로 상업 이용이 가능하다. 재배포 시 라이선스 사본, 기존 고지와 변경 표시 의무 등을 확인한다. PXA는 가중치를 동봉하지 않는다.
- 가중치 SHA-256은 `f15622d853e8260172812b657053460e20806f04b9e05147d49af7bed31a6e99`이다. 설치와 추론 전 검사한다.
- [공식 추론 예시](https://github.com/SkyTNT/anime-segmentation/blob/main/inference.py)의 RGB 입력과 정사각 패딩을 따른다.
- [ONNX Runtime](https://pypi.org/project/onnxruntime/1.24.4/)은 MIT, [NumPy](https://pypi.org/project/numpy/2.2.6/)는 BSD 계열, [Pillow](https://pypi.org/project/pillow/12.2.0/)는 MIT-CMU다. 간접 의존성과 포함된 제3자 라이선스도 각 배포본에서 확인한다. [설치 목록](../extras/matte-lock.txt)에 PyPI wheel별 버전과 SHA-256을 고정했다.
- [BRIA RMBG 1.4 모델 카드](https://huggingface.co/briaai/RMBG-1.4)는 상업 이용에 별도 계약을 요구하므로 제외했다.
