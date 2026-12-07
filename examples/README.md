# Examples

`sd-hero/` is one workspace with a roster that meets the quality bar of `Docs/Project/15` (the folder keeps its name
so existing references stay valid). Styles: `seaside` (tier hi, proportion stylized: 6-step hue-shifted ramps,
selective coloured outline), `farm` (tier lo, chibi: 4-step ramps, coloured outline), `meadow` (legacy `sd`, ink
outline, kept for the regression asset).

| Asset | Style | Content |
|---|---|---|
| `hero` | seaside | adventurer with a sword: fringe and tufts, belted tunic; idle 6, walk 8, run 8, attack 6 (blade beside the face from the front), hurt 4; front / side / back |
| `knight` | seaside | armoured knight: broad build, metal torso and long sleeves, helmet with cheek and nose guards, sword |
| `mage` | seaside | robed mage: slim, long robe (`skirt`), pointed hat, long white hair, staff cast |
| `villager` | seaside | villager woman: slim, dress, ponytail, punch |
| `merchant` | seaside | sturdy merchant: broad build with the optional belly, cap with a visor, punch |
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
The golden RGBA hashes of all nine assets are fixed in `skills/pxa/test/fixtures/golden.json`. Previews of the
roster: `Docs/Project/spikes/s3/previews/roster-*.png`.
