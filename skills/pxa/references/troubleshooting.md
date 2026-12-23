# Troubleshooting

Start with `pxa doctor` (all paths) or `pxa doctor --cpu` (characters only). Every message names files relative to
the workspace (`<workspace>`, `<engine>`, `<pxa>`, `~`): no absolute paths.

## Environment (exit 3)

| Symptom | Cause / fix |
|---|---|
| `Node … is too old` | Node 22 or newer |
| `pixelcore skill not found` | keep `skills/pixelcore` beside `skills/pxa`, or set `PXA_PIXELCORE=<folder>` |
| `no pinned engine in .pxa/engine` | `pxa init` in the workspace (`.pxa/engine` is meant to be committed) |
| `a scene renders on the GPU and needs Chrome or Edge` | install Chrome / Edge or set `CHROME=<path to the browser executable>` (Windows: the default install folders are searched; set it when Chrome lives elsewhere) |
| `the browser could not start a WebGL2 page`, shader link errors | **Windows: set `PX_GPU=vulkan`** (the default ANGLE D3D11 backend compiles the engine shaders for minutes; before pixelcore 0.3.0 it failed). `PX_GPU=swiftshader` works everywhere but is much slower. `pxa doctor` probes the backends in order (Windows vulkan → swiftshader, macOS metal → swiftshader) and says which one works |
| `writing … failed` (`write failed`) | the output folder is read-only or a file is locked (Unity, a virus scanner); pxa retries renames briefly, then gives up for that asset only |

Typical Windows shell setup for GPU assets (scenes, props):

```sh
export CHROME="C:/Program Files/Google/Chrome/Application/chrome.exe"   # only if not found automatically
export PX_GPU=vulkan
```

## Build results

| Symptom | Cause / fix |
|---|---|
| exit 1, `gate <id> failed` | fix the first failing gate (`gates.md`, the `fix` line); at most two attempts per visual issue, then report a gap |
| exit 2 | a spec or usage error; the message has the JSON path (`assets/hero/asset.json: animations[0].motion.kind: …`) |
| exit 4 `… was edited by hand` | a generated PNG or manifest changed since pxa wrote it. Restore it from VCS, or `--force` to overwrite. A manifest whose line endings alone changed (git autocrlf) is not an edit |
| exit 4 `… already exists and was not written by pxa` | a file with the output's name is there: `--adopt` takes it over, `--force` ignores every protection |
| `up to date` but you want a new render | `pxa build <id> --rebuild` (an environment change such as another GPU backend is not an input) |
| everything rebuilds after a pxa update | pxa's own scripts are an input of every asset: one full build, then up to date again |
| warning `.pxa/engine differs from engine.hash` | the pinned engine was edited: restore it, or re-pin on purpose (`pxa engine update`) |
| `pxa engine status` says `update available` | the pixelcore skill changed (upstream sync, local patch). `pxa engine update [<id>…]` builds every (named) asset with it in a temp copy and lists the sprites / textures whose px change; `--accept` re-pins (same as `pxa init --update-engine`) when none of the assets it built failed — name no ids to check them all; the next build renders every asset |
| `pxa engine status` says `the pinned copy was edited` | `.pxa/engine` was changed by hand while the skill still is the recorded engine: `pxa init --update-engine` restores it |
| no `.preview.gif` | ffmpeg not on PATH (`pxa doctor` warns); the PNG preview is written anyway |
| `quality Qn: …` warnings | the character misses a point of the quality bar (`spec.md` "Quality report"); fix before asking a person to look |

## Scenes and props

| Symptom | Cause / fix |
|---|---|
| `the page renders WxH, expected …` | a scrolling scene's page must take its width from the URL parameter `width` (`backdrop/main.js`) |
| `static-stable` / `seam` fail | time-driven light outside the loop clock (breath, shaft sway, mist speed): turn it off or make its period divide the loop |
| `recompose` over the limit | a moving item is not listed in `movers` / `fx`, or two elements share a depth |
| warning `lights: a light without a name is exported as "light<k>"` or `the name … is used by more than one light` | give every `renderer.addLight` call a stable lower-case `name`; generated ids change when the light order changes and Unity references to `Lights/<id>` go stale |
| warning `lights: the page added no light` | the page passed nothing to `renderer.addLight` while baking; check that the lights are added in the frame callback |
| Unity: no glow at run time | `PxaSceneLights.glow` Auto shows the glow only when the camera can bloom it: camera and pipeline HDR on, Post Processing on the camera, an active Bloom in its volumes (Assets > Create > PXA > Glow Bloom Profile on a Global Volume). `glow = On` forces it |
| Unity: lit sprites dark / tinted after `light2D` on | URP 2D: with any Light2D on, lit sprites outside the lights go dark; add a Global Light 2D, or keep `light2D` off and use unlit materials for baked art |
| a prop in a scene's light is too bright | pass `occ: api.occ` to its solid surfaces |
| a prop does not rebuild after editing its scene | it does when it has `light.from` that scene; a standalone prop does not depend on scenes |

## Unity

| Symptom | Cause / fix |
|---|---|
| sprites do not change after a build | the Editor imports on focus: focus it or Assets > Refresh; Assets > PXA > Reimport PXA Sheets / Reimport PXA Scenes |
| `[PXA] …: the PNG does not match texture.sha256 …, keeping the previous sprites` | the PNG and manifest disagree (a build was interrupted, or the PNG was edited): `pxa build` again (`--force` if the PNG was edited) |
| `[PXA] … edited by hand` | the manifest was changed by hand; it is applied, but the next `pxa build` stops with exit 4 |
| references Missing after a rebuild | a sprite name changed (asset id, animation name, views or facing changed): see `unity.md` |
| batchmode: `It looks like another Unity instance is running with this project open` | batchmode cannot open a project the Editor has open (`Temp/UnityLockfile`): `tools/unity-regress.mjs` runs on a copy |
