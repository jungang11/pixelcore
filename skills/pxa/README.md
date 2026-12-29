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

Return to Unity and use **Assets > Refresh** if needed. Expand the PNG under `Assets/Art/PXA/hero`.
Drag a sprite into the scene and find the idle, walk and tool clips beside it. Check the importer and PPU in the
[Unity guide](references/unity.md). Keep the editable source outside Assets.
Open `ArtSource/pxa/build/hero.sample.png` to compare 1× and 4×.

## Original artwork without Unity

Run from the **repository root**. Use a fresh workspace or skip init in an existing one.

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide scout --actions walk:4,tool:4 -C work
```

Give the generator `work/build/scout.guide.png` with the edited `scout.prompt.txt`, or paste this prompt.

> Replace the figures with an original gardener in a blue coat. Keep the two rows of four right-facing poses in place.
> All four lower figures hold the same shovel in both hands. Replace every yellow rod. Keep the flat magenta ground.
> Leave space around each figure. No labels, lines, shadows or imitation of any game or artist.

Save the returned sheet as `work/result.png`. Keep the guide JSON paired with the original layout.

```sh
node skills/pxa/scripts/pxa.mjs trace scout --sheet result.png --guide build/scout.guide.json -C work
node skills/pxa/scripts/pxa.mjs build scout -C work
```

Find the PNG and JSON under `work/build/out/scout`. Review `work/build/scout.sample.png` and the flagged poses.
Edit the source letters in `work/assets/scout/frames` and rebuild. Use `trace scout --no-write -C work` before retracing.
For Unity output use the Unity workspace above in place of work throughout.

<!-- Reserved for reviewed chef, pirate and robot results. -->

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
