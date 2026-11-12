import type { Emotion } from './characters.ts';
import type { ArtId, FoeId } from './rules.ts';

/** fold: 빠지며 한마디, card: 뽑은 밀서를 처리하며 한마디, react: 남의 행동·말에 반응 */
export type AiTask = 'fold' | 'card' | 'react';

export interface SeatView {
  name: string;
  wins: number;
  fails: number;
  out: boolean;
  folded: boolean;
}

export interface TableView {
  round: number;
  me: number;
  seats: SeatView[];
  pileCount: number;
  deckCount: number;
  arts: ArtId[];
  removed: { art: ArtId; by: string }[];
  myPlaced: FoeId[];
  myDiscarded: FoeId[];
  /** 지금 남은 무공으로 잠입하면 살아 나올 확률 추정 (0~1) */
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

export interface CardDecision {
  card: FoeId;
  /** null이면 살생부에 올림 */
  dropped: ArtId | null;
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
