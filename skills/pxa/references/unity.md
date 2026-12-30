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

## 장면의 노멀 맵으로 빛 방향 확인하기

Unity 6 URP 2D 프로젝트에서 Package Manager → Pixelcore for Unity (PXA) → Samples → **Firelight** → Import를 누른다.
`unity-sample`에는 이미 들어 있다. Project에서 `Firelight.unity`를 열고 Play를 누른 뒤 **Fire**로 불을 켜고 끈다.
불을 켠 채 **Normals**를 눌러 화로를 향한 벽돌 옆면과 바닥 돌의 윗모서리를 비교한다.
[화로 예제 안내](../../../unity/com.pixelcoreunity.pxa/Samples~/Firelight/README.md)에 구운 명암과 실시간 빛의 중복, 정렬 레이어, Normal Map Quality 설정을 정리했다.

[벽돌과 유리병 예제](../../../examples/relief/README.md)에는 Unity 없이 볼 수 있는 비교 그림과
URP 2D에서 재질, 광원의 정렬 레이어, 노멀 축을 확인하는 방법이 있다.
임포터가 `textures[].normal.file`을 스프라이트의 `_NormalMap`에 연결해도 기본 프리팹은 빌드할 때 구운 색을 유지한다.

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
| an fx with `follows` (manifest `blend: "add-linear"`, `light`) | its sprite gets `PxaSpriteAdd` (the same additive shader, `_Intensity` 1, not a glow): the layer holds the light it adds in linear, so it is exact in a **Linear** project over whatever is behind it while it moves with its light's band. A Gamma project draws it too bright (Console warning). A material of yours is kept; back to `over` = the unlit sprite material again |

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
| `PxaPlayerController` (hero root: Rigidbody2D without gravity, 16 × 6 px box at the feet) | walk 1.75 u/s, run 4 u/s (user choice 2026-12-08: the drawn walk speed 1.25 u/s felt slow). `walkClipSpeed` / `runClipSpeed` are the speeds the clips were drawn for (hero64 side walk: 3.33 px per frame × 12 fps = 1.25 u/s; run ≈ 4 u/s) and `matchAnimationSpeed` plays each clip at speed / clip speed (walk 1.4×: cycle 0.71 s instead of 1.0 s), so the stride per cycle stays matched and the planted foot does not slide on average (the generated clips are not changed); depth speed × 0.7; diagonals walk in profile at full sideways speed; the walk area (scene px rect) and the props' footprints stop the feet and the hero stands instead of walking on the spot; after 6 s without input the hero turns to the camera. Input System when active (the test project), else the legacy Input Manager. `scripted` / `scriptedMove` / `scriptedRun` / `Teleport` drive it from tests |
| pixel snap | the body moves in floats, the sprite child is snapped to whole scene px every frame, the camera too: hero and scene never drift by a fraction of a pixel. The follow camera places itself with `PxaCharacterMotion.SnapFollow` (snapped target − snapped offset), so the snapped hero keeps one screen px while the camera glides (no ±1 px flicker). After a `Teleport` call `PxaFollowCamera.SnapToTarget()` to cut instead of gliding across |
| `frameLocked` (off; user choice 2026-12-08) | the drawing moves once per animation frame: the sprite holds its place while a frame is shown and catches up with the body when the frame changes, so the planted foot stays on the ground (in-frame slide walk 3.1 → 0 px, run 9.1 → 0 px). Body, collider and camera move smoothly; on screen the hero steps forward once per frame while the camera glides. Off (default) = the sprite follows the body every frame |
| `PxaCharacterAnimation` | plays the generated clips by reference (no AnimatorController, no edits to the clips) through a PlayableGraph; walk ↔ run and view changes keep the foot phase; side view facing left = `flipX`; footstep event on contact frames |
| depth | `Actors` (SortingGroup, order 175: above the quay 160 and the wheel's light layer 170, below `fore` 180); hero and props each have a SortingGroup ordered by their feet's y (`PxaYSort`, play mode only: the builder writes the start orders, nothing changes in edit mode or in prefabs), so the hero passes behind and in front of props; props have footprint colliders; the scene's `fore` covers the hero |
| `PxaBlobShadow`, `PxaFootDust` | pixel contact shadow (scene's darkest colour, alpha 0.6 / 0.3, like prop shadows); dust puffs on running footsteps |
| camera | Pixel Perfect Camera (PPU 32, view 480 × 270 = 4× at 1920 × 1080, crop Windowbox: other window sizes get bars), HDR on, MSAA off, Post Processing on + a Global Volume with the PXA Glow Bloom profile (D-27 / D-28); `PxaFollowCamera` follows, clamps to the scene and snaps; the scene's `PxaSceneParallax` rests at x 0 (the scene's centre) and at the camera's start height (a 270-px view of a 360-px scene keeps the camera at the bottom: the bands sit as baked in height and only slide sideways); `PxaForegroundEdges` (on the camera, run time) places each foreground layer (parallax above 1) that touches one scene edge as baked when the camera is at the limit on that side, else it would slide 8 px in from the edge |
| light on the hero | hero on Sprite-Lit-Default, the scene's Light2Ds on (`PxaSceneLights.light2D`, `light2DScale` 0.6) and a Global Light 2D for the dusk ambience (#9C8FB5, 0.9): lamp and door light the hero near them, the baked scene and the props stay unlit (exactly as baked). This is the Playground's choice; the package default stays off (D-28). `litHero: false` = the hero as drawn |

The view (480 × 270) is smaller than the scene (640 × 360): the camera follows the hero and stops at the scene's edges
(80 px each side, 45 px up / down). Everything that belongs to a light must then move with the light's band: harbour is
built with `lights.halo: "runtime"` (the lamp's halo is the glow + Bloom, on the lamp's band, not baked into the sky)
and its lamp haze / sparks fx has `follows: "lamp"` (D-30). Measured at both camera limits: halo centre − lamp glass
= 0.0 / 0.6 / −0.3 px across (left / centre / right), was −58 / 0.5 / 50 px with the baked halo. `viewPixels` 640 × 360 =
the whole scene at 3×, no travel. At the left limit the scene's `fore` (parallax 1.1) sits 8 px further in (the scene behind it shows, no hole).

## Scene layout editor (move baked objects without AI)

**PXA > Scene Layout Editor** (D-32) moves and resizes what a scene's page places from its `plan.json` — on harbour
the lamp post with its lantern and lamp light, the mill with its roof, the wheel, the lighthouse, the headland — and
rebuilds the scene with the CLI, so the art, lights, shadows, halo and haze are baked again at the new place.

![Scene layout editor on harbour](../../../Docs/Project/spikes/m6/previews/layout_editor_harbour.png)

1. Open a scene that holds a PXA scene prefab (e.g. the Playground), select it (or any child) and open the window
   (**Use Selection**; with one PXA scene in the open scenes it is found by itself). The window shows the pxa workspace
   (found from the scene's output folder: the `pxa.project.json` under the project whose `unity.assetsRoot` + `outDir`
   holds it; nothing is stored in the project) and every plan item with its box in scene px.
2. Pick an item (its row or the dot at its centre in the Scene view). Editable items (cyan): drag the square at the
   centre to move, the dot at the bottom-right corner to resize, or type x / y / w / h (applied on Enter). Everything
   snaps to whole scene px; items in a group (spec `layout.groups`) move together and share one label; Undo / Redo work;
   `●` and the window title `*` mark unsaved changes. Grey items are read-only: the page draws them itself — "edit via the scene script (AI-assisted)".
3. **Apply**: writes only the changed numbers into `plan.json` (the rest of the file stays byte for byte; a value whose
   pixel did not change keeps its text) and runs `pxa build <scene> --json` in the workspace in the background (a scene
   bake takes minutes; the editor stays usable, editing, script reloads and Play mode wait until it ends; **Cancel build**
   stops it with the browser it started). Then the outputs are reimported (prefab,
   textures, lights keep their references, see below). Refused when `plan.json` changed on disk since it was loaded
   (Reload, then edit again). Failed gates are listed; exit 4 (outputs edited by hand) is reported and the outputs are
   left alone; after a failed build **Restore previous plan.json** puts the old file back.
4. Moving an item back to where it was gives the original `plan.json` and the build reports the scene `unchanged`.

| Setting (Settings foldout, saved per machine in EditorPrefs) | Default |
|---|---|
| Node | `node` on PATH (≥ 22) |
| pxa script | empty = a `pxa` command on PATH; else the path to `skills/pxa/scripts/pxa.mjs` |
| Environment | extra variables for the build, e.g. `CHROME=<path to chrome.exe>; PX_GPU=vulkan` on Windows |
| Workspace | empty = found from the scene's output folder |

What may move: by default the ids the scene's page reads from the plan — `box('<id>')`, `… .id === '<id>'` (a shape
found by id) and `plan.light.lamps[<n>]` (id `light.lamps.<n>`) in the asset folder's `.js` files. A spec can list them
instead and group them:

