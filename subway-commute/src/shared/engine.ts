import {
  FAILS_TO_OUT,
  GEAR_ORDER,
  SPECIALS_PER_ROUND,
  SPECIAL_ORDER,
  WINS_TO_WIN,
  fullPool,
  normalCards,
  simulateCommute,
  type CommuteResult,
  type GearId,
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

export interface PlayerState {
  name: string;
  /** null이면 사람 */
  charId: string | null;
  /** 정시 출근 횟수 (2번이면 우승) */
  wins: number;
  /** 출근 실패 횟수 (2번이면 시말서, 탈락) */
  fails: number;
  out: boolean;
  /** 이번 판에 반차를 썼는가 */
  away: boolean;
  /** 이번 판에 내가 노선에 올린 제보 (나만 앎) */
  placed: ThreatId[];
  /** 이번 판에 준비물과 함께 묻은 제보 (나만 앎) */
  discarded: ThreatId[];
}

export interface RemovedGear {
  gear: GearId;
  by: number;
}

export type Phase = 'prep' | 'commute' | 'gameOver';

export interface GameState {
  players: PlayerState[];
  round: number;
  phase: Phase;
  deck: ThreatId[];
  /** 노선에 올라온 순서 = 지나갈 역 순서 */
  route: ThreatId[];
  routeBy: number[];
  gear: GearId[];
  removed: RemovedGear[];
  turn: number;
  pending: ThreatId | null;
  commuter: number | null;
  run: CommuteResult | null;
  winner: number | null;
}

export interface Seat {
  name: string;
  charId: string | null;
}

/** 일반 위협 전부 + 스페셜 3종 중 2장 */
export function roundDeck(rng: Rng): ThreatId[] {
  const specials = shuffle(SPECIAL_ORDER, rng).slice(0, SPECIALS_PER_ROUND);
  return shuffle([...normalCards(), ...specials], rng);
}

function startRound(state: GameState, first: number, rng: Rng): void {
  state.deck = roundDeck(rng);
  state.route = [];
  state.routeBy = [];
  state.gear = [...GEAR_ORDER];
  state.removed = [];
  state.pending = null;
  state.commuter = null;
  state.run = null;
  state.phase = 'prep';
  for (const p of state.players) {
    p.away = p.out;
    p.placed = [];
    p.discarded = [];
  }
  state.turn = first;
  if (state.players[first].out) state.turn = nextPresent(state, first);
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
      away: false,
      placed: [],
      discarded: [],
    })),
    round: 1,
    phase: 'prep',
    deck: [],
    route: [],
    routeBy: [],
    gear: [],
    removed: [],
    turn: 0,
    pending: null,
    commuter: null,
    run: null,
    winner: null,
  };
  startRound(state, Math.floor(rng() * seats.length), rng);
  return state;
}

function nextPresent(state: GameState, from: number): number {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (!state.players[idx].away) return idx;
  }
  return from;
}

export function presentCount(state: GameState): number {
  return state.players.filter((p) => !p.away).length;
}

function startCommute(state: GameState, who: number): void {
  state.commuter = who;
  state.phase = 'commute';
  state.pending = null;
  state.run = simulateCommute(state.route, state.gear);
}

/** 차례를 넘기고, 한 명만 남았거나 제보함이 비면 그 사람이 출근길에 오른다 */
function advance(state: GameState): void {
  const next = nextPresent(state, state.turn);
  state.turn = next;
  if (presentCount(state) === 1 || state.deck.length === 0) startCommute(state, next);
}

function assertPrep(state: GameState): void {
  if (state.phase !== 'prep') throw new Error('지금은 준비 단계가 아닙니다');
}

export function takeLeave(state: GameState): GameState {
  assertPrep(state);
  if (state.pending !== null) throw new Error('확인한 제보를 먼저 처리해야 합니다');
  const s = structuredClone(state);
  s.players[s.turn].away = true;
  advance(s);
  return s;
}

export function draw(state: GameState): GameState {
  assertPrep(state);
  if (state.pending !== null) throw new Error('이미 제보를 확인했습니다');
  if (state.deck.length === 0) throw new Error('제보함이 비었습니다');
  const s = structuredClone(state);
  s.pending = s.deck.pop()!;
  return s;
}

export function addToRoute(state: GameState): GameState {
  assertPrep(state);
  if (state.pending === null) throw new Error('확인한 제보가 없습니다');
  const s = structuredClone(state);
  s.route.push(s.pending!);
  s.routeBy.push(s.turn);
  s.players[s.turn].placed.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

export function dropGear(state: GameState, gear: GearId): GameState {
  assertPrep(state);
  if (state.pending === null) throw new Error('확인한 제보가 없습니다');
  if (!state.gear.includes(gear)) throw new Error('이미 가방에서 뺀 준비물입니다');
  const s = structuredClone(state);
  s.gear = s.gear.filter((g) => g !== gear);
  s.removed.push({ gear, by: s.turn });
  s.players[s.turn].discarded.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

/** 출근 결과를 반영하고 다음 판을 시작하거나 게임을 끝낸다 */
export function settleCommute(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'commute' || state.run === null || state.commuter === null) {
    throw new Error('정산할 출근 결과가 없습니다');
  }
  const s = structuredClone(state);
  const who = s.commuter!;
  const p = s.players[who];
  if (s.run!.success) p.wins += 1;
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
export function unknownPool(state: GameState, viewer: number): ThreatId[] {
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
