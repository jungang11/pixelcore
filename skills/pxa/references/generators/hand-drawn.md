# Hand-drawn work · no generator required

## Start from editable characters

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs new --from human32 hero -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

[tested] human32 and human48 have two idle, eight walk and five tool frames. Contact is the fourth tool frame.
In work/assets/hero/frames, each letter is a pixel. A dot is empty. Keep the @ offsets for foot alignment.
Start with cap abc, coat jklm and scarf wxy. Edit the corresponding ramp in work/styles/trail.json.
A shared style affects all its users. Save a separate copy with its own id before making a private palette.
Rebuild and open work/build/hero.sample.png.

## Import your own native pixels

[community] Draw on a fixed canvas per pose. Use 8-bit sRGB RGBA, an unfiltered pencil and binary alpha.
Disable trim, rotation, extrusion, skipped blank cells, inter-cell padding and scaling. Keep any margin inside each cell.
Place four equally sized nonempty frames left to right. Save as work/strip.png.

```sh
node skills/pxa/scripts/pxa.mjs trace actor --sheet strip.png --exact --grid 1x4 --actions walk:4 -C work
node skills/pxa/scripts/pxa.mjs build actor -C work
```

[tested] Exact preserves visible colours and pixel positions, up to 256 opaque colours. Hidden RGB in transparent pixels
is discarded. PXA adds a transparent packing border. Use nearest-neighbour integer zoom for inspection.
For an object add --kind object. For a high-resolution drawing omit --exact and set --height 48.

**EN checklist** Keep the same baseline and cell size. Confirm every hand, heel and tool tip fits before exporting at 100%.
**KO 확인표** 발 기준선과 칸 크기를 맞추고 손·뒤꿈치·도구 끝이 칸 안에 있는지 확인한 뒤 100%로 내보내세요.

[official] [Aseprite sheets](https://www.aseprite.org/docs/sprite-sheet/) ·
[Colour mode](https://www.aseprite.org/docs/color-mode/) · [Profile](https://www.aseprite.org/docs/color-profile/) ·
[CLI](https://www.aseprite.org/docs/cli/) · [LibreSprite](https://github.com/LibreSprite/LibreSprite) ·
[Krita PNG](https://docs.krita.org/en/general_concepts/file_formats/file_png.html) ·
[Colour workflow](https://docs.krita.org/en/general_concepts/colors/color_managed_workflow.html) ·
[Image menu](https://docs.krita.org/en/reference_manual/main_menu/image_menu.html) ·
[Export](https://docs.krita.org/en/tutorials/saving-for-the-web.html)
