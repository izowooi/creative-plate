// 이미지 자산 생성 (OpenAI images API). 키는 환경변수 OPENAI_API_KEY 로만 받는다.
// 사용: OPENAI_API_KEY=... node scripts/gen-images.mjs scripts/image-jobs.json out_dir [id...]
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import path from 'node:path';

const [, , jobsFile, outDir, ...only] = process.argv;
const KEY = process.env.OPENAI_API_KEY;
if (!KEY) throw new Error('OPENAI_API_KEY 가 필요합니다');
const MODEL = 'gpt-image-2.6-sunburst';
const spec = JSON.parse(await readFile(jobsFile, 'utf8'));
await mkdir(outDir, { recursive: true });

const exists = (p) => access(p).then(() => true, () => false);

async function call(job) {
  // 소품 컷은 인물·배경 스타일 문구를 붙이지 않는다
  const prompt = job.plainStyle ? job.prompt : `${job.prompt}\n\n${spec.style}`;
  const refs = job.refs ?? [];
  let res;
  if (refs.length) {
    const form = new FormData();
    form.append('model', MODEL);
    form.append('prompt', prompt);
    form.append('size', job.size ?? '1024x1024');
    form.append('quality', job.quality ?? 'medium');
    form.append('output_format', 'webp');
    if (job.background) form.append('background', job.background);
    for (const r of refs) {
      const buf = await readFile(path.join(outDir, `${r}.webp`));
      form.append('image[]', new Blob([buf], { type: 'image/webp' }), `${r}.webp`);
    }
    res = await fetch('https://api.openai.com/v1/images/edits', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}` },
      body: form,
    });
  } else {
    res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        size: job.size ?? '1024x1024',
        quality: job.quality ?? 'medium',
        output_format: 'webp',
        ...(job.background ? { background: job.background } : {}),
      }),
    });
  }
  const body = await res.json();
  if (!res.ok) throw new Error(`${job.id}: ${res.status} ${JSON.stringify(body.error ?? body).slice(0, 300)}`);
  await writeFile(path.join(outDir, `${job.id}.webp`), Buffer.from(body.data[0].b64_json, 'base64'));
  console.log('ok', job.id);
}

// refs 가 있는 작업은 참조 이미지가 먼저 만들어진 뒤에 돌린다
const jobs = spec.jobs.filter((j) => only.length === 0 || only.includes(j.id));
const done = new Set();
for (const j of spec.jobs) if (await exists(path.join(outDir, `${j.id}.webp`))) done.add(j.id);
const queue = jobs.filter((j) => !done.has(j.id));
const failed = [];
async function worker() {
  while (queue.length) {
    const idx = queue.findIndex((j) => (j.refs ?? []).every((r) => done.has(r) || !spec.jobs.some((s) => s.id === r)));
    if (idx < 0) {
      await new Promise((r) => setTimeout(r, 2000));
      if (queue.every((j) => (j.refs ?? []).some((r) => failed.includes(r)))) return;
      continue;
    }
    const [job] = queue.splice(idx, 1);
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        await call(job);
        done.add(job.id);
        break;
      } catch (err) {
        console.error('fail', attempt, String(err.message ?? err));
        if (attempt === 2) failed.push(job.id);
      }
    }
  }
}
await Promise.all(Array.from({ length: 5 }, worker));
console.log('failed:', failed.join(',') || 'none');
