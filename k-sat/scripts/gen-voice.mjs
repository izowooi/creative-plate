// 감독관 안내 방송 (OpenAI TTS). 키는 환경변수 OPENAI_API_KEY 로만 받는다.
// 사용: OPENAI_API_KEY=... node scripts/gen-voice.mjs out_dir
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const outDir = process.argv[2];
const KEY = process.env.OPENAI_API_KEY;
if (!KEY) throw new Error('OPENAI_API_KEY 가 필요합니다');
await mkdir(outDir, { recursive: true });

const LINES = {
  p1: '지금부터 1교시, 국어 영역 시험을 시작하겠습니다.',
  p2: '2교시, 수학 영역 시험을 시작하겠습니다.',
  p3: '3교시, 영어 영역 시험을 시작하겠습니다. 먼저 듣기 평가가 있겠습니다.',
  p4: '4교시, 한국사 및 탐구 영역 시험을 시작하겠습니다.',
  lunch: '점심시간입니다. 수험생 여러분은 자리에서 식사하시기 바랍니다.',
  end: '이것으로 모든 시험이 끝났습니다. 수험생 여러분, 수고 많으셨습니다.',
  stop: '시험이 종료되었습니다. 필기구를 내려놓으십시오.',
};

const INSTRUCTIONS =
  'Speak Korean as a calm, formal female exam proctor making an announcement over a school public-address system. Even, measured pace, slightly slow, clear diction, no emotion, institutional tone.';

await Promise.all(
  Object.entries(LINES).map(async ([id, input]) => {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice: 'sage', input, instructions: INSTRUCTIONS, response_format: 'mp3' }),
    });
    if (!res.ok) throw new Error(`${id}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    await writeFile(path.join(outDir, `${id}_raw.mp3`), Buffer.from(await res.arrayBuffer()));
    console.log('ok', id);
  }),
);
