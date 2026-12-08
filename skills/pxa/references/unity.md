# Unity (package `com.pixelcoreunity.pxa`)

The package imports what `pxa build` writes into `Assets/`. Details of every import step: the package README
(`unity/com.pixelcoreunity.pxa/README.md`); design and decisions: `Docs/Project/07_UNITY_INTEGRATION_AND_TEST_PLAN.md`.
Unity 6000.3 (URP 2D tested). The package holds no pixelcore code and needs no Node.

## Set up

1. Add the package: Packages/manifest.json `"com.pixelcoreunity.pxa": "file:<relative path>/unity/com.pixelcoreunity.pxa"`
   (or Package Manager > Add package from disk / git URL with `?path=/unity/com.pixelcoreunity.pxa`).
2. In the Unity project root: `pxa init ArtSource/pxa --unity Art/PXA` (workspace outside `Assets`, outputs in
   `Assets/Art/PXA/<id>/`). Add `*.pxa.json text eol=lf` to `.gitattributes`; commit the PNG `.meta` files (they hold
   the sprite IDs) and `.pxa/engine/`.
3. `pxa build …` while the Editor is open: Unity imports on focus (or Assets > Refresh).

## What you get

| Output | In Unity |
|---|---|
| sheet `<id>.png` + `<id>.pxa.json` (character, prop) | Sprite (Multiple, Point, uncompressed, PPU from the manifest), one sprite per frame named `<id>__<anim>[__<view>]__<i>`, one `.anim` per clip next to the PNG (`<id>__<clip>.anim`) |
| prop shadow sprite `<id>__shadow` | no clip; same cell and pivot as the prop: put it on a child SpriteRenderer at the same position, under the prop (e.g. a SortingGroup on the prop, shadow order 0, prop 1). Soft alpha is kept |
| scene `<id>__<element>.png` + `<id>.pxa.json` | `<id>.prefab` (root Animator + `PxaSceneParallax`, one child per element), `<id>__loop.anim`, `<id>.controller`. A static scene (no `loop`) gets no clip, controller or Animator |

Camera: Pixel Perfect Camera with Assets PPU = the manifest `ppu`; for a scene the reference resolution = its `size`
(e.g. 640×360). Baked shading under URP 2D lights: GameObject > PXA > Use Unlit Sprite Material.

## Scene lights (spec `lights`)

A scene built with `lights` gets, in its prefab:

| Object | What it is |
|---|---|
| `Lights` (child of the root, `PxaSceneLights`) | the runtime switch: `lightsOn`, `intensityScale` (day / night), `glow` Auto / On / Off, `glowIntensity`, `light2D` (off); API `SetLightsOn(bool)`, `SetIntensityScale(float)`, `Get(id)`, `SetLightOn(id, bool)` |
| `Lights/<light id>` (`PxaSceneLight`) | one per manifest light at its scene place; it moves with its band (a `PxaSceneParallax` target). Yours: `on`, `intensityScale`, `tint`, `flicker` + `flickerSpeed` (deterministic noise). A light that changes over the loop is driven by the loop clip |
| Light2D (Point) on each light | only when the active URP renderer is the **2D Renderer**. **Off in the prefab and at run time unless `PxaSceneLights.light2D` is on**: an enabled Light2D lights every *lit* sprite of the scene (characters, props on Sprite-Lit-Default), and in URP 2D lit sprites outside the lights go dark unless the scene has a Global Light 2D. PXA sets its colour, intensity, outer radius and enabled state; falloff, sorting layers, shadows are yours. Remove it and it is not added again. Other renderers: no Light2D, a one-time Console note |
| `<element>/glow`, `<element>/glow__<light>` | SpriteRenderer, material `PXA/Sprite Glow` (additive, HDR `_Intensity`), sorting order = element × 10 + 1. Off in edit mode; `PxaSceneLights` shows it at run time |

Glow / bloom (opt-in): Assets > Create > PXA > Glow Bloom Profile writes a Volume Profile (Bloom threshold 1.5, gamma)
into the selected folder. Add a Global Volume with it and turn on HDR and Post Processing on the camera: only the glow
px (above 1.0 in HDR) bloom; the baked scene (at most 1.0) never does. `glow = Auto` shows the glow only when the camera
can bloom it (HDR on the camera and the pipeline, Post Processing on the camera, an active Bloom in its volumes). Nothing in ProjectSettings or the pipeline asset changes. HDR rendering moves some colours by 1 unit (D-27);
for byte-exact baked px keep the camera HDR off (the glow then stays off in Auto).
Ownership: PXA only touches a `Lights` child that holds `PxaSceneLights` and glow renderers it made (listed by the
lights or using the PXA glow material); an object of yours with the same name is left alone (Console warning).

Regeneration: lights and glow objects are found by name and updated in place (fileIDs stable); a light or glow no
longer in the manifest is deactivated, never deleted; a scene rebuilt without `lights` deactivates `Lights` and every
glow object.

## Playground sample (a playable scene)

