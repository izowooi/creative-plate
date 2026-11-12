// 배경음 생성 (Gemini Lyria). 키는 환경변수 GEMINI_API_KEY 로만 받는다.
// 사용: GEMINI_API_KEY=... node scripts/gen-music.mjs out_dir
import { writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const outDir = process.argv[2];
const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('GEMINI_API_KEY 가 필요합니다');
await mkdir(outDir, { recursive: true });

const TRACKS = {
  inn:
    'Instrumental traditional East Asian folk underscore for a quiet martial-arts inn at night. Solo guzheng (gayageum-like plucked zither) melody with a breathy bamboo flute (daegeum), soft hand drum, relaxed and slightly mischievous, 80 BPM, pentatonic, warm and intimate, seamless loop-friendly, no vocals. About 60 seconds.',
  raid:
    'Instrumental wuxia action battle music for a night infiltration of a demonic fortress. Driving taiko-like war drums and frame drums at 130 BPM, fast aggressive guzheng and pipa riffs, piercing bamboo flute stabs, low string ostinato, tense and heroic, relentless momentum, loop-friendly, no vocals. About 60 seconds.',
  boss:
    'Instrumental dark epic boss battle music for facing a demon lord in a throne hall. Thunderous slow war drums and a huge gong, deep male choir-like drones without words, ominous low strings and brass swells, a wailing erhu lead, sinister and overwhelming, 100 BPM, loop-friendly, no lyrics. About 60 seconds.',
  victory:
    'Instrumental triumphant wuxia victory cue: soaring bamboo flute melody over bright guzheng arpeggios, festive drums and a final gong hit, heroic and joyful like plum blossoms at dawn, no vocals. About 30 seconds.',
};

async function make(id, text) {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/lyria-3.5:generateContent?key=${KEY}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text }] }] }),
      },
    );
    const body = await res.json();
    const part = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData);
    if (!part) throw new Error(`${id}: ${JSON.stringify(body).slice(0, 300)}`);
    await writeFile(path.join(outDir, `${id}_raw.mp3`), Buffer.from(part.inlineData.data, 'base64'));
    console.log('ok', id);
}

// 저작권 유사 필터(RECITATION)에 걸리면 같은 요청으로 다시 시도한다
await Promise.all(
  Object.entries(TRACKS).map(async ([id, text]) => {
    const exists = await access(path.join(outDir, `${id}_raw.mp3`)).then(() => true, () => false);
    if (exists) return;
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        return await make(id, text);
      } catch (err) {
        console.error('retry', id, attempt, String(err.message).slice(0, 80));
      }
    }
  }),
);
