# PXA · a first character in Unity

[한국어](README.ko.md) · [One-page instructions for agents](SKILL.md)

![Fox courier with parcels, crop stages, inventory and three village views](gallery.png)

| Your setup | Commands and copyable prompt |
|---|---|
| ChatGPT / Codex | [Edit a reference sheet](references/generators/chatgpt-codex.md) |
| Claude | [Direct an image tool or inspect frames](references/generators/claude-and-local-llm.md) |
| Gemini | [Preserve a grid](references/generators/gemini.md) |
| ComfyUI | [Send a guide to a local server](references/generators/comfyui.md) |
| Local LLM | [Small tasks and numeric checks](references/generators/claude-and-local-llm.md#small-local-models) |
| No AI | [Edit text frames or import native pixels](references/generators/hand-drawn.md) |

## Get the fork

Install [Node.js 22 or newer](https://nodejs.org/) and Git. In the parent directory of your project, run:

```sh
git clone https://github.com/jungang11/pixelcore.git pixelcore
node pixelcore/skills/pxa/scripts/pxa.mjs --version
```

This guide covers PXA 0.2.0. New workspaces use pixelcore 0.4.0 with PXA patches. Existing pins stay in place. Use `--engine 0.3` at initialization for the older engine. Keep the full checkout for examples, the engine and the Unity importer.
No package install is required for the CLI. Optionally run `npx skills add ../pixelcore --skill pxa --skill pixelcore`
from the project root to register both skills from this checkout. Use the CLI in the checkout for every example.
The install commands in the original README.md at the repository root fetch the upstream skill only.

## First character in Unity

Use an existing Unity 6.3 (6000.3) or newer project. For PNG and JSON only, skip to [the standalone route](#original-artwork-without-unity).
Keep the repository in a folder named `pixelcore` beside the Unity project.
In Unity Package Manager, choose **Install package from disk** and select
`pixelcore/unity/com.pixelcoreunity.pxa/package.json`. Run these commands from the **Unity project root**.

```sh
node ../pixelcore/skills/pxa/scripts/pxa.mjs init ArtSource/pxa --unity Art/PXA
node ../pixelcore/skills/pxa/scripts/pxa.mjs new --from human48 hero -C ArtSource/pxa
node ../pixelcore/skills/pxa/scripts/pxa.mjs build hero -C ArtSource/pxa
```

Check for `gates 13/13` and `Assets/Art/PXA/hero/hero.png`. The sample may flag S8 (walking silhouette area) and lone pixels. Both are advisory.
Return to Unity and use **Assets > Refresh** if needed. Expand the PNG under `Assets/Art/PXA/hero`.
Drag a sprite into the scene and find the idle, walk and tool clips beside it. Check the importer and PPU in the
[Unity guide](references/unity.md). Keep the editable source outside Assets.
Open `ArtSource/pxa/build/hero.sample.png` to compare 1× and 4×.

## Original artwork without Unity

Run from the **repository root**. Use a fresh workspace or skip init in an existing one.

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide scout --character "an original gardener in a blue coat" --tool "a steel shovel" -C work
```

Send `work/build/scout.guide.png` and the generated English `scout.prompt.txt` together. Save the returned PNG as `work/result.png`.
Ask your assistant to translate non-English character and tool descriptions into English for local models.

Alternatively, before saving result.png, with [ComfyUI and its weights](references/generators/comfyui.md) already installed, use the command below. Replace ComfyUI with the installation folder relative to the shell.
It checks counts, yellow sticks and possible labels, then tries successive seeds on the same server up to three times.

```sh
node skills/pxa/scripts/pxa.mjs extras comfy build/scout.guide.png --prompt build/scout.prompt.txt --out result.png --folder ComfyUI --seed 21 --tries 3 -C work
```

Inspect the result and trace it.

```sh
node skills/pxa/scripts/pxa.mjs trace scout --sheet result.png --guide build/scout.guide.json -C work
node skills/pxa/scripts/pxa.mjs build scout -C work
```

Find the PNG and JSON under `work/build/out/scout`. Review `work/build/scout.sample.png` and the flagged poses.
Edit the source letters in `work/assets/scout/frames` and rebuild. Use `trace scout --no-write -C work` before retracing.
For Unity output use the Unity workspace above in place of work throughout.

## What you can make

- Top row — GPT-6.2 Sol medium drew the fox and three parcels directly as text frames.
- Bottom row — FLUX.2 Klein 4B fp8 (Apache-2.0) generated the crops and items from text and the villager from one guide per view.
  PXA traced the sheets. The crop and inventory examples include [manual corrections](references/generators/comfyui.md#objects-from-a-plain-sheet).

![Chef, pirate, robot, cat-eared mage and elderly farmer walking and holding tools](cast.png)

Pose sheets generated with [FLUX.2 Klein 4B fp8](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B) (model license Apache-2.0), traced by PXA.
Check every pose for changing handles or missing tool heads.

## Character trials

One run per row. The tasks were a farmer and crop, a fisher and fish, then a bipedal fox courier and three parcels. PM scores are subjective.
The PM timed each run. Input includes cache reads and writes. These totals do not measure cost or plan limits.

| Round | Model (medium) | Method | Elapsed | Input tokens | PM / 10 |
|---|---|---|---|---:|---:|
| 1 | Claude Sonnet 5.6 | Direct drawing | 4 min 16 s | 1,842,765 | 6 |
| 1 | GPT-6.2 Sol | Direct drawing | 6 min 56 s | 1,121,299 | 7 |
| 1 | GPT-6.2 Sol | Pose sheet → trace | 8 min 38 s | 2,027,381 | 8.5 |
| 2 | Claude Sonnet 5.6 | Direct drawing | 4 min 2 s | 1,031,456 | 7 |
| 2 | GPT-6.2 Sol | Native pixels in code → exact | 16 min 38 s | 4,950,486 | 8 |
| 3 | GPT-6.2 Sol | Text frames without image generation | 11 min 43 s | 3,825,043 | 8.5 |

A separate [local model trial](references/generators/claude-and-local-llm.md#small-local-models) used qwen3.5:4b
(3.3 GB, Apache-2.0). Five Korean requests yielded five usable settings after normalization. The first took 102 s
on a busy GPU, then about 1 s per request with the model loaded. These timings cover settings only.

## Reports and contributions

[Open an issue](https://github.com/jungang11/pixelcore/issues) with the CLI version, OS, shortest failing command and expected output.
Remove private paths and data. For a pull request, include a focused test and run `node tools/check-public.mjs`.

## Limits and rights

- Prepare your own original drawings or generate pose sheets for this task. Do not import third-party pictures or game screenshots.
- The guide supports side (right), front and back views. Overlapping pixels cannot be recovered reliably.
  A narrow grip can trigger a tool warning. A missing tool in every pose can go undetected.
  Inspect uncertain spill, especially when clothing matches the background. See [corrections](references/drawing.md).
- A failed gate blocks output. Quality suggestions are advisory. Native exact import needs binary alpha and up to 256 opaque colours.
- Core character tools use Node alone. External generators have separate requirements and [license terms](references/generators/licenses.md).
  Use a trusted server for private material. No subscription yield is promised.
- This independent MIT fork builds on [pixelcore by Shikhar](https://github.com/xikhar/pixelcore).
  It is not an official successor. Keep the [MIT notices](../../LICENSE) and review [upstream changes](../../UPSTREAM.md).
