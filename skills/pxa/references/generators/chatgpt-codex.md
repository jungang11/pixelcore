# ChatGPT and Codex

Use a chat with image editing enabled. In Codex, explicitly request the reference-sheet workflow.
If the current client cannot generate images, make the PNG in an image-capable client and bring it back.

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
