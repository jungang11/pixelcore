# PXA · Pixelcore for Unity

[한국어](README.ko.md) · [Quick start](../skills/pxa/README.md) · [Instructions for AI agents](../skills/pxa/SKILL.md) · [Playable Unity sample](../unity-sample/README.md) · [Original pixelcore README](../README.md)

Make game-ready pixel art and use it in Unity: characters with animation, effects, items and layered backgrounds.
Work with the AI you have, with a local model, or without any AI.

![An airship mechanic lands three wrench strikes on a clockwork beetle above the clouds](../skills/pxa/showcase.gif)

**Skyport** · An airship mechanic lands three wrench strikes and dodges a clockwork beetle. We generated full poses and scenery in Codex and converted them into sprites with PXA’s `trace` and `build`. The scene combines eight background layers, lighting from pixelcore 0.4.0 and five PXA effects sheets. [Edit the sprites](../examples/showcase/README.md) or [rebuild the six-second loop](../examples/showcase/scene/README.md).

![Mechanic, flying pilot, wind-up beetle and eight skyport items](../skills/pxa/showcase.png)

![Solstice Observatory at sunset with a telescope, drifting balloon and chimney smoke](../examples/solstice/solstice.gif)

**Solstice Observatory** · A background drawn entirely in code with pixelcore 0.4.0 and PXA patches. The balloon, birds, smoke and lake reflections move independently. [Build the ten layers, normal maps and eight lights](../examples/solstice/README.md).

> **PXA is an independent fork of [xikhar/pixelcore](https://github.com/xikhar/pixelcore)** (MIT, © 2026 Shikhar) and not an
> official pixelcore product. The original skill, its engine and [its README](../README.md) are included.

## What this fork adds

| Part | What it does |
|---|---|
| [`skills/pxa`](../skills/pxa/README.md) | A command-line tool that turns pose sheets or text frames into sprite sheets with normal maps, and checks them before output |
| [`unity`](../unity/com.pixelcoreunity.pxa) | A Unity 6.3 package that imports sheets, animation clips, effects and scenes, and keeps references when art is rebuilt |
| [`unity-sample`](../unity-sample/README.md) | A village you can walk through, with jump, roll, dash, a three-hit combo and effects |
| [`examples`](../examples/README.md) | Characters, villagers, effects and backgrounds to copy and change |

## Try it in a minute

You need [Node.js 22 or newer](https://nodejs.org/) and Git. There is nothing else to install.

```sh
git clone https://github.com/jungang11/pixelcore.git
cd pixelcore
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs new --from human48 hero -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

Open `work/build/hero.sample.png` to see the character. The sprite sheet and its JSON are in `work/build/out/hero`.
To put it in a Unity project, follow the [quick start](../skills/pxa/README.md#first-character-in-unity).

## Choose your way of working

| You have | Guide |
|---|---|
| ChatGPT or Codex | [Edit a pose guide into your character](../skills/pxa/references/generators/chatgpt-codex.md) |
| Claude | [Direct an image tool or draw text frames](../skills/pxa/references/generators/claude-and-local-llm.md) |
| Gemini | [Keep the grid while generating](../skills/pxa/references/generators/gemini.md) |
| ComfyUI | [Generate on your own computer](../skills/pxa/references/generators/comfyui.md) |
| A small local LLM | [Short tasks with numeric checks](../skills/pxa/references/generators/claude-and-local-llm.md#small-local-models) |
| No AI | [Edit text frames or import your own pixels](../skills/pxa/references/generators/hand-drawn.md) |

Measured results with smaller models are in the [character trials](../skills/pxa/README.md#character-trials).

## Results with smaller models

![Fox courier, parcels, crop stages, items and a villager in three views](../skills/pxa/gallery.png)

GPT-6.2 Sol medium drew the fox and parcels directly as text frames. FLUX.2 Klein 4B fp8 generated the crops, items and three views of the villager. PXA traced those images, and we corrected some crops and items by hand.

![Chef, pirate, robot, cat-eared mage and elderly farmer walking and holding tools](../skills/pxa/cast.png)

FLUX.2 Klein 4B fp8 generated these five pose sheets. PXA traced them into sprites.

## Good to know

- Use your own drawings, or pose sheets generated for your project. Do not import other people's art or game screenshots.
- AI output needs a look: tools can change shape between poses. The checks point at frames to review.
- New workspaces use [pixelcore 0.4.0 with PXA patches](../UPSTREAM.md). Existing projects keep their pinned engine. [Choose an engine](../skills/pxa/references/pixelcore-04.md).
- New code is MIT, © 2026 jungang11. See [NOTICE](../NOTICE.md) for what belongs to whom.

[Report a problem](https://github.com/jungang11/pixelcore/issues) with your OS, the version and the shortest command that fails.
