import {
  FAILS_TO_OUT,
  ART_ORDER,
  WINS_TO_WIN,
  SPECIALS_PER_ROUND,
  SPECIAL_ORDER,
  fullPool,
  enemyCards,
  simulateRaid,
  type RaidResult,
  type ArtId,
  type FoeId,
} from './rules.ts';

/** 천마의 이름이 적힌 밀서는 불에 타지 않는다. 뽑으면 반드시 살생부에 올려야 한다 */
export function canBurn(card: FoeId): boolean {
  return card !== 'cheonma';
}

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

export interface PlayerState {
  name: string;
  /** null이면 사람 */
  charId: string | null;
  /** 잠입 성공 횟수 (2번이면 강호제일) */
  wins: number;
  /** 잠입 실패로 입은 내상 (2번이면 폐관 요양) */
  fails: number;
  out: boolean;
  /** 이번 판에서 "이만 빠지겠소" 했는가 */
  folded: boolean;
  /** 이번 판에 내가 살생부에 올린 패 (나만 앎) */
  placed: FoeId[];
  /** 이번 판에 무공을 내려놓으며 태워 버린 패 (나만 앎) */
  discarded: FoeId[];
}

export interface RemovedArt {
  art: ArtId;
  by: number;
}

export type Phase = 'inn' | 'raid' | 'gameOver';

export interface GameState {
  players: PlayerState[];
  round: number;
  phase: Phase;
  deck: FoeId[];
  /** 살생부에 적힌 순서 */
  pile: FoeId[];
  pileBy: number[];
  arts: ArtId[];
  removed: RemovedArt[];
  turn: number;
  pending: FoeId | null;
  raider: number | null;
  raid: RaidResult | null;
  winner: number | null;
}

export interface Seat {
  name: string;
  charId: string | null;
}

/** 일반 위협 12장 + 스페셜 3종 중 2장 */
export function roundDeck(rng: Rng): FoeId[] {
  const specials = shuffle(SPECIAL_ORDER, rng).slice(0, SPECIALS_PER_ROUND);
  return shuffle([...enemyCards(), ...specials], rng);
}

function startRound(state: GameState, first: number, rng: Rng): void {
  state.deck = roundDeck(rng);
  state.pile = [];
  state.pileBy = [];
  state.arts = [...ART_ORDER];
  state.removed = [];
  state.pending = null;
  state.raider = null;
  state.raid = null;
  state.phase = 'inn';
  for (const p of state.players) {
    p.folded = p.out;
    p.placed = [];
    p.discarded = [];
  }
  state.turn = first;
  if (state.players[first].out) state.turn = nextSeated(state, first);
}

export function createGame(seats: readonly Seat[], rng: Rng): GameState {
  if (seats.length < 2 || seats.length > 4) throw new Error('2~4명만 플레이할 수 있습니다');
  const state: GameState = {
    players: seats.map((s) => ({
      name: s.name,
      charId: s.charId,
      wins: 0,
      fails: 0,
      out: false,
      folded: false,
      placed: [],
      discarded: [],
    })),
    round: 1,
    phase: 'inn',
    deck: [],
    pile: [],
    pileBy: [],
    arts: [],
    removed: [],
    turn: 0,
    pending: null,
    raider: null,
    raid: null,
    winner: null,
  };
  startRound(state, Math.floor(rng() * seats.length), rng);
  return state;
}

function nextSeated(state: GameState, from: number): number {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (!state.players[idx].folded) return idx;
  }
  return from;
}

export function seatedCount(state: GameState): number {
  return state.players.filter((p) => !p.folded).length;
}

function startRaid(state: GameState, who: number): void {
  state.raider = who;
  state.phase = 'raid';
  state.pending = null;
  state.raid = simulateRaid(state.pile, state.arts);
}

/** 차례를 넘기고, 한 명만 남거나 밀서가 바닥나면 그 사람이 잠입한다 */
function advance(state: GameState): void {
  const next = nextSeated(state, state.turn);
  state.turn = next;
  if (seatedCount(state) === 1 || state.deck.length === 0) startRaid(state, next);
}

function assertInn(state: GameState): void {
  if (state.phase !== 'inn') throw new Error('지금은 준비 단계가 아닙니다');
}

export function fold(state: GameState): GameState {
  assertInn(state);
  if (state.pending !== null) throw new Error('뽑은 밀서를 먼저 처리해야 합니다');
  const s = structuredClone(state);
  s.players[s.turn].folded = true;
  advance(s);
  return s;
}

export function draw(state: GameState): GameState {
  assertInn(state);
  if (state.pending !== null) throw new Error('이미 밀서를 뽑았습니다');
  if (state.deck.length === 0) throw new Error('밀서가 바닥났습니다');
  const s = structuredClone(state);
  s.pending = s.deck.pop()!;
  return s;
}

export function addToPile(state: GameState): GameState {
  assertInn(state);
  if (state.pending === null) throw new Error('뽑은 밀서가 없습니다');
  const s = structuredClone(state);
  s.pile.push(s.pending!);
  s.pileBy.push(s.turn);
  s.players[s.turn].placed.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

export function dropArt(state: GameState, art: ArtId): GameState {
  assertInn(state);
  if (state.pending === null) throw new Error('뽑은 밀서가 없습니다');
  if (!canBurn(state.pending)) throw new Error('천마의 밀서는 태울 수 없습니다');
  if (!state.arts.includes(art)) throw new Error('이미 내려놓은 무공입니다');
  const s = structuredClone(state);
  s.arts = s.arts.filter((g) => g !== art);
  s.removed.push({ art, by: s.turn });
  s.players[s.turn].discarded.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

/** 잠입 결과를 반영하고 다음 판을 시작하거나 게임을 끝낸다 */
export function settleRaid(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'raid' || state.raid === null || state.raider === null) {
    throw new Error('정산할 잠입 결과가 없습니다');
  }
  const s = structuredClone(state);
  const who = s.raider!;
  const p = s.players[who];
  if (s.raid!.success) p.wins += 1;
  else {
    p.fails += 1;
    if (p.fails >= FAILS_TO_OUT) p.out = true;
  }
  const alive = s.players.map((pl, i) => ({ pl, i })).filter(({ pl }) => !pl.out);
  if (p.wins >= WINS_TO_WIN) {
    s.phase = 'gameOver';
    s.winner = who;
    return s;
  }
  if (alive.length === 1) {
    s.phase = 'gameOver';
    s.winner = alive[0].i;
    return s;
  }
  s.round += 1;
  startRound(s, who, rng);
  return s;
}

/** viewer 시점에서 정체를 모르는 카드 풀 */
export function unknownPool(state: GameState, viewer: number): FoeId[] {
  const pool = fullPool();
  const me = state.players[viewer];
  const known = [...me.placed, ...me.discarded];
  if (state.turn === viewer && state.pending) known.push(state.pending);
  for (const m of known) {
    const at = pool.indexOf(m);
    if (at >= 0) pool.splice(at, 1);
  }
  return pool;
}
