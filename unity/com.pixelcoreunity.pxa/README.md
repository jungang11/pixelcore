# Pixelcore for Unity — Editor package (provisional)

Importer for what the `pxa` CLI (`skills/pxa/`) writes into `Assets/`: sprite sheets (`<id>.png` plus the manifest
`<id>.pxa.json`) and decomposed scenes (`<id>__<element>.png` plus a `pxa-scene` manifest, built into a prefab). The package ID `com.pixelcoreunity.pxa` and the product name are **provisional** and will
be decided before a public release.

Independent project built on [pixelcore](https://github.com/xikhar/pixelcore) (© 2026 Shikhar, MIT). It is not
affiliated with or endorsed by the pixelcore authors. This package contains no pixelcore code and does not need Node.

- Unity: 6000.3 LTS (6000.0 not verified). Depends on `com.unity.2d.sprite`.
- Editor assembly (`includePlatforms: ["Editor"]`) plus one small runtime component, `PxaSceneParallax`
  (`Runtime/`, assembly `PixelcoreUnity.Pxa.Runtime`), which scene prefabs use for parallax. Sheets need nothing at run time.
- What it produces is standard Unity data (TextureImporter settings in the PNG `.meta`, `.anim` clips, prefabs), so
  removing the package keeps every sprite, clip and reference (scene prefabs then show a missing script instead of the
  parallax component).

## What happens on import

| Step | Result |
|---|---|
| PNG with a sibling `.pxa.json` | Sprite, Multiple, Point, uncompressed, no mipmaps, Clamp, FullRect, PPU from the manifest, max size = next power of two |
| Sprites | One per manifest sprite. The sprite ID comes from the manifest `id`, so the fileID that scenes, prefabs and clips use stays the same when the sheet is regenerated. Deleted frames go Missing; adding the name back restores the reference |
| Clips | One `.anim` per manifest animation, next to the PNG on first import (`<asset>__<clip>.anim`). Found again by asset label, so moved clips are updated in place. Frame lengths follow `dur`, `loop` sets Loop Time |
| Manifest changed alone | The PNG is reimported (source dependency plus a content key stored in the importer `userData`, also after a move or rename) |
| PNG newer than its manifest | Previous sprites are kept until the manifest arrives |

Problems you can fix (invalid manifest, PNG edited by hand, manifest edited by hand) show up as `[PXA]` warnings.
Commit the PNG `.meta` files: they hold the sprite IDs.

## Scenes (`pxa build <scene>`)

A scene manifest (`"format": "pxa-scene"`) lists textures and elements (static layers, movers, mover light/shadow
sheets, fx) in draw order. When its textures and manifest are imported:

| Output | Content |
|---|---|
| Textures | As sheets: Point, uncompressed, no mipmaps, FullRect, PPU from the manifest; sprite IDs from the manifest, pivot top left |
| `<id>.prefab` | Root with `Animator` and `PxaSceneParallax`; one child per element (`<element>`, the parallax target) with a child `sprite` (SpriteRenderer, `sortingOrder` = order × 10, Sprite-Unlit-Default on new renderers) |
| `<id>__loop.anim` | One looping clip: sprite keys for every animated element, stepped position keys for cells that move |
| `<id>.controller` | One state playing the loop clip |

Regeneration (`pxa build` again) updates these assets in place. Kept: the GUIDs of prefab, clip, controller and
textures; sprite fileIDs; the fileIDs of element objects and their components (found by name); objects and components
you add to the prefab; the controller; transforms of the root; renderer settings other than sprite, sorting order and position.
Overwritten on each build: each element's local position, sprite and sorting order, the clip's curves (bindings that
the importer did not write stay), the parallax list. The controller is created once and then left alone (the clip it
plays keeps its GUID). An element that is no longer in the
manifest is deactivated, never deleted. An invalid or stale manifest leaves the prefab as it is (`[PXA]` warning).
**Assets > PXA > Reimport PXA Scenes** applies every scene manifest again.

Parallax: `PxaSceneParallax` moves each element by camera offset × (1 − parallax), snapped to whole pixels. The origin is
the camera position at start (or `origin`). Use a Pixel Perfect Camera with Assets PPU = the manifest `ppu`.

### Scene lights (spec `lights`, D-28)

A manifest with `lights` / `glow` adds to the prefab (nothing changes for manifests without them):

| Object | Content |
|---|---|
| `Lights` | `PxaSceneLights`: run-time switch (`lightsOn`, `intensityScale`, `glow` Auto / On / Off, `glowIntensity`, `light2D`), API `SetLightsOn`, `SetIntensityScale`, `Get(id)`, `SetLightOn(id, on)` |
| `Lights/<id>` | `PxaSceneLight` at the light's scene place, moved with its band by `PxaSceneParallax`. Yours: `on`, `intensityScale`, `tint`, `flicker`, `flickerSpeed`. Lights that change over the loop get `m_ClipIntensity` / `m_ClipOn` curves in the loop clip |
| Light2D (Point; Freeform when the light has `aspect`) | Only with the URP 2D Renderer; off in the prefab, on at run time when `light2D` is set (a Light2D changes every lit sprite of the scene). A stretched pool (`aspect` ≠ 1) becomes a freeform capsule: a URP point light ignores the transform scale. A Light2D of your own keeps its type |
| `<element>/glow`, `<element>/glow__<light>` | SpriteRenderer, `PXA/Sprite Glow` (additive HDR), sorting order = element × 10 + 1, off in the prefab |

The prefab therefore renders exactly as baked in edit mode. Glow is shown at run time when the camera can bloom it (`glow` Auto: HDR, Post Processing, an active Bloom);
with **Assets > Create > PXA > Glow Bloom Profile** (Bloom threshold 1.5, saved in the selected folder or the PXA
output folder) on a Global Volume and Post Processing on the camera, only the glow px bloom. HDR on moves some colours
by 1 unit; keep it off when you do not use the glow. Removed lights / glow are deactivated, never deleted.

## Settings and menus

- Project Settings > Pixelcore for Unity (PXA): clip binding path (default empty = the Animator's own GameObject),
  default pixels per unit (manifests without `texture.ppu`), lighting hint. Then use **Reimport all PXA sheets**.
- Assets > PXA > Reimport PXA Sheets.
- GameObject > PXA > Use Unlit Sprite Material: for sheets with baked shading under URP 2D lights. The importer never
  changes renderers by itself.

## Showcase scene

**PXA > Create Showcase Scene** builds `Assets/__PxaShowcase__/Showcase.unity` with every PXA clip in the project: one
group per sheet (title = asset id), one cell per clip (SpriteRenderer + Animator, label `<anim> / <view>`),
on the mid-grey camera background and again on a dark backdrop for a contrast check. **Press Play to see the
animations** (in Edit mode each cell shows its first frame). Non-looping clips hold their last frame for 0.5 s and
restart.

- Run it again after adding or rebuilding sheets: it opens the scene (asking to save other modified scenes first),
  replaces the generated `PXA Showcase` root and saves the scene. The scene GUID, the controllers
  (`Assets/__PxaShowcase__/Controllers/<asset>__<clip>__<clip GUID prefix>.controller`, one per clip) and
  `Backdrop.png` keep their paths and GUIDs. Other objects you add to the scene stay. Nothing else is modified.
  Controllers of removed clips are not deleted.
- Layout: the cells-per-line, sheet columns and dark block position (below or beside) are chosen so the whole grid fits
  the current Game view at the largest integer zoom. If it does not fit even at 1x, the camera scales down (not pixel
  perfect) instead of cropping.
- Camera: orthographic. With URP (or the 2D Pixel Perfect package) a Pixel Perfect Camera is added with Assets PPU =
  the most common sheet PPU. Sprites use Sprite-Unlit-Default when URP is installed.
- **PXA > Showcase Fit to View** after resizing the Game view (Edit mode: rebuilds and saves the scene for the new size;
  Play mode: fits the camera only). **PXA > Showcase Zoom 1x / 2x / 4x** set an integer zoom and centre on the
  selected cell, if any.
- Editor menu items only; the scene contains no scripts from this package.

## Tests

EditMode tests live in `Tests/Editor` (fixture in `Tests/Editor/Fixtures~`). For a local `file:` package add
`"testables": ["com.pixelcoreunity.pxa"]` to the project `Packages/manifest.json`. The tests create and delete
`Assets/__PxaTests__` only (the showcase tests build into a scene there, opened additively).

Manifest contract: `Docs/Project/05_DATA_CONTRACTS.md` §5 in the source repository. Licence: MIT, see `LICENSE.md`.
