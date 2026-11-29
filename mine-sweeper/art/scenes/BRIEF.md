# 장면·배경 글과 프롬프트 쓰기 (작업 지침)

Korean-heritage minesweeper game. Each historical figure ("위인") is a region with several scene pictures.
A scene = one illustration of that person at one moment + a short Korean story shown when the player clears the board.
You write the scene texts (Korean) and the image prompts (English) for the people assigned to you, and one map-background prompt per person.

## Read first
- `web/src/people.ts` — the row for each of your people (name, years, title, summary, feats). Stay consistent with it.
- `art/prompts.json` — find `items[]` entry whose `id` is the person's id: that `scene` is the EXISTING portrait prompt (their look, costume, age). That portrait is already scene 1; do NOT repeat its pose/moment.
- `web/src/scenes.ts` — existing scenes for 세종대왕 등 as tone/length reference (rows: name, years, riddle, summary, fact). And `art/prompts.json` items with id like `sejong_s2`, `yisunsin_s4` as prompt reference.

## Output
Write ONE JSON file at the path given in your task (UTF-8, valid JSON, nothing else in it). Shape:

```json
[
  {
    "person": "gwanggaeto",
    "scenes": [
      {
        "name": "장면 제목 (짧게, 12자 안팎, 예: '빗물을 재다', '명량, 열세 척의 기적')",
        "years": "연도 표기 (예: '1443년', '400년 무렵', '어린 시절')",
        "riddle": "실루엣만 보일 때의 수수께끼 한 줄. 사람 이름을 넣지 않는다 (예: '비가 얼마나 왔는지 통에 받아 잰 임금')",
        "summary": "2~3문장, 초등 고학년이 읽기 쉬운 '-습니다' 체. 80~140자.",
        "fact": "'알고 있나요?' 토막 지식 1~2문장. summary 와 겹치지 않게.",
        "prompt": "English image prompt, see below"
      }
    ],
    "bg": { "prompt": "English environment prompt, see below", "fx": "petal", "note": "배경 한 줄 설명(한국어)" }
  }
]
```

The number of scenes per person is given in your task (these are NEW scenes in addition to the portrait).
For people listed as "bg only", output `"scenes": []` and just the `bg`.

## Scene rules
- Pick the person's best-known deeds/moments, each visually distinct from the others and from the portrait (different action, prop, place, time of day, or age). One may be a childhood/youth scene when well attested.
- Historical accuracy matters. Only write what you are confident is well established. Mark legend/tradition with "전합니다/전해집니다". Do not invent quotes, numbers, or dates; when a date is uncertain write "무렵" or omit it. No modern political commentary.
- Dignified, child-friendly. No gore, no depiction of death/execution/torture; battles are shown as command, resolve, or aftermath, not killing.
- Korean text must not contain double quotes (") — use ' or 《》 instead.

## Scene image prompt rules (English)
- Start with the person's English name and role as a short sentence (e.g. "King Gwanggaeto the Great of Goguryeo."), then describe ONE moment: pose, action, key prop, setting, light, mood. 40~70 words.
- The portrait is attached to the generator as a face/costume reference, so do NOT re-describe the face. Mention costume only if this scene needs different clothes (e.g. scholar's robe instead of armor) or a different age ("as a boy of about ten").
- Exactly one character, vertical portrait composition, the character large. No other people (a crowd may only be implied as far-away blurred shapes). No horses/animals in the foreground unless essential.
- NO text of any kind in the picture: books, scrolls, paper, banners, steles are blank or seen from the back/side.
- Bright, warm, hopeful lighting even for serious moments.

## Background (bg) prompt rules (English)
This is the region's MAP background: nodes and a dotted path are drawn on top of it.
- Follow this pattern closely: "Top-down slightly tilted storybook game-map view of <a landscape tied to this person: place, era, season>: a winding pale path travelling from the bottom of the picture up to the top through <3~5 scenery elements>. Bright cheerful pastel colors, high-key lighting, low contrast, miniature diorama look, even lighting, no strong focal object."
- Environment only: no people, no animals, no text. Must stay bright and low-contrast so UI on top is readable (dusk/night themes should be a soft luminous twilight, never dark).
- Make the landscapes varied across your people: sea coast, islands, snowy northern plain, autumn mountains, palace gardens, fortress walls, temple valley, rice fields, reed marsh, bamboo grove, observatory hill, school yard, port town, etc. Fit the person (e.g. an admiral → sea and islands; a northern general → snowy plains).
- `fx` is the drifting particle effect drawn over the map. Choose exactly one of: `petal` (spring blossoms), `leaf` (autumn leaves), `snow`, `mote` (golden sunlit dust/pollen), `spray` (sea mist/water droplets), `firefly` (soft glowing lights at twilight). It must match the season/place in the bg prompt. Use a good mix across your people; don't give everyone `petal`.
