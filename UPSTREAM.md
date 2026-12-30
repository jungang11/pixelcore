# UPSTREAM

| Item | Value |
|---|---|
| Upstream project | pixelcore — https://github.com/xikhar/pixelcore (MIT, © 2026 Shikhar) |
| Upstream paths in this repository | `skills/pixelcore/**`, `LICENSE`, `README.md`, `CHANGELOG.md`, `.gitignore` |
| Synced commit: `d136d71` | pixelcore 0.4.0 원본. README.md에만 P23·P24 유지 |
| Engine base: `8c77ab4` | PXA 보존 엔진 `skills/pxa/engine-0.3/`은 0.3.0+pxa.9 (P1–P22). 보존 커밋 `8a7e3d2` |

Remotes (names only; URLs are local configuration):

- `upstream` — the pixelcore repository above (fetch only).
- `origin` — this fork.

새 프로젝트는 원작 0.4.0 + PXA 패치(`0.4.0+pxa.9`)로 고정한다. [조립 방법](skills/pxa/engine-0.4/README.md)과 [선택 방법](skills/pxa/references/pixelcore-04.md)을 참고한다. 기존 프로젝트의 계열은 유지한다.

## Sync history

| Date | Upstream commit | Version | Notes |
|---|---|---|---|
| 2026-12-07 | `d6ed15e` | 0.2.0 | Fork base. No upstream file changed since. |
| 2026-12-23 | `8c77ab4` | 0.3.0 | Clean automatic merge after two move-only patch commits (`2ee8caf`, `bdbbe8d`). Every example asset pixel-identical (Vulkan). The engine now also starts on the default Windows backend (ANGLE D3D11), but far slower there: keep `PX_GPU=vulkan`. |
| 2026-12-29 | `d136d71` | 0.4.0 | D-40. `8a7e3d2`에 기존 엔진 보존, `d003b7d`로 원작 경로 복구, `32a6077` 자동 병합, `57e61ad`로 포크 안내 복원. |

## Rules

1. (Superseded 2026-12-07 by D-19) Upstream paths may be patched; each patch is a separate `upstream-patch:` commit listed under "Local patches" below. New work lives in `skills/pxa/`, `unity/`, `examples/`,
   `tools/`, `Docs/`.
2. A patch commit changes upstream paths (and this file) only, keeps the upstream output unchanged by default where it
   can (opt-in options), and is listed under "Local patches" with its reason and how to re-apply it after a sync. Where
   useful it is proposed upstream after the owner's approval.
3. `node tools/check-public.mjs` verifies that the upstream paths are identical to the synced commit recorded in the
   line `Synced commit: \`<hash>\`` above, except files listed under "Local patches" whose every change since then is
   a committed `upstream-patch:` commit listed there by hash. Keep that line's format and the backticks in the table.

## Sync procedure

1. `git fetch upstream && git merge upstream/main` — conflicts can only be in the files under "Local patches";
   re-apply those patches as described there.
   If a merge would conflict (`git merge-tree --write-tree --name-only HEAD upstream/main` lists the files), do not
   resolve it inside the merge: `check-public` rejects that. First move or adapt the local code in its own
   `upstream-patch:` commit until the preview is clean, then merge. Never use a sync that discards commits.
2. Record the new commit and date above; update the `Synced commit` line.
3. 새 원작에서 쓰는 기능과 공개 API를 확인한다. 보존본과 그 비교 기준은 원작 동기화 시 바꾸지 않는다.
4. `node --test skills/pxa/test` — golden RGBA hashes show which pixels changed.
5. Existing game workspaces keep their pinned engine (`.pxa/engine/`) until they re-pin it on purpose
   (`pxa init --update-engine`).

## Local patches

| Commit | Files | Reason | Re-apply after sync |
|---|---|---|---|
| `d003b7d` upstream-patch: D-40 | `README.md` | 충돌 방지를 위해 README와 P1–P22 엔진 6개를 8c77ab4로 복구 | 일회성 분리이며 재적용하지 않는다. 엔진 파일은 아래 표 참조 |
| `57e61ad` upstream-patch: P23·P24 | `README.md` | 자동 병합 후 두 안내 복원 | 원작 제목 아래 인용문만 유지 |
| `201ebc9` upstream-patch: PXA quick-start links (P24) | `README.md` | expose the English and Korean PXA workflows | restore the single quoted quick-start line above the P23 fork note after sync |
| `5e1c9db` upstream-patch: fork note (P23) | `README.md` | visitors of the fork must see what it is and that it is not the original project | keep upstream's README and put the quoted block back under the title |

## Engine patches

아래 표는 0.3.0 당시 경로와 이력이다. 현재 경로는 `skills/pixelcore/`를 `skills/pxa/engine-0.3/`으로 바꿔 읽는다.
0.4.0 원본은 그대로 둔다. 고정할 때만 P18·19와 P20·21 일부를 문맥 패치로 적용하고 기존 캐릭터와 삭제된 장면 API를 보존본에서 가져온다. 보존본은 `8a7e3d2`에서 복구한다. 비교 대상은 계속 `8c77ab4`다.

