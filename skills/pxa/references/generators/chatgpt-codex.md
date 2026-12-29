# ChatGPT and Codex

Use a chat with image editing enabled. In Codex, explicitly request the reference-sheet workflow.
If the current client cannot generate images, make the PNG in an image-capable client and bring it back.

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

## Choosing the route

- [tested] In one comparison, GPT-6.2 Sol medium achieved the strongest result with a single pose sheet followed by trace.
  The directly drawn Sol and Sonnet 5.6 attempts looked like prototypes. This was a single task. No subscription capacity was measured.
- [community] Give the guide first. Optionally add one original character reference for appearance and explicitly assign roles.
  If a hat or weapon migrates, ask for one edit to the full sheet. Keep generous gutters and use a ground absent from the outfit.
- [official] Check the selected model and client before relying on PNG transparency or image editing.
  [Generation](https://developers.openai.com/api/docs/guides/image-generation) ·
  [Prompting](https://developers.openai.com/api/docs/guides/image-prompting) ·
  [Image edits](https://developers.openai.com/api/reference/resources/images/methods/edit)
- [official] Check your own access and usage limits. A subscription does not establish an API budget.
  [ChatGPT images](https://learn.chatgpt.com/docs/image-generation) · [Pricing](https://learn.chatgpt.com/docs/pricing) ·
  [Terms](https://openai.com/policies/row-terms-of-use/)
