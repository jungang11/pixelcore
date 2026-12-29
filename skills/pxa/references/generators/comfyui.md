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
node skills/pxa/scripts/pxa.mjs guide hero --actions walk:4,tool:4 -C work
```

Replace the placeholder in work/build/hero.prompt.txt or save one of these prompts there.

**EN** Redraw this exact layout as an original blue-apron potter. Two rows of four full figures facing right.
Keep every pose, position and gap. Top row walks. All four lower figures grip the same long paddle with both hands.
Replace every yellow rod. Flat magenta background. No labels, shadows, lines or existing characters.

**KO** 밑그림을 파란 앞치마를 두른 독창적인 도공으로 바꾸세요. 2행 4열 오른쪽을 보는 전신입니다.
자세·위치·간격은 그대로 두세요. 윗줄은 걷고 아랫줄 네 명은 모두 양손으로 같은 긴 주걱을 듭니다.
모든 노란 막대를 바꾸세요. 자홍색 단색 배경에 글자·그림자·선·기존 캐릭터는 넣지 마세요.

Choose **one**. The URL receives your prompt and guide and can retain both inputs and outputs.
Use only a trusted server. It stays running, even on timeout. The folder option runs an existing installation locally.

```sh
node skills/pxa/scripts/pxa.mjs extras comfy build/hero.guide.png --prompt build/hero.prompt.txt --out result.png --url http://127.0.0.1:8188 -C work
node skills/pxa/scripts/pxa.mjs extras comfy build/hero.guide.png --prompt build/hero.prompt.txt --out result.png --folder ComfyUI -C work
```

Folder and --python paths use the shell directory. Guide, prompt and result paths use work.
The folder must contain main.py. Python is taken from venv, .venv or a sibling venv. Override with --python pointing to the executable.
Folder mode needs 14 GiB free RAM and 3500 MiB free VRAM on the first NVIDIA device reported by nvidia-smi.
It binds to loopback, hides the window, disables custom nodes, reserves 1.5 GB VRAM and checks for 5 GiB free RAM while polling.
It stops its own process on completion or failure. Allow 3 minutes for startup and 15 minutes per job.
Use a fresh file for retries and vary --seed 1. The fixed graph uses ReferenceLatent, four Euler steps and CFG 1.

```sh
node skills/pxa/scripts/pxa.mjs trace hero --sheet result.png --guide build/hero.guide.json -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

## Evidence and limits

- [tested] Klein 4B fp8 on RTX 3070 8 GB, 1408×640, 11–15 s per sheet, peak about 7.6 GB VRAM and about 10 GB extra RAM.
  These were local workflow measurements. The Node bridge was tested against a simulated server.
- [tested] A single multi-pose reference preserved direction, order and positions. Text alone gave 8–10 of 12 poses with mixed directions and order.
- [tested] **Failed** in all eight trials with a standing reference plus one pose cell. The model kept the standing pose.
  Do not rely on separate generation to fix overlaps. Increase spacing or split into smaller multi-pose sheets.
- [tested] A thin rod sometimes disappeared after the first pose. Review every tool warning and check hands, feet and overlaps.
- [official] [Klein tutorial](https://docs.comfy.org/tutorials/flux/flux-2-klein) · [routes](https://docs.comfy.org/development/comfyui-server/comms_routes) · [startup flags](https://docs.comfy.org/installation/desktop/usage/build-startup-arguments)
- [community] Other experiments outside this bridge include [pose estimation](https://huggingface.co/yzd-v/DWPose),
  [Qwen editing](https://docs.comfy.org/tutorials/image/qwen/qwen-image-edit) and [Z-Image](https://docs.comfy.org/tutorials/image/z-image/z-image-turbo).
  For uncertain mattes see [external masks](../extras.md).
