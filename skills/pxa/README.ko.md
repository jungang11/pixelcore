# PXA로 첫 캐릭터를 Unity에 넣기

[English](README.md) · [에이전트용 한 쪽 안내](SKILL.md)

![여우 우편배달부와 소포, 작물 성장, 아이템과 세 시점 마을 아이](gallery.png)

| 사용 환경 | 복사할 명령과 요청문 |
|---|---|
| ChatGPT·Codex | [밑그림에 인물 입히기](references/generators/chatgpt-codex.md) |
| Claude | [그림 도구에 맡기고 결과 확인하기](references/generators/claude-and-local-llm.md) |
| Gemini | [칸 배치 유지하기](references/generators/gemini.md) |
| ComfyUI | [로컬 서버에 밑그림 보내기](references/generators/comfyui.md) |
| 로컬 LLM | [짧은 명령과 수치로 확인하기](references/generators/claude-and-local-llm.md#small-local-models) |
| AI 없이 | [글자 프레임 편집 또는 1배 도트 가져오기](references/generators/hand-drawn.md) |

## 포크 받기

[Node.js 22 이상](https://nodejs.org/)과 Git을 설치하고 프로젝트가 있는 상위 폴더에서 실행한다.

```sh
git clone https://github.com/jungang11/pixelcore.git pixelcore
node pixelcore/skills/pxa/scripts/pxa.mjs --version
```

이 안내의 기준은 PXA 0.2.0이다. 새 프로젝트는 원작 0.4.0 + PXA 패치를 쓰고 기존 고정본은 유지한다. 보존본을 쓰려면 초기화할 때 `--engine 0.3`을 붙인다. 견본과 엔진, Unity 임포터까지 쓰려면 저장소 전체를 유지한다.
CLI는 별도 패키지 설치 없이 실행된다. 에이전트에 두 스킬을 등록하려면 프로젝트 루트에서
`npx skills add ../pixelcore --skill pxa --skill pixelcore`를 실행한다. 아래 예제는 복제한 저장소의 CLI를 쓴다.
최상위 README의 원작 설치 명령은 원작 스킬만 받는다.

배경에 빛을 비춰 보고 싶다면 [벽돌과 유리병 예제](../../examples/relief/README.md)에서 시작한다.
Chrome이 있으면 Unity 없이도 기본 색과 좌우 조명을 한눈에 비교할 수 있다.

## 견본 인물로 시작하기

Unity 6.3(6000.3) 이상 프로젝트를 준비한다. PNG와 JSON만 필요하면 [Unity 없이 만들기](#unity-없이-새-그림으로-만들기)로 건너뛴다.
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

직접 저장하는 대신 [ComfyUI 설치와 모델](references/generators/comfyui.md)을 쓸 때는 result.png가 없는 상태에서 아래 명령을 실행한다. ComfyUI는 현재 셸 기준 설치 폴더로 바꾼다.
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

## 이런 것을 만들 수 있다

맨 위 그림의 출처는 다음과 같다.

- 여우 줄은 GPT-6.2 Sol medium이 글자 프레임으로 직접 그린 여우와 소포 세 종류다.
- 그 아래 줄은 FLUX.2 Klein 4B fp8(Apache-2.0)로 만든 시트를 PXA로 변환한 결과다.
  작물·아이템은 문장으로 생성해 [일부를 손봤고](references/generators/comfyui.md#objects-from-a-plain-sheet), 마을 아이는 시점마다 밑그림 한 장을 썼다.

![요리사, 해적, 로봇, 고양이 귀 마법사와 농부 할머니의 보행과 도구 사용](cast.png)

[FLUX.2 klein 4B fp8](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B) 모델(Apache-2.0)로 생성한 자세를 PXA로 변환한 결과다.
도구 끝과 손잡이가 자세마다 달라질 수 있어 각 자세를 확인한다.

## 제작 시험

각 행은 한 번의 시험이다. 1차는 농부와 작물, 2차는 낚시꾼과 물고기, 3차는 두 발로 걷는 여우 우편배달부와 소포 세 종류다. 점수는 PM의 주관적 평가다.
시간은 PM이 측정했다. 입력 토큰은 캐시 조회와 기록을 포함하며 과금량이나 요금제 한도를 뜻하지 않는다.

| 차수 | 모델 (medium) | 방법 | 시간 | 입력 토큰 | PM / 10 |
|---|---|---|---|---:|---:|
| 1 | Claude Sonnet 5.6 | 직접 그리기 | 4분 16초 | 1,842,765 | 6 |
| 1 | GPT-6.2 Sol | 직접 그리기 | 6분 56초 | 1,121,299 | 7 |
| 1 | GPT-6.2 Sol | 자세 그림 → trace | 8분 38초 | 2,027,381 | 8.5 |
| 2 | Claude Sonnet 5.6 | 직접 그리기 | 4분 2초 | 1,031,456 | 7 |
| 2 | GPT-6.2 Sol | 코드로 1배 도트 → exact | 16분 38초 | 4,950,486 | 8 |
| 3 | GPT-6.2 Sol | 글자 프레임 직접 제작, 이미지 생성 도구 미사용 | 11분 43초 | 3,825,043 | 8.5 |

별도 [로컬 모델 시험](references/generators/claude-and-local-llm.md#small-local-models)에서는 qwen3.5:4b(3.3GB, Apache-2.0)가
한국어 부탁 5개를 모두 보정 후 쓸 수 있는 설정으로 바꿨다. GPU가 바쁜 상태에서 첫 건은 102초, 모델을 읽은 뒤에는 건당 약 1초였다.
그림 생성 시간은 제외했다.

## 이슈와 기여

[이슈](https://github.com/jungang11/pixelcore/issues)에 CLI 버전, 운영체제, 최소 재현 명령과 예상 결과를 적는다.
개인 경로와 민감한 자료는 뺀다. 변경을 제안할 때는 관련 테스트를 추가하고 `node tools/check-public.mjs`를 실행한다.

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
