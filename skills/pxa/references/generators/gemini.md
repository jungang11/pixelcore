# Gemini

Use an image-editing model in your client. Check whether it accepts a reference image before spending a generation.

Run at the repository root with Node 22+. Skip init for an existing workspace.

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide hero --actions walk:4,tool:4 -C work
```

Attach work/build/hero.guide.png. Save the returned PNG as work/result.png at the original aspect ratio.

**EN** Replace the mannequin with an original gardener in a navy coat. Keep the two rows of four poses, all facing right.
Match each pose, spacing and scale exactly. All four lower figures must grip the same shovel with both hands.
Replace every yellow rod. Flat magenta background. No text, grid lines, shadows, game or artist imitation.

**KO** 밑그림 인물을 남색 외투를 입은 독창적인 정원사로 바꾸세요. 오른쪽을 보는 2행 4열의 자세·간격·크기를 유지하세요.
아랫줄 네 명 모두 같은 삽을 두 손으로 들고 있어야 합니다. 모든 노란 막대를 삽으로 바꾸세요.
단색 자홍색 배경에 글자·칸선·그림자는 빼고 특정 게임이나 작가를 모방하지 마세요.

```sh
node skills/pxa/scripts/pxa.mjs trace hero --sheet result.png --guide build/hero.guide.json -C work
node skills/pxa/scripts/pxa.mjs build hero -C work
```

Open work/build/hero.sample.png at native scale. Check all four grips if the tool warning appears.
If cells were reordered, replace --guide with --actions walk:4,tool:4 and --boxes "x,y,w,h;..." in reading order using a new asset ID.

- [community] Start with one guide and one subject description. If identity drifts, add an original appearance reference.
  Label the first image as pose and layout, the second as appearance only. Avoid cropping the outer cells to change aspect ratio.
- [community] If the background only looks transparent, inspect the alpha channel. A painted checkerboard is part of the image.
  Retry with a flat contrasting background. Keep the original aspect ratio when saving to PNG.
- [official] Check [image generation](https://ai.google.dev/gemini-api/docs/image-generation) for supported reference counts,
  aspect ratios, watermarking and output options. Model-specific transparency, API fields and quotas can change.
  See [limits](https://ai.google.dev/gemini-api/docs/rate-limits) and [data handling and terms](https://ai.google.dev/gemini-api/terms).
- No local Gemini run or plan capacity measurement is claimed.
