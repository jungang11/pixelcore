# Claude and local language models

[tested] Sonnet 5.6 and GPT-6.2 Sol medium produced prototype-level hand-drawn results in one comparison.
Sol with a pose sheet and trace was stronger.

## With an existing image tool

Use the fixed commands in one project. Ask the assistant to prepare the guide and inspect the result.
If it has no image tool, send the guide to a generator yourself or use [text frames](hand-drawn.md).

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide hero --actions walk:4,tool:4 -C work
```

**EN** Use the guide PNG and set --character "an original baker" --tool "a long paddle".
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

[tested] In a separate model trial, [qwen3.5:4b](https://ollama.com/library/qwen3.5:4b) (3.3 GB, Apache-2.0)
gave usable settings for five Korean requests. With a busy GPU the first took 102 seconds, then about one second each.
The CLI integration below was tested against mock servers. Use a running local model with JSON schema support.
PXA does not install or start the model. Run one example from the checkout after initializing work.

```sh
node skills/pxa/scripts/pxa.mjs ask "도끼 든 나무꾼 아저씨, 걷기랑 도끼질" --url http://127.0.0.1:11434 --model qwen3.5:4b -C work
node skills/pxa/scripts/pxa.mjs ask "A bearded woodcutter walking and swinging an axe" --url http://127.0.0.1:1234/v1 --model local-model -C work
```

Use the Ollama base address or an OpenAI-compatible /v1 endpoint. Only loopback addresses without authentication
are supported. Replace local-model with the served model ID. The model supplies a character, tool, tool shape,
body, actions with counts and a safe ID. PXA caps the sheet at eight poses, separates held tools from the outfit
and corrects fishing rods to long. It writes the guide, prompt and grid under work/build. Inspect them before
sending the PNG and prompt to an image generator. Existing guide files are protected.

Without a model, supply the same settings directly.

```sh
node skills/pxa/scripts/pxa.mjs guide woodcutter --character "a bearded woodcutter in a red shirt" --tool "an axe" --tool-shape head --body stout --actions walk:4,tool:4 -C work
```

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
