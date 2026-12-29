# NOTICE

**Pixelcore for Unity** (working title; internal codename and CLI name `pxa`) is an independent project built on
[pixelcore](https://github.com/xikhar/pixelcore), © 2026 Shikhar, MIT License. It is **not affiliated with, endorsed
by, or an official product of the pixelcore authors.** The product name and the package ID are
provisional. The new code is © 2026 jungang11.

원작 `skills/pixelcore/`는 0.4.0(`d136d71`) 그대로다. 최상위 README에는 포크 안내만 덧붙였다.
PXA는 0.3.0(`8c77ab4`)의 엔진 6개 파일에 패치를 적용한 보존본을 기본으로 사용한다.
패치와 동기화 이력은 [UPSTREAM.md](UPSTREAM.md)에 있다.

## Licence and ownership boundaries

| Path | Origin | Licence | Copyright |
|---|---|---|---|
| `skills/pixelcore/**` | 원작 0.4.0 | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar |
| `skills/pxa/engine-0.3/**` | 0.3.0 + P1–P22 | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar; patches © 2026 jungang11 |
| `LICENSE`, `CHANGELOG.md`, `.gitignore` | upstream, unmodified | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar |
| `README.md` | upstream; fork note and quick-start links added | MIT ([LICENSE](LICENSE)) | © 2026 Shikhar; additions © 2026 jungang11 |
| `skills/pxa/**` (보존본 제외) | new (CLI + agent skill) | MIT ([skills/pxa/LICENSE](skills/pxa/LICENSE)) | © 2026 jungang11 |
| `unity/com.pixelcoreunity.pxa/**` | new (Unity Editor package, **provisional ID**, skeleton only) | MIT (`LICENSE.md` in the package) | same as above |
| `unity-sample/**` | new (sample project written by `tools/unity-sample.mjs`) | MIT ([unity-sample/LICENSE](unity-sample/LICENSE)) | same as above |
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
