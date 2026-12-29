# AGENTS.md — repository rules for coding agents (Claude Code, Codex, …)

This repository is a fork of [pixelcore](https://github.com/xikhar/pixelcore) (MIT, © 2026 Shikhar) used as the base
of an independent Unity 2D asset pipeline (working name **PXA**). It is not an official pixelcore product.

## Read first
- `Docs/Project/README.md` — document index and current status (design docs are in Korean)
- `Docs/Project/WORK_LOG.md` — latest work, newest entry first
- `.github/README.md` and `README.ko.md` — the front page GitHub shows for this fork; the root `README.md` stays the upstream one

## Hard rules
1. **Upstream files may be improved, but every change is a tracked patch** (user decision D-19, 2026-12-07):
   `skills/pixelcore/**`, `LICENSE`, `CHANGELOG.md`, `README.md`, `.gitignore`. Prefer new directories (`skills/pxa/`,
   `unity/`, `unity-sample/`, `examples/`, `Docs/`). An upstream edit must be a separate commit prefixed `upstream-patch:` and listed in
   `UPSTREAM.md` (file, reason, how to re-apply after a sync). Never change `LICENSE` or remove MIT notices.
2. Keep upstream MIT notices intact. New code is MIT in its own directory (see `Docs/Project/08_OSS_LICENSE_AND_RELEASE.md`).
3. No commits, pushes, tags or releases without the user's explicit approval for that action.
4. No personal data, credentials, absolute local paths, machine names or emails in tracked files or generated
   manifests. Use placeholders such as `<work folder>`.
5. No new npm dependencies without approval. Node ≥ 22 built-ins only.
6. Unity: scene saves, prefab apply, asset deletion and ProjectSettings/package changes need explicit approval;
   use Unity MCP for inspection and tests.
7. `unity-sample/` is a filtered copy written by `tools/unity-sample.mjs`: change the source, then refresh it. Never put
   bought or third-party assets into the repository.
8. Do not use upstream `scripts/round.mjs` for asset work (it starts a budget clock). Finish on gates, not on time.

## Environment notes (Windows)
- Upstream scripts need `CHROME=<path to chrome.exe>` on Windows (no Windows paths in `harness.mjs`).
- Use `PX_GPU=vulkan` (or `swiftshader`): since pixelcore 0.3.0 engine pages also start on the default ANGLE D3D11
  backend, but take minutes there instead of seconds, and single px can differ.
- Run experiments in a temp folder, not in the repo.

## Verification
Proportional to risk: docs → links/format; CPU render → golden hashes; Unity code → EditMode tests; output
contract → golden + EditMode + one manual check. Report anything not verified as a gap.
