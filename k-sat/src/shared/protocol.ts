import type { Emotion } from './characters.ts';
import type { GearId, ThreatId } from './rules.ts';

/** sleep: 먼저 자며 한마디, card: 뽑은 문제를 처리하며 한마디, react: 남의 행동·말에 반응 */
export type AiTask = 'sleep' | 'card' | 'react';

export interface SeatView {
  name: string;
  passes: number;
  fails: number;
  out: boolean;
  asleep: boolean;
}

export interface TableView {
  round: number;
  me: number;
  seats: SeatView[];
  paperCount: number;
  deckCount: number;
  gear: GearId[];
  removed: { gear: GearId; by: string }[];
  myPlaced: ThreatId[];
  myDiscarded: ThreatId[];
  /** 지금 준비물로 실전을 치르면 통과할 확률 추정 (0~1) */
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

export interface CardDecision {
  card: ThreatId;
  /** null이면 시험지에 넣음 */
  dropped: GearId | null;
  staying: boolean;
}

export interface AiRequest {
  charId: string;
  task: AiTask;
  view: TableView;
  chat: ChatLine[];
  decision?: CardDecision;
  event?: string;
}

export interface AiReply {
  say: string;
  emotion: Emotion;
}

export const EMOTIONS: Emotion[] = ['calm', 'smug', 'nervous', 'happy', 'angry', 'shock'];
