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
  .pxa/cache/build/<id>.json           incremental build records (ignored)
  build/                               reports and previews (ignored)
```
Outputs go to `<assetsRoot>/<outDir>/<id>/<id>.png` and `<id>.pxa.json`, or `build/out/<id>/` without a `unity` block.
Props and scenes: `scenes-props.md`.

### Incremental builds

`pxa build` skips an asset (status `up to date`, no render, its last report kept) when its **input key** and its
**outputs** are what they were after its last successful build. Input key = the asset's `sourceHash` (spec without
`notes`, its style, every module / page file; a prop with `light.from` also the scene's `sourceHash`), the pinned
engine's hash, the hash of pxa's own scripts, the workspace `defaults` and the output folder. Outputs = the sha256 of
every file the build wrote (a deleted or hand-edited output is rendered again, and an edit then stops at exit 4). The
record is local (`.pxa/cache/build/<id>.json`): a fresh clone renders once (`unchanged`). `--rebuild` and `--force`
render anyway; `check` and `--no-write` always render. Not inputs: the GPU backend, the browser, environment
variables (use `--rebuild` after changing them).

## Style `styles/<id>.json`

| Field | Default | Meaning |
|---|---|---|
| `ramps` | required | dark → light, each either `{ keys: ["#rrggbb", …], steps: 6 }` (interpolated) or `{ base: "#rrggbb", steps?, hueShift: 20 }` (hue-shifted, see below) |
| `outline` | required | 1 px silhouette colour (also the eyes) |
| `outlineMode` | by `tier` | `ink` (legacy styles): the outline colour · `colour` (lo): each silhouette px takes the darkest step of the material next to it · `selective` (hi): as colour, the lit side one step lighter (ramps of up to 4 colours keep the darkest step there) · `material` (opt-in, no rim): each silhouette px takes the tone just inside it, one step darker away from the light (edge / inside lightness ≈ 0.9–1.0, as Dave the Diver; softer on light backgrounds). Only ramp colours are written (palette gate) |
| `light` | `[-0.55, -0.83]` | screen direction toward the key light |
| `unit` | 1 | fixed engine frame unit (`setFrame(w, h, unit)` per row) |
| `paletteBudget` | 48 | most colours one asset may use |
| `tier` | `"hi"` (with a `proportion`; a style with neither is the legacy `sd`, see below) | pixel-art quality level (D-24, `Docs/Project/15`): `hi` (48–56 px figures, 6-step ramps, selective outline), `hd` (D-29: about 64 px, the hi body with 4-step ramps, selective outline, 3 × 4 eyes, mitt hands, boots and the detail pass: open eyes under a lid line with white / pupil / glint, brows clear of the lid, nose, mouth, ear, a few big hair clumps, collar, a banded side / back torso (light edge, body tone, shadow beside the arm, the underside over the belt), belt and buckle, hands with a thumb, knuckles, a darker palm and a fist closed over the hilt, knee creases, hems, soles and toe caps, corner anti-aliasing; by the body options: a metal top as a breastplate with a ridge and rims, a belt over it, faulds with rivets, cylinder-shaded sleeves with pauldrons and cuffs, a helmet shaded as a sphere with a ridge, a grooved rim and a 2 px specular, gauntlets and greaves (ramp roles `hands`, `greaves`), an apron (`apron`), a beard (`beard`), a front panel (`over`) shaded as hanging cloth (lit edge, dark far edge, a hem), a pointy hat's band, a hat's shadow on the forehead, a belly shaded as a ball, a skirt's hem trim) or `lo` (28–32 px, 4-step ramps, coloured outline) |
| `proportion` | `"stylized"` | body proportions, separate from the tier: `chibi` (2–2.5 heads), `stylized` (3–3.5), `normal` (3.5–4.5). Deprecated, with a warning: no `tier` and no `proportion` (read as the old default `sd`, so a style written before D-24 renders as it did), `sd` / `normal` without `tier` (the old presets, ink outline), `stardew` (= lo + chibi), `dave` (= hi + stylized). A legacy value next to `tier` is an error |
| `ppu`, `bloom` | project / `"off"` | pixels per unit; bloom has no effect on the CPU path |
| `detail` | — | tier hd: `{ "white": <ramp>, "accent": <ramp> }`, the ramps of the detail pass's own colours: `white` (its lightest step) for the eye whites and glints, `accent` (gold-like) for a buckle and a pointy hat's band. A name that is not a ramp of the style is an error; a tier hd style without them warns (a style of another tier with them: a warning, ignored) and falls back to the ramps `hair_white` (else the skin ramp) and `gold` (else `steel`) |

Presets = tier options + proportion options (explicit `body.options` win, key by key; `face` as a whole). No preset
sets `belly`: a belly is a character choice.

| biped | options |
|---|---|
| tier `hi` | H 48, short sleeves, hairLen 0, folds 2, face `{ flat }`, arms 0.85, taper 0.1, chestW 0.95, chestH 1.2, limbs 1.2, handSize 1.35, handTone 1, persp 0.4, shoeSize 1.25, fringe 0.34, capScale 1.08, tufts, hairSides, eyes 2 × 3 + glint |
| tier `hd` | as hi, and H 64, fringe 0.26 (room for the brows), handSize 1.35, handTone 2, eyes 3 × 4 + glint, walkBob 3, handShape `mitt`, shoeShape `boot`; proportion normal: H 70, eyeH 3 (example: `examples/sd-hero/styles/seaside_hd.json`, `assets/hero64`, `knight`, `mage`, `villager`, `merchant`, the village NPCs `elder`, `child`, `blacksmith`, `innkeeper`) |
| tier `lo` | H 28, short sleeves, hairLen 0, folds 0, face `{ flat, no white, no mouth }`, arms 0.8, taper 0.12, chestH 1.3, limbs 1.45, handSize 1.5, handTone 2, persp 0.4, fringe 0.34, capScale 1.08, tufts, hairSides, eyes 1 × 2 |
| hi × chibi / stylized / normal | head 0.4 / 0.28 / 0.22, legLen 0.66 / 0.64 / 0.64, build 1.1 / 1.0 / 0.95, hem 0.3 / 0.38 / 0.43; normal also H 52, chestH 1.1, eyeH 2 |
| lo × chibi / stylized / normal | head 0.42 / 0.36 / 0.28, legLen 0.68 / 0.64 / 0.58, build 1.15 / 1.05 / 1.0, hem 0.3 / 0.35 / 0.4; normal also H 32 |
| legacy `sd` / `normal` | H 28, head 0.5, build 1.3, hem 0.3, short sleeves, folds 1, face / H 36, head 0.25, hem 0.36, long sleeves, folds 2, face (none of the quality options) |

Quadruped: hi L 34; lo and legacy sd: L 24, headSize 0.25, legs 0.32, girth 0.46, snout 0.7, earLen 1.1, tailLen 0.35;
legacy normal L 30. Tiny: H 12 (hi, legacy normal), 9 (lo, legacy sd).

Tier style defaults: `base` ramps get 6 steps (hi, legacy) or 4 (lo); `outlineMode` `selective` (hi), `colour` (lo),
`ink` (legacy).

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
| `body.ramps` | role → style ramp. biped: skin*, top*, legs, shoes, hair, over, hat, and for tier hd only (drawn by the detail pass; another tier warns): hands (gauntlets: the hands take this ramp one step down), greaves (the lower legs), apron (a panel over the skirt front tied at the waist), beard (over the lower face from sideburns to a moustache and the chin, hanging `beardLen` under it; not from the back) · quadruped: coat*, belly, dark · tiny: skin*, top*, legs*, hair, carry |
| `body.weapon` | biped: `{ ramp, hilt?, len: 0.3, hold? }` a blade on the near hand, shown where `parts.weapon` is true. `hold: "staff"`: a walking staff `len` long through the near hand's palm instead, a knob in the hilt ramp on top; in stand its foot stands 0.28 H ahead, in walk 0.25 H ahead of the far foot (planted and lifted with that foot, like a cane) and the near hand holds it at a steady place, the palm at about 0.55–0.6 of its length up from its foot; in other motions it stands straight under the hand. `hold: "mug"`: an upright cup `len` tall (about 0.1) beside the near hand, its rim in the hilt ramp, a 2 px loop handle (open in the middle) on the side away from the body (forward in profile, outward end-on); the arm hangs and swings as without it |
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
| `legLen` | 0.35..0.7 | hip height as a share of the body below the head (upstream 0.47) |
| `ponytail` | 0..1 | a tied tail behind the head (length × H); not with `hairLen` |
| `skirt` | 0..1.5 | the hem flares (dress, robe); use a low `hem` (≤ 0.32) |
| `hatShape` | `cap` `helmet` `pointy` | drawn with the `hat` ramp role (cap with visor, helmet with cheek and nose guards, pointed hat with brim) |
| `topFinish` | `metal` | the torso and arms shade as metal (armour) |
| `handTone` | 0..2 (int) | hands this many ramp steps lighter, so they read against the sleeves |
| `persp` | 0..1 | front / back walk and run: the far foot rises and hands move with depth, so the legs read as crossing |
| `walkBob` | 1..4 (int) | walk bob in px (upstream 1); presets hi and lo: 2, hd: 3 |
| `handShape` | `ball` `mitt` | `mitt`: a palm along the forearm with a thumb, the bare forearm tapering to a wrist (preset hd) |
| `shoeShape` | `round` `boot` | `boot`: heel, a lower toe and a flat sole with square corners (preset hd) |
| `headLag` | 0..1 | the head follows the previous frame's movement this share (±1 px): it settles one frame late (preset hi: 1) |
| `hairLag` | 0..1 | the fringe, tufts (sideways), side locks and the back of the head follow the same way (preset hi: 1) |
| `swingFront` | 0..2 | front / back walk: the hands swing up and down opposite the legs (presets: hi 1.6, lo 1.4) |
| `sway` | 0..2 (int) | front / back walk: the shoulder over the lifted leg dips this many px (no preset since pass 3; `tilt` replaces it) |
| `upright` | true / false | upright walk: straight legs standing and at a contact, the knee bends only on the passing leg, the hips ride the bob in whole px, the back heel lifts at passing (presets hi and lo) |
| `tilt` | 0..2 (int) | front / back walk: counter-tilt while one foot is up, the shoulder over it rises and the hip over it drops this many px (preset hi: 1) |
| `steadyShade` | true / false | the torso's light bands follow its own form, not an arm swinging across it (no shading flicker in a run; presets hi and lo) |
| `beardLen` | 0..0.3 | tier hd with `body.ramps.beard`: how far the beard hangs under the chin, share of H (default 0.05) |
| `stoop` | 0..0.6 | a held forward bend of the upper body at the hips, radians, in stand, walk and keys (added to a key's `bow`); the head follows the bend; the top garment and an `over` panel below the hips hang plumb (a robe's hem does not swing back) |
| `hunch` | 0..1 | a hunched upper back in every pose: the spine curves forward above the waist (up to 0.75 rad at the shoulders), the shoulders rise, the head drops into them and juts forward (the head's parts move with it); in profile a rounded back, from behind a hump over the head's lower half (its own part, no folds; tier hd shades it as the coat: the body tone, its far side and underside in the shadow step); seen end-on every point moves as the spine does at its height (both shoulders rise together), the arms hang from the shoulders' own height and from the front a low dome of the hump part behind the head and the arms rounds the shoulders into the neck; hanging arms move with the shoulders, the weapon stays straight |
| `hemFall` | 0..1 | side views: the top garment's corners below the hips that reach behind the hip width come back by this share (a long coat hangs down from a hunched back) |
| `bun` | 0..0.15 | a round knot of hair high on the back of the head, radius / H (needs `body.ramps.hair`) |
| `softJaw` | bool | tier hd, front face: a short face (under 4 rows from the eyes to the chin) gets no nose (its dark tip would sit on the chin), a longer one a nose tip in the shade step; over the chin row no skin step darker than the shade step inside the face (no dark jaw corners); the silhouette and the chin row stay |
| `skirtSwing` | 0..1 | side views: the top garment's hem corners follow the feet, the front one forward by this share of how far the leading foot reaches past the standing stance, the back one back by the trailing foot's reach (a skirt that opens with the stride; nothing changes standing) |
| `poseFolds` | true / false | the top garment creases with the pose: a pull fold from the shoulder of the arm swung forward toward the opposite hip with a light ridge, and the hem over the forward knee catches the light (preset hi) |

`pxa build` warns about option combinations that draw nothing (glint without eye whites, hair options without a hair
ramp, `tufts` without `fringe`, `hatShape` without a hat ramp, `beardLen` without a beard ramp, `belly` with `belt`, eyes larger than the head allows,
`skirt` with a high `hem`, …). Eye pixels never leave the skin: an eye too wide for the head is narrowed.
With `tier: "hi"` or `"hd"` long hair and the hem trail one frame behind the body (secondary motion).

### Motions

| kind | plans | frames | notes |
|---|---|---|---|
| `stand` | all | default 4, loop | `breath: true` = whole-px steps −1→1→−1, or a px list per frame; `blink: true` = last frame, or a list |
| `walk` | all | default 8, loop | `strides` whole cycles per loop (seam-safe); `stride` half stride / body height (0.1–0.3, default 0.19 with a tier, 0.18 legacy); hi bipeds nod with each step |
| `run` | biped | default 8, loop | `createStates` pose cycle; side, front and back; `air` (0..12 px) lifts the whole figure between the footfalls (flight); with a tier the legs extend (push-off leg straight, the front foot reaching, createStates `runReach`) |
| `climb` | biped | default 8, loop | `createStates` pose cycle; side view only |
| `states` | biped | = `seq` length | `seq: ["rise", "apex", {"state": "fall", "dur": 2}]` (idle run anticipate rise apex fall land climb) |
| `keys` | biped, quadruped, plan | = `keys` length | held key poses, each with `dur`; fields reset per key; `grounded: true` applies the pivot gate; `parts.weapon` |
| `custom` | biped, quadruped, plan | required | `module: "asset.js"` exporting `pose(rig, anim, i, n)` (and optionally `build(ctx)`, `draw(rig, target, x, y)`); relative imports only (all scanned and hashed); no `Math.random`, `Date`, `performance.now`, `crypto` randomness; each render pass gets a fresh module instance |

`motion.parts` is for stand / walk / keys, `motion.tail` for quadruped stand / walk; elsewhere they are errors.
`motion.durs` (stand / walk / run / climb): ticks per frame (1..64, one per frame), to hold the extremes (idle
200 / 200 / 400 ms); keys and states give each key / seq item its `dur` instead. The manifest carries per-frame durations.

Key fields — biped: `hands [near u, near v, far u, far v]` (share of H, `null` = hang), `handsZ [near, far]` (−1..1 ×
H, sideways depth of a hand seen from the front / back, `null` = shoulder; the blade follows the near hand, so a front
attack can pass beside the face instead of over it), `bow`, `lean`, `crouch`, `nod`, `look`, `blink`, `dx` (px along
the facing; negative = knock-back), `flash` (0..1 toward white, outline kept), `parts.weapon`, `smear` (0..1, needs the weapon shown: a crescent in the blade's
lightest tones from where the tip was one frame before (1 = full arc, < 1 = a thinner broken tail from two frames
before); end-on views draw it behind the body so it never covers the face). Quadruped: `head`,
`tail`, `ear`, `pitch`, `lift`, `look`, `blink`, `dx`, `flash`. Plan: `crouch`, `lean`, `nod`, `look`, `bob` (px up,
a leap: not grounded), `blink`, `dx`, `flash`.

## Quality report (`Docs/Project/15`)

Each build reports Q1–Q13 per asset in `build/<id>.report.json` (`quality`) and as one line on the console; a miss is
a warning (`quality Qn: …`), not a failure (yet). Q1 crotch (hip joint − leg radius) over the drawn height from the
soles to the top of the hair (hat and weapon left out), Q2 head / height (biped rig), Q3 eyes
(size, white or glint), Q4 hands (a skin block ≥ 2 × 2 hi, 1 × 2 lo, lighter than the outline), Q5 lone px (hd: plus the 1 px accents the detail pass means, at most 0.5 %), Q6 tones
inside each material (≥ 2 % of its px) and hue shift, Q7 colours without flash frames, Q8 outline mode and pure-black
share of the silhouette, Q9 silhouette IoU against the most similar asset of the same tier (frame 0 of each view's
standing row, aligned on the pivot, compared view by view over the views both have, the most similar view counts; ties
go to the smaller id), Q10 the gates. Motion (bipeds, measured on the rendered frames with the reference study's
definitions, `Docs/Project/17`): Q11 side walk cycle 0.9–1.2 s, head-top bob 1–3 px, foot spread ≥ 0.45 × height;
Q12 an attack with smear keys has a frame ≥ 0.9 × the body height wide; Q13 (hi, hd) 0.08–0.31 of the head band changes
per walk frame. Under tier hd the px sizes (Q3 eye and Q4 hand blocks, the Q11 bob) are read at a
reference height of 48 px and scale with the figure's H: round(px × H / 48), at least 1 (D-29: at 64 px 3 × 3 eyes and
hands and a 1–4 px bob); hi, lo and legacy styles use them as written at any height. hd: the palette gate counts the
hit-flash tints apart (`flash`), Q6 asks for 3–4 tones per material. Q9 is measured only by a build that renders every asset (`build --all --rebuild`;
a plain `--all` skips up-to-date characters): otherwise it reports "not measured" or keeps the previous report's value
(`measured: false`). Legacy styles are measured against
the lo bar and left out of Q9. A generated ramp too close to black or white for distinct steps is a style warning.

## Output names

- Sprite: `<asset>__<anim>[__<view>][__<facing>]__<i>`; clip key: `<anim>[__<view>][__<facing>]`.
- Sprite id: `md5("pxa/" + assetId + "/" + spriteName)` (32 hex). In Unity the fileID follows from it, so **renaming
  an animation, adding `views` later or switching `facing.flip` renames sprites and breaks references to them.**
  Decide views and facing before the art is referenced in scenes.
- `facing.flip: "runtime"`: mirroring a sprite whose pivot sits on a column edge shifts it by 1 px against a drawn
  left view (S0); compensate in the controller or use `drawn`.

## Characters of game quality: patches, attitude, tweens (tier `hd`)

What makes a sprite read like one from a good game is, in this order: silhouette and attitude, layered clothes, then
shading. More frames come last (free run cycles that look smooth have 8). Look at `examples/sd-hero/assets/adventurer`
(style `adventure_hd`: `proportion` normal, `outlineMode` material) and copy from it.

**Drawings as text (`body.patches`).** The rig moves; you place the px that matter (a head, a cape, a scabbard) as rows of
characters. Each character is a step of a style ramp, so colours follow the style. All rows of a view are equally long.

| Field | Meaning |
|---|---|
| `anchor`, `views.<front/side/back>.at` | the joint (`head` `neck` `chest` `hip` `hand`) and the top left px from it, facing right |
| `rows`, `keys` | `.` nothing, `#` outline, else `keys`: character → `"<ramp>:<step>"`, 0 = darkest |
| `replaces` / `over` / `hides` | parts cleared first / parts it may cover (`[]` = behind the figure) / parts that never show behind its rear edge |
| `blink`, `sway` | rows while the eyes are closed / rows that follow one frame late |
| `stream`, `wave`, `root` | cloth: how far it trails at a run, how much it waves, fastened at the `top` or `bottom` row |
| `when` / `unless` | only on / not on keys whose `show` has that name; `when: "sheathed"` = while the weapon is not in the hand |

**Attitude.** `motion.pose` of a `stand` (hands, feet, bow …) is how the character stands. Keys take `feet` (stance) and
`feetUp` (soles off the ground, for a jump).

**Tweens.** `tween: n` on a key draws n frames up to the next key, `ease: in` speeds up into it (a blow), `out` settles
(a recovery). Give both hands numbers, not `null`, where a tween starts or ends. A blow needs: a slow anticipation held 3+
units, a strike of 2 units with `smear: 1`, a tail with `smear: 0.5`, a hold of 4+, an eased recovery. `sweep: "short"` when
the blade must not pass over the head. `spin` (turns) rolls the whole drawn figure over without breaking its px.

**Cost.** You write the keys and the drawings once; the rig draws every frame. `adventurer` has 347 frames from about ten
thousand drawn characters. Leave colour variants and repeated builds to a cheaper model; keep faces, poses and the final
look for the best one, and let a person judge the look.
