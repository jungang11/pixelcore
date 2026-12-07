# Examples

| Folder | Content |
|---|---|
| `sd-hero/` | workspace: style `meadow` (SD proportions), `hero` (biped: idle / walk in front, side, back; attack and hurt from the side and the front), `wolf` (quadruped enemy: idle, walk, hurt) |

```sh
cp -r examples/sd-hero <work folder>/sd-hero          # work on a copy, outside the repository
node skills/pxa/scripts/pxa.mjs init <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs build --all -C <work folder>/sd-hero
node skills/pxa/scripts/pxa.mjs preview hero -C <work folder>/sd-hero
```
The golden RGBA hashes of these two assets are fixed in `skills/pxa/test/fixtures/golden.json`.
