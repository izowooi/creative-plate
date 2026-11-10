import {
  GEAR_ORDER,
  TREASURES_TO_WIN,
  WOUNDS_TO_OUT,
  fullDeck,
  simulateRun,
  type GearId,
  type MonsterId,
  type RunResult,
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

export interface PlayerState {
  name: string;
  /** null이면 사람 플레이어 */
  charId: string | null;
  treasures: number;
  wounds: number;
  eliminated: boolean;
  passed: boolean;
  /** 이번 라운드에 자신이 던전에 넣은 카드 (본인만 아는 정보) */
  placed: MonsterId[];
  /** 이번 라운드에 자신이 장비와 함께 치운 카드 (본인만 아는 정보) */
  discarded: MonsterId[];
}

export interface RemovedGear {
  gear: GearId;
  by: number;
}

export type Phase = 'bidding' | 'dungeon' | 'gameOver';

export interface GameState {
  players: PlayerState[];
  round: number;
  phase: Phase;
  deck: MonsterId[];
  /** 놓인 순서. 마지막 원소가 맨 위(가장 먼저 뒤집힘) */
  dungeon: MonsterId[];
  dungeonBy: number[];
  gear: GearId[];
  removed: RemovedGear[];
  turn: number;
  /** 뽑아서 결정 대기 중인 카드 */
  pending: MonsterId | null;
  challenger: number | null;
  run: RunResult | null;
  winner: number | null;
}

export interface Seat {
  name: string;
  charId: string | null;
}

function startRound(state: GameState, first: number, rng: Rng): void {
  state.deck = shuffle(fullDeck(), rng);
  state.dungeon = [];
  state.dungeonBy = [];
  state.gear = [...GEAR_ORDER];
  state.removed = [];
  state.pending = null;
  state.challenger = null;
  state.run = null;
  state.phase = 'bidding';
  for (const p of state.players) {
    p.passed = p.eliminated;
    p.placed = [];
    p.discarded = [];
  }
  state.turn = first;
  if (state.players[first].eliminated) state.turn = nextActive(state, first);
}

export function createGame(seats: readonly Seat[], rng: Rng): GameState {
  if (seats.length < 2 || seats.length > 4) throw new Error('2~4명만 플레이할 수 있습니다');
  const state: GameState = {
    players: seats.map((s) => ({
      name: s.name,
      charId: s.charId,
      treasures: 0,
      wounds: 0,
      eliminated: false,
      passed: false,
      placed: [],
      discarded: [],
    })),
    round: 1,
    phase: 'bidding',
    deck: [],
    dungeon: [],
    dungeonBy: [],
    gear: [],
    removed: [],
    turn: 0,
    pending: null,
    challenger: null,
    run: null,
    winner: null,
  };
  startRound(state, Math.floor(rng() * seats.length), rng);
  return state;
}

function nextActive(state: GameState, from: number): number {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (!state.players[idx].passed) return idx;
  }
  return from;
}

export function activeCount(state: GameState): number {
  return state.players.filter((p) => !p.passed).length;
}

function enterDungeon(state: GameState, challenger: number): void {
  state.challenger = challenger;
  state.phase = 'dungeon';
  state.pending = null;
  state.run = simulateRun([...state.dungeon].reverse(), state.gear);
}

/** 턴을 넘기고, 한 명만 남았거나 덱이 비었으면 도전자를 확정한다. */
function advance(state: GameState): void {
  const next = nextActive(state, state.turn);
  state.turn = next;
  if (activeCount(state) === 1 || state.deck.length === 0) enterDungeon(state, next);
}

function assertBidding(state: GameState): void {
  if (state.phase !== 'bidding') throw new Error('입찰 단계가 아닙니다');
}

export function canPass(state: GameState): boolean {
  return state.phase === 'bidding' && state.pending === null && activeCount(state) > 1;
}

export function pass(state: GameState): GameState {
  assertBidding(state);
  if (state.pending !== null) throw new Error('뽑은 카드를 먼저 처리해야 합니다');
  const s = structuredClone(state);
  s.players[s.turn].passed = true;
  advance(s);
  return s;
}

export function draw(state: GameState): GameState {
  assertBidding(state);
  if (state.pending !== null) throw new Error('이미 카드를 뽑았습니다');
  if (state.deck.length === 0) throw new Error('덱이 비었습니다');
  const s = structuredClone(state);
  s.pending = s.deck.pop()!;
  return s;
}

export function addToDungeon(state: GameState): GameState {
  assertBidding(state);
  if (state.pending === null) throw new Error('뽑은 카드가 없습니다');
  const s = structuredClone(state);
  s.dungeon.push(s.pending!);
  s.dungeonBy.push(s.turn);
  s.players[s.turn].placed.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

export function sacrifice(state: GameState, gear: GearId): GameState {
  assertBidding(state);
  if (state.pending === null) throw new Error('뽑은 카드가 없습니다');
  if (!state.gear.includes(gear)) throw new Error('이미 사라진 장비입니다');
  const s = structuredClone(state);
  s.gear = s.gear.filter((g) => g !== gear);
  s.removed.push({ gear, by: s.turn });
  s.players[s.turn].discarded.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

/** 던전 결과를 점수에 반영하고 다음 라운드를 시작하거나 게임을 끝낸다. */
export function settleRun(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'dungeon' || state.run === null || state.challenger === null) {
    throw new Error('정산할 던전 결과가 없습니다');
  }
  const s = structuredClone(state);
  const who = s.challenger!;
  const p = s.players[who];
  if (s.run!.success) {
    p.treasures += 1;
  } else {
    p.wounds += 1;
    if (p.wounds >= WOUNDS_TO_OUT) p.eliminated = true;
  }

  const alive = s.players.map((pl, i) => ({ pl, i })).filter(({ pl }) => !pl.eliminated);
  if (p.treasures >= TREASURES_TO_WIN) {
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

/** 특정 플레이어 시점에서 아직 정체를 모르는 카드 풀 (덱 + 남이 넣거나 치운 카드) */
export function unknownPool(state: GameState, viewer: number): MonsterId[] {
  const pool = fullDeck();
  const me = state.players[viewer];
  const known = [...me.placed, ...me.discarded];
  if (state.turn === viewer && state.pending) known.push(state.pending);
  for (const m of known) {
    const at = pool.indexOf(m);
    if (at >= 0) pool.splice(at, 1);
  }
  return pool;
}
