// Lyria(Gemini API)로 음악을 만든다. 사용: GEMINI_API_KEY=... node scripts/gen-music.mjs <모델> <출력.mp3> "<프롬프트>"
import { execFileSync } from 'node:child_process';
import { writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('GEMINI_API_KEY 가 없습니다');
const [, , model, out, prompt] = process.argv;
const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
  body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
});
const json = await res.json();
const parts = json?.candidates?.[0]?.content?.parts ?? [];
const audio = parts.find((p) => p.inlineData)?.inlineData;
if (!audio) {
  console.error('실패', res.status, JSON.stringify(json).slice(0, 600));
  process.exit(1);
}
console.log('mime', audio.mimeType, parts.filter((p) => p.text).map((p) => p.text.slice(0, 200)).join(' | '));
const tmp = join(tmpdir(), `lyria-${process.pid}.bin`);
writeFileSync(tmp, Buffer.from(audio.data, 'base64'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-ac', '2', '-b:a', '128k', out]);
rmSync(tmp);
console.log('✓', out);
