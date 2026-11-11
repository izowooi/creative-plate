import Anthropic from '@anthropic-ai/sdk';
import { CHARACTER_BY_ID } from '../src/shared/characters.ts';
import { EMOTIONS, type AiReply, type AiRequest, type AiTask } from '../src/shared/protocol.ts';
import { ALL_CARDS, SPECIAL_ORDER, SUPPORT_ORDER, type SpecialId, type SupportId, type ThreatId } from '../src/shared/rules.ts';
import { buildSystem, buildUser } from './prompt.ts';

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  CLAUDE_API_KEY?: string;
  CLAUDE_MODEL?: string;
  /** 'standard'로 두면 빠른 모드를 끈다 */
  CLAUDE_SPEED?: string;
  API_LIMITER?: { limit(opts: { key: string }): Promise<{ success: boolean }> };
}

const DEFAULT_MODEL = 'claude-opus-5-5';
const MAX_BODY = 16_000;
const TASKS: AiTask[] = ['yield', 'cue', 'react'];

const REPLY_SCHEMA = {
  type: 'object',
  properties: {
    say: { type: 'string' },
    emotion: { type: 'string', enum: EMOTIONS },
  },
  required: ['say', 'emotion'],
  additionalProperties: false,
} as const;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

class BadRequest extends Error {}

function str(value: unknown, max: number): string {
  if (typeof value !== 'string') throw new BadRequest('문자열이 필요합니다');
  return value.slice(0, max);
}

function int(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new BadRequest('숫자 범위 오류');
  }
  return value;
}

const CARD_IDS: readonly string[] = ALL_CARDS;

function cards(value: unknown, max = 15): ThreatId[] {
  if (!Array.isArray(value) || value.length > max) throw new BadRequest('카드 목록 오류');
  return value.map((c) => {
    if (!CARD_IDS.includes(c)) throw new BadRequest('알 수 없는 카드');
    return c as ThreatId;
  });
}

function supportId(value: unknown): SupportId {
  if (!SUPPORT_ORDER.includes(value as SupportId)) throw new BadRequest('알 수 없는 지원');
  return value as SupportId;
}

function specialId(value: unknown): SpecialId {
  if (!SPECIAL_ORDER.includes(value as SpecialId)) throw new BadRequest('알 수 없는 이벤트');
  return value as SpecialId;
}

/** 클라이언트가 보낸 값을 그대로 프롬프트에 넣지 않도록 형태와 길이를 다시 만든다. */
function parseRequest(raw: any): AiRequest {
  if (!raw || typeof raw !== 'object') throw new BadRequest('본문 오류');
  if (!CHARACTER_BY_ID[raw.charId]) throw new BadRequest('알 수 없는 캐릭터');
  if (!TASKS.includes(raw.task)) throw new BadRequest('알 수 없는 과제');
  const v = raw.view;
  if (!v || !Array.isArray(v.seats) || v.seats.length < 2 || v.seats.length > 4) throw new BadRequest('자리 오류');
  const seats = v.seats.map((s: any) => ({
    name: str(s.name, 12),
    wins: int(s.wins, 0, 2),
    fails: int(s.fails, 0, 2),
    out: Boolean(s.out),
    yielded: Boolean(s.yielded),
  }));
  if (!Array.isArray(v.support) || !Array.isArray(v.dropped) || !Array.isArray(v.specials) || !Array.isArray(raw.chat)) {
    throw new BadRequest('형식 오류');
  }
  let decision: AiRequest['decision'];
  if (raw.task === 'cue') {
    const d = raw.decision;
    if (!d) throw new BadRequest('큐 결정이 없습니다');
    decision = {
      card: cards([d.card])[0],
      dropped: d.dropped == null ? null : supportId(d.dropped),
      staying: Boolean(d.staying),
    };
  }
  return {
    charId: raw.charId,
    task: raw.task,
    view: {
      round: int(v.round, 1, 99),
      me: int(v.me, 0, seats.length - 1),
      seats,
      setlistCount: int(v.setlistCount, 0, 15),
      deckCount: int(v.deckCount, 0, 15),
      specials: v.specials.slice(0, 2).map(specialId),
      support: v.support.slice(0, 6).map(supportId),
      dropped: v.dropped.slice(0, 6).map((r: any) => ({ support: supportId(r.support), by: str(r.by, 12) })),
      myAdded: cards(v.myAdded),
      myDropped: cards(v.myDropped),
      myEncore: v.myEncore == null ? null : cards([v.myEncore])[0],
      odds: typeof v.odds === 'number' ? Math.min(1, Math.max(0, v.odds)) : 0.5,
    },
    chat: raw.chat.slice(-14).map((c: any) => ({ name: str(c.name, 12), text: str(c.text, 200) })),
    decision,
    event: raw.event == null ? undefined : str(raw.event, 400),
  };
}

