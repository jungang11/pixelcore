# UPSTREAM

| Item | Value |
|---|---|
| Upstream project | pixelcore — https://github.com/xikhar/pixelcore (MIT, © 2026 Shikhar) |
| Upstream paths in this repository | `skills/pixelcore/**`, `LICENSE`, `README.md`, `CHANGELOG.md`, `.gitignore` |
| Synced commit: `d6ed15e` | pixelcore 0.2.0 (`metadata.version` in `skills/pixelcore/SKILL.md`) |
| Local patches to upstream files | none |

Remotes (names only; URLs are local configuration):

- `upstream` — the pixelcore repository above (fetch only).
- `origin` — this fork.

## Sync history

| Date | Upstream commit | Version | Notes |
|---|---|---|---|
| 2026-12-07 | `d6ed15e` | 0.2.0 | Fork base. No upstream file changed since. |

## Rules

1. (Superseded 2026-12-07 by D-19) Upstream paths may be patched; each patch is a separate `upstream-patch:` commit listed under "Local patches" below. New work lives in `skills/pxa/`, `unity/`, `examples/`,
   `tools/`, `Docs/`.
2. An unavoidable change to an upstream file is kept as a separate patch under `patches/NNNN-<topic>.patch` and listed
   in the table above (and, where useful, proposed upstream after the owner's approval).
3. `node tools/check-public.mjs` verifies that the upstream paths are identical to the synced commit recorded in the
   line `Synced commit: \`<hash>\`` above. Keep that line's format.

## Sync procedure

1. `git fetch upstream && git merge upstream/main` — must merge without conflicts (a conflict means rule 1 was broken).
2. Record the new commit and date above; update the `Synced commit` line.
3. Read the upstream `CHANGELOG.md` "Upgrading" notes for API changes used by `skills/pxa`
   (`createBiped`, `createQuadruped`, `createPlan`, `drawTiny`, `createStates`, `createUiBuffer`, `rampFrom`,
   `setFrame`, `VIEWS`, `GAITS`, `scripts/lib/png.mjs`, `scripts/harness.mjs`).
4. `node --test skills/pxa/test` — golden RGBA hashes show which pixels changed.
5. Existing game workspaces keep their pinned engine (`.pxa/engine/`) until they re-pin it on purpose.

## Local patches

| Commit | Files | Reason | Re-apply after sync |
|---|---|---|---|
| (none yet) | | | |
