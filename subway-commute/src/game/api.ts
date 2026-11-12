import type { AiReply, AiRequest } from '../shared/protocol.ts';

export type AiMode = 'live' | 'offline';

let mode: AiMode = 'live';

export function aiMode(): AiMode {
  return mode;
}

/** 실패하면 null. 호출부는 기본 봇과 기본 대사로 대체한다. */
export async function askAi(req: AiRequest): Promise<AiReply | null> {
  if (mode === 'offline') return null;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 28_000);
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req),
      signal: abort.signal,
    });
    if (res.status === 503 || res.status === 404) {
      // 키가 없거나 서버가 없는 환경(정적 미리보기 등)에서는 더 시도하지 않는다
      mode = 'offline';
      return null;
    }
    if (!res.ok) return null;
    const body = (await res.json()) as { reply?: AiReply };
    return body.reply ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