function cleanReply(reply: AiReply): AiReply | null {
  const say = typeof reply.say === 'string' ? reply.say.trim().slice(0, 160) : '';
  if (!say) return null;
  return { say, emotion: EMOTIONS.includes(reply.emotion) ? reply.emotion : 'calm' };
}

async function askClaude(env: Env, req: AiRequest): Promise<AiReply | null> {
  const client = new Anthropic({ apiKey: env.CLAUDE_API_KEY, maxRetries: 1, timeout: 25_000 });
  const create = (fast: boolean) =>
    client.beta.messages.create({
      model: env.CLAUDE_MODEL || DEFAULT_MODEL,
      max_tokens: 2000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      // 턴마다 사람이 기다리므로 빠른 모드를 쓴다 (출력 속도 약 2배, 단가 2배)
      ...(fast ? { speed: 'fast' as const } : {}),
      // 규칙+인물 설정은 캐릭터별로 고정이라 캐시된다
      system: [{ type: 'text', text: buildSystem(req.charId), cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: buildUser(req) }],
      output_config: { effort: 'low', format: { type: 'json_schema', schema: REPLY_SCHEMA } },
    });

  const wantFast = env.CLAUDE_SPEED !== 'standard';
  let response;
  try {
    response = await create(wantFast);
  } catch (err) {
    // 빠른 모드는 한도가 따로라서, 막히면 표준 속도로 한 번 더 시도한다
    const fastUnavailable = err instanceof Anthropic.RateLimitError || err instanceof Anthropic.BadRequestError;
    if (!wantFast || !fastUnavailable) throw err;
    response = await create(false);
  }
  if (response.stop_reason === 'refusal' || response.stop_reason === 'max_tokens') return null;
  const text = response.content.find((block) => block.type === 'text');
  if (!text || text.type !== 'text') return null;
  return cleanReply(JSON.parse(text.text) as AiReply);
}

async function handleAi(request: Request, env: Env): Promise<Response> {
  if (request.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  if (!env.CLAUDE_API_KEY) return json({ error: 'no_api_key' }, 503);

  // 다른 사이트가 이 서버의 AI 호출을 빌려 쓰지 못하게, 같은 출처에서 온 요청만 받는다
  const origin = request.headers.get('Origin');
  if (origin && new URL(origin).host !== new URL(request.url).host) return json({ error: 'forbidden' }, 403);

  if (env.API_LIMITER) {
    const key = request.headers.get('CF-Connecting-IP') ?? 'anon';
    const { success } = await env.API_LIMITER.limit({ key });
    if (!success) return json({ error: 'rate_limited' }, 429);
  }

  let req: AiRequest;
  try {
    const body = await request.text();
    if (body.length > MAX_BODY) return json({ error: 'too_large' }, 413);
    req = parseRequest(JSON.parse(body));
  } catch (err) {
    return json({ error: 'bad_request', detail: err instanceof BadRequest ? err.message : 'JSON 오류' }, 400);
  }

  try {
    const reply = await askClaude(env, req);
    return reply ? json({ reply }) : json({ error: 'no_reply' }, 502);
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'upstream_rate_limited' }, 429);
    if (err instanceof Anthropic.AuthenticationError) return json({ error: 'upstream_auth' }, 503);
    if (err instanceof Anthropic.APIError) return json({ error: 'upstream_error', status: err.status }, 502);
    console.error('ai handler failed', err);
    return json({ error: 'internal' }, 500);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/ai') return handleAi(request, env);
    if (url.pathname === '/api/health') return json({ ok: true, ai: Boolean(env.CLAUDE_API_KEY) });
    if (url.pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return env.ASSETS.fetch(request);
  },
};
