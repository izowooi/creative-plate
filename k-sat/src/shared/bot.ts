import { mulberry32, shuffle, unknownPool, type GameState, type Rng } from './engine.ts';
import { simulateExam, type GearId, type ThreatId } from './rules.ts';

/**
 * viewer 시점에서 지금 준비물로 실전을 치르면 통과할 확률.
 * 내가 넣은 문제는 알고, 남이 넣은 문제는 모르는 풀에서 표본을 뽑는다.
 * 교시 배정과 연필 굴리기도 표본마다 새로 굴린다.
 */
export function estimateSuccess(
  state: GameState,
  viewer: number,
  rng: Rng,
  opts: { gear?: readonly GearId[]; extra?: ThreatId | null; seen?: ThreatId | null; samples?: number } = {},
): number {
  const gear = opts.gear ?? state.gear;
  const samples = opts.samples ?? 200;
  const pool = unknownPool(state, viewer);
  if (opts.seen) {
    const at = pool.indexOf(opts.seen);
    if (at >= 0) pool.splice(at, 1);
  }
  let wins = 0;
  for (let i = 0; i < samples; i++) {
    const bag = shuffle(pool, rng);
    const paper: ThreatId[] = [];
    for (let at = 0; at < state.paper.length; at++) {
      paper.push(state.paperBy[at] === viewer ? state.paper[at] : bag.pop()!);
    }
    if (opts.extra) paper.push(opts.extra);
    if (simulateExam(paper, gear, mulberry32(Math.floor(rng() * 2 ** 32))).success) wins++;
  }
  return wins / samples;
}

export type BidChoice = 'sleep' | 'draw';
export type CardChoice = { action: 'add' } | { action: 'drop'; gear: GearId };

/** 배짱이 클수록 낮은 승산에도 버틴다 */
export function stayThreshold(courage: number): number {
  return 0.78 - courage * 0.36;
}

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  // 빈 시험지에서 자면 다음 사람이 공짜로 통과하므로 첫 장은 버틴다
  if (state.paper.length === 0) return 'draw';
  const odds = estimateSuccess(state, viewer, rng);
  const nerve = stayThreshold(courage) + (rng() - 0.5) * 0.14;
  return odds < nerve ? 'sleep' : 'draw';
}

export interface CardOption {
  choice: CardChoice;
  odds: number;
}

export function cardOptions(state: GameState, viewer: number, card: ThreatId, rng: Rng, samples = 150): CardOption[] {
  const inHand = state.pending === card && state.turn === viewer;
  const seen = inHand ? null : card;
  const options: CardOption[] = [
    { choice: { action: 'add' }, odds: estimateSuccess(state, viewer, rng, { extra: card, seen, samples }) },
  ];
  for (const gear of state.gear) {
    options.push({
      choice: { action: 'drop', gear },
      odds: estimateSuccess(state, viewer, rng, { gear: state.gear.filter((g) => g !== gear), seen, samples }),
    });
  }
  return options;
}

export interface CardPlan {
  choice: CardChoice;
  /** true면 끝까지 버텨 직접 실전을 치를 속셈 */
  staying: boolean;
}

/** 버틸 생각이면 내 승산이 높은 쪽, 곧 잘 생각이면 남의 승산이 낮은 쪽을 고른다 */
export function botCard(state: GameState, viewer: number, courage: number, rng: Rng, mischief = 1): CardPlan {
  const options = cardOptions(state, viewer, state.pending!, rng, 200);
  const best = Math.max(...options.map((o) => o.odds));
  const worst = Math.min(...options.map((o) => o.odds));
  const staying = best >= stayThreshold(courage);
  const add = options[0];
  if (staying && add.odds >= best - 0.04) return { choice: add.choice, staying };
  if (!staying && rng() > mischief) return { choice: add.choice, staying };
  const close = options.filter((o) => (staying ? o.odds >= best - 0.05 : o.odds <= worst + 0.05));
  return { choice: close[Math.floor(rng() * close.length)].choice, staying };
}
