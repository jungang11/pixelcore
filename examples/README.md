# Examples

[동지 관측소](solstice/README.md)는 원작 0.4.0 + PXA 패치로 그린 코드 전용 배경이다. 새 프로젝트는 0.4, 기존 프로젝트는 기록된 계열을 쓴다.

`sd-hero/` is one workspace with a roster that meets the quality bar of `Docs/Project/15` (the folder keeps its name
so existing references stay valid). Styles: `seaside` (tier hi, proportion stylized: 6-step hue-shifted ramps,
selective coloured outline), `seaside_hd` (tier hd, about 64 px, the seaside colours in 4-step ramps, the detail pass;
`Docs/Project/14` §15), `farm` (tier lo, chibi: 4-step ramps, coloured outline), `meadow` (legacy `sd`, ink outline,
kept for the regression asset).

| Asset | Style | Content |
|---|---|---|
| `hero` | seaside | adventurer with a sword: fringe and tufts, belted tunic; idle 6, walk 8, run 8, attack 6 (blade beside the face from the front), hurt 4; front / side / back |
| `adventurer` | adventure_hd | the hero (about 70 px, adult proportions): cape, tunic with a chest strap and belt, scabbard, gloves and boots; 20 motions (idle, walk, run, stop, turn, jump, fall, land, flip, dash, roll, three blows, air slash, hurt, down, kindle, take, talk); head, cloth and tucked figure placed as text (`body.patches`). The sword's arcs are effects (`vfx/fx_slash`) |
| `hero64` | seaside_hd | the hero at about 64 px: same body, ramps, weapon and clips as `hero` |
| `knight` | adventure_hd | a veteran in worn harness: open sallet over a scarred face, one big pauldron, navy tabard, torn half cape; idle, walk, run, two heavy blows, hurt, talk, guard, kneel |
| `mage` | adventure_hd | an old scholar: wide hat with a bent tip, braid, glasses, three layers of robe, satchel, crooked staff with a crystal; idle, walk, run, attack, hurt, talk, cast |
| `villager` | adventure_hd | a young woman: thick red braid, laced bodice, apron, basket; idle, walk, run, attack, hurt, talk |
| `merchant` | adventure_hd | a travelling merchant: beret, moustache, fur collar, a pack with bedroll, lantern and pot; idle, walk, run, attack, hurt, talk |
| `elder` | adventure_hd | the village elder, about 80, stooped: bald crown, long beard, fur collar, heavy coat, cane; idle, walk, talk |
| `child` | adventure_hd | a child of about 9: cowlick, hand-me-down tunic, toy sword; idle, walk, talk, cheer |
| `blacksmith` | adventure_hd | the smith: bald, rust beard, leather apron, bare forearms; idle, walk, talk, hammer |
| `innkeeper` | adventure_hd | the innkeeper: high bun with a kerchief, navy dress, long apron, towel, mug; idle, walk, talk |
| `farmer` | farm | tier lo villager: 28 px, idle 4, walk 6, run 6, attack 4, hurt 2, three views |
| `wolf` | seaside | quadruped enemy (side view): idle, walk, lunge attack, hurt |
| `toad` | seaside | createPlan monster: idle, hop walk, leap attack, hurt; three views |
| `legacy` | meadow | regression asset: the old `sd` preset with none of the quality options; its golden pins the upstream biped's default drawing |

```sh
cp -r examples/sd-hero <work folder>/sd-hero          # work on a copy, outside the repository
node skills/pxa/scripts/pxa.mjs init <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs build --all -C <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs preview hero -C <work folder>/sd-hero
```
The golden RGBA hashes of all fifteen assets are fixed in `skills/pxa/test/fixtures/golden.json`. Previews: the village cast
`Docs/Project/spikes/s6/previews/cast_villagers.png`. The first, option-drawn hd roster (no hand-placed drawings) lives on as
test data in `skills/pxa/test/fixtures/hd-roster/`.

## `vfx/` — effects as sheets

`fx_slash` `fx_hit` `fx_dust` `fx_fire` `fx_magic` `fx_fade` `fx_ground` `fx_pickup` `fx_tell` in one style (`effects`). Each is a few
lines of numbers (`skills/pxa/references/vfx.md`); all nine build in under a second. Unity: `PxaVfx`.

## `scenes/` — a decomposed living background (M3)

`harbour`: the 640×360 harbour of the S2 spike (`Docs/Project/16`), a 6 s loop at 30 fps. `pxa build harbour` renders
it on the GPU and splits it into 19 elements: static layers (the play layer split before and after the wheel), the
tidal wheel (30 steps) and its light / shadow sheet on the wall, three smoke plumes, three gulls, and the fx rays,
haze, beacon and glints. Output contract: `Docs/Project/05_DATA_CONTRACTS.md` §13; Unity builds a prefab from it
(`Docs/Project/07` §11).

```sh
cp -r examples/scenes <work folder>/scenes
node skills/pxa/scripts/pxa.mjs init <work folder>/scenes
CHROME=<path to chrome> PX_GPU=vulkan node skills/pxa/scripts/pxa.mjs build harbour -C <work folder>/scenes
```

Needs Chrome or Edge with a GPU (about 2 to 3 minutes on a desktop GPU; SwiftShader is far slower). The build report
prints the recompose error (about 0.87 % of px differ from the full render) and the texture memory (about 43 MB).

The same workspace holds the M3 part 2 examples (`Docs/Project/05_DATA_CONTRACTS.md` §13.4 and §14):

| Asset | Type | Content |
|---|---|---|
| `workshop` | scene | a clockmaker's attic workshop at dusk, 640×360, 6 s / 30 fps: a backlit tower dial, six turning gears at three depths (30 steps), pipes, chains, a loft and ladder, lamps with stepped halos, window beams with dust, a pendulum, a dark near frame. 22 elements, recompose about 0.6 %, about 62 MB, build about 100 s. Measured against the gallery's `clocktower-interior-dusk` with `look --ref` (`Docs/Project/16` §13) |
| `backdrop` | scene, static | a valley at dusk without movers or fx (no `loop`): six parallax layers, one frame, no clip in Unity. `scroll: { x: 320 }`: baked wide enough for a camera that pans 160 px each way (the page takes its width from `?width=`; `pxa preview` writes `build/backdrop.scroll.png`) |
| `barrel`, `crate`, `bollard` | prop | still quay props built in the `harbour` scene's light where they stand (`light.from`, `light.at`), no outline, sized against the scene's `scale.figure` (`height`), each with a contact-shadow sprite |
| `lamp` | prop | a quay lamppost, `flicker` 8 frames at 8 fps |
| `sign` | prop | a hanging shop sign, `swing` 12 frames |
| `plant` | prop | a potted fern, `sway` 16 frames |

```sh
CHROME=<path to chrome> PX_GPU=vulkan node skills/pxa/scripts/pxa.mjs build barrel crate bollard lamp sign plant backdrop -C <work folder>/scenes
CHROME=<path to chrome> PX_GPU=vulkan node skills/pxa/scripts/pxa.mjs preview workshop -C <work folder>/scenes   # contact sheet + GIF of the recomposed loop
```
Props build in about 2 to 3 s each. A prop's output is a sprite sheet + manifest like a character's, so Unity imports it
with the sheet importer (one clip per animation).
