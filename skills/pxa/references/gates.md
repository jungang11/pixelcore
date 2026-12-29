# Gates (pxa build / pxa check)

A build writes nothing unless every gate passes (exit 1). Warnings never fail a build. The report
(`build/<id>.report.json`) lists each gate with `first` (the first failure) and `fix` (one line of advice).

## Sprite quality (advisory)

Use `build --verbose` to see every score. A miss never blocks output. Inspect the indicated frame first.

| Score | Measurement |
|---|---|
| S1 | Opaque palette size |
| S2 | Share of pixels without a same-colour neighbour in eight directions |
| S3 | Thin tips as a share of the rim |
| S4 | Lightness range between the 10th and 90th percentiles |
| S5 | Edge contrast against light and dark backgrounds |
| S6 / S7 | Share of lit / shaded edges |
| S8 | Change in opaque area between adjacent poses |
| S9 | Change in aligned head pixels |
| S10 | Red pixels bleeding onto brown edges |
| S11 | Dark pixel cluster around a suspected eye. Missing candidates need visual review. |

## Characters (CPU)

| Tier | Gate | Fails when | Usual fix |
|---|---|---|---|
| T0 | `render-ok` | the renderer threw | read the message; a custom module bug or an option the engine rejects |
| T0 | `deterministic` | a second render, rows in a shuffled order with fresh rigs, differs | state carried between frames or rows (custom module); report it |
| T0 | `alpha-binary` | a pixel has alpha other than 0 or 255 | CPU figures are opaque; check custom draw code |
| T0 | `non-empty` | a frame has no opaque pixel | pivot or cell puts the figure outside the cell |
| T0 | `fits-cell` | a pixel lands outside the cell or on its 1 px border, or the figure dropped rects | larger `cell` (include weapon reach) or move `pivot` |
| T0 | `palette` | more colours than `style.paletteBudget`, or a colour outside the style ramps + outline (+ hit-flash colours) | fewer ramps / steps, or raise the budget |
| T0 | `texture-size` | the sheet is larger than `defaults.maxTextureSize` (4096) | fewer frames per row, a smaller cell, or split the asset |
| T0 | `names-unique` | two sprites or clips share a name (case-insensitive) | rename an animation |
| T0 | `manifest-clean` | the manifest holds an absolute path, drive letter, home path or e-mail | report it (a bug) |
| T0 | `lone-px` | **warning**: > 1 % of opaque px have no equal 8-neighbour (a diagonal 1 px line is not counted) | usually fine at small sizes; upstream galleries exceed it too |
| T1 | `seam` | a looping stand / walk / run / climb row: the frame at t = T differs from frame 0 | whole strides; breath / blink lists are per frame |
| T1 | `pivot-stable` | a grounded row (stand, walk, keys with `grounded: true`) has a frame whose lowest opaque row is not `pivot[1] - 1` | a key crouches or lifts the feet: drop `grounded`, or lower the crouch |
| T1 | `frame-unique` | **warning**: two neighbouring frames are identical | merge them into one key with `dur: 2` |

## Props (GPU)

| Tier | Gate | Fails when | Usual fix |
|---|---|---|---|
| T0 | `render-ok` | the page or module threw, or the browser could not start | the message; `pxa doctor` for the browser |
| T0 | `deterministic` | a second page load renders frame 0 differently | the module uses time or randomness outside `t` |
| T1 | `seam` | a looping animation: t = T differs from t = 0 | periods must divide the loop: `api.cycle(t, n)`, `api.step(t)` |
| T0 | `not-empty` | a frame has no opaque px | `paint()` draws nothing nearer than the sky (z) |
| T0 | `fits-cell` | an opaque px on the cell's 1 px border | larger `size` or a smaller drawing |
| T0 | `palette` | a colour outside the module's ramps (scene light: the scene's palette), > 256 colours; **warning** without ramps | an unsnapped colour; `light.palette: "both"` |
| T1 | `scale` | with `height`: the drawn height is more than 12 % off `height × scale.figure / 1.75` | draw at the expected size, or correct `height` |
| T0 | `shadow` | with `shadow`: nothing to put it under, or the ellipse is cut by the cell border | more room under / beside the base (size, pivot), smaller `spread` |
| T2 | `frames-differ` | **warning**: every frame of an animation is the same | `frame()` changes nothing with `t`, or set `frames: 1` |
| T0 | `manifest-clean` | as for characters | report it |

## Scenes (GPU)

| Tier | Gate | Fails when | Usual fix |
|---|---|---|---|
| T0 | `render-ok` | the page threw, uploaded no layers, or rendered another size | the message; a scrolling page must read `?width=` |
| T0 | `deterministic` | the static render differs between two loads | time or randomness outside the loop clock |
| T0 | `static-stable` | the scene with every mover / fx hidden changes with time | turn off time-driven light (`lights.breath`, shaft sway, `fog.mistSpeed`, cookie speed) or list the item in `movers` / `fx` |
| T1 | `seam` | frame T differs from frame 0 | periods must divide the loop |
| T1 | `recompose` | recomposed frames differ from the full render in more than `gates.maxRecomposeError` % px (mean) | list every moving item, give each element its own z, check `influence.min` |
| T0 | `palette` | a colour outside the page palette (> 256 colours); **warning** without a registered palette | a pass after the grade, unsnapped UI |
| T0 | `texture-size` | an element texture exceeds `maxTextureSize` | fewer `steps`, a higher `influence.min` |
| T1 | `memory` | all textures > `gates.maxMemoryMB` (RGBA8) | fewer steps / frames, raise the limit |
| T0 | `scroll-cover` | with `scroll`: an empty view px, or a layer touching the view's side ends inside the travel | paint every layer across the page width (`?width=`), or a smaller `scroll.x` |
| T0 | `page-cover` | with `scroll.layers: "full"`: a static layer whose painted columns do not reach both sides of the bake (a layer cut off in the editor) | paint the layer across the whole page width, or `scroll.layers: "reach"` |
| T0 | `names-unique` | element / sprite names clash | rename the mover / fx or the engine layer |
| T0 | `manifest-clean` | as for characters | report it |

## Build statuses

`new` `updated` `unchanged` (rendered, same bytes, nothing written) `forced` `adopted` · `up to date` (inputs and
outputs unchanged since the last successful build: not rendered, gates not run, report kept; `--rebuild` renders) ·
`conflict` (exit 4) `write failed` (exit 3) `not written (dry run)` `not written (gate failed)` · `spec error`
`render failed` `environment error`.

Not automated in v1 (do them by eye on `pxa preview`): the figure reads at 1× on the checker, the face is not hidden in
the front view, the attack reads as an attack. A person signs off the preview.

Exit codes: 0 ok · 1 gate or render failure · 2 usage or schema error · 3 environment (no pinned engine, Node < 22,
no browser for the GPU path) · 4 output conflict (an output was edited by hand or exists without a pxa manifest:
`--adopt` takes over files that pxa did not write, `--force` ignores every protection; a manifest that is not valid JSON
needs `--force`). A write failure of one asset (`status: "write failed"`, exit 3) does not stop the others.
Messages, reports and `--json` output never hold absolute paths: `<workspace>`, `<engine>`, `<pxa>`, `~`, `<path>`.
