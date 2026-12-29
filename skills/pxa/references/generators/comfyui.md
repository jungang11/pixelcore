# ComfyUI · one reference sheet

[Quick start](../../README.md) · [Terms to review](licenses.md)

## Prepare once

[official] The [Comfy-Org Klein 4B release](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B)
and [original model](https://huggingface.co/black-forest-labs/FLUX.2-klein-4B) list Apache-2.0.
Review each file's terms before use or redistribution. The bridge never installs ComfyUI or downloads weights.
Use the distilled model. Match these filenames under ComfyUI/models exactly.

| Folder | File | Approx. download |
|---|---|---:|
| diffusion_models | [flux-2-klein-4b-fp8.safetensors](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/tree/main/split_files/diffusion_models) | 4.07 GB |
| text_encoders | [qwen_3_4b_fp4_flux2.safetensors](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/tree/main/split_files/text_encoders) | 3.85 GB |
| vae | [flux2-vae.safetensors](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B/tree/main/split_files/vae) | 0.34 GB |

## Run from the repository root

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide hero --character "an original gardener in a blue coat" --tool "a steel shovel" -C work
```

Use work/build/hero.prompt.txt as generated. The default layout is four walking poses over four tool poses.
For Korean input, ask your assistant to translate just the two descriptions into English before running guide.

**EN** Turn the plain mannequin in this pose sheet into an original gardener in a blue coat.
Keep exactly the same eight figures in 2 rows and 4 columns, the same positions, sizes, body poses,
arm and leg positions, all in side view facing right. The four figures in the upper row have empty hands.
All four figures in the lower row hold the same tool: repaint every yellow stick as a steel shovel with a dark handle,
at the same angle and length, no yellow left. The same character, clothes and colors in all eight figures.
Flat cel shading, thick clean dark outlines, big readable shapes, friendly game character.
Plain solid magenta #ff00ff background, no text, no shadow, nothing else.

**KO · instruction to the assistant** 인물과 도구 설명을 영어로 번역해 --character와 --tool에 각각 넣으세요.
로컬 모델에는 생성된 영문 요청문을 그대로 전달하세요. 한국어 이미지 요청문은 [ChatGPT](chatgpt-codex.md)와 [Gemini](gemini.md) 참고용입니다.

Choose **one**. The URL receives your prompt and guide and can retain both inputs and outputs.
Use only a trusted server. It stays running, even on timeout. The folder option runs an existing installation locally.

```sh
node skills/pxa/scripts/pxa.mjs extras comfy build/hero.guide.png --prompt build/hero.prompt.txt --out result.png --seed 21 --tries 3 --url http://127.0.0.1:8188 -C work
node skills/pxa/scripts/pxa.mjs extras comfy build/hero.guide.png --prompt build/hero.prompt.txt --out result.png --seed 21 --tries 3 --folder ComfyUI -C work
```

Folder and --python paths use the shell directory. Guide, prompt and result paths use work.
The folder must contain main.py. Python is taken from venv, .venv or a sibling venv. Override with --python pointing to the executable.
Folder mode needs 14 GiB free RAM and 3500 MiB free VRAM on the first NVIDIA device reported by nvidia-smi.
It binds to loopback, hides the window, disables custom nodes, reserves 1.5 GB VRAM and checks for 5 GiB free RAM while polling.
It stops its own process on completion or failure. Allow 3 minutes for startup and 15 minutes per job.
Use a fresh output filename. --tries accepts 1 to 10 (default 1). Each rejection advances the seed by one on the same server.
Keep the matching .guide.json beside the PNG or specify --guide. PXA checks figure counts per cell, large yellow patches
in tool cells and aligned isolated marks resembling text. This is a heuristic, not OCR. Deliberate yellow gear can trigger it.
Only the first accepted sheet is saved locally by the client. ComfyUI can retain all attempts. If none pass, try a new seed.
Always inspect the tool head, grip and feet. Counts cannot detect a shovel that became a plain brown handle. The fixed graph uses ReferenceLatent, four Euler steps and CFG 1.

```sh
node skills/pxa/scripts/pxa.mjs trace hero --sheet result.png --guide build/hero.guide.json -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

## Evidence and limits

- [tested] Klein 4B fp8 on RTX 3070 8 GB, 1408×640, 11–15 s per sheet, peak about 7.6 GB VRAM and about 10 GB extra RAM.
  These were local workflow measurements. The Node bridge was also run against a local installation and shut down its own server.
- [tested] Same Klein 4B guide, different prompt. A Korean list of row counts and action codes yielded 14 figures,
  yellow sticks and numbers. Full English sentences assigning empty hands to the upper row and the same tool to every
  lower figure preserved all eight poses and all four tools at seeds 21 and 5. This comparison changed wording and language together.
- [tested] Five 2×4 sheets (chef, pirate, robot, cat-eared mage, elderly farmer) passed the automatic checks
  on seed 21, each on its first attempt. The spoon, sword, wrench, staff and hoe still need visual review.
  A tool head sometimes became a plain handle. One sheet took several minutes under load.
- [tested] A single multi-pose reference preserved direction, order and positions. Text alone gave 8–10 of 12 poses with mixed directions and order.
- [tested] **Failed** in all eight trials with a standing reference plus one pose cell. The model kept the standing pose.
  Do not rely on separate generation to fix overlaps. Increase spacing or split into smaller multi-pose sheets.
- [tested] A thin rod sometimes disappeared after the first pose. Review every tool warning and check hands, feet and overlaps.
- [official] [Klein tutorial](https://docs.comfy.org/tutorials/flux/flux-2-klein) · [routes](https://docs.comfy.org/development/comfyui-server/comms_routes) · [startup flags](https://docs.comfy.org/installation/desktop/usage/build-startup-arguments)
- [community] Other experiments outside this bridge include [pose estimation](https://huggingface.co/yzd-v/DWPose),
  [Qwen editing](https://docs.comfy.org/tutorials/image/qwen/qwen-image-edit) and [Z-Image](https://docs.comfy.org/tutorials/image/z-image/z-image-turbo).
  For uncertain mattes see [external masks](../extras.md).
