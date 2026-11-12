// 지하철 안내 방송 (OpenAI TTS). 키는 환경변수 OPENAI_API_KEY 로만 받는다.
// 사용: OPENAI_API_KEY=... node scripts/gen-voice.mjs out_dir
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const outDir = process.argv[2];
const KEY = process.env.OPENAI_API_KEY;
if (!KEY) throw new Error('OPENAI_API_KEY 가 필요합니다');
await mkdir(outDir, { recursive: true });

const LINES = {
  depart: '지금 이호선 열차가 들어오고 있습니다. 승객 여러분께서는 한 걸음 물러서 주시기 바랍니다.',
  doors: '출입문 닫습니다. 다음 열차를 이용해 주시기 바랍니다.',
  sindorim: '이번 역은 신도림, 신도림입니다. 내리실 문은 오른쪽입니다.',
  delay: '앞 열차와의 간격 조정으로 잠시 정차하겠습니다. 승객 여러분의 양해 바랍니다.',
  skip: '이번 역은 무정차 통과합니다. 승객 여러분께서는 다음 역을 이용해 주시기 바랍니다.',
  door: '출입문 점검으로 열차 출발이 늦어지고 있습니다. 잠시만 기다려 주시기 바랍니다.',
  express: '이 열차는 급행 열차입니다. 일부 역은 정차하지 않으니 유의하시기 바랍니다.',
  arrive: '이번 역은 회사, 회사입니다. 오늘도 좋은 하루 되시기 바랍니다.',
  late: '현재 시각은 오전 아홉 시입니다.',
};

const INSTRUCTIONS =
  'Speak Korean as a calm, polished female announcer on a Seoul subway train public-address system. Even, measured pace, bright but neutral institutional tone, very clear diction, a slight smile in the voice, short pauses at commas.';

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
