# PXA · Unity용 도트 제작 도구

[English](README.md) · [시작 안내](../skills/pxa/README.ko.md) · [AI 에이전트용 안내](../skills/pxa/SKILL.md) · [플레이할 수 있는 Unity 샘플](../unity-sample/README.md) · [원작 pixelcore README](../README.md)

게임에 바로 쓸 도트를 만들고 Unity에 넣는 도구입니다. 움직이는 캐릭터, 이펙트, 아이템, 여러 겹의 배경을 만들 수 있습니다.
쓰던 AI로 만들어도 되고, 로컬 모델이나 AI 없이도 만들 수 있습니다.

![구름 위 부두에서 비행선 수리공이 태엽 딱정벌레에 렌치 3연타를 날리는 장면](../skills/pxa/showcase.gif)

**구름 위의 항구** · 비행선 수리공이 렌치를 세 번 휘두르고 태엽 딱정벌레의 반격을 피합니다. Codex에서 전신 자세와 배경 소재를 생성하고 PXA `trace`와 `build`로 변환했습니다. 배경 여덟 겹에 pixelcore 0.4.0의 조명과 PXA 효과 시트 다섯 장을 더했습니다. [글자 프레임을 고치거나](../examples/showcase/README.md) [6초짜리 장면을 다시 만들 수 있습니다](../examples/showcase/scene/README.md).

![수리공의 렌치 공격, 날아오르는 조종사, 태엽 딱정벌레와 항구의 아이템 여덟 개](../skills/pxa/showcase.png)

![해 질 무렵의 동지 관측소와 망원경, 움직이는 열기구와 굴뚝 연기](../examples/solstice/solstice.gif)

**동지 관측소** · 원작 pixelcore 0.4.0 + PXA 패치로 코드만으로 만든 배경입니다. 구리 돔과 돌벽을 그리고, 열기구와 새 떼, 굴뚝 연기와 물빛을 따로 움직였습니다. [10개 층과 노멀 맵, 광원 8개를 만드는 법](../examples/solstice/README.md)

> **PXA는 [xikhar/pixelcore](https://github.com/xikhar/pixelcore)(MIT, © 2026 Shikhar)를 바탕으로 한 독립 포크**이며 공식 제품이 아닙니다.
> 원작 스킬과 엔진, [원작 README](../README.md)가 함께 들어 있습니다.

## 이 포크에서 더한 것

| 부분 | 하는 일 |
|---|---|
| [`skills/pxa`](../skills/pxa/README.ko.md) | 자세 그림이나 글자 프레임을 스프라이트 시트와 노멀 맵으로 바꾸고, 내보내기 전에 검사하는 명령줄 도구 |
| [`unity`](../unity/com.pixelcoreunity.pxa) | 시트, 애니메이션 클립, 이펙트, 배경을 가져오는 Unity 6.3 패키지. 그림을 다시 만들어도 연결이 유지됨 |
| [`unity-sample`](../unity-sample/README.md) | 걸어 다닐 수 있는 마을. 점프, 구르기, 대시, 3연속 베기, 이펙트 포함 |
| [`examples`](../examples/README.md) | 복사해서 고쳐 쓰는 캐릭터, 마을 사람, 이펙트, 배경 |

## 1분 만에 해 보기

[Node.js 22 이상](https://nodejs.org/)과 Git만 있으면 됩니다.

```sh
git clone https://github.com/jungang11/pixelcore.git
cd pixelcore
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs new --from human48 hero -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

`work/build/hero.sample.png`를 열면 캐릭터가 보입니다. 스프라이트 시트와 JSON은 `work/build/out/hero`에 있습니다.
Unity 프로젝트에 넣는 방법은 [시작 안내](../skills/pxa/README.ko.md#견본-인물로-시작하기)에 있습니다.

## 가진 도구에 맞게 고르기

| 사용 환경 | 안내 |
|---|---|
| ChatGPT·Codex | [밑그림에 인물 입히기](../skills/pxa/references/generators/chatgpt-codex.md) |
| Claude | [그림 도구에 맡기거나 글자 프레임 그리기](../skills/pxa/references/generators/claude-and-local-llm.md) |
| Gemini | [칸 배치를 지키며 생성하기](../skills/pxa/references/generators/gemini.md) |
| ComfyUI | [내 컴퓨터에서 생성하기](../skills/pxa/references/generators/comfyui.md) |
| 작은 로컬 LLM | [짧은 작업과 수치 확인](../skills/pxa/references/generators/claude-and-local-llm.md#small-local-models) |
| AI 없이 | [글자 프레임 편집, 직접 그린 도트 가져오기](../skills/pxa/references/generators/hand-drawn.md) |

## 작은 모델로 만든 결과

![여우 우편배달부, 소포, 작물 성장, 아이템, 세 방향의 마을 아이](../skills/pxa/gallery.png)

윗줄의 여우와 소포는 GPT-6.2 Sol medium이 글자 프레임으로 직접 그렸습니다. 아랫줄의 작물과 아이템, 마을 아이의 세 방향은 FLUX.2 Klein 4B fp8로 생성해 PXA로 변환했습니다. 작물과 아이템 일부는 손으로 고쳤습니다.

![걷고 도구를 든 요리사, 해적, 로봇, 고양이 귀 마법사, 할머니 농부](../skills/pxa/cast.png)

다섯 인물은 FLUX.2 Klein 4B fp8로 자세 시트를 생성해 PXA로 변환했습니다.

## 알아둘 점

- 직접 그린 그림이나 내 프로젝트용으로 생성한 자세 그림을 쓰세요. 남의 그림과 게임 캡처는 넣지 마세요.
- AI가 만든 그림은 직접 봐야 합니다. 자세마다 도구 모양이 달라질 수 있고, 검사가 살펴볼 프레임을 알려줍니다.
- 새 프로젝트는 [원작 0.4.0 + PXA 패치](../UPSTREAM.md)를 사용합니다. [기존 엔진을 그대로 쓰거나 전환하는 방법](../skills/pxa/references/pixelcore-04.md)을 참고하세요.
- 새로 쓴 코드는 MIT, © 2026 jungang11입니다. 권리 구분은 [NOTICE](../NOTICE.md)에 있습니다.

문제가 생기면 OS, 버전, 실패하는 가장 짧은 명령을 적어 [이슈](https://github.com/jungang11/pixelcore/issues)로 알려주세요.
