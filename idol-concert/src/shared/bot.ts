import { shuffle, unknownPool, type GameState, type Rng } from './engine.ts';
import { performStage, type SupportId, type ThreatId } from './rules.ts';

/**
 * viewer 시점에서 지금 무대에 서면 성공할 확률.
 * 자기가 넣은 곡은 알고, 남이 넣은 곡은 모르는 카드 중에서 표본을 뽑는다.
 * 세트리스트 순서(앵콜 위치), 스페셜, 멤버 커버를 performStage가 그대로 계산한다.
 */
export function estimateSuccess(
  state: GameState,
  viewer: number,
  rng: Rng,
  opts: { support?: readonly SupportId[]; extra?: ThreatId | null; seen?: ThreatId | null; samples?: number } = {},
): number {
  const support = opts.support ?? state.support;
  const samples = opts.samples ?? 200;
  const pool = unknownPool(state, viewer);
  if (opts.seen) {
    const at = pool.indexOf(opts.seen);
    if (at >= 0) pool.splice(at, 1);
  }
  let wins = 0;
  for (let i = 0; i < samples; i++) {
    const bag = shuffle(pool, rng);
    const order: ThreatId[] = [];
    for (let at = 0; at < state.setlist.length; at++) {
      order.push(state.setlistBy[at] === viewer ? state.setlist[at] : bag.pop()!);
    }
    if (opts.extra) order.push(opts.extra);
    if (performStage(order, support).success) wins++;
  }
  return wins / samples;
}

export type BidChoice = 'yield' | 'check';
export type CueChoice = { action: 'add' } | { action: 'drop'; support: SupportId };

/** courage가 높을수록 낮은 승산에도 버틴다 */
export function stayThreshold(courage: number): number {
  return 0.85 - courage * 0.3;
}

export function botBid(state: GameState, viewer: number, courage: number, rng: Rng): BidChoice {
  // 빈 세트리스트에서 양보하면 다음 사람이 공짜로 성공하므로 첫 곡은 버틴다
  if (state.setlist.length === 0) return 'check';
  const odds = estimateSuccess(state, viewer, rng);
  const nerve = stayThreshold(courage) + (rng() - 0.5) * 0.14;
  return odds < nerve ? 'yield' : 'check';
}

export interface CueOption {
  choice: CueChoice;
  odds: number;
}

export function cueOptions(state: GameState, viewer: number, card: ThreatId, rng: Rng, samples = 150): CueOption[] {
  const inHand = state.pending === card && state.turn === viewer;
  const seen = inHand ? null : card;
  const options: CueOption[] = [
    { choice: { action: 'add' }, odds: estimateSuccess(state, viewer, rng, { extra: card, seen, samples }) },
  ];
  for (const support of state.support) {
    options.push({
      choice: { action: 'drop', support },
      odds: estimateSuccess(state, viewer, rng, { support: state.support.filter((s) => s !== support), seen, samples }),
    });
  }
  return options;
}

export interface CuePlan {
  choice: CueChoice;
  /** true면 끝까지 남아 직접 무대에 설 속셈 */
  staying: boolean;
}

/**
 * 확인한 큐 처리. 끝까지 갈 생각이면 내 승산이 높은 쪽,
 * 곧 양보할 생각이면 남의 승산이 낮아지는 쪽(심술 확률만큼)을 고른다.
 */
export function botCue(state: GameState, viewer: number, courage: number, rng: Rng, mischief = 1): CuePlan {
  const options = cueOptions(state, viewer, state.pending!, rng, 200);
  const best = Math.max(...options.map((o) => o.odds));
  const worst = Math.min(...options.map((o) => o.odds));
  const staying = best >= stayThreshold(courage);
  const add = options[0];
  if (staying && add.odds >= best - 0.04) return { choice: add.choice, staying };
  if (!staying && rng() > mischief) return { choice: add.choice, staying };
  const close = options.filter((o) => (staying ? o.odds >= best - 0.05 : o.odds <= worst + 0.05));
  return { choice: close[Math.floor(rng() * close.length)].choice, staying };
}