Package Manager > Pixelcore for Unity (PXA) > Samples > **Playground** > Import copies `Samples~/Playground` into
`Assets/Samples/…/Playground` (no Packages change). Then **PXA > Playground > Create Playground Scene** builds
`Assets/__PxaDemo__/Playground.unity` from imported PXA outputs (`Rebuild … (replace)` builds it again). Defaults: scene
`harbour` (with `lights`), character `hero64` (idle / walk / run × front / side / back, `facing.flip: "runtime"`), props
`barrel` `crate` `bollard` built with `light.from: "harbour"` (placed at their `light.at`). Other assets: edit
`PxaPlaygroundBuilder.Config` (scene id, hero id, props, walk area in scene px, actors' sorting order, lit hero, view).

| Play | Keys |
|---|---|
| walk (8 directions: left / right along the ground, up / down into it) | WASD or arrows, gamepad left stick / d-pad |
| run | Shift, gamepad west button or right trigger |

What the scene holds and why:

| Piece | Behaviour |
|---|---|
| `PxaPlayerController` (hero root: Rigidbody2D without gravity, 16 × 6 px box at the feet) | speeds from the sheet so the planted foot does not slide: walk 1.25 u/s (hero64 side walk: 3.33 px per frame × 12 fps), run 4 u/s; depth speed × 0.7; diagonals walk in profile at full sideways speed; the walk area (scene px rect) and the props' footprints stop the feet and the hero stands instead of walking on the spot; after 6 s without input the hero turns to the camera. Input System when active (the test project), else the legacy Input Manager. `scripted` / `scriptedMove` / `scriptedRun` / `Teleport` drive it from tests |
| pixel snap | the body moves in floats, the sprite child is snapped to whole scene px every frame, the camera too: hero and scene never drift by a fraction of a pixel |
| `PxaCharacterAnimation` | plays the generated clips by reference (no AnimatorController, no edits to the clips) through a PlayableGraph; walk ↔ run and view changes keep the foot phase; side view facing left = `flipX`; footstep event on contact frames |
| depth | `Actors` (SortingGroup, order 175: above the quay 160 and the wheel's light layer 170, below `fore` 180); hero and props each have a SortingGroup ordered by their feet's y (`PxaYSort`), so the hero passes behind and in front of props; props have footprint colliders; the scene's `fore` covers the hero |
| `PxaBlobShadow`, `PxaFootDust` | pixel contact shadow (scene's darkest colour, alpha 0.6 / 0.3, like prop shadows); dust puffs on running footsteps |
| camera | Pixel Perfect Camera (PPU 32, 640 × 360 = 3× at 1920 × 1080, crop Windowbox: other window sizes get bars), HDR on, MSAA off, Post Processing on + a Global Volume with the PXA Glow Bloom profile (D-27 / D-28); `PxaFollowCamera` follows, clamps to the scene and snaps; the scene's `PxaSceneParallax` uses it with origin (0, 0) |
| light on the hero | hero on Sprite-Lit-Default, the scene's Light2Ds on (`PxaSceneLights.light2D`, `light2DScale` 0.6) and a Global Light 2D for the dusk ambience (#9C8FB5, 0.9): lamp and door light the hero near them, the baked scene and the props stay unlit (exactly as baked). `litHero: false` = the hero as drawn |

The view equals the scene (640 × 360), so the camera does not travel. A smaller view (`viewPixels`, e.g. 480 × 270 at
4×) follows the hero, but harbour is baked for a fixed camera: its lamp halo / haze sit on other parallax bands than the
lamp and drift apart when the camera moves. Camera travel needs a scene baked for it (`scroll`, see `scenes-props.md`).

## Regeneration keeps references

Rebuilding an asset (spec change → `pxa build`) updates the outputs in place. Kept: texture, clip, prefab and
controller GUIDs; sprite fileIDs (derived from the sprite **name**); element objects of scene prefabs (found by name);
curves, events and objects you add (PXA rewrites only its own sprite / position bindings); scene references. A
frame removed from the manifest leaves its references Missing until the name comes back.

What breaks references: renaming an asset id, an animation or a scene element; adding `views` to an asset that had
none; switching `facing.flip`. Decide those before the sprites are used in scenes.

Never edit generated PNGs or manifests: the importer applies a hand-edited manifest with a warning, but the next
`pxa build` stops with exit 4. Change the spec instead.

## Check it

- EditMode tests of the package: Test Runner > EditMode (the package must be listed in `testables` of
  Packages/manifest.json to show its tests), or `Unity -batchmode -runTests -testPlatform EditMode -projectPath <copy>`
  (without `-nographics`: the prop shadow test reads the imported texture back through the GPU).
- Regeneration regression on a copy of a real project (`tools/unity-regress.mjs` in the source repository):

  ```sh
  node tools/unity-regress.mjs --project <Unity project> --scratch <temp folder>
  ```

  It copies `Assets/`, `Packages/`, `ProjectSettings/` and the pxa workspace to `<scratch>/project` (never touching the
  source project, which may be open in the Editor), points the package at the repository, runs a Unity Baseline test,
  changes `hero` (ramp + fps) and `backdrop` (scroll) and builds them, then runs a Unity Verify test: every sprite
  fileID and generated GUID unchanged, the new outputs applied, no reference from scenes / prefabs / controllers /
  clips broken, a user curve, a user SpriteRenderer + Animator and a child added to a scene-prefab instance survived.
  Unity is found from `ProjectSettings/ProjectVersion.txt` in the Unity Hub folders, or `--unity` / `PXA_UNITY`.
  `--assets <id,…>` picks other assets (character, scrolling scene, prop). The first run imports the copy from
  scratch (minutes); later runs reuse its Library (`--clean` drops it).
