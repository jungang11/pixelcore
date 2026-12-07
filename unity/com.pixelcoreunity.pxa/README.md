# Pixelcore for Unity — Editor package (provisional)

> **Skeleton only.** The importer (TextureImporter settings, sprite slicing from `<id>.pxa.json`, AnimationClip
> builder) is milestone M2. The package ID `com.pixelcoreunity.pxa` and the product name are **provisional** and will
> be decided before a public release.

Independent project built on [pixelcore](https://github.com/xikhar/pixelcore) (© 2026 Shikhar, MIT). It is not
affiliated with or endorsed by the pixelcore authors. This package contains no pixelcore code: it reads the PNG and
JSON manifest that the `pxa` CLI (`skills/pxa/`) writes into `Assets/`.

- Unity: 6000.3 LTS (6000.0 not verified)
- Editor-only assembly (`includePlatforms: ["Editor"]`): nothing ships in player builds
- Manifest contract: `Docs/Project/05_DATA_CONTRACTS.md` §5 in the source repository

Licence: MIT, see `LICENSE.md`.
