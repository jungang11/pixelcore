# Spec reference (v1, schema 1)

Normative contract: `Docs/Project/05_DATA_CONTRACTS.md`. JSON Schemas: `skills/pxa/schema/`. Every ID is
`^[a-z][a-z0-9]*(_[a-z0-9]+)*$`, at most 48 characters; `__` is reserved as the sprite-name separator.

## Workspace

```text
<game project>/ArtSource/pxa/          (outside Assets)
  pxa.project.json                     { schema, defaults: { style, ppu, padding, maxTextureSize }, unity?: { assetsRoot, outDir }, output?, engine }
  styles/<style>.json
  assets/<id>/asset.json
  .pxa/engine/                         pinned pixelcore copy + tools/png.mjs + LICENSE.pixelcore (commit it)
  build/                               reports and previews (ignored)
```
Outputs go to `<assetsRoot>/<outDir>/<id>/<id>.png` and `<id>.pxa.json`, or `build/out/<id>/` without a `unity` block.

## Style `styles/<id>.json`

| Field | Default | Meaning |
|---|---|---|
| `ramps` | required | `{ name: { keys: ["#rrggbb", …], steps: 6 } }`, dark → light |
| `outline` | required | 1 px silhouette colour (also the eyes) |
| `light` | `[-0.55, -0.83]` | screen direction toward the key light |
| `unit` | 1 | fixed engine frame unit (`setFrame(w, h, unit)` per row) |
| `paletteBudget` | 48 | most colours one asset may use |
| `proportion` | `"sd"` | default body option set: `sd` (big head) or `normal` |
| `ppu`, `bloom` | project / `"off"` | pixels per unit; bloom has no effect on the CPU path |

Proportion presets (explicit `body.options` win):

| plan | sd | normal |
|---|---|---|
| biped | H 28, head 0.5, build 1.3, hem 0.3, short sleeves, face | H 36, head 0.25, build 1.0, face |
| quadruped | L 24, headSize 0.25, legs 0.32, girth 0.46, snout 0.7, earLen 1.1, tailLen 0.35 | L 30 |
| tiny | H 9 | H 12 |

## Character `assets/<id>/asset.json`

| Field | Meaning |
|---|---|
| `cell` `[w, h]` | fixed frame size; must hold the whole motion incl. weapon reach and a 1 px empty border |
| `pivot` `[x, y]` | edge pivot; feet row = `y - 1`; default `[floor(w/2), h - 2]`; x in 1..w-1, y in 2..h-1 |
| `views` | `side` `front` `back` `threeQuarter` `threeQuarterBack`; **declaring** `views` adds the view to sprite names |
| `facing` | `{ draw: "right" \| "left", flip: "runtime" \| "drawn" }`; `drawn` adds `l` / `r` rows for side views |
| `body.plan` | `biped` \| `quadruped` \| `plan` \| `tiny` |
| `body.options` | whitelisted numeric / string / boolean options (biped: H head build hem sleeve hairLen belt folds face eyes brow smooth; quadruped: L legs girth headSize neck snout ears earLen tailLen tailW smooth; tiny: H; plan: the createPlan object with ramp names and `gait.table` names) |
| `body.ramps` | role → style ramp. biped: skin*, top*, legs, shoes, hair, over · quadruped: coat*, belly, dark · tiny: skin*, top*, legs*, hair, carry |
| `body.weapon` | biped: `{ ramp, hilt?, len: 0.3 }` a blade on the near hand, shown where `parts.weapon` is true |
| `animations[]` | `{ name, fps, frames?, loop?, views?, motion }`; rows of the sheet in this order × views × facings |

### Motions

| kind | plans | frames | notes |
|---|---|---|---|
| `stand` | all | default 4, loop | `breath: true` = whole-px steps −1→1→−1, or a px list per frame; `blink: true` = last frame, or a list |
| `walk` | all | default 8, loop | `strides` whole cycles per loop (seam-safe) |
| `run`, `climb` | biped | default 8, loop | `createStates` pose cycle; side view only |
| `states` | biped | = `seq` length | `seq: ["rise", "apex", {"state": "fall", "dur": 2}]` (idle run anticipate rise apex fall land climb) |
| `keys` | biped, quadruped | = `keys` length | held key poses, each with `dur`; fields reset per key; `grounded: true` applies the pivot gate; `parts.weapon` |
| `custom` | biped, quadruped, plan | required | `module: "asset.js"` exporting `pose(rig, anim, i, n)` (and optionally `build(ctx)`, `draw(rig, target, x, y)`); relative imports only (all scanned and hashed); no `Math.random`, `Date`, `performance.now`, `crypto` randomness; each render pass gets a fresh module instance |

`motion.parts` is for stand / walk / keys, `motion.tail` for quadruped stand / walk; elsewhere they are errors.

Key fields — biped: `hands [near u, near v, far u, far v]` (share of H, `null` = hang), `bow`, `lean`, `crouch`, `nod`,
`look`, `blink`, `dx` (px along the facing; negative = knock-back), `flash` (0..1 toward white, outline kept),
`parts.weapon`. Quadruped: `head`, `tail`, `ear`, `pitch`, `lift`, `look`, `blink`, `dx`, `flash`.

## Output names

- Sprite: `<asset>__<anim>[__<view>][__<facing>]__<i>`; clip key: `<anim>[__<view>][__<facing>]`.
- Sprite id: `md5("pxa/" + assetId + "/" + spriteName)` (32 hex). In Unity the fileID follows from it, so **renaming
  an animation, adding `views` later or switching `facing.flip` renames sprites and breaks references to them.**
  Decide views and facing before the art is referenced in scenes.
- `facing.flip: "runtime"`: mirroring a sprite whose pivot sits on a column edge shifts it by 1 px against a drawn
  left view (S0); compensate in the controller or use `drawn`.
