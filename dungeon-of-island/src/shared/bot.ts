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
  opts: { gear?: readonly GearId[]; extra?: MonsterId | null; seen?: MonsterId | null; samples?: number } = {},
): number {
  const gear = opts.gear ?? state.gear;
  const samples = opts.samples ?? 200;
  const pool = unknownPool(state, viewer);
  // 아직 state.pending에 없는 카드를 "봤다"고 가정할 때 풀에서 뺀다
  if (opts.seen) {
    const at = pool.indexOf(opts.seen);
    if (at >= 0) pool.splice(at, 1);
  }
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

export type BidChoice = 'pass' | 'draw';
export type CardChoice = { action: 'add' } | { action: 'sacrifice'; gear: GearId };

/** courage가 높을수록 낮은 승산에도 버틴다. */
export function stayThreshold(courage: number): number {
  return 0.9 - courage * 0.3;
}

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  // 빈 던전에서 패스하면 다음 사람이 공짜로 보물을 얻으므로 첫 장은 버틴다
  if (state.dungeon.length === 0) return 'draw';
  const odds = estimateSuccess(state, viewer, rng);
  // 같은 상황에서도 매번 같은 선택을 하지 않도록 기준을 조금 흔든다
  const nerve = stayThreshold(courage) + (rng() - 0.5) * 0.14;
  return odds < nerve ? 'pass' : 'draw';
}

export interface CardOption {
  choice: CardChoice;
  /** 이 선택을 한 뒤 내가 던전에 들어간다면 성공할 확률 */
  odds: number;
}

/** `card`를 뽑았을 때 가능한 선택지와 각각의 성공 확률 추정 */
export function cardOptions(state: GameState, viewer: number, card: MonsterId, rng: Rng, samples = 150): CardOption[] {
  const inHand = state.pending === card && state.turn === viewer;
  const seen = inHand ? null : card;
  const options: CardOption[] = [
    { choice: { action: 'add' }, odds: estimateSuccess(state, viewer, rng, { extra: card, seen, samples }) },
  ];
  for (const gear of state.gear) {
    options.push({
      choice: { action: 'sacrifice', gear },
      odds: estimateSuccess(state, viewer, rng, { gear: state.gear.filter((g) => g !== gear), seen, samples }),
    });
  }
  return options;
}

export interface CardPlan {
  choice: CardChoice;
  /** true면 끝까지 남을 속셈으로 고른 선택 */
  staying: boolean;
}

/**
 * 뽑은 카드 처리. 끝까지 갈 생각이면 자기 승산이 높아지는 쪽,
 * 곧 빠질 생각이면 남의 승산이 낮아지는 쪽을 고른다.
 */
export function botCard(state: GameState, viewer: number, courage: number, rng: Rng, mischief = 1): CardPlan {
  const options = cardOptions(state, viewer, state.pending!, rng, 200);
  const best = Math.max(...options.map((o) => o.odds));
  const worst = Math.min(...options.map((o) => o.odds));
  const staying = best >= stayThreshold(courage);
  const add = options[0];
  // 버틸 생각인데 그냥 넣어도 손해가 거의 없으면 장비를 아낀다
  if (staying && add.odds >= best - 0.04) return { choice: add.choice, staying };
  // 빠질 생각이어도 매번 판을 망치지는 않는다. 심술(mischief)이 낮은 성격은 그냥 넣고 물러난다
  if (!staying && rng() > mischief) return { choice: add.choice, staying };
  // 비슷한 선택지가 여럿이면 그중에서 무작위로 골라 매 판 다른 장비가 사라지게 한다
  const close = options.filter((o) => (staying ? o.odds >= best - 0.05 : o.odds <= worst + 0.05));
  return { choice: close[Math.floor(rng() * close.length)].choice, staying };
}
