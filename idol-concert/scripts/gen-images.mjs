// Nano Banana Pro(gemini-3-pro-image)로 이미지를 만든다.
// 사용: GEMINI_API_KEY=... node scripts/gen-images.mjs scripts/jobs.json [필터]
// 이미 있는 파일은 건너뛴다. 결과는 public/ 아래 webp.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const KEY = process.env.GEMINI_API_KEY;
if (!KEY) throw new Error('GEMINI_API_KEY 가 없습니다');
const MODEL = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const [, , jobFile, filter] = process.argv;
const { style, jobs } = JSON.parse(readFileSync(jobFile, 'utf8'));
const CONCURRENCY = 4;

function refPart(path) {
  const data = readFileSync(path).toString('base64');
  const mime = path.endsWith('.webp') ? 'image/webp' : 'image/png';
  return { inlineData: { mimeType: mime, data } };
}

async function generate(job) {
  const parts = [];
  for (const ref of job.refs ?? []) parts.push(refPart(ref));
  parts.push({ text: `${job.prompt}\n\n${job.noStyle ? '' : style}` });
  const body = {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: { aspectRatio: job.aspect ?? '1:1', imageSize: job.size ?? '1K' },
    },
  };
  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    const img = json?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
    if (img) return Buffer.from(img.data, 'base64');
    const why = json?.error?.message ?? json?.candidates?.[0]?.finishReason ?? res.status;
    console.error(`  재시도 ${attempt} ${job.out}: ${String(why).slice(0, 160)}`);
    await new Promise((r) => setTimeout(r, 4000 * attempt));
  }
  throw new Error(`실패: ${job.out}`);
}

async function run(job) {
  const out = join('public', job.out);
  if (existsSync(out)) return;
  mkdirSync(dirname(out), { recursive: true });
  const t = Date.now();
  const png = await generate(job);
  const tmp = join(tmpdir(), `gen-${process.pid}-${Math.random().toString(36).slice(2)}.png`);
  writeFileSync(tmp, png);
  const q = String(job.quality ?? 82);
  const args = ['-quiet', '-q', q];
  if (job.width) args.push('-resize', String(job.width), '0');
  execFileSync('cwebp', [...args, tmp, '-o', out]);
  // 참조용 원본 png도 남긴다(다음 생성의 참조 이미지로 쓰기 위해)
  if (job.keepPng) writeFileSync(out.replace(/\.webp$/, '.png'), png);
  rmSync(tmp);
  console.log(`✓ ${job.out} (${((Date.now() - t) / 1000).toFixed(0)}s)`);
}

const todo = jobs.filter((j) => !filter || j.out.includes(filter));
let next = 0;
let failed = 0;
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    while (next < todo.length) {
      const job = todo[next++];
      try {
        await run(job);
      } catch (err) {
        failed++;
        console.error(String(err.message ?? err));
      }
    }
  }),
);
console.log(`끝: ${todo.length - failed}/${todo.length}`);
if (failed) process.exitCode = 1;
