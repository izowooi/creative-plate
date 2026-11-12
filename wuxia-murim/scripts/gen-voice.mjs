// 내레이션·천마·기합 음성 (OpenAI TTS). 키는 환경변수 OPENAI_API_KEY 로만 받는다.
// 사용: OPENAI_API_KEY=... node scripts/gen-voice.mjs out_dir
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

const outDir = process.argv[2];
const KEY = process.env.OPENAI_API_KEY;
if (!KEY) throw new Error('OPENAI_API_KEY 가 필요합니다');
await mkdir(outDir, { recursive: true });

// [대사, 목소리, 연기 지시]
const NARRATOR =
  'Speak Korean as a low, gravelly male narrator of a martial-arts epic. Slow, heavy, dramatic, with weight on every word, like an old storyteller by a fire.';
const DEMON =
  'Speak Korean as an ancient, all-powerful demon lord. Extremely deep, slow, cold and contemptuous, almost a whisper that fills a huge hall, with long menacing pauses.';
const HERO =
  'Shout Korean as a young swordsman calling out the name of his ultimate technique in battle. Fierce and powerful, but pronounce each syllable clearly. Hold the last syllable.';

const LINES = {
  start: ['마교 총단. 잠입을, 시작한다.', 'onyx', NARRATOR],
  inner: ['내원. 여기서부터는, 고수들의 땅이다.', 'onyx', NARRATOR],
  empty: ['천마전은… 비어 있었다.', 'onyx', NARRATOR],
  success: ['잠입, 성공. 강호가 그 이름을 기억하리라.', 'onyx', NARRATOR],
  fail: ['잠입, 실패. 총단의 밤은 깊다.', 'onyx', NARRATOR],
  cheonma: ['감히… 본좌의 앞에, 서겠다는 것이냐.', 'onyx', DEMON],
  cheonmaWin: ['하찮구나.', 'onyx', DEMON],
  cheonmaLose: ['크흐흐… 제법, 이구나.', 'onyx', DEMON],
  sword: ['이기어검!', 'onyx', HERO],
  plum: ['매화검법!', 'ash', HERO],
};

await Promise.all(
  Object.entries(LINES).map(async ([id, [input, voice, instructions]]) => {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4o-mini-tts', voice, input, instructions, response_format: 'mp3' }),
    });
    if (!res.ok) throw new Error(`${id}: ${res.status} ${(await res.text()).slice(0, 200)}`);
    await writeFile(path.join(outDir, `${id}_raw.mp3`), Buffer.from(await res.arrayBuffer()));
    console.log('ok', id);
  }),
);
