# Changelog — pxa (skills/pxa)

## 0.2.0 — unreleased

- Generate pose guides and English prompts with tool silhouettes and matching grids. Trace multiple views,
  native pixels or objects. Inspect masks, frame metrics and 1×/4× samples before editing.
- Start from human32 or human48 text frames, or turn a request into a guide with optional local structured chat.
- Optional ComfyUI generation checks GPU load before launch and retries, with a separate busy override.
- Shorter build and trace summaries support --verbose. Body normal aliases regular. Missing guide files include a recovery step.
- The CLI and manifest generator version change. The schema, pinned engine and Unity package versions stay unchanged.

## 0.1.0 — unreleased (M0 + M1, S3 character quality)

- Characters of game quality (opt-in; other examples byte-identical): drawings as text on the rig (`body.patches`), stance and
  attitude (`motion.pose`, key `feet`, `feetUp`), eased in-betweens (key `tween`, `ease`), whole-figure turns (key `spin`),
  named drawings per key (`show`), a smear the short way (`sweep`), a run's `bow`, a broad blade with a guard
  (`weapon.width`). New example `adventurer` on `styles/adventure_hd`: 16 motions, 347 frames.
- Engine: pixelcore 0.3.0 (upstream `8c77ab4`), pinned version `0.3.0+pxa.9`. Every example asset keeps its pixels
  (golden and `pxa engine update` on Vulkan); manifests differ only in the engine version, hash and integrity. The engine
  now also starts on the default Windows backend (ANGLE D3D11), about twenty times slower than `PX_GPU=vulkan` there.
- `pxa init` / engine re-pin: the folder swap retries for about 5 s when Windows still holds a file just copied (EPERM from
  a virus scanner) instead of failing with exit 3.
