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
| `ramps` | required | dark → light, each either `{ keys: ["#rrggbb", …], steps: 6 }` (interpolated) or `{ base: "#rrggbb", steps?, hueShift: 20 }` (hue-shifted, see below) |
| `outline` | required | 1 px silhouette colour (also the eyes) |
| `outlineMode` | by `proportion` | `ink` (sd, normal): the outline colour · `colour` (stardew): each silhouette px takes the darkest step of the material next to it · `selective` (dave): as colour, the lit side one step lighter. Only ramp colours are written (palette gate) |
| `light` | `[-0.55, -0.83]` | screen direction toward the key light |
| `unit` | 1 | fixed engine frame unit (`setFrame(w, h, unit)` per row) |
| `paletteBudget` | 48 | most colours one asset may use |
| `proportion` | `"sd"` | default body option set: `sd` (big head), `normal`, or the quality tiers `stardew` and `dave` |
| `ppu`, `bloom` | project / `"off"` | pixels per unit; bloom has no effect on the CPU path |

Proportion presets (explicit `body.options` win, key by key; `face` as a whole):

| plan | sd | normal | stardew | dave |
|---|---|---|---|---|
| biped | H 28, head 0.5, build 1.3, hem 0.3, short sleeves, face | H 36, head 0.25, build 1.0, face | H 28, head 0.44 (≈ 2.3 heads), build 1.15, folds 0, face `{ flat, no white, no mouth }`, arms 0.8, taper 0.12, chestH 1.3, limbs 1.5, fringe 0.34, capScale 1.08, tufts, hairSides, eyes 1 × 2 | H 48, head 0.31 (≈ 3.2 heads), build 1.05, folds 2, face `{ flat }`, arms 0.85, chestW 0.92, chestH 1.3, belly 1, limbs 1.25, handSize 1.3, fringe 0.34, capScale 1.1, tufts, hairSides, eyes 2 × 3 + glint |
| quadruped | L 24, headSize 0.25, legs 0.32, girth 0.46, snout 0.7, earLen 1.1, tailLen 0.35 | L 30 | as sd | L 36 (provisional) |
| tiny | H 9 | H 12 | H 9 | H 12 |

Tier style defaults: `base` ramps get 5 steps under `stardew` (an outline-dark step + 4 tones), 6 otherwise;
`outlineMode` `colour` (stardew), `selective` (dave), `ink` (sd, normal).

Hue-shifted ramps (`base`): the base colour is the figure kit's mid step (index 1 for up to 4 steps, else 2). Darker
steps turn toward blue-violet by up to `hueShift` degrees and keep their chroma; lighter steps turn toward warm yellow
(¾ of `hueShift`) and lose chroma. With 5+ steps the darkest step is about 0.38 × the base lightness (dark enough for an
outline); with up to 4 it is a plain shadow (0.62 ×). A ramp has `keys` or `base`, never both.

## Character `assets/<id>/asset.json`

| Field | Meaning |
|---|---|
| `cell` `[w, h]` | fixed frame size; must hold the whole motion incl. weapon reach and a 1 px empty border |
| `pivot` `[x, y]` | edge pivot; feet row = `y - 1`; default `[floor(w/2), h - 2]`; x in 1..w-1, y in 2..h-1 |
| `views` | `side` `front` `back` `threeQuarter` `threeQuarterBack`; **declaring** `views` adds the view to sprite names |
| `facing` | `{ draw: "right" \| "left", flip: "runtime" \| "drawn" }`; `drawn` adds `l` / `r` rows for side views |
| `body.plan` | `biped` \| `quadruped` \| `plan` \| `tiny` |
| `body.options` | whitelisted numeric / string / boolean options (biped: H head build hem sleeve hairLen belt folds face eyes brow smooth + the quality options below; quadruped: L legs girth headSize neck snout ears earLen tailLen tailW smooth; tiny: H; plan: the createPlan object with ramp names and `gait.table` names) |
| `body.ramps` | role → style ramp. biped: skin*, top*, legs, shoes, hair, over · quadruped: coat*, belly, dark · tiny: skin*, top*, legs*, hair, carry |
| `body.weapon` | biped: `{ ramp, hilt?, len: 0.3 }` a blade on the near hand, shown where `parts.weapon` is true |
| `animations[]` | `{ name, fps, frames?, loop?, views?, motion }`; rows of the sheet in this order × views × facings |

Biped quality options (opt-in `body.js` patch, `UPSTREAM.md` "Local patches"; off unless a tier preset or the asset
sets them):

| option | range | effect |
|---|---|---|
| `face` | `true` or `{ lift 1..3, flat, eye, white, mouth }` | `flat`: one-tone face patch (no dark band under the face); `white` / `mouth`: `false` or `"#rrggbb"` |
| `arms` | 0..1.2 | front / back: arms hang on the torso's sides at arms × shoulder half-width, both drawn over the torso |
| `taper`, `chestW`, `chestH` | 0..0.4, 0.5..1.6, 0.5..2 | waist narrower; chest width / height factors |
| `belly` | 0..1.5 | round belly at the waist (the hem band follows its edge; leave `belt` off with it) |
| `limbs`, `handSize`, `shoeSize` | 0.5..2.5, 0.5..3, 0.5..3 | thickness of arms / legs / hands / shoes (hands and shoes default to `limbs`) |
| `fringe`, `tufts`, `capScale` | 0..1, bool, 0.8..1.4 | fringe over the forehead (+ side locks from the front), tufts on the cap, hair volume |
| `hairSides` | bool | `hairLen` seen from the front falls beside the head, not over the face (no S0 warning then) |
| `eyeW`, `eyeH`, `glint` | 1..4, 1..5, bool | eye size in px; a 1 px light dot in each eye (with `face`, eyeW ≥ 2) |
| `selout` | bool | the figure kit's own lit-side outline (default: on from 32 px drawn height) |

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
