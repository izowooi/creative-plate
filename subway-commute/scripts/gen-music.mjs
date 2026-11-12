// 배경음 생성 (Gemini Lyria). 키는 환경변수 GEMINI_API_KEY 로만 받는다.
// 사용: GEMINI_API_KEY=... node scripts/gen-music.mjs out_dir
import { writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const outDir = process.argv[2];
const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('GEMINI_API_KEY 가 필요합니다');
await mkdir(outDir, { recursive: true });

const TRACKS = {
  lobby:
    'Instrumental bright morning city commute groove. Clean electric piano chords, light nu-disco bass, crisp brushed drums at 104 BPM, soft marimba melody, airy and fresh like cool morning light in a subway station, slightly playful, seamless loop-friendly, no vocals. About 60 seconds.',
  commute:
    'Instrumental driving motorik pulse for a tense subway ride against the clock. Steady train-like rhythm at 132 BPM, palm-muted guitar ostinato, pulsing analog synth bass, ticking hi-hats like a clock, rising tension strings, urgent but fun, loop-friendly, no vocals, no big ending. About 60 seconds.',
  victory:
    'Instrumental triumphant short cue: bright brass stabs, hand claps, sparkling glockenspiel and warm strings, the relief of arriving at the office exactly on time, sunny and cheerful, no vocals. About 30 seconds.',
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
