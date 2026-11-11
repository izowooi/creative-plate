import {
  FAILS_TO_OUT,
  SPECIALS_PER_ROUND,
  SPECIAL_ORDER,
  SUPPORT_ORDER,
  WINS_TO_TOUR,
  performStage,
  roundDeck,
  type SpecialId,
  type StageResult,
  type SupportId,
  type ThreatId,
} from './rules.ts';

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export interface Member {
  name: string;
  /** null이면 사람 */
  charId: string | null;
  /** 성공한 무대 수 (2면 월드투어 확정) */
  wins: number;
  /** 실패한 무대 수 (2면 탈락) */
  fails: number;
  out: boolean;
  /** 이번 앵콜은 양보함 */
  yielded: boolean;
  /** 이번 공연에 본인이 세트리스트에 넣은 곡 (본인만 앎) */
  added: ThreatId[];
  /** 이번 공연에 본인이 지원과 함께 버린 곡 (본인만 앎) */
  dropped: ThreatId[];
}

export interface DroppedSupport {
  support: SupportId;
  by: number;
}

export type Phase = 'backstage' | 'stage' | 'gameOver';

export interface GameState {
  members: Member[];
  round: number;
  phase: Phase;
  /** 이번 공연의 이벤트 카드 2장 (모두가 앎) */
  specials: SpecialId[];
  /** 큐시트 더미. 마지막 원소부터 뽑는다 */
  deck: ThreatId[];
  /** 세트리스트. 넣은 순서대로 공연하고 마지막 곡이 앵콜 */
  setlist: ThreatId[];
  setlistBy: number[];
  support: SupportId[];
  dropped: DroppedSupport[];
  turn: number;
  pending: ThreatId | null;
  performer: number | null;
  result: StageResult | null;
  winner: number | null;
}

export interface Seat {
  name: string;
  charId: string | null;
}

function startRound(state: GameState, first: number, rng: Rng): void {
  state.specials = shuffle(SPECIAL_ORDER, rng).slice(0, SPECIALS_PER_ROUND).sort(
    (a, b) => SPECIAL_ORDER.indexOf(a) - SPECIAL_ORDER.indexOf(b),
  );
  state.deck = shuffle(roundDeck(state.specials), rng);
  state.setlist = [];
  state.setlistBy = [];
  state.support = [...SUPPORT_ORDER];
  state.dropped = [];
  state.pending = null;
  state.performer = null;
  state.result = null;
  state.phase = 'backstage';
  for (const m of state.members) {
    m.yielded = m.out;
    m.added = [];
    m.dropped = [];
  }
  state.turn = state.members[first].out ? nextActive(state, first) : first;
}

export function createGame(seats: readonly Seat[], rng: Rng): GameState {
  if (seats.length < 2 || seats.length > 4) throw new Error('2~4명만 플레이할 수 있습니다');
  const state: GameState = {
    members: seats.map((s) => ({
      name: s.name,
      charId: s.charId,
      wins: 0,
      fails: 0,
      out: false,
      yielded: false,
      added: [],
      dropped: [],
    })),
    round: 1,
    phase: 'backstage',
    specials: [],
    deck: [],
    setlist: [],
    setlistBy: [],
    support: [],
    dropped: [],
    turn: 0,
    pending: null,
    performer: null,
    result: null,
    winner: null,
  };
  startRound(state, Math.floor(rng() * seats.length), rng);
  return state;
}

function nextActive(state: GameState, from: number): number {
  const n = state.members.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (!state.members[idx].yielded) return idx;
  }
  return from;
}

export function activeCount(state: GameState): number {
  return state.members.filter((m) => !m.yielded).length;
}

function goOnStage(state: GameState, performer: number): void {
  state.performer = performer;
  state.phase = 'stage';
  state.pending = null;
  state.result = performStage(state.setlist, state.support);
}

/** 차례를 넘기고, 한 명만 남았거나 큐시트가 바닥나면 무대에 설 사람을 정한다 */
function advance(state: GameState): void {
  const next = nextActive(state, state.turn);
  state.turn = next;
  if (activeCount(state) === 1 || state.deck.length === 0) goOnStage(state, next);
}

function assertBackstage(state: GameState): void {
  if (state.phase !== 'backstage') throw new Error('대기실 단계가 아닙니다');
}

export function yieldEncore(state: GameState): GameState {
  assertBackstage(state);
  if (state.pending !== null) throw new Error('확인한 큐를 먼저 처리해야 합니다');
  const s = structuredClone(state);
  s.members[s.turn].yielded = true;
  advance(s);
  return s;
}

export function checkCue(state: GameState): GameState {
  assertBackstage(state);
  if (state.pending !== null) throw new Error('이미 큐를 확인했습니다');
  if (state.deck.length === 0) throw new Error('큐시트가 비었습니다');
  const s = structuredClone(state);
  s.pending = s.deck.pop()!;
  return s;
}

export function addToSetlist(state: GameState): GameState {
  assertBackstage(state);
  if (state.pending === null) throw new Error('확인한 큐가 없습니다');
  const s = structuredClone(state);
  s.setlist.push(s.pending!);
  s.setlistBy.push(s.turn);
  s.members[s.turn].added.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

export function dropSupport(state: GameState, support: SupportId): GameState {
  assertBackstage(state);
  if (state.pending === null) throw new Error('확인한 큐가 없습니다');
  if (!state.support.includes(support)) throw new Error('이미 빠진 지원입니다');
  const s = structuredClone(state);
  s.support = s.support.filter((x) => x !== support);
  s.dropped.push({ support, by: s.turn });
  s.members[s.turn].dropped.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

/** 무대 결과를 반영하고 다음 공연을 시작하거나 게임을 끝낸다 */
export function settleStage(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'stage' || !state.result || state.performer === null) throw new Error('정산할 무대가 없습니다');
  const s = structuredClone(state);
  const who = s.performer!;
  const m = s.members[who];
  if (s.result!.success) m.wins += 1;
  else {
    m.fails += 1;
    if (m.fails >= FAILS_TO_OUT) m.out = true;
  }
  if (m.wins >= WINS_TO_TOUR) {
    s.phase = 'gameOver';
    s.winner = who;
    return s;
  }
  const alive = s.members.map((x, i) => ({ x, i })).filter(({ x }) => !x.out);
  if (alive.length === 1) {
    s.phase = 'gameOver';
    s.winner = alive[0].i;
    return s;
  }
  s.round += 1;
  startRound(s, who, rng);
  return s;
}

/** viewer 시점에서 아직 정체를 모르는 카드 (큐시트 + 남이 넣거나 버린 곡) */
export function unknownPool(state: GameState, viewer: number): ThreatId[] {
  const pool = roundDeck(state.specials);
  const me = state.members[viewer];
  const known = [...me.added, ...me.dropped];
  if (state.turn === viewer && state.pending) known.push(state.pending);
  for (const c of known) {
    const at = pool.indexOf(c);
    if (at >= 0) pool.splice(at, 1);
  }
  return pool;
}
