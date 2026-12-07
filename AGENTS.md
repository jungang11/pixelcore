# AGENTS.md — repository rules for coding agents (Claude Code, Codex, …)

This repository is a fork of [pixelcore](https://github.com/xikhar/pixelcore) (MIT, © 2026 Shikhar) used as the base
of an independent Unity 2D asset pipeline (working name **PXA**). It is not an official pixelcore product.

## Read first
- `Docs/Project/README.md` — document index and current status (design docs are in Korean)
- `Docs/Project/WORK_LOG.md` — latest work, newest entry first

## Hard rules
1. **Do not modify upstream files**: `skills/pixelcore/**`, `LICENSE`, `CHANGELOG.md`, `README.md`, `.gitignore`.
   New work goes in new directories (`skills/pxa/`, `unity/`, `examples/`, `Docs/`). An unavoidable upstream change
   is a separate patch recorded in `UPSTREAM.md`.
2. Keep upstream MIT notices intact. New code is MIT in its own directory (see `Docs/Project/08_OSS_LICENSE_AND_RELEASE.md`).
3. No commits, pushes, tags or releases without the user's explicit approval for that action.
4. No personal data, credentials, absolute local paths, machine names or emails in tracked files or generated
   manifests. Use placeholders such as `<work folder>`.
5. No new npm dependencies without approval. Node ≥ 22 built-ins only.
6. Unity: scene saves, prefab apply, asset deletion and ProjectSettings/package changes need explicit approval;
   use Unity MCP for inspection and tests.
7. Do not use upstream `scripts/round.mjs` for asset work (it starts a budget clock). Finish on gates, not on time.

## Environment notes (Windows)
- Upstream scripts need `CHROME=<path to chrome.exe>` on Windows (no Windows paths in `harness.mjs`).
- Engine pages fail on the default ANGLE D3D11 backend; use `PX_GPU=vulkan` (or `swiftshader`).
- Run experiments in a temp folder, not in the repo.

## Verification
Proportional to risk: docs → links/format; CPU render → golden hashes; Unity code → EditMode tests; output
contract → golden + EditMode + one manual check. Report anything not verified as a gap.
