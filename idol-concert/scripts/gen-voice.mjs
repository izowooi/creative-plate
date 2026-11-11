// OpenAI gpt-4o-mini-tts로 짧은 음성을 만든다(지시문은 instructions로 따로 보내 읽히지 않게).
// 사용: OPEN_AI_CLIENT_ID=... node scripts/gen-voice.mjs <출력.mp3> <목소리> "<대사>" "<지시>"
import { writeFileSync } from 'node:fs';
const KEY = process.env.OPEN_AI_CLIENT_ID;
if (!KEY) throw new Error('OpenAI 키가 없습니다');
const [, , out, voice, input, instructions] = process.argv;
const res = await fetch('https://api.openai.com/v1/audio/speech', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
  body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input, instructions, response_format: 'wav' }),
});
if (!res.ok) { console.error('실패', res.status, (await res.text()).slice(0, 300)); process.exit(1); }
writeFileSync(out, Buffer.from(await res.arrayBuffer()));
console.log('✓', out);
