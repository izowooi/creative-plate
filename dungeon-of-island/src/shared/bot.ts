import { unknownPool, shuffle, type GameState, type Rng } from './engine.ts';
import { simulateRun, type GearId, type MonsterId } from './rules.ts';

/**
 * `viewer` 시점에서, 지금 장비로 던전에 들어갔을 때의 성공 확률을 추정한다.
 * 자신이 넣은 카드는 알고, 남이 넣은 카드는 모르는 풀에서 표본을 뽑는다.
 */
export function estimateSuccess(
  state: GameState,
  viewer: number,
  rng: Rng,
  opts: { gear?: readonly GearId[]; extra?: MonsterId | null; samples?: number } = {},
): number {
  const gear = opts.gear ?? state.gear;
  const samples = opts.samples ?? 200;
  const pool = unknownPool(state, viewer);
  let wins = 0;
  for (let i = 0; i < samples; i++) {
    const bag = shuffle(pool, rng);
    const order: MonsterId[] = [];
    for (let at = 0; at < state.dungeon.length; at++) {
      order.push(state.dungeonBy[at] === viewer ? state.dungeon[at] : bag.pop()!);
    }
    if (opts.extra) order.push(opts.extra);
    if (simulateRun(order.reverse(), gear).success) wins++;
  }
  return wins / samples;
}

export type BidChoice = { action: 'pass' } | { action: 'draw' };
export type CardChoice = { action: 'add' } | { action: 'sacrifice'; gear: GearId };

/** courage가 높을수록 낮은 승산에도 버틴다. */
export function stayThreshold(courage: number): number {
  return 0.75 - courage * 0.55;
}

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  const odds = estimateSuccess(state, viewer, rng);
  // 던전이 비어 있을 때 패스하면 판이 시시해지므로 첫 바퀴는 버틴다
  if (state.dungeon.length === 0) return { action: 'draw' };
  return odds < stayThreshold(courage) ? { action: 'pass' } : { action: 'draw' };
}

/**
 * 뽑은 카드 처리. 끝까지 갈 생각이면 자기 승산이 높아지는 쪽,
 * 곧 빠질 생각이면 남의 승산이 낮아지는 쪽을 고른다.
 */
export function botCard(state: GameState, viewer: number, courage: number, rng: Rng): CardChoice {
  const card = state.pending!;
  const options: { choice: CardChoice; odds: number }[] = [
    { choice: { action: 'add' }, odds: estimateSuccess(state, viewer, rng, { extra: card }) },
  ];
  for (const gear of state.gear) {
    options.push({
      choice: { action: 'sacrifice', gear },
      odds: estimateSuccess(state, viewer, rng, { gear: state.gear.filter((g) => g !== gear) }),
    });
  }
  const best = Math.max(...options.map((o) => o.odds));
  const staying = best >= stayThreshold(courage);
  options.sort((a, b) => (staying ? b.odds - a.odds : a.odds - b.odds));
  return options[0].choice;
}
