# NOTICE

**Pixelcore for Unity** (working title; internal codename and CLI name `pxa`) is an independent project built on
[pixelcore](https://github.com/xikhar/pixelcore), © 2026 Shikhar, MIT License. It is **not affiliated with, endorsed
by, or an official product of the pixelcore authors.** The product name, the package ID and the copyright holder of
the new code are provisional and will be decided before any public release.

The pixelcore engine, scripts and references under `skills/pixelcore/` are included **unmodified** from upstream
commit `d6ed15e` (pixelcore 0.2.0). See [UPSTREAM.md](UPSTREAM.md) for the sync history and procedure.

## Licence and ownership boundaries

| Path | Origin | Licence | Copyright |
|---|---|---|---|
| `skills/pixelcore/**` | upstream, unmodified | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar |
| `LICENSE`, `README.md`, `CHANGELOG.md`, `.gitignore` | upstream, unmodified | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar |
| `skills/pxa/**` | new (CLI + agent skill) | MIT ([skills/pxa/LICENSE](skills/pxa/LICENSE)) | <copyright holder — to be decided before public release> |
| `unity/com.pixelcoreunity.pxa/**` | new (Unity Editor package, **provisional ID**, skeleton only) | MIT (`LICENSE.md` in the package) | same as above |
| `examples/**` | new | MIT ([examples/LICENSE](examples/LICENSE)) | same as above |
| `tools/**`, `NOTICE.md`, `UPSTREAM.md`, `AGENTS.md`, `CLAUDE.md`, `Docs/**` | new | MIT (same terms as `skills/pxa/LICENSE`) | same as above |

## Copies of upstream code made by the tool

`pxa init` copies the pixelcore engine (and the upstream tools the CLI imports, such as `scripts/lib/png.mjs`) into a
game workspace at `.pxa/engine/`, together with the full upstream licence text as `.pxa/engine/LICENSE.pixelcore`.
Generated images do not contain pixelcore code.

## Upstream gallery assets

The images under `skills/pixelcore/assets/gallery/` are upstream material. They are kept as they are in this fork but
are **not** used in new documentation, examples, promotional images or distribution bundles of this project
(see `Docs/Project/08_OSS_LICENSE_AND_RELEASE.md` §4).
