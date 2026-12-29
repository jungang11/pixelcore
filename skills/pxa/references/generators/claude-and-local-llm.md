# Claude and local language models

[tested] Sonnet 5.6 and GPT-6.2 Sol medium produced prototype-level hand-drawn results in one comparison.
Sol with a pose sheet and trace was stronger. **Local language models have not been tested in this workflow.**

## With an existing image tool

Use the fixed commands in one project. Ask the assistant to prepare the guide and inspect the result.
If it has no image tool, send the guide to a generator yourself or use [text frames](hand-drawn.md).

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide hero --actions walk:4,tool:4 -C work
```

**EN** Use the guide PNG and edit only the character description in the prompt to read “an original baker with a long paddle”.
Keep all eight poses. Have the image tool save work/result.png. Run the commands below, inspect missing tools and report failing frames.
Do not overwrite edited text frames or generate a new workflow graph.

**KO** 밑그림 PNG를 쓰고 요청문의 인물 설명만 “긴 주걱을 든 독창적인 제빵사”로 바꾸세요.
여덟 자세를 유지하세요. 그림 도구의 결과를 work/result.png로 저장하고 아래 명령을 실행하세요.
도구 누락과 실패한 프레임을 보고하세요. 수정한 글자 프레임을 덮어쓰거나 새 그래프를 작성하지 마세요.

```sh
node skills/pxa/scripts/pxa.mjs trace hero --sheet result.png --guide build/hero.guide.json -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

## Small local models

- [community] Give one command and one example per turn. Ask for a single JSON object like
  `{"subject":"baker","tool":"paddle","seed":1}`. Validate accepted fields in the caller. Never execute arbitrary generated shell strings.
- [community] With a small GPU, unload the language model before starting an image model.
  With no vision, read height, foot dx, torso, unique, spill and tool warnings. Flag ambiguous drawings for visual review.
- [official] [Claude vision](https://docs.anthropic.com/en/docs/build-with-claude/vision) ·
  [Tool use](https://docs.anthropic.com/en/docs/build-with-claude/tool-use/overview) ·
  [Structured outputs](https://docs.anthropic.com/en/docs/build-with-claude/structured-outputs) ·
  [Ollama](https://ollama.com/blog/structured-outputs) · [llama.cpp grammars](https://github.com/ggml-org/llama.cpp/blob/master/grammars/README.md)
- [official] Candidate model cards, without a fit or speed guarantee |
  [Qwen3 4B](https://huggingface.co/Qwen/Qwen3-4B) · [8B](https://huggingface.co/Qwen/Qwen3-8B) ·
  [Qwen Coder](https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct) ·
  [Phi](https://huggingface.co/microsoft/Phi-4-mini-instruct) · [Gemma](https://huggingface.co/google/gemma-3-4b-it)
- [official] [ComfyUI routes](https://docs.comfy.org/development/comfyui-server/comms_routes). PXA includes a [fixed graph](comfyui.md).
