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
| `fx[]` `{ id, z?, mode, follows? }` | light shafts, haze, glints: `over` (default, exact in Linear projects) or `add`. `follows: "<light id>"` (needs `lights`): the fx belongs to that light (haze, sparks round a lamp) and moves with the light's band; mode defaults to `add-linear` (see below) |
| `scroll` `{ x, layers? }` | the camera may pan x px in all (x/2 each side); the page must take its width from the URL parameter `width` (see `backdrop/main.js`). `layers`: `"reach"` (default) keeps of each static layer only the columns the camera can reach (smallest textures; far layers end short of the scene in the editor); `"full"` keeps every layer as wide as the bake, so the sky and far layers span the whole scene in the editor and in a wider view (gate `page-cover`). Use `"full"` for maps a level designer works on in the scene view |
| `scale` `{ figure }` | px height of a 1.75 m figure on the play plane; props built in this scene's light check their `height` against it |
| `lights` `true` or `{ halo, glow, reach }` | opt-in scene lights for Unity (see *Scene lights* below). Off = the manifest has no `lights` / `glow`, byte for byte as before |
| `gates` `{ maxRecomposeError: 2, maxMemoryMB: 64 }` | limits of the `recompose` and `memory` gates |
| `layout` `{ editable?, groups?, notes? }` | for the Unity scene layout editor (D-32): plan ids it may move (default: the ids the page reads from `plan.json`) and ids that move together. Not an input: adding it rebuilds nothing (see `unity.md` *Scene layout editor*) |
| `ppu`, `padding`, `notes` | as for sheets (`notes` is not an input) |

Every file in the scene folder is an input (hashed; `.js` files are checked for `Math.random`, `Date`,
`performance.now`, `crypto` randomness). Time-driven light must follow the loop clock (periods that divide the loop).

Output: `<id>__<element>.png` per element + `<id>.pxa.json` (`format: "pxa-scene"`). Elements: static layers (engine
layer names; a layer a mover passes through is split into `_back` / `_front`), movers, `<mover>_light`, fx. Unity
builds a prefab with a loop clip and an Animator from it (`unity.md`). `build/<id>.recompose.png` shows engine |
recomposed | difference × 8 for frame 0; a scrolling scene also writes `build/<id>.scroll.png`.

### Scene lights (`lights`, opt-in)

`"lights": true` (or `{ "halo": "baked" | "runtime", "glow": true, "reach": 16 }`) adds two manifest sections; the
layers and their PNGs stay byte for byte the same:

- `lights[]`: every light the page passes to `renderer.addLight` on any frame of the loop (not only `PXH.lights`):
  `id` = the light's `name` (give every light a stable lower-case name: `lamp`, `door`; unnamed lights get
  `light<k>` with a warning and their id changes when the order changes), `at` [x, y] scene px, `layer` (the static
  element = parallax band whose emitters are nearest, or the element under it; null = play plane) and `parallax`,
  `color` {space "linear", linear [r,g,b], srgb "#rrggbb"}, `intensity`, `radius` (px), `kind` plain|point|spark|glow,
  `soft` / `important` / `aspect` / `gi` when set, `glow` [glow ids], and `frames` [{dur, on, intensity, at}] only when
  the light changes over the loop (flicker, breath, on / off).
- `glow[]` + one PNG each: the px the engine's `emissive` view marks (lamp glass, lit windows, a backlit dial), per
  static element, in their final colours: `<element>__glow__<light>` for emitters within `reach` px of a light of the
  same band, `<element>__glow` for the rest. The sky and unlit surfaces never glow.

`halo`: `baked` (default) keeps the engine's bloom / halos in the layers (Unity with the glow off = exactly the baked
look). `runtime` bakes with the engine bloom and light breath off and passes `halo=runtime` to the page (a page may
then leave out its painted halos), so that Unity's Bloom draws the halos instead. `build/<id>.lights.png` shows
frame 0 dimmed, the glow px at full colour and a cross + dotted ring per light.

**fx that follow a light (`follows`, D-30).** By default an fx takes the parallax of the static element right behind
its px (E-66) and `over` bakes its final colours, background included, so it must move with that background. An fx
that belongs to a light (the lamp's haze and sparks, a door's spill) would then drift off the light when a camera moves
in Unity. `"follows": "lamp"` gives the fx the light's `parallax` (manifest `light: "lamp"`) and stores the light
it adds instead of final colours: blend `add-linear`, each channel `srgb8(linear(final) − linear(behind))`, drawn in
Unity by an additive material that is exact in a Linear project and right over any background. With a camera that
moves, use `halo: "runtime"` too (a baked halo stays on the far bands). An `over` fx with `follows` is allowed
but warned (its baked background moves with the light). Scenes without `follows` build byte for byte as before.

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
A scene with `lights.halo: "runtime"` lights its props the same way: the scene page is read with `halo=runtime` and
the prop is baked with `bloom.enabled` false (as the scene's layers; the halo comes from Unity's Bloom), and a change
of `halo` rebuilds them. Other light settings (`glow`, `reach`) do not rebuild props.

## Iterating on a scene or prop

1. `pxa build <id>`: read the first failing gate and its `fix`; `build/<id>.recompose.png` for a scene.
2. `pxa preview <id>`: scene → `build/<id>.preview.png` (8 recomposed frames + element strip) and a loop GIF (needs
   ffmpeg); prop → sheet at 1× and 4× + GIF. A still scene has no GIF.
3. Change the page / module / spec and build again; unchanged assets report `up to date` and cost nothing.
   A scene build is the slow step (harbour, 19 elements: about 140 s; the static backdrop: a few seconds).
4. Look at the preview once; a person signs it off.
