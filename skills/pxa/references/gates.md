# Gates (pxa build / pxa check)

A build writes nothing unless every gate passes (exit 1). Warnings never fail a build. The report
(`build/<id>.report.json`) lists each gate with `first` (the first failure) and `fix` (one line of advice).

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

Not automated in v1 (do them by eye on `pxa preview`): the figure reads at 1× on the checker, the face is not hidden in
the front view, the attack reads as an attack. A person signs off the preview.

Exit codes: 0 ok · 1 gate or render failure · 2 usage or schema error · 3 environment (no pinned engine, Node < 22,
no browser for the GPU path) · 4 output conflict (an output was edited by hand or exists without a pxa manifest:
`--adopt` takes over files that pxa did not write, `--force` ignores every protection; a manifest that is not valid JSON
needs `--force`). A write failure of one asset (`status: "write failed"`, exit 3) does not stop the others.
Messages, reports and `--json` output never hold absolute paths: `<workspace>`, `<engine>`, `<pxa>`, `~`, `<path>`.
