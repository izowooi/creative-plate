import {
  FAILS_TO_OUT,
  GEAR_ORDER,
  PASSES_TO_WIN,
  SPECIALS_PER_ROUND,
  SPECIAL_ORDER,
  fullPool,
  normalCards,
  simulateExam,
  type ExamFix,
  type ExamResult,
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
  /** 실전 통과 횟수 (2번이면 수능 대박) */
  passes: number;
  /** 실전 실패 횟수 (2번이면 재수 확정) */
  fails: number;
  out: boolean;
  /** 이번 라운드에 "먼저 잘게" 했는가 */
  asleep: boolean;
  /** 이번 라운드에 내가 시험지에 넣은 위협 (나만 앎) */
  placed: ThreatId[];
  /** 이번 라운드에 준비물과 함께 버린 위협 (나만 앎) */
  discarded: ThreatId[];
}

export interface RemovedGear {
  gear: GearId;
  by: number;
}

export type Phase = 'night' | 'exam' | 'gameOver';

export interface GameState {
  players: PlayerState[];
  round: number;
  phase: Phase;
  deck: ThreatId[];
  /** 시험지에 놓인 순서 */
  paper: ThreatId[];
  paperBy: number[];
  gear: GearId[];
  removed: RemovedGear[];
  turn: number;
  pending: ThreatId | null;
  examinee: number | null;
  exam: ExamResult | null;
  /** 실전의 교시 배정·연필 굴리기에 쓰는 씨앗 */
  examSeed: number;
  /** 튜토리얼에서 실전 결과를 고정할 때만 쓴다 */
  examFix: ExamFix | null;
  winner: number | null;
}

export interface Seat {
  name: string;
  charId: string | null;
}

/** 일반 위협 12장 + 스페셜 3종 중 2장 */
export function roundDeck(rng: Rng): ThreatId[] {
  const specials = shuffle(SPECIAL_ORDER, rng).slice(0, SPECIALS_PER_ROUND);
  return shuffle([...normalCards(), ...specials], rng);
}

function startRound(state: GameState, first: number, rng: Rng): void {
  state.deck = roundDeck(rng);
  state.paper = [];
  state.paperBy = [];
  state.gear = [...GEAR_ORDER];
  state.removed = [];
  state.pending = null;
  state.examinee = null;
  state.exam = null;
  state.examSeed = Math.floor(rng() * 2 ** 32);
  state.phase = 'night';
  for (const p of state.players) {
    p.asleep = p.out;
    p.placed = [];
    p.discarded = [];
  }
  state.turn = first;
  if (state.players[first].out) state.turn = nextAwake(state, first);
}

export function createGame(seats: readonly Seat[], rng: Rng): GameState {
  if (seats.length < 2 || seats.length > 4) throw new Error('2~4명만 플레이할 수 있습니다');
  const state: GameState = {
    players: seats.map((s) => ({
      name: s.name,
      charId: s.charId,
      passes: 0,
      fails: 0,
      out: false,
      asleep: false,
      placed: [],
      discarded: [],
    })),
    round: 1,
    phase: 'night',
    deck: [],
    paper: [],
    paperBy: [],
    gear: [],
    removed: [],
    turn: 0,
    pending: null,
    examinee: null,
    exam: null,
    examSeed: 0,
    examFix: null,
    winner: null,
  };
  startRound(state, Math.floor(rng() * seats.length), rng);
  return state;
}

function nextAwake(state: GameState, from: number): number {
  const n = state.players.length;
  for (let step = 1; step <= n; step++) {
    const idx = (from + step) % n;
    if (!state.players[idx].asleep) return idx;
  }
  return from;
}

export function awakeCount(state: GameState): number {
  return state.players.filter((p) => !p.asleep).length;
}

function startExam(state: GameState, who: number): void {
  state.examinee = who;
  state.phase = 'exam';
  state.pending = null;
  state.exam = simulateExam(state.paper, state.gear, mulberry32(state.examSeed), state.examFix ?? undefined);
}

/** 차례를 넘기고, 한 명만 깨어 있거나 덱이 비면 그 사람이 실전을 치른다 */
function advance(state: GameState): void {
  const next = nextAwake(state, state.turn);
  state.turn = next;
  if (awakeCount(state) === 1 || state.deck.length === 0) startExam(state, next);
}

function assertNight(state: GameState): void {
  if (state.phase !== 'night') throw new Error('지금은 준비 단계가 아닙니다');
}

export function sleep(state: GameState): GameState {
  assertNight(state);
  if (state.pending !== null) throw new Error('뽑은 문제를 먼저 처리해야 합니다');
  const s = structuredClone(state);
  s.players[s.turn].asleep = true;
  advance(s);
  return s;
}

export function draw(state: GameState): GameState {
  assertNight(state);
  if (state.pending !== null) throw new Error('이미 문제를 뽑았습니다');
  if (state.deck.length === 0) throw new Error('예상 문제가 바닥났습니다');
  const s = structuredClone(state);
  s.pending = s.deck.pop()!;
  return s;
}

export function addToPaper(state: GameState): GameState {
  assertNight(state);
  if (state.pending === null) throw new Error('뽑은 문제가 없습니다');
  const s = structuredClone(state);
  s.paper.push(s.pending!);
  s.paperBy.push(s.turn);
  s.players[s.turn].placed.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

export function dropGear(state: GameState, gear: GearId): GameState {
  assertNight(state);
  if (state.pending === null) throw new Error('뽑은 문제가 없습니다');
  if (!state.gear.includes(gear)) throw new Error('이미 가방에서 뺀 준비물입니다');
  const s = structuredClone(state);
  s.gear = s.gear.filter((g) => g !== gear);
  s.removed.push({ gear, by: s.turn });
  s.players[s.turn].discarded.push(s.pending!);
  s.pending = null;
  advance(s);
  return s;
}

/** 실전 결과를 반영하고 다음 밤을 시작하거나 게임을 끝낸다 */
export function settleExam(state: GameState, rng: Rng): GameState {
  if (state.phase !== 'exam' || state.exam === null || state.examinee === null) {
    throw new Error('정산할 실전 결과가 없습니다');
  }
  const s = structuredClone(state);
  const who = s.examinee!;
  const p = s.players[who];
  if (s.exam!.success) p.passes += 1;
  else {
    p.fails += 1;
    if (p.fails >= FAILS_TO_OUT) p.out = true;
  }
  const alive = s.players.map((pl, i) => ({ pl, i })).filter(({ pl }) => !pl.out);
  if (p.passes >= PASSES_TO_WIN) {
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
