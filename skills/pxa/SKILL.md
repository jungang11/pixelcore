---
name: pxa
description: Make game-ready 2D pixel-art assets for Unity from declarative specs with the pixelcore engine — animated characters (idle / walk / run / attack / hurt, side / front / back views) on the CPU, effects (slashes, hits, dust, fire, magic) and hand-drawn objects as sheets, and on the GPU props (lit objects, optional loops and contact shadows) and scenes (living or static parallax backgrounds decomposed into layers). Outputs are sprite sheets or scene textures plus JSON manifests that the Unity package imports with stable references. Use when someone asks for game sprites, characters, props or backgrounds for a Unity 2D project. Independent project based on pixelcore (MIT); not affiliated with the pixelcore authors.
metadata:
  version: "0.1.0"
  codename: "Pixelcore for Unity (working title), CLI pxa"
---

# pxa — asset pipeline mode

You turn a request ("a knight with a sword, side view, idle and attack"; "a harbour at dusk"; "a barrel for that
harbour") plus any references into JSON specs, build them with `pxa`, read the gates, look at the preview once, iterate,
and leave the outputs in the Unity project. You never paint pixels and never edit outputs: you change specs and small
drawing modules, the engine draws.

Requires Node 22+ and the sibling `skills/pixelcore` skill (or `PXA_PIXELCORE=<folder>`). Props and scenes also need
Chrome or Edge with WebGL2 — on Windows set `PX_GPU=vulkan` (and `CHROME=<chrome.exe>` if it is not in the default
folder); see `references/troubleshooting.md`.

## Commands

```sh
P="node <skills>/pxa/scripts/pxa.mjs"
$P doctor [--cpu]                         # environment; --cpu skips the browser / GPU probe
$P init ArtSource/pxa --unity Art/PXA     # in the Unity project root: workspace + pinned engine (.pxa/engine)
$P status                                 # every asset: up to date / changed / not built / failed
$P examples                               # what can be copied: characters, effects, props, scenes
$P new --from <example> <id>              # a new asset as a copy of an example (its style comes along)
$P new character <id> [--style <style>]   # or from the plain template
$P build <id>… | --all                    # render → gates → PNG + manifest; unchanged assets: "up to date"
$P check <id>…                            # gates only, writes nothing but build/<id>.report.json
$P watch [--no-gpu]                       # build each asset when its files are saved
$P look <id>… [--frames idle.side.0,walk.side.*] [--scale 6]   # chosen frames, big, feet on one line: build/<id>.look.png
$P rig <id> --view side --anchor head     # the bare figure as text with a ruler: where a drawing goes
$P preview <id> [--scale 4] [--no-gif]    # build/<id>.preview.png (+ .gif with ffmpeg)
$P engine status                          # pinned engine vs the pixelcore skill, outputs built with another engine
$P engine update [<id>…] [--accept]       # pixel compare with the skill's engine in a temp copy; --accept re-pins
```

`build` flags: `--rebuild` (render although up to date), `--force` (ignore every overwrite protection), `--adopt` (take
over files pxa did not write), `--no-write` (dry run). Every command takes `-C <workspace>` and `--json` (one JSON
object on stdout). Exit codes: 0 ok · 1 gate / render failure · 2 usage / schema · 3 environment · 4 output conflict.

## Workflow

1. **Read the request and the references.** Decide per asset: `character` (CPU: bipeds, quadrupeds, `plan` creatures,
   `tiny`), `vfx` (an effect: shapes in numbers), `object` (a thing placed px by px), `prop` (GPU object with a drawing module) or `scene` (GPU page, decomposed). References are for *you* to
   read: never feed a downloaded or painted image into a spec (input bitmaps stay banned; see Rules).
2. **Style first.** One style per look: `tier` (`hi` 48–56 px, `hd` about 64 px with the detail pass, `lo` 28–32 px), `proportion` (`chibi` / `stylized` /
   `normal`), hue-shifted `base` ramps per material, `outline`, `light`. Copy one from `examples/sd-hero/styles/`
   (`seaside` hi, `farm` lo) or `examples/scenes/styles/harbour.json`. `references/spec.md`.
3. **Asset specs.** Character: `pxa new character <id>`, then `body.plan`, `body.ramps` (the template names the
   `starter` style's ramps: with `--style` map each part to a ramp of that style), `body.options` (build,
   hair, outfit, hat …), `cell` large enough for the whole motion incl. weapon reach, `animations` with motions
   (`stand` `walk` `run` `climb` `states` `keys` `custom`). Copy a roster asset from `examples/sd-hero/assets/`.
   Prop / scene: copy the nearest folder from `examples/scenes/assets/` and change its module
   (`references/scenes-props.md`). A prop meant for one scene: `light.from` that scene, `light.at` its place,
   `height`, `shadow`.
4. **Build and read the gates.** `pxa build <id>`. On exit 1 fix only the *first* failing gate (the report's `fix`
   line, `references/gates.md`); read the character `quality` line (Q1–Q13) and fix misses. Exit 2 names the JSON
   path of the spec error.
5. **Preview once.** `pxa preview <id>`, look at `build/<id>.preview.png` (and the GIF) once, add a short opinion.
   A person signs it off; never approve your own result.
6. **Iterate.** Change the spec / style / module, `pxa build` again. Builds are incremental: an asset whose spec,
   style, module files, pinned engine and outputs did not change since its last successful build is skipped
   (`up to date`, milliseconds), so `pxa build --all` is the normal command. A prop in a scene's light rebuilds when that
   scene changes. Use `--rebuild` to render anyway.
7. **Unity.** With the Editor open, outputs import on focus: sprites with stable IDs, one clip per animation, a prefab
   + loop clip per scene. Rebuilding keeps every reference (`references/unity.md`).

## Rules

1. **Upstream law 2 ("no sprite sheets") is redefined, not dropped.** It forbids *input-side* bitmaps: the engine never
   composes from ready-made images. pxa sheets are *output-side*: procedurally drawn frames exported for a game engine.
2. Finish on gates, not on time. Do not run upstream `scripts/round.mjs` (it starts a budget clock).
3. At most two attempts per visual issue, then report it as a gap. A person signs off the preview.
4. The pivot is an **edge** coordinate: feet / base stand on row `pivot[1] - 1`. The cell keeps 1 px of empty border.
5. Never edit generated PNGs or manifests: the next build refuses (exit 4). Change the spec.
6. Names are references: an asset id, animation name, scene element id, adding `views` later or switching
   `facing.flip` renames sprites, and Unity references to the old names go Missing. Settle them before scenes use them.
7. Specs and modules are deterministic: no `Math.random`, `Date`, `performance.now`, `crypto` randomness (rejected).
8. Engine updates are deliberate: `pxa engine status`, then `pxa engine update` to see which sprites change, then
   `--accept` (or `pxa init --update-engine`, the same re-pin without the compare).

## References

- `references/drawing.md` — how to draw a character of game quality, step by step; read it before your first character
- `references/vfx.md` — effects and hand-drawn objects
- `references/spec.md` — workspace, styles, character spec, motions, quality report, output names, incremental builds
- `references/scenes-props.md` — scene and prop specs, page / module contract, scene light for props, shadows
- `references/gates.md` — every gate, what it means, what to change; build statuses
- `references/unity.md` — package setup, what Unity creates, what regeneration keeps, the regression runner
- `references/troubleshooting.md` — environment (Windows GPU), exit codes, conflicts, Unity symptoms
- Contracts (normative, Korean): `Docs/Project/05_DATA_CONTRACTS.md` in the source repository
- Body plans and poses: upstream `skills/pixelcore/references/characters.md` (read only the section you need)
