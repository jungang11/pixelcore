# Changelog — pxa (skills/pxa)

## 0.1.0 — unreleased (M0 + M1, S3 character quality)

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
