# Examples

| Folder | Content |
|---|---|
| `sd-hero/` | workspace with three styles: `hero` (style `seaside`, Dave tier: H 48, 6-step hue-shifted ramps, selective coloured outline; biped: idle / walk in front, side, back; attack and hurt from the side and the front), `farmer` (style `farm`, Stardew tier: H 28, 5-step ramps, coloured outline; idle / walk in three views), `wolf` (style `meadow`, SD; quadruped enemy: idle, walk, hurt). The folder keeps its name so existing references stay valid |

```sh
cp -r examples/sd-hero <work folder>/sd-hero          # work on a copy, outside the repository
node skills/pxa/scripts/pxa.mjs init <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs build --all -C <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs preview hero -C <work folder>/sd-hero
```
The golden RGBA hashes of these three assets are fixed in `skills/pxa/test/fixtures/golden.json`.
