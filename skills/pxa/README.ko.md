# PXA로 첫 캐릭터를 Unity에 넣기

[English](README.md) · [에이전트용 한 쪽 안내](SKILL.md)

| 사용 환경 | 복사할 명령과 요청문 |
|---|---|
| ChatGPT·Codex | [밑그림에 인물 입히기](references/generators/chatgpt-codex.md) |
| Claude | [그림 도구에 맡기고 결과 확인하기](references/generators/claude-and-local-llm.md) |
| Gemini | [칸 배치 유지하기](references/generators/gemini.md) |
| ComfyUI | [로컬 서버에 밑그림 보내기](references/generators/comfyui.md) |
| 로컬 LLM | [짧은 명령과 수치로 확인하기](references/generators/claude-and-local-llm.md#small-local-models) |
| AI 없이 | [글자 프레임 편집 또는 1배 도트 가져오기](references/generators/hand-drawn.md) |

## 견본 인물로 10분 안에 시작하기

Node 22 이상과 Unity 6 프로젝트가 이미 준비된 경우의 목표 시간이다.
저장소 전체를 Unity 프로젝트와 나란히 `pixelcore` 폴더에 둔다.
Unity Package Manager에서 **Install package from disk**를 선택하고
`pixelcore/unity/com.pixelcoreunity.pxa/package.json`을 연다.
다음 명령은 **Unity 프로젝트 루트**에서 실행한다.

```sh
node ../pixelcore/skills/pxa/scripts/pxa.mjs init ArtSource/pxa --unity Art/PXA
node ../pixelcore/skills/pxa/scripts/pxa.mjs new --from human48 hero -C ArtSource/pxa
node ../pixelcore/skills/pxa/scripts/pxa.mjs build hero -C ArtSource/pxa
```

`gates 13/13`과 `Assets/Art/PXA/hero/hero.png`를 확인한다. 견본의 S8(걷기 면적 변화)과 lone-px(외딴 픽셀)는 검토용 경고다.
Unity로 돌아가 필요하면 **Assets > Refresh**를 누른다. `Assets/Art/PXA/hero` 아래 PNG를 펼쳐 스프라이트 하나를 장면에 끌어 놓는다.
같은 폴더의 대기·걷기·도구 클립을 확인한다. 카메라의 PPU와 가져오기 설정은 [Unity 안내](references/unity.md)를 참고한다.
편집 원본은 Assets 밖에 둔다. `ArtSource/pxa/build/hero.sample.png`에 1배와 4배가 함께 나온다.

## Unity 없이 새 그림으로 만들기

다음 명령은 **저장소 루트**에서 실행한다. 기존 작업공간이라면 init은 건너뛴다.

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide scout --character "an original gardener in a blue coat" --tool "a steel shovel" -C work
```

`work/build/scout.guide.png`와 함께 생성된 영문 `scout.prompt.txt`를 그대로 전달하고 결과를 `work/result.png`로 저장한다.
인물과 도구를 한국어로 설명해도 된다. 로컬 모델에는 AI가 두 설명을 영어로 옮겨 옵션에 넣도록 한다.
[ChatGPT](references/generators/chatgpt-codex.md)·[Gemini](references/generators/gemini.md)용 한국어 요청문은 미시험이다.

[ComfyUI 설치와 모델](references/generators/comfyui.md)이 준비돼 있으면 아래 명령 하나로 결과까지 받을 수 있다.
칸별 인물 수, 노란 막대, 글자 후보를 검사하고 실패하면 같은 서버에서 다음 시드로 총 세 번까지 시도한다.

```sh
node skills/pxa/scripts/pxa.mjs extras comfy build/scout.guide.png --prompt build/scout.prompt.txt --out result.png --folder ComfyUI --seed 21 --tries 3 -C work
```

결과를 확인한 뒤 도트로 변환한다.

```sh
node skills/pxa/scripts/pxa.mjs trace scout --sheet result.png --guide build/scout.guide.json -C work
node skills/pxa/scripts/pxa.mjs build scout -C work
```

`work/build/out/scout`에 PNG와 JSON이 생긴다. `work/build/scout.sample.png`와 경고가 나온 자세를 확인한다.
수정은 `work/assets/scout/frames`에서 글자를 바꾼 뒤 다시 빌드한다. 재추출 전에는 `trace scout --no-write -C work`로 변경점을 확인한다.
Unity로 내보내려면 위에서 만든 Unity 작업공간 경로를 work 대신 사용한다.

![요리사, 해적, 로봇, 고양이 귀 마법사와 농부 할머니의 보행과 도구 사용](cast.png)

[FLUX.2 klein 4B fp8](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B) 모델(Apache-2.0)로 생성한 자세를 PXA로 변환한 결과다.
도구 끝과 손잡이가 자세마다 달라질 수 있어 각 자세를 확인한다.

## 제작 시험

각 방법은 한 번씩만 시험했다. 1차는 농부와 작물, 2차는 낚시꾼과 물고기다. 점수는 PM의 주관적 평가다.
시간은 실행 기록 기준 근삿값이다. 입력 토큰은 캐시 조회와 기록을 포함하며 과금량이나 요금제 한도를 뜻하지 않는다.

| 차수 | 모델 (medium) | 방법 | 시간 | 입력 토큰 | PM / 10 |
|---|---|---|---|---:|---:|
| 1 | Claude Sonnet 5.6 | 직접 그리기 | 4분 16초 | 1,842,765 | 6 |
| 1 | GPT-6.2 Sol | 직접 그리기 | 6분 56초 | 1,121,299 | 7 |
| 1 | GPT-6.2 Sol | 자세 그림 → trace | 8분 38초 | 2,027,381 | 8.5 |
| 2 | Claude Sonnet 5.6 | 직접 그리기 | 4분 2초 | 1,031,456 | 7 |
| 2 | GPT-6.2 Sol | 코드로 1배 도트 → exact | 16분 38초 | 4,950,486 | 8 |

## 한계와 권리

- 직접 그리거나 이번 작업용으로 생성한 독창적인 자세 그림만 사용한다. 남의 그림과 게임 캡처는 입력하지 않는다.
- 옆모습은 오른쪽을 향한다. 앞과 뒤도 지원한다. 실제로 겹쳐 가려진 점은 정확히 복원할 수 없다.
  도구를 세우면 폭 경고가 나올 수 있고 모든 자세에서 빠지면 놓칠 수 있다.
  배경과 옷 색이 비슷할 때는 테두리를 확인한다. [세부 조정](references/drawing.md)
- 게이트 실패는 출력을 막는다. 품질 지표는 수정 권고다. exact는 이진 알파와 불투명 색 256개까지 받는다.
- 기본 인물 제작에는 Node만 필요하다. 외부 생성기의 [라이선스](references/generators/licenses.md)와 업로드 대상 서버를 확인한다.
  요금제별 제작 가능 수량은 측정하지 않았다.
- [Shikhar의 pixelcore](https://github.com/xikhar/pixelcore)에서 출발한 독립 MIT 포크다.
  공식 후속판이 아니다. [MIT 고지](../../LICENSE)를 유지하고 [원본 변경 기록](../../UPSTREAM.md)을 참고한다.
