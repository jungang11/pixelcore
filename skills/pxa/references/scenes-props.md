# Scenes and props (GPU path)

Normative contract: `Docs/Project/05_DATA_CONTRACTS.md` §13 (scenes), §14 (props). Schemas:
`skills/pxa/schema/scene.schema.json`, `prop.schema.json`. Both render in headless Chrome with the pinned engine
(`pxa doctor` must pass; on Windows set `CHROME` and `PX_GPU=vulkan`, see `troubleshooting.md`). Templates to copy:
`examples/scenes/assets/` (`harbour` living scene, `workshop` interior, `backdrop` static scrolling background, props
`barrel` `crate` `bollard` in the harbour's light, `lamp` `sign` `plant` standalone).

## Scene `assets/<id>/asset.json` (`"type": "scene"`)

| Field | Meaning |
|---|---|
| `size` `[w, h]` | the view in px (16..2048) |
| `module` | the page script next to `asset.json` (default `main.js`); it renders with the engine's `createApp` into `canvas#view` and leaves out the items named in the URL parameter `hide=<id,…>` |
| `loop` `{ seconds, fps }` | loop length; seconds × fps must be whole. **Omit for a static background** (1 frame, no movers / fx, no clip in Unity) |
| `movers[]` `{ id, steps?, parallax?, influence? }` | moving items (a Batch item or a drawn layer of the page). `steps` = held drawings per loop (must divide the frames); `influence: { min }` = a `<id>_light` sheet of the light / shadow it casts on static layers, `false` = none |
| `fx[]` `{ id, z?, mode }` | light shafts, haze, glints: `over` (default, exact in Linear projects) or `add` |
| `scroll` `{ x }` | the camera may pan x px in all (x/2 each side); the page must take its width from the URL parameter `width` (see `backdrop/main.js`) |
| `scale` `{ figure }` | px height of a 1.75 m figure on the play plane; props built in this scene's light check their `height` against it |
| `gates` `{ maxRecomposeError: 2, maxMemoryMB: 64 }` | limits of the `recompose` and `memory` gates |
| `ppu`, `padding`, `notes` | as for sheets (`notes` is not an input) |

Every file in the scene folder is an input (hashed; `.js` files are checked for `Math.random`, `Date`,
`performance.now`, `crypto` randomness). Time-driven light must follow the loop clock (periods that divide the loop).

Output: `<id>__<element>.png` per element + `<id>.pxa.json` (`format: "pxa-scene"`). Elements: static layers (engine
layer names; a layer a mover passes through is split into `_back` / `_front`), movers, `<mover>_light`, fx. Unity
builds a prefab with a loop clip and an Animator from it (`unity.md`). `build/<id>.recompose.png` shows engine |
recomposed | difference × 8 for frame 0; a scrolling scene also writes `build/<id>.scroll.png`.

## Prop `assets/<id>/asset.json` (`"type": "prop"`)

| Field | Default | Meaning |
|---|---|---|
| `size` `[w, h]` | required | the cell (8..512 px) |
| `module` | `prop.js` | the drawing module next to `asset.json` |
| `style` | project default | its `light` direction is the key light; default ppu; outline colour |
| `pivot` | `[floor(w/2), h − 2]` | edge pivot, as for characters (raised to fit a shadow) |
| `animations[]` | one still `idle` | `{ name, frames: 1, fps: 8, loop: true }` |
| `light` | `{ intensity 0.75, ambient 0.34, warm 0.3 }` | standalone key light, or `{ from: "<scene>", at: [x, y], palette: "scene" \| "both" }`: render in that scene's light, its lamps placed where `at` (the pivot's place in the scene view) puts the prop |
| `outline` | `style` (standalone), `none` (in a scene's light) | the module's `api.outline` |
| `height` | — | metres, with `light.from` and the scene's `scale.figure`: gate `scale` (±12 %) |
| `shadow` | — | `{ mode: "sprite" \| "baked", alpha 0.6, spread 1.15, offset [0, 0] }`: a contact shadow ellipse; `sprite` adds `<id>__shadow` (same cell and pivot, no clip, `texture.alpha: "soft"`) |

Module (`prop.js`): `export const ramps` (palette ramps), `export function paint(L, api)` (the baked art: surfaces with
`z`, `occ`, `emis`), optional `export function frame(r, t, api)` (per frame: `r.batch`, `r.fx`, `r.addLight`), optional
`export const env` (LightEnv patch, standalone only). `api` = `{ PX, W, H, anim, frames, T, key, z, cycle(t, n, ph),
step(t), outline(L, color?), scene, occ }`. In a scene's light pass `occ: api.occ` to solid surfaces (otherwise they
come out about 1.7 × too bright). The alpha is keyed on the depth view (sky = transparent).

Output: a sprite sheet like a character's (`format: "pxa-sheet"`, `generator.renderer: "gpu"`), sprites
`<id>__<anim>__<k>`, one clip per animation; with `light.from` also `light`, with a shadow `shadow` in the manifest.
A prop in a scene's light depends on that scene: editing the scene's spec or page rebuilds the prop on the next
`pxa build` (incremental key, `spec.md`).

## Iterating on a scene or prop

1. `pxa build <id>`: read the first failing gate and its `fix`; `build/<id>.recompose.png` for a scene.
2. `pxa preview <id>`: scene → `build/<id>.preview.png` (8 recomposed frames + element strip) and a loop GIF (needs
   ffmpeg); prop → sheet at 1× and 4× + GIF. A still scene has no GIF.
3. Change the page / module / spec and build again; unchanged assets report `up to date` and cost nothing.
   A scene build is the slow step (harbour, 19 elements: about 140 s; the static backdrop: a few seconds).
4. Look at the preview once; a person signs it off.
