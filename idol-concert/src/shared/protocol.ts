import type { Emotion } from './characters.ts';
import type { SpecialId, SupportId, ThreatId } from './rules.ts';

/** yield: 양보하며 한마디, cue: 확인한 큐를 처리하며 한마디, react: 남의 행동·말에 반응 */
export type AiTask = 'yield' | 'cue' | 'react';

export interface SeatView {
  name: string;
  wins: number;
  fails: number;
  out: boolean;
  yielded: boolean;
}

export interface TableView {
  round: number;
  me: number;
  seats: SeatView[];
  setlistCount: number;
  deckCount: number;
  specials: SpecialId[];
  support: SupportId[];
  dropped: { support: SupportId; by: string }[];
  myAdded: ThreatId[];
  myDropped: ThreatId[];
  /** 내가 마지막에 넣어서 지금 앵콜 자리에 있는 곡 (없으면 null) */
  myEncore: ThreatId | null;
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

export interface CueDecision {
  card: ThreatId;
  /** null이면 세트리스트에 넣음 */
  dropped: SupportId | null;
  staying: boolean;
}

export interface AiRequest {
  charId: string;
  task: AiTask;
  view: TableView;
  chat: ChatLine[];
  decision?: CueDecision;
  event?: string;
}

export interface AiReply {
  say: string;
  emotion: Emotion;
}

export const EMOTIONS: Emotion[] = ['calm', 'smug', 'happy', 'nervous', 'shock', 'pout'];