Default output (no new option given) is byte-identical to the 0.3.0 base for every patch below. Output does change
between patch levels for assets that use the eye options: with `eyeW` ≥ 2 or `eyeH` a P1–P6 engine draws eye px off
the skin where P7–P15 narrows the eye, and P16 clips every eye px (rows too, and an eye with no skin px left is not
drawn). Re-pinning such a workspace (`pxa init --update-engine`) changes those sprites' eye px; nothing else moves.
The renderer patches P18 and P19 add a debug view and a method; nothing calls them unless a tool asks (`pxa build` of a
scene does). `skills/pxa/test/scene-gpu.test.mjs` renders the example scene with the renderer files of the 0.3.0 base
and with the patched ones: final, depth, albedo, normal, light, bloom, sun and gi at three times are byte-identical.

| Commit | Files | Reason | Re-apply after sync |
|---|---|---|---|
| `1ec5dac` upstream-patch: body.js opt-in character quality options (P1–P6) | `skills/pixelcore/assets/engine/anim/body.js` | D-22 character quality (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §6.1 P1–P6): createBiped options `arms` `taper` `chestW` `chestH` `belly` `limbs` `handSize` `shoeSize` `fringe` `tufts` `capScale` `hairSides` `eyeW` `eyeH` `glint` `selout`, FaceOptions `flat`. All off by default: without them the biped draws exactly what it drew before (pxa goldens and 478 option × view × pose renders byte-identical) | `git cherry-pick <hash>`, or `git show <hash> -- skills/pixelcore/assets/engine/anim/body.js` piped to `git apply -3`; in a conflict keep every new option behind its `o.<name>` guard; then `node --test skills/pxa/test` (the golden pixel hashes must not move) |
| `a2cf099` upstream-patch: body.js quality-bar options (P7–P15); `2ee8caf` moves the `topFinish` / `handTone` block beside `createFigure` | `skills/pixelcore/assets/engine/anim/body.js` | D-24 quality bar (`Docs/Project/15_QUALITY_BAR.md`, `14` §10): createBiped options `legLen` `ponytail` `skirt` `hat` `hatShape` `topFinish` `handTone` `persp`, pose fields `handZ` (hand depth from the front) and `trail` (hair / hem lag); with `arms` the joint `J.sz` follows the arms; eye px are kept on the skin (an eye too wide for the head is narrowed, which never happens at the upstream sizes). All off by default: `skills/pxa/test/defaults.test.mjs` compares 74 option × view × pose render sets with the engine of the 0.3.0 base (0 differ) | as for P1–P6 (apply after it); keep every new option behind its `o.<name>` guard and the new pose fields at their neutral value (`handZ` NaN, `trail` 0); then `node --test skills/pxa/test` (defaults test and goldens must not move) |
| `2093016` upstream-patch: body.js eye clip and leg radius (P16) | `skills/pixelcore/assets/engine/anim/body.js` | S3 review (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §11): with `eyeW` / `eyeH` every eye px is clipped to `skinAt` (columns, then rows; an eye with no skin px is off), with `glint` the eye white sits beside the glint (no lone light px), joint `J.legR` (leg radius) for the Q1 crotch measure. Only behind `eyeW` / `eyeH` / `glint`; `J.legR` is a new read-only joint. Defaults byte-identical (`defaults.test.mjs`, 478 renders) | as for P7–P15 (apply after it); keep the clipping behind `sizedEyes` and the white move behind `o.glint`; then `node --test skills/pxa/test` |
| `5aeb3a3` upstream-patch: body.js motion options (P17) | `skills/pixelcore/assets/engine/anim/body.js` | S3 animation pass 2 (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §12, `17_ANIMATION_REFERENCE.md`): createBiped options `walkBob` (walk bob amplitude px, upstream 1), `headLag` (the head follows `pose.trail` ±1 px), `hairLag` (fringe, tufts sideways, side locks and the back of the head follow `pose.trail`), `swingFront` (end-on walk: the hands swing up and down opposite the legs), `sway` (end-on walk: the shoulder over the lifted leg dips). All off by default; defaults byte-identical (`defaults.test.mjs`) | as for P16 (apply after it); keep every change behind its `o.<name>` guard (`lag1` returns 0 without trail); then `node --test skills/pxa/test` |
| `9a22ef4` upstream-patch: renderer layer-id view (P18) | `skills/pixelcore/assets/engine/gfx/renderer.js`, `skills/pixelcore/assets/engine/gfx/passes/gbuffer.js`, `skills/pixelcore/assets/engine/gfx/shaders/gbuffer.glsl.js` | M3 scene decomposition (`Docs/Project/05_DATA_CONTRACTS.md` §13, `16_S2_SCENE_RESULTS.md` §7 item 1): debug view `'layer'` (`capture('layer')`): the grey id byte of what drew each px (0 sky / nothing, i = the i-th baked layer, 255 a Batch primitive), `r.layerIdNames()` names the ids. Shaders `ID_FILL_FS` / `LAYER_ID_FS` compile on first use. Nothing changes unless the view is asked for: default renders byte-identical (`scene-gpu.test.mjs`) | `git cherry-pick <hash>`, or `git show <hash> -- skills/pixelcore/assets/engine/gfx` piped to `git apply -3`; keep the view name in `DEBUG_VIEW_NAMES` (append, so earlier view indices stay) and the programs lazy; then `node --test skills/pxa/test` |
| `836feff` upstream-patch: renderer render mask (P19); `bdbbe8d` moves `setRenderMask` beside `capture` | `skills/pixelcore/assets/engine/gfx/renderer.js`, `skills/pixelcore/assets/engine/gfx/passes/gbuffer.js` | M3 scene decomposition (`05` §13, `16` §7 item 4): `r.setRenderMask({ layers, sky, batch } | null)` draws only some baked layers (and optionally the sky / the Batch) while extract, GI and shafts still see the whole scene; the key's shadow term is taken again for the masked G-buffer. `gbuffer.renderMasked`, `drawSky` split out of `render` (same calls, same order), `drawLayers` takes an optional layer filter. Off (null) by default: default renders byte-identical (`scene-gpu.test.mjs`) | as for P18 (apply after it); keep the `if (renderMask)` block between the shafts pass and the composite, and `render()` drawing exactly what it drew before; then `node --test skills/pxa/test` |
| `1092ee2` upstream-patch: body.js / figure.js motion options (P20) | `skills/pixelcore/assets/engine/anim/body.js`, `skills/pixelcore/assets/engine/anim/figure.js` | S3 animation pass 3 (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §13, `17_ANIMATION_REFERENCE.md` §4.5): createBiped options `upright` (straight legs standing and at a contact, leg bone fitted to hip over ankle, hips ride the bob in whole px, the back heel rolls up at passing, symmetric leg roots in the side walk, hands hang almost straight), `tilt` (end-on walk counter-tilt: shoulder over the lifted foot up, hip over it down), `steadyShade` (the torso part gets the new figure part option `formThrough`: its light march crosses parts drawn in front of it, so an arm swinging over it does not move its bands; the far sleeve one step lighter), `poseFolds` (a pull crease from the shoulder of the arm swung forward toward the opposite hip with a light ridge, the hem over the forward knee lit). `swingFront` range 0..2. All off by default; defaults byte-identical (`defaults.test.mjs`) | as for P17 (apply after it); keep every change behind its `o.<name>` guard and `formThrough` per part (false by default); then `node --test skills/pxa/test` |
| `298c255` upstream-patch: states.js run reach, body.js walk shoulders and knee light (P21) | `skills/pixelcore/assets/engine/anim/states.js`, `skills/pixelcore/assets/engine/anim/body.js` | S3 animation pass 4 (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §14, `17_ANIMATION_REFERENCE.md` §4.6): createStates option `runReach` 0..1 (the run foot leaving the ground trails on behind, low, so the push-off leg is straight; the swing foot tucks and reaches out ahead and down before the contact). createBiped: with `upright`, walking in profile the shoulders sit nearer the spine (a swung arm no longer humps the back); with `poseFolds`, a cap of light on the near knee (`legNear` pattern). All off by default; defaults byte-identical (`defaults.test.mjs`, createStates poses included) | as for P20 (apply after it); keep `reachFoot` behind `runReach` > 0, the shoulder factor behind `o.upright` and the knee pattern behind `o.poseFolds`; then `node --test skills/pxa/test` |
| `41057dd` upstream-patch: body.js hand and boot silhouettes (P22) | `skills/pixelcore/assets/engine/anim/body.js` | D-29 pixel density, tier hd (`Docs/Project/14_S3_CHARACTER_QUALITY.md` §15): createBiped options `handShape` ('mitt': a palm along the forearm, wider than a bare forearm that tapers to a wrist, and a thumb on its front edge) and `shoeShape` ('boot': heel, a lower toe and a flat sole with square corners; a flat sole across from the front and the back). All off by default ('ball', 'round'); defaults byte-identical (`defaults.test.mjs`) | as for P21 (apply after it); keep `mitt` / `boot` and the wrist taper behind `o.handShape === 'mitt'` / `o.shoeShape === 'boot'`; then `node --test skills/pxa/test` |

## 원작에 제안할 후보
- 시트 분리 결과를 번호와 상자로 표시하고 격자로 보정하는 기능
- 투명도 우선 배경 분리와 외곽선의 배경색 물듦 보정
- 1배와 4배를 한 장에서 확인하는 PNG 미리보기