```json
"layout": { "editable": ["lamppost", "lantern", "light.lamps.0"], "groups": [["lamppost", "lantern", "light.lamps.0"]] }
```

`layout` is editor data: it is not part of the scene's source hash (adding it rebuilds nothing). Handles sit on the art
in Edit mode (bands at rest) and follow the bands in Play mode (an item whose plan `plane` is a manifest layer id moves
with that layer's parallax offset; other planes count as the play plane, which does not move). Pixels are the scene's
(the page multiplies the plan's fractions by its own size). Positions only: shapes, materials and new
objects stay in the scene script.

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

## Action sample (jump, dash, roll, combo)

**PXA > Playground > Create Village Scene** uses the example hero `adventurer` and puts `PxaActionController` on it when its
sheet has the clips. Space jump (again in the air: somersault), J / left mouse three-hit combo (in the air: air slash),
K / right mouse roll, L / Left Ctrl dash; braking and turning round play by themselves. Gamepad: south, north, east, right
shoulder. The barrels near the start have `PxaHitTarget`.

Clip names it looks for (side view): `stop` `turn` `jump` `fall` `land` `flip` `dash` `roll` `attack` `attack2` `attack3`
`attack_air`. A missing clip switches that action off. `PxaActionSetup.Attach` wires another hero; `Blow.hitAt` is the second
the strike key starts at in your clip. `turn` is drawn braking first, then pushing off: the sample mirrors the sprite at
`turnMirrorAt`. The arcs, sparks and dust are effects (`fx_slash`, `fx_hit`, `fx_dust` of `examples/vfx`; `Blow.arc`, `Blow.spark`),
not part of the hero's sheet.

## PXA Studio (the window for the whole loop)

**PXA > Studio**: on first use it makes the workspace (`ArtSource/pxa`), pins the engine and writes the guide for AI agents
(`AGENTS.md`, its marked part only). Then it lists every asset with its state, builds, builds characters, effects and
objects at every save (scenes and props on request: they take the GPU), and copies a complete request for whatever AI
agent you use. Everything it does is a `pxa` command, so an agent in a terminal and a person in the window work the same way.
The CLI is found inside the package (`Tools~`, a released package), in the repository around it, or by the path set in
PXA > Scene Layout Editor > Settings.

## Effects (`vfx`) and objects (`object`)

Sheets of these types are collected in one `PxaVfxLibrary` (**PXA > Effects > Update Effect Library**; afterwards it follows
every import by itself). Put one `PxaVfx` in the scene, then:

```csharp
PxaVfx.Play("fx_hit/heavy", point, left: facesLeft);                       // "<asset>/<animation>", pivot at the point
var fire = PxaVfx.Play("fx_fire/campfire", place); fire.Light(1.5f, 4); fire.Stop();   // a loop: scale its light, end it
```

No Animator and no particle system: frames are swapped on whole pixels from a pool. The spec's `light` becomes a point
`Light2D` that flares and dies with the effect; `lit` effects take the lit sprite material. `PxaVfxLoop` is a fire that belongs
to a place in the scene. Same colour, same meaning through the whole game: see `vfx.md`.
