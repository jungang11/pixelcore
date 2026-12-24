# unity-sample

A Unity project that uses the PXA package (`unity/com.pixelcoreunity.pxa`) and holds what `pxa` made: the characters, props,
scenes and effects of `examples/`, and a playable village of three maps. Unity 6000.3 LTS, URP 2D.

## Play it

1. Unity Hub > Add project from disk > this folder. The first import takes a few minutes. Keep the path to the clone
   short on Windows (a long one breaks files of Unity's own packages at 260 characters).
2. Open `Assets/__PxaDemo__/Village.unity` and press Play. WASD or the arrow keys walk, Shift runs, Space jumps (twice:
   somersault), J or the left mouse button strikes (three in a row; also in the air), K rolls, L dashes. The open ends of a
   map lead to the next one. `Playground.unity` is one harbour scene.

## Change a sprite

The specs are in `ArtSource/pxa/assets/<id>/asset.json`; the PNG files in `Assets/Art/PXA` are outputs, never edit them.

```sh
cd unity-sample/ArtSource/pxa
node ../../../skills/pxa/scripts/pxa.mjs init . --update-engine   # once: copies the engine into .pxa/ (not committed)
node ../../../skills/pxa/scripts/pxa.mjs build hero64             # after a change in assets/hero64/asset.json
```

Or open **PXA > Studio** in Unity: it builds at every save and writes a request for your AI agent.

Back in Unity the sheet, its clips and every scene that uses them update in place. Props and scenes need Chrome or Edge
(`PX_GPU=vulkan` on Windows). An AI agent should read `skills/pxa/SKILL.md` first.

## For maintainers

This folder is a filtered copy: `node tools/unity-sample.mjs --from <working Unity project>` refreshes it (`--check` only
compares). The list `TAKE` in that script is the only way in, so bought assets and editor tools stay out.
