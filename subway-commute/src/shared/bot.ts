import { presentCount, shuffle, unknownPool, type GameState, type Rng } from './engine.ts';
import { simulateCommute, type GearId, type ThreatId } from './rules.ts';

/**
 * viewer 시점에서 지금 준비물로 출근길에 오르면 정시에 도착할 확률.
 * 내가 올린 제보는 알고, 남이 올린 제보는 모르는 풀에서 표본을 뽑는다.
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
    const route: ThreatId[] = [];
    for (let at = 0; at < state.route.length; at++) {
      route.push(state.routeBy[at] === viewer ? state.route[at] : bag.pop()!);
    }
    if (opts.extra) route.push(opts.extra);
    if (simulateCommute(route, gear).success) wins++;
  }
  return wins / samples;
}

export type BidChoice = 'leave' | 'draw';
export type CardChoice = { action: 'add' } | { action: 'drop'; gear: GearId };

/** 배짱이 클수록 낮은 승산에도 버틴다 */
export function stayThreshold(courage: number): number {
  return 0.7 - courage * 0.38;
}

const DUEL_NERVE = 0.05;

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  // 빈 노선에서 반차를 쓰면 다음 사람이 공짜로 출근하므로 첫 장은 버틴다
  if (state.route.length === 0) return 'draw';
  const odds = estimateSuccess(state, viewer, rng);
  // 둘만 남으면 내가 빠지는 순간 상대가 바로 출근길에 오르므로 조금 더 버틴다
  const duel = presentCount(state) === 2 ? DUEL_NERVE : 0;
  const nerve = stayThreshold(courage) - duel + (rng() - 0.5) * 0.14;
  return odds < nerve ? 'leave' : 'draw';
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
  /** true면 끝까지 버텨 직접 출근길에 오를 속셈 */
  staying: boolean;
}

/** 버틸 생각이면 내 승산이 높은 쪽, 곧 반차를 쓸 생각이면 남의 승산이 낮은 쪽을 고른다 */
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
