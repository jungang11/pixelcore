# Changelog — pxa (skills/pxa)

## 0.1.0 — unreleased (M0 + M1, S3 character quality)

- S3 (D-22): proportion tiers `stardew` and `dave` (biped presets on the opt-in body.js options, UPSTREAM.md
  "Local patches"), hue-shifted style ramps `{ base, steps, hueShift }`, style `outlineMode` (`ink` / `colour` /
  `selective`, a silhouette pass that writes ramp colours only), biped quality options in `body.options` (validated),
  `face` as an object, the lone-px warning counts 8-neighbours, `pxa init --update-engine`.

- CLI `pxa`: `doctor`, `init`, `new character`, `build`, `check`, `preview`.
- CPU character pipeline: biped / quadruped / createPlan / tiny figures, views side / front / back (+ three-quarter),
  motions stand / walk / run / climb / states / keys (attack, hurt) / custom, SD proportion preset.
- Gates T0/T1, packer, engine-neutral manifest (`pxa-sheet` schema 1) with integrity hash, atomic writes and
  overwrite protection.
