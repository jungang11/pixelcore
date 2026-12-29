# Gemini

Use an image-editing model in your client. Check whether it accepts a reference image before spending a generation.

Run at the repository root with Node 22+. Skip init for an existing workspace.

```sh
node skills/pxa/scripts/pxa.mjs init work
node skills/pxa/scripts/pxa.mjs guide hero --actions walk:4,tool:4 -C work
```

Attach work/build/hero.guide.png. Save the returned PNG as work/result.png at the original aspect ratio.

**EN** Use the complete English prompt in work/build/hero.prompt.txt. Set --character and --tool to change the subject.

**KO [untested]** 이 자세 시트의 단순한 인체를 파란 외투를 입은 독창적인 정원사로 바꾸세요.
오른쪽을 보는 2행 4열 여덟 인물의 위치와 크기, 몸과 팔다리 자세를 그대로 유지하세요. 윗줄 네 명은 빈손입니다.
아랫줄 네 명은 모두 같은 도구를 듭니다. 노란 막대 하나하나를 각도와 길이를 유지한 채 어두운 손잡이의 쇠삽으로 바꾸고 노란색은 남기지 마세요.
여덟 인물은 생김새와 옷, 색이 같아야 합니다. 단순한 명암과 굵고 또렷한 어두운 외곽선, 읽기 쉬운 큰 형태의 친근한 게임 인물입니다.
배경은 단색 자홍색 #ff00ff입니다. 글자나 그림자를 포함해 다른 것은 넣지 마세요.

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
