# pixelcore

> [PXA quick start](skills/pxa/README.md) · [한국어 시작 안내](skills/pxa/README.ko.md)
> **This is a fork: Pixelcore for Unity (working name PXA).** It adds a pipeline that turns written specs into sprite sheets,
> effects and layered backgrounds for Unity 6, made to be driven by an AI agent. Start here:
> [`skills/pxa/SKILL.md`](skills/pxa/SKILL.md) (the tool), [`unity-sample/`](unity-sample/README.md) (a playable
> Unity project), [`examples/`](examples/README.md). Not an official pixelcore product. Everything
> below is the README of the original project, [xikhar/pixelcore](https://github.com/xikhar/pixelcore).

An Agent Skill for making lit, layered, living pixel art: games, films and seamless loops, stills, posters, UI screens and
animated characters, for any subject and any frame size. You say what you want, in words or with a photo, a painting, a
sketch or a screenshot of your own game. Your agent plans it, builds it on a small WebGL2 engine that comes with the skill,
looks at it, improves it round by round and hands over a page, a PNG, an MP4 or a GIF.

![A steam train on a viaduct at night in the snow](skills/pixelcore/assets/gallery/made-with-engine/night-train@2x.png)
<sub>"A steam train crossing a high stone viaduct at night in a snowstorm, its headlight cutting through the flakes."</sub>

| | |
|---|---|
| ![A blacksmith at her anvil](skills/pixelcore/assets/gallery/made-with-engine/smith-at-the-anvil@2x.png)<br><sub>"A blacksmith at work: she hammers a glowing blade, sparks fly, the fire breathes."</sub> | ![Camels before a sandstorm](skills/pixelcore/assets/gallery/made-with-engine/desert-caravan@2x.png)<br><sub>"Camels crossing dunes at noon, heat shimmer, and a wall of sandstorm on the horizon."</sub> |
| ![A pond seen from above](skills/pixelcore/assets/gallery/made-with-engine/pond-from-above@2x.png)<br><sub>"A little game: you are a frog hopping over lily pads, seen from above, and there are dragonflies to catch."</sub> | ![A title card with moths round a lamp](skills/pixelcore/assets/gallery/made-with-engine/title-card@2x.png)<br><sub>"An animated title card for my game GLASSWING: moths around a lamp."</sub> |

Each was made by one agent that had the sentence under it and this skill, in one to two hours. All of them move. What carries each
picture, and where it falls short: [`references/gallery.md`](skills/pixelcore/references/gallery.md) §4.

## What makes it different

- **Nothing is a sprite sheet.** Every frame is composed from depth planes, surfaces with a shape, a form and a material, and motion.
- **Light is computed, never painted in.** Sun, lamps, beams, neon, bounce, cast and contact shadow, haze, reflections and bloom act on
  every px, and the lit frame is snapped to a palette chosen for it.
- **It is alive.** One wind moves grass, cloth, smoke and rain; crowds, animals and water react; a loop closes to the byte.
- **It is checked.** The agent looks at the frame after every change, measures it, and says at the end what falls short.

## Install

```sh
npx skills add xikhar/pixelcore            # into the current project
npx skills add xikhar/pixelcore -g         # for your user, every project
npx skills add xikhar/pixelcore -a claude-code
```

Manual install: copy the folder `skills/pixelcore/` to `~/.claude/skills/pixelcore/` (Claude Code) or to your
agent's skills folder (for example `.agents/skills/pixelcore/`).

Upgrading: install it again the same way, or replace that folder. A project made with an earlier version holds its
own copy of the engine and stays as it is. To give it the new one, follow "Upgrading" in [CHANGELOG.md](CHANGELOG.md):
which folders to copy, what each old call is today, what draws differently. The known limits stand there too.

## Start

Ask your agent in plain words. The skill triggers on pixel art, retro visuals, 2D games, platformers, pixel animation, parallax and
2D lighting. Say what matters to you (subject, mood, size, length, how much time to spend) and leave the rest to the agent:

- "A 480×270 side-scrolling platformer screen: a hillside lumber camp at noon with hard shadows, one controllable
  character, and a single HTML file I can share."
- "A 6-second seamless pixel loop of a cable-car station at dusk, its cars moving and its lamps coming on. Give me
  an MP4 and a GIF."
- "A 270×480 pixel-art poster of a quarry lift in fog at night, lit by its work lamps."
- "Design a small fox-like wanderer in pixel art: a sheet with front, three-quarter, side and back views, plus idle
  and walk loops as GIFs."
- "Here is a photo of my street. Build a still of it at dawn in pixel art." / "Here is my sketch of the layout."
- "Here is a screenshot of my game (256×224, top-down). Add a boiler room in exactly this style."

The agent starts a budget clock, names the deliverable and reads only what it needs. It turns your input into a plan, shows the plan as
a first lit frame (a character sheet: its views), and builds the surfaces, the light and the motion from there. Most of the time goes to look rounds, until about 80 %
of the budget; then it captures once, runs the checks and hands over through `round.mjs --handover`, whose line opens its notes with
the minutes used and what is still open. Without a budget from you it takes its own: about 45 minutes for a still or a UI screen, 90 for a
loop, a film or a small game. More time shows: the pictures above took one to two hours each.

## What is in it

| part | where | what |
|---|---|---|
| guidance | `SKILL.md`, `references/*.md` | how to take any thing apart into mechanisms; what a frame is made of and how to choose each part by a thing's properties; one method from any input to a plan, a first frame and look rounds; light, figures, motion, sound, formats, measurable checks |
| engine | `assets/engine/` | about 260 plain ES modules, WebGL2 + Web Audio, no dependencies: planes, surfaces, deferred 2D light, a palette fitted to it, and the kits below |
| kits | `SKILL.md`, "Pick a kit"; pictures in `assets/gallery/kits/` | weather, fire, smoke, water seen from the side and from above, sand and lava, lamps and beams, lightning, hits and shots, people and animals from any side, crowds and flocks, plants, cloth, clouds, buildings, vehicles, levels from a seed, letters |
| ready numbers | `assets/rows/` | rows for the kits to copy, change or write anew: a fox, a chimney's smoke, reeds |
| first pages | `assets/pages/`, `assets/starter/`, `assets/examples/` | one page that runs per deliverable: still, loop, game (from the side or from above), toy, character sheet, UI; a scene split over a team of builders; three small finished pieces |
| scripts | `scripts/` | Node tools: `new-project` starts a work, `ref` finds the right passage or a kit's manual, `refkit` plans from a picture or a brief, `preview` draws a page without a browser, `tone` fits the palette to the light, `round` keeps the clock and says what to do next, `shot` and `record` capture PNG, MP4 and GIF, `look`, `rigid`, `node-run` and `selftest` check, `build-single` packs one HTML file |
| gallery | `assets/gallery/` | works made with the skill, engine renders, the kits at work, and generated pictures, each labelled |

## Requirements

- To view the work: any browser with WebGL2.
- To run the scripts: Node.js 22 or newer (the headless driver uses Node's built-in WebSocket) and Chrome or
  Chromium. They are found automatically; set `CHROME=/path/to/chrome` to override.
- Optional: `ffmpeg` for MP4 and GIF output, found on `PATH` or in the usual install folders (`PX_FFMPEG` overrides;
  without it, `record` writes PNG frames).
- Nothing to install: no npm packages, bundlers or CDNs. `node skills/pixelcore/scripts/selftest.mjs` checks a machine.

## Repo layout

```text
README.md                 this file
CHANGELOG.md              what changed in each version, upgrade notes, known limits
LICENSE                   MIT
skills/pixelcore/         THE SKILL: everything in it is installed
  SKILL.md                entry point: what a frame is made of, the laws, the method, which reference to read
  references/             detail, one topic per file
  assets/engine/          the engine (entry: pixelcore.js)
  assets/rows/            ready numbers for the kits, copied beside engine/ into a project
  assets/pages/           the first page of each deliverable (still, loop, game, above, toy, character, ui)
  assets/starter/         index.html + main.js + DECISIONS.md, copied by scripts/new-project.mjs; team/ (a loop by several builders)
  assets/examples/        small finished pieces, for new-project.mjs --example
  assets/gallery/         made-with-engine/, kits/, source/ (engine renders), generated/
  scripts/                Node tools (+ lib/, selftest/)
```

## License

MIT. See [LICENSE](LICENSE).
