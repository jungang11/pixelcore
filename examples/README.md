# Examples

`sd-hero/` is one workspace with a roster that meets the quality bar of `Docs/Project/15` (the folder keeps its name
so existing references stay valid). Styles: `seaside` (tier hi, proportion stylized: 6-step hue-shifted ramps,
selective coloured outline), `seaside_hd` (tier hd, about 64 px, the seaside colours in 4-step ramps, the detail pass;
`Docs/Project/14` §15), `farm` (tier lo, chibi: 4-step ramps, coloured outline), `meadow` (legacy `sd`, ink outline,
kept for the regression asset).

| Asset | Style | Content |
|---|---|---|
| `hero` | seaside | adventurer with a sword: fringe and tufts, belted tunic; idle 6, walk 8, run 8, attack 6 (blade beside the face from the front), hurt 4; front / side / back |
| `adventurer` | adventure_hd | the village hero (about 70 px, adult proportions): cape, scabbard, gloves and boots; 16 motions (idle, walk, run, stop, turn, jump, fall, land, flip, dash, roll, three blows, air slash, hurt); head, capes and tucked figure placed as text (`body.patches`) |
| `hero64` | seaside_hd | the hero at about 64 px: same body, ramps, weapon and clips as `hero` |
| `knight` | seaside_hd | armoured knight (about 72 px): broad build, plate armour in the `armor` ramp (breastplate with a ridge, pauldrons, belt and faulds, gauntlets, greaves), helmet with a ridge, a grooved rim, cheek and nose guards, sword |
| `mage` | seaside_hd | robed mage: slim, long robe (`skirt`) with a hem trim, pointed hat with a band, long white hair, staff cast |
| `villager` | seaside_hd | villager woman (about 60 px): slim, dress with a hem trim under a `linen` apron tied at the waist, ponytail, punch |
| `merchant` | seaside_hd | sturdy merchant (about 59 px): broad build with a round belly, cap with a visor, punch |
| `elder` | seaside_hd | village elder NPC (about 53 px): open brown coat over a wine robe hanging down from a hunched back (`hemFall`), white hair and a full white beard (`beard`), the upper back curved, the head sunk into raised shoulders and jutting forward (`hunch`, a slight `stoop`), short shuffling steps, a walking staff held steadily at about 0.55 of its length and planted in step with the walk (`weapon.hold: "staff"`); idle 4, walk 12, three views |
| `child` | seaside_hd | village child NPC (H 44, about 47 px): short green tunic over bare legs, chestnut hair, red shoes; idle, walk |
| `blacksmith` | seaside_hd | blacksmith NPC (about 65 px): heavy build, bald, brown beard, short sleeves, leather bib apron (`over`); idle, walk |
| `innkeeper` | seaside_hd | innkeeper NPC (about 58 px): short and full-figured with a modest belly above the apron tie, blue dress with rolled short sleeves and a skirt from the waist that opens with the stride (`skirtSwing`), linen apron, brown hair in a bun (`bun`), a wooden mug in hand (`weapon.hold: "mug"`); idle, walk |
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
The golden RGBA hashes of all fourteen assets are fixed in `skills/pxa/test/fixtures/golden.json`. Previews of the
roster: `Docs/Project/spikes/s3/previews/roster-*.png`; the village NPCs next to the hd roster:
`Docs/Project/spikes/m6/previews/npc_village_lineup.png`.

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
