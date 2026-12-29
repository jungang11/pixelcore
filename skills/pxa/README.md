# PXA · a first character in Unity

[한국어](README.ko.md) · [One-page instructions for agents](SKILL.md)

| Your setup | Commands and copyable prompt |
|---|---|
| ChatGPT / Codex | [Edit a reference sheet](references/generators/chatgpt-codex.md) |
| Claude | [Direct an image tool or inspect frames](references/generators/claude-and-local-llm.md) |
| Gemini | [Preserve a grid](references/generators/gemini.md) |
| ComfyUI | [Send a guide to a local server](references/generators/comfyui.md) |
| Local LLM | [Small tasks and numeric checks](references/generators/claude-and-local-llm.md#small-local-models) |
| No AI | [Edit text frames or import native pixels](references/generators/hand-drawn.md) |

## Ten-minute route with a ready-made character

Start with Node 22+, this full repository and an existing Unity 6 project. The time is a target with tools installed.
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

With [ComfyUI and its weights](references/generators/comfyui.md) already installed, this optional command handles the exchange.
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

![Chef, pirate, robot, cat-eared mage and elderly farmer walking and holding tools](cast.png)

Pose sheets generated with [FLUX.2 Klein 4B fp8](https://huggingface.co/Comfy-Org/Flux-2-Klein-4B) (model license Apache-2.0), traced by PXA.
Check every pose for changing handles or missing tool heads.

## Character trials

One run per method. Round 1 used a farmer and crop, round 2 a fisher and fish. PM scores are subjective.
Elapsed times are approximate from run logs. Input includes cache reads and writes. These totals do not measure cost or plan limits.

| Round | Model (medium) | Method | Elapsed | Input tokens | PM / 10 |
|---|---|---|---|---:|---:|
| 1 | Claude Sonnet 5.6 | Direct drawing | 4 min 16 s | 1,842,765 | 6 |
| 1 | GPT-6.2 Sol | Direct drawing | 6 min 56 s | 1,121,299 | 7 |
| 1 | GPT-6.2 Sol | Pose sheet → trace | 8 min 38 s | 2,027,381 | 8.5 |
| 2 | Claude Sonnet 5.6 | Direct drawing | 4 min 2 s | 1,031,456 | 7 |
| 2 | GPT-6.2 Sol | Native pixels in code → exact | 16 min 38 s | 4,950,486 | 8 |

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
