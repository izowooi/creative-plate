import { KNOWN_MINE, UNKNOWN, neighbors, solve, type View } from "./solver";

export const HIDDEN = 0;
export const OPEN = 1;
export const FLAG = 2;
/** 밟아서 드러난 지뢰. 목숨을 하나 잃고 그 칸은 찾은 것으로 친다. */
export const BOOM = 3;

export type Status = "ready" | "playing" | "won" | "lost";

export interface Config {
  w: number;
  h: number;
  mines: number;
  hearts: number;
}

export interface Game extends Config {
  /** 첫 칸을 열 때 정해진다 */
  mine: Uint8Array | null;
  nums: Uint8Array;
  state: Uint8Array;
  heartsLeft: number;
  status: Status;
  safeLeft: number;
}

export interface Opened {
  i: number;
  n: number;
  /** 누른 칸에서부터의 거리. 번져 나가는 연출 순서에 쓴다 */
  d: number;
}

export interface MoveResult {
  opened: Opened[];
  booms: number[];
  status: Status;
  heartsLeft: number;
}

export type Rng = () => number;

export function mulberry32(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createGame(config: Config): Game {
  const size = config.w * config.h;
  return {
    ...config,
    mine: null,
    nums: new Uint8Array(size),
    state: new Uint8Array(size),
    heartsLeft: config.hearts,
    status: "ready",
    safeLeft: size - config.mines,
  };
}

function placeMines(w: number, h: number, count: number, first: number, rng: Rng): Uint8Array {
  const size = w * h;
  const blocked = new Set([first, ...neighbors(w, h, first)]);
  let pool: number[] = [];
  for (let i = 0; i < size; i++) if (!blocked.has(i)) pool.push(i);
  if (pool.length < count) pool = Array.from({ length: size }, (_, i) => i).filter((i) => i !== first);
  const mine = new Uint8Array(size);
  for (let k = 0; k < count; k++) {
    const pick = k + Math.floor(rng() * (pool.length - k));
    [pool[k], pool[pick]] = [pool[pick], pool[k]];
    mine[pool[k]] = 1;
  }
  return mine;
}

function countNums(w: number, h: number, mine: Uint8Array): Uint8Array {
  const nums = new Uint8Array(w * h);
  for (let i = 0; i < nums.length; i++) for (const n of neighbors(w, h, i)) nums[i] += mine[n];
  return nums;
}

function flood(w: number, h: number, nums: Uint8Array, start: number, isClosed: (i: number) => boolean): Opened[] {
  const out: Opened[] = [{ i: start, n: nums[start], d: 0 }];
  const seen = new Set([start]);
  for (let head = 0; head < out.length; head++) {
    const cur = out[head];
    if (cur.n !== 0) continue;
    for (const n of neighbors(w, h, cur.i)) {
      if (seen.has(n) || !isClosed(n)) continue;
      seen.add(n);
      out.push({ i: n, n: nums[n], d: cur.d + 1 });
    }
  }
  return out;
}

/** 찍지 않고 논리만으로 끝까지 풀리는 판인지 확인한다. */
export function solvableWithoutGuess(w: number, h: number, mine: Uint8Array, first: number): boolean {
  const nums = countNums(w, h, mine);
  const cells = new Int8Array(w * h).fill(UNKNOWN);
  let mines = 0;
  for (let i = 0; i < mine.length; i++) mines += mine[i];
  let left = w * h - mines;
  const open = (start: number) => {
    for (const o of flood(w, h, nums, start, (i) => cells[i] === UNKNOWN)) {
      cells[o.i] = o.n;
      left--;
    }
  };
  open(first);
  const view: View = { w, h, mines, cells };
  while (left > 0) {
    const { prob } = solve(view);
    let progressed = false;
    for (let i = 0; i < prob.length; i++) {
      if (prob[i] === 0 && cells[i] === UNKNOWN) {
        open(i);
        progressed = true;
      }
    }
    if (!progressed) return false;
  }
  return true;
}

/** 첫 칸 주변이 비어 있고, 가능하면 찍기 없이 풀리는 지뢰 배치를 만든다. */
export function generateMines(config: Config, first: number, rng: Rng, budgetMs = 500): Uint8Array {
  const deadline = Date.now() + budgetMs;
  let mine = placeMines(config.w, config.h, config.mines, first, rng);
  for (let tries = 0; tries < 400 && Date.now() < deadline; tries++) {
    if (solvableWithoutGuess(config.w, config.h, mine, first)) break;
    mine = placeMines(config.w, config.h, config.mines, first, rng);
  }
  return mine;
}

function finish(game: Game, opened: Opened[], booms: number[]): MoveResult {
  if (game.status === "playing") {
    if (game.heartsLeft <= 0) game.status = "lost";
    else if (game.safeLeft === 0) game.status = "won";
  }
  return { opened, booms, status: game.status, heartsLeft: game.heartsLeft };
}

function openOne(game: Game, i: number, opened: Opened[], booms: number[]): void {
  if (game.state[i] !== HIDDEN || game.heartsLeft <= 0) return;
  if (game.mine![i]) {
    game.state[i] = BOOM;
    game.heartsLeft--;
    booms.push(i);
    return;
  }
  for (const o of flood(game.w, game.h, game.nums, i, (c) => game.state[c] === HIDDEN && !game.mine![c])) {
    game.state[o.i] = OPEN;
    game.safeLeft--;
    opened.push(o);
  }
}

export function reveal(game: Game, i: number, rng: Rng): MoveResult {
  const opened: Opened[] = [];
  const booms: number[] = [];
  if (game.status === "ready" && game.state[i] === HIDDEN) {
    game.mine = generateMines(game, i, rng);
    game.nums = countNums(game.w, game.h, game.mine);
    game.status = "playing";
  }
  if (game.status === "playing") openOne(game, i, opened, booms);
  return finish(game, opened, booms);
}

/** 숫자만큼 표시가 끝난 칸을 누르면 남은 이웃을 한꺼번에 연다. */
export function chord(game: Game, i: number): MoveResult {
  const opened: Opened[] = [];
  const booms: number[] = [];
  if (game.status === "playing" && game.state[i] === OPEN && game.nums[i] > 0) {
    const around = neighbors(game.w, game.h, i);
    const marked = around.filter((n) => game.state[n] === FLAG || game.state[n] === BOOM).length;
    if (marked === game.nums[i]) for (const n of around) openOne(game, n, opened, booms);
    for (const o of opened) o.d += 1;
  }
  return finish(game, opened, booms);
}

export function toggleFlag(game: Game, i: number): boolean | null {
  if (game.status === "lost" || game.status === "won") return null;
  if (game.state[i] === HIDDEN) {
    game.state[i] = FLAG;
    return true;
  }
  if (game.state[i] === FLAG) {
    game.state[i] = HIDDEN;
    return false;
  }
  return null;
}

/**
 * 먹물 자리를 모두, 그리고 먹물 자리에만 깃발로 짚었으면 남은 칸을 한꺼번에 열고 판을 끝낸다.
 * 깃발을 꽂은 뒤에 부른다. from 은 방금 깃발을 꽂은 칸으로, 거기서부터 번져 나가는 순서를 정한다.
 */
export function sweepIfAllFlagged(game: Game, from: number): MoveResult {
  const opened: Opened[] = [];
  if (game.status === "playing" && game.mine) {
    let exact = true;
    for (let i = 0; i < game.state.length && exact; i++) {
      // 밟아서 드러난 먹물은 이미 아는 자리로 친다
      const marked = game.state[i] === FLAG || game.state[i] === BOOM;
      if (marked !== !!game.mine[i]) exact = false;
    }
    if (exact) {
      const fx = from % game.w;
      const fy = Math.floor(from / game.w);
      for (let i = 0; i < game.state.length; i++) {
        if (game.state[i] !== HIDDEN) continue;
        game.state[i] = OPEN;
        game.safeLeft--;
        opened.push({ i, n: game.nums[i], d: Math.max(Math.abs((i % game.w) - fx), Math.abs(Math.floor(i / game.w) - fy)) });
      }
    }
  }
  return finish(game, opened, []);
}

export function minesLeft(game: Pick<Game, "mines" | "state">): number {
  let left = game.mines;
  for (const s of game.state) if (s === FLAG || s === BOOM) left--;
  return left;
}

/** 확률 계산에 넘길, 플레이어가 실제로 아는 정보. 깃발은 추측이라 근거로 쓰지 않는다. */
export function toView(w: number, h: number, mines: number, state: ArrayLike<number>, nums: ArrayLike<number>): View {
  const cells = new Int8Array(w * h);
  for (let i = 0; i < cells.length; i++) cells[i] = state[i] === OPEN ? nums[i] : state[i] === BOOM ? KNOWN_MINE : UNKNOWN;
  return { w, h, mines, cells };
}
