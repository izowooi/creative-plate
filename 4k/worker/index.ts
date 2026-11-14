interface Env {
  ASSETS: Fetcher;
  OPENAI_API_KEY: string;
  GEMINI_API_KEY: string;
  ACCESS_CODE: string;
}

const GEMINI_MODELS = new Set([
  'gemini-nano-banana-2.1',
  'gemini-3-pro-image',
  'gemini-pro-latest',
]);

async function sameSecret(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const x = new Uint8Array(ha);
  const y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// 본문을 버퍼링하지 않고 그대로 흘려보낸다. 4K PNG base64 응답(10MB+)을 Worker 에서 파싱하면 CPU 한도를 넘는다.
async function pipe(req: Request, url: string, headers: Record<string, string>): Promise<Response> {
  const contentType = req.headers.get('content-type');
  if (contentType) headers['content-type'] = contentType;
  const up = await fetch(url, { method: 'POST', headers, body: req.body });
  return new Response(up.body, {
    status: up.status,
    headers: { 'content-type': up.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' },
  });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(req);

    const code = req.headers.get('x-access-code') ?? '';
    if (!env.ACCESS_CODE || !(await sameSecret(code, env.ACCESS_CODE))) {
      return json(401, { error: { message: '접근 코드가 올바르지 않습니다.' } });
    }
    if (pathname === '/api/session') return json(200, { ok: true });
    if (req.method !== 'POST') return json(405, { error: { message: 'POST only' } });

    if (pathname === '/api/openai/edits') {
      return pipe(req, 'https://api.openai.com/v1/images/edits', { authorization: `Bearer ${env.OPENAI_API_KEY}` });
    }
    const gemini = pathname.match(/^\/api\/gemini\/([a-z0-9.-]+)$/);
    if (gemini && GEMINI_MODELS.has(gemini[1])) {
      return pipe(req, `https://generativelanguage.googleapis.com/v1beta/models/${gemini[1]}:generateContent`, {
        'x-goog-api-key': env.GEMINI_API_KEY,
      });
    }
    return json(404, { error: { message: 'not found' } });
  },
} satisfies ExportedHandler<Env>;
