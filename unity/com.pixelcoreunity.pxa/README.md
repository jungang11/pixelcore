# Pixelcore for Unity — Editor package (provisional)

Editor-only importer for the sprite sheets that the `pxa` CLI (`skills/pxa/`) writes into `Assets/`: `<id>.png` plus
the manifest `<id>.pxa.json`. The package ID `com.pixelcoreunity.pxa` and the product name are **provisional** and will
be decided before a public release.

Independent project built on [pixelcore](https://github.com/xikhar/pixelcore) (© 2026 Shikhar, MIT). It is not
affiliated with or endorsed by the pixelcore authors. This package contains no pixelcore code and does not need Node.

- Unity: 6000.3 LTS (6000.0 not verified). Depends on `com.unity.2d.sprite`.
- Editor-only assembly (`includePlatforms: ["Editor"]`): nothing ships in player builds.
- What it produces is standard Unity data (TextureImporter settings in the PNG `.meta`, `.anim` clips), so removing the
  package keeps every sprite, clip and reference.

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

## Settings and menus

- Project Settings > Pixelcore for Unity (PXA): clip binding path (default empty = the Animator's own GameObject),
  default pixels per unit (manifests without `texture.ppu`), lighting hint. Then use **Reimport all PXA sheets**.
- Assets > PXA > Reimport PXA Sheets.
- GameObject > PXA > Use Unlit Sprite Material: for sheets with baked shading under URP 2D lights. The importer never
  changes renderers by itself.

## Tests

EditMode tests live in `Tests/Editor` (fixture in `Tests/Editor/Fixtures~`). For a local `file:` package add
`"testables": ["com.pixelcoreunity.pxa"]` to the project `Packages/manifest.json`. The tests create and delete
`Assets/__PxaTests__` only.

Manifest contract: `Docs/Project/05_DATA_CONTRACTS.md` §5 in the source repository. Licence: MIT, see `LICENSE.md`.