- Tier `hd` (D-29, `Docs/Project/14` §15): the hi body at about 64 px (the harbour scene's figure scale) with 4-step
  ramps, 3 × 4 eyes, the mitt hand and boot silhouettes (new biped options `handShape`, `shoeShape`, upstream patch
  P22, pinned version `0.2.0+pxa.9`) and a detail pass on every built frame (`scripts/lib/detail.mjs`). Quality bar:
  under hd the px sizes (Q3, Q4, the Q11 bob) scale with H from 48 px (hi / lo / legacy reports unchanged), Q5
  allows the detail pass's intended 1 px accents (at most 0.5 %), hd's palette gate counts the hit flash apart,
  `walkBob` up to 4. Example `assets/hero64` on `styles/seaside_hd` (the hero's clips and frame counts). Existing
  outputs: pixels unchanged (golden), manifests differ only in the engine version / hash.
- hd polish (`Docs/Project/14` §15.1): open eyes under a lid line with the brows clear of it (preset fringe 0.26),
  a banded side / back torso, hands with a thumb, knuckles and a darker palm closed over the hilt (preset handSize
  1.35), fewer and bigger hair clumps.
- hd roster (`Docs/Project/14` §15.2): the example `knight`, `mage`, `villager` and `merchant` move to `seaside_hd` in
  place (cell, pivot and H × 4/3; clip names and frame counts unchanged). Detail pass by body option: a metal top as a
  breastplate with a ridge, a belt over it and faulds (no wide dark reflection band), cylinder-shaded metal sleeves, a
  helmet rim and glint (hair over a helmet takes its colour and still counts for Q1), a pointy hat's band, a hat's shadow on the forehead, a belly shaded as a
  ball, a skirt's hem trim. New style field `detail` (`white`, `accent`): the detail pass's own colours are named; a
  tier hd style without them warns, a style of another tier with them warns that it is ignored.
- hd armour and apron (`Docs/Project/14` §15.3): new biped ramp roles for tier hd, `hands` (gauntlets), `greaves` and
  `apron`; `seaside_hd` gains an explicit 4-key `armor` ramp (cool shadow, mid, lit, warm specular) and `linen`. The
  knight wears `armor` with pauldrons (a dome cut off by a dark line), rims on the breastplate, cuffs, gauntlets,
  greaves and a helmet shaded as a sphere with a ridge, a grooved rim and a 2 px specular fixed to the head joint (no
  shimmer); the villager wears an apron (panel, waist band, bow and tails). Q9 now compares the five hd humanoids.
- hd village NPCs: examples `elder` (open coat over a robe, white hair and beard, a cane in idle and walk through the
  weapon part), `child` (H 44, about 47 px drawn), `blacksmith` (bald, beard, leather bib apron, bare forearms) and
  `innkeeper` (bell dress, apron, cap), idle and walk in three views, the roster's cell and pivot. New tier hd ramp role
  `beard` with the option `beardLen` (sideburns, moustache, the chin and a tongue under it; not from the back), and the
  detail pass re-tones a `body.ramps.over` front panel as hanging cloth (lit edge, dark far edge, hem) instead of the
  engine's flat diagonal march. No existing example uses either: their outputs are byte-identical (golden).
- Village NPC polish (pxa side only, `scripts/lib/render.mjs`; the engine is not changed): new biped options `stoop`
  (a held forward bend at the hips in stand, walk and keys; the top garment and an `over` panel below the hips hang
  plumb, so a robe does not swing back or sink under the ground) and `skirtSwing` (side views: the hem's front and back
  corners follow the leading and trailing foot, a skirt that opens with the stride; standing unchanged), and
  `body.weapon.hold: "staff"` (a pole through the near hand's palm with a knob, its foot planted ahead of the body and
  lifted with the far foot in walk). `elder` stoops, shuffles (walk `stride` 0.13) and walks on a shoulder-high staff;
  `innkeeper`'s skirt starts at the waist (taper, no belly, lower hem) and opens with the stride. Other examples:
  outputs byte-identical (golden); only the elder and innkeeper golden entries change.
- Village NPC polish, round 2 (pxa side only, `scripts/lib/render.mjs`): new biped options `hunch` (the upper spine
  curves forward above the waist, the shoulders rise, the head drops into them and juts forward, the head's parts move
  as one piece; every shape and mapped point goes through one deformation, polygon edges are split so the back bends,
  and a rounded hump shows in profile and, as its own part over the head's lower half, from behind), `hemFall` (side
  views: a long coat's back hem hangs down instead of spreading behind) and `bun` (a round knot of hair high on the
  back of the head), and `body.weapon.hold: "mug"` (an upright cup with a rim beside the near hand). The staff's grip is
  held at a steady place (the palm at about 0.55–0.6 of its length) instead of following the hips. `elder` curves in
  the upper back (`stoop` 0.12, `hunch` 0.8, `hemFall` 0.5, staff `len` 0.6); `innkeeper` drops the cap and the tail for
  a bun, carries a mug and has a modest belly above the apron tie. Other examples: byte-identical (golden).
- Village NPC finish, round 3 (`scripts/lib/render.mjs`, `detail.mjs`, `spec.mjs`): `hunch` seen end-on moves every
  point as the spine does at its height (no more one shoulder high and square, the other low), the arms hang from the
  shoulders' own height and from the front a low dome (part `hump`, filling only empty cells behind the head and the
  arms) rounds the shoulders into the neck; tier hd shades the hump from behind as the coat (body tone, far side and
  underside in the shadow step, no highlight) and lets it cover hair hanging out under it. New biped option `softJaw`
  (tier hd front face: no dark nose tip on a short face, no dark jaw corners over the chin). The mug (`hold: "mug"`)
  gets a 2 px loop handle on the side away from the body. `innkeeper` sets `softJaw`. Other examples: byte-identical
  (golden: only elder and innkeeper change).

- M4 iteration: incremental builds (an asset whose inputs and outputs did not change since its last successful build is
  skipped, status `up to date`; record in `.pxa/cache/build/<id>.json`, no manifest change), `build --rebuild`,
  `pxa engine status` and `pxa engine update [<id>…] [--accept]` (per-sprite / per-texture pixel compare with the
  skill's engine in a temp copy). Regeneration regression runner `tools/unity-regress.mjs` (Unity batchmode on a copy of
  a project). SKILL.md rewritten for the agent workflow; references `scenes-props`, `unity`, `troubleshooting`.

- S3 animation pass 4 (`Docs/Project/17` §4.6): tier runs extend the legs (createStates `runReach`, upstream patch
  P21: push-off leg straight, the front foot reaching); the upright profile walk keeps its shoulders near the spine (no
  hump from a swung arm, the torso stays vertical through the passing frames); `poseFolds` lights the near knee (the
  merchant's trousers pass Q6 again). Sprite names, fileIDs and GUIDs unchanged.

- S3 animation pass 3 (`Docs/Project/17` §4.5): new biped options `upright` (straight legs standing and at a contact,
  the hips ride the bob in whole px), `tilt` (end-on counter-tilt), `steadyShade` (the torso's light bands do not
  jump under a swinging arm; new figure part option `formThrough`), `poseFolds` (creases and a hem highlight that
  follow the pose); `swingFront` range 0..2 (upstream patch P20). Walk `motion.stride` (half stride / height,
  default 0.19 with a tier, 0.18 legacy); the hi head nod dips just after a contact; tier runs crouch less; end-on
  smears keep clear of the head. Presets hi / lo use them; legacy output unchanged. Sprite names, fileIDs and GUIDs
  unchanged.

- S3 animation pass 2 (`Docs/Project/17`): weapon key field `smear` (a crescent in the blade's light tones, behind
  the body in end-on views; the blade starts at the real hand), per-frame `motion.durs` for stand / walk / run / climb, run
  `air` (flight px), a walk head nod under tier hi. New biped options `walkBob` `headLag` `hairLag` `swingFront` `sway`
  (upstream patch P17, pinned version `0.2.0+pxa.4`; presets hi / lo use them). Opt-in `outlineMode: "material"` (no
  rim). Build report Q11–Q13 motion metrics (walk cycle / bob / stride, smear width, head change). Example roster: walk
  12 frames at 12 fps (1.0 s), idle with held extremes, attack 7 frames (120 ms anticipation, smear, 120 ms hold,
  overshoot), enemy telegraphs 250–280 ms. Hero sprite names only gain frames (fileIDs and clip GUIDs unchanged).

- S3 review fixes: a style with neither `tier` nor `proportion` is the old default `sd` again (warning; legacy
  swords on the old path; output checked against the pre-D-24 commit). Q1 measures the crotch (hip − leg radius) over
  the drawn height incl. hair; presets have longer legs. Q9 compares each view's standing frame, same view only, ties
  by id, only in a full build. Generated ramps never repeat or reverse a step (warning where black / white leaves no
  room); the outline pass smooths 1 px outline steps. `init --update-engine` recovers an interrupted swap and
  reports the real state. Upstream patch P16 (eye px clipped to the skin, eye white beside the glint, `J.legR`),
  pinned version `0.2.0+pxa.3`. check-public compares merges with `git merge-tree`.

- S3 quality bar (D-24, `Docs/Project/15`): style `tier` (`hi` / `lo`) separate from `proportion` (`chibi` /
  `stylized` / `normal`); default hi + stylized; `sd`, `normal` (without tier), `stardew`, `dave` deprecated with a
  warning; no preset sets `belly`. Longer legs (`legLen`). New biped options `legLen`, `ponytail`, `skirt`, `hat` role +
  `hatShape`, `topFinish`, `handTone`, `persp` (upstream patch P7–P15); key field `handsZ`; run in front / back views;
  plan keys (`crouch`, `lean`, `nod`, `look`, `bob`, `blink`, `dx`, `flash`); one-frame secondary motion of hair and hem
  under tier hi. Build report Q1–Q10 (warnings), option-combination warnings, eye px kept on the skin.
  Pinned engine version `<upstream>+pxa.<n>` with the patch list in its README; `init --update-engine` swaps the folder
  atomically and rolls back on failure. Example roster: 5 humanoids (hi), a lo villager, a wolf, a createPlan toad and a
  legacy default-option biped (golden); `defaults.test.mjs` compares default-option renders with the synced upstream.

- S3 (D-22): proportion tiers `stardew` and `dave` (biped presets on the opt-in body.js options, UPSTREAM.md
  "Local patches"), hue-shifted style ramps `{ base, steps, hueShift }`, style `outlineMode` (`ink` / `colour` /
  `selective`, a silhouette pass that writes ramp colours only), biped quality options in `body.options` (validated),
  `face` as an object, the lone-px warning counts 8-neighbours, `pxa init --update-engine`.

- CLI `pxa`: `doctor`, `init`, `new character`, `build`, `check`, `preview`.
- CPU character pipeline: biped / quadruped / createPlan / tiny figures, views side / front / back (+ three-quarter),
  motions stand / walk / run / climb / states / keys (attack, hurt) / custom, SD proportion preset.
- Gates T0/T1, packer, engine-neutral manifest (`pxa-sheet` schema 1) with integrity hash, atomic writes and
  overwrite protection.
