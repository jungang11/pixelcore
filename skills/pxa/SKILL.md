---
name: pxa
description: Make game-ready 2D pixel-art assets (sprite sheets + JSON manifests for Unity) from declarative specs with the pixelcore engine. Use for characters with idle / walk / attack / hurt animations in side, front and back views. Independent project based on pixelcore (MIT); not affiliated with the pixelcore authors.
metadata:
  version: "0.1.0"
  codename: "Pixelcore for Unity (working title), CLI pxa"
---

# pxa — asset pipeline mode

You write JSON specs; `pxa` renders them with the pixelcore engine on the CPU (no browser), checks objective gates,
packs a sheet and writes `<id>.png` + `<id>.pxa.json` into the game project. Requires Node 22+ and the sibling
`skills/pixelcore` skill (or `PXA_PIXELCORE=<folder>`).

```sh
node <skills>/pxa/scripts/pxa.mjs doctor --cpu         # environment (drop --cpu to probe Chrome + GPU backend too)
node <skills>/pxa/scripts/pxa.mjs init ArtSource/pxa --unity Art/PXA
node <skills>/pxa/scripts/pxa.mjs new character hero    # then edit assets/hero/asset.json
node <skills>/pxa/scripts/pxa.mjs build hero            # render → gates → PNG + manifest (exit 1 = a gate failed)
node <skills>/pxa/scripts/pxa.mjs preview hero          # build/hero.preview.png (1× + 4×), build/hero.preview.gif with ffmpeg
```

## Rules

1. **Upstream law 2 ("no sprite sheets") is redefined, not dropped.** It forbids *input-side* bitmaps: the engine never
   composes a scene from ready-made images. pxa sheets are *output-side*: procedurally drawn frames exported as a
   container for a game engine. Input-side bitmaps stay banned — never feed a downloaded or painted image into a spec.
2. Finish on gates, not on time. Do not run upstream `scripts/round.mjs` (it starts a budget clock).
3. On a gate failure, fix only the first failure the report names; at most two attempts per visual issue, then report
   it as a gap. A person signs off the preview sheet (you may look once and add an opinion; do not approve your own).
4. The pivot is an **edge** coordinate: the feet stand on row `pivot[1] - 1`. The cell must hold the whole motion,
   weapon reach included, with 1 px of empty border.
5. A style picks a pixel-art quality level and, separately, body proportions: `tier: "hi"` (48–56 px, the default) or
   `"lo"` (28–32 px), and `proportion: "chibi"`, `"stylized"` (default) or `"normal"`, with `base` ramps
   (hue-shifted) — see `references/spec.md`. The old values `sd`, `stardew`, `dave` still load with a warning.
   Body type, hair style and outfit are per-character `body.options` (`build`, `belly`, `fringe`, `ponytail`,
   `hairLen`, `skirt`, `hat` + `hatShape`, `topFinish`, …); `examples/sd-hero` holds a roster to copy from.
   For a front-view attack set `handsZ` on the keys so the weapon passes beside the face. Read the `quality` line of
   the build (Q1–Q10, `Docs/Project/15`) and fix misses before asking a person to look.
   `pxa init --update-engine` re-pins `.pxa/engine` after the pixelcore skill changed (outputs change on the next build).
6. Never edit generated PNGs or manifests by hand: the next build refuses (exit 4). Change the spec instead.

## References

- `references/spec.md` — workspace, style and asset spec fields, motions, keys, naming
- `references/gates.md` — what each gate checks and what to change when it fails
- Contracts (normative, Korean): `Docs/Project/05_DATA_CONTRACTS.md` in the source repository
- Body plans and poses: upstream `skills/pixelcore/references/characters.md` (read only the section you need)
