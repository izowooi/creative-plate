import { canBurn, shuffle, unknownPool, type GameState, type Rng } from './engine.ts';
import { simulateRaid, type ArtId, type FoeId } from './rules.ts';

/**
 * viewer 시점에서 지금 남은 무공으로 잠입하면 살아 나올 확률.
 * 내가 올린 패는 알고, 남이 올린 패는 모르는 풀에서 표본을 뽑는다.
 */
export function estimateSuccess(
  state: GameState,
  viewer: number,
  rng: Rng,
  opts: { arts?: readonly ArtId[]; extra?: FoeId | null; seen?: FoeId | null; samples?: number } = {},
): number {
  const arts = opts.arts ?? state.arts;
  const samples = opts.samples ?? 200;
  const pool = unknownPool(state, viewer);
  if (opts.seen) {
    const at = pool.indexOf(opts.seen);
    if (at >= 0) pool.splice(at, 1);
  }
  let wins = 0;
  for (let i = 0; i < samples; i++) {
    const bag = shuffle(pool, rng);
    const pile: FoeId[] = [];
    for (let at = 0; at < state.pile.length; at++) {
      pile.push(state.pileBy[at] === viewer ? state.pile[at] : bag.pop()!);
    }
    if (opts.extra) pile.push(opts.extra);
    if (simulateRaid(pile, arts).success) wins++;
  }
  return wins / samples;
}

export type BidChoice = 'fold' | 'draw';
export type CardChoice = { action: 'add' } | { action: 'drop'; art: ArtId };

/** 배짱이 클수록 낮은 승산에도 버틴다 */
export function stayThreshold(courage: number): number {
  return 0.78 - courage * 0.36;
}

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  // 빈 살생부에서 빠지면 다음 사람이 공짜로 성공하므로 첫 장은 버틴다
  if (state.pile.length === 0) return 'draw';
  const odds = estimateSuccess(state, viewer, rng);
  const nerve = stayThreshold(courage) + (rng() - 0.5) * 0.14;
  return odds < nerve ? 'fold' : 'draw';
}

export interface CardOption {
  choice: CardChoice;
  odds: number;
}

export function cardOptions(state: GameState, viewer: number, card: FoeId, rng: Rng, samples = 150): CardOption[] {
  const inHand = state.pending === card && state.turn === viewer;
  const seen = inHand ? null : card;
  const options: CardOption[] = [
    { choice: { action: 'add' }, odds: estimateSuccess(state, viewer, rng, { extra: card, seen, samples }) },
  ];
  if (!canBurn(card)) return options;
  for (const art of state.arts) {
    options.push({
      choice: { action: 'drop', art },
      odds: estimateSuccess(state, viewer, rng, { arts: state.arts.filter((g) => g !== art), seen, samples }),
    });
  }
  return options;
}

export interface CardPlan {
  choice: CardChoice;
  /** true면 끝까지 버텨 직접 잠입할 속셈 */
  staying: boolean;
}

/** 버틸 생각이면 내 승산이 높은 쪽, 곧 빠질 생각이면 남의 승산이 낮은 쪽을 고른다 */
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
