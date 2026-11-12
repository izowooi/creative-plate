import type { Emotion } from './characters.ts';
import type { GearId, ThreatId } from './rules.ts';

/** leave: 반차를 쓰며 한마디, card: 확인한 제보를 처리하며 한마디, react: 남의 행동·말에 반응 */
export type AiTask = 'leave' | 'card' | 'react';

export interface SeatView {
  name: string;
  wins: number;
  fails: number;
  out: boolean;
  away: boolean;
}

export interface TableView {
  round: number;
  me: number;
  seats: SeatView[];
  routeCount: number;
  deckCount: number;
  gear: GearId[];
  removed: { gear: GearId; by: string }[];
  myPlaced: ThreatId[];
  myDiscarded: ThreatId[];
  /** 지금 준비물로 출근길에 오르면 정시에 도착할 확률 추정 (0~1) */
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

export interface CardDecision {
  card: ThreatId;
  /** null이면 노선에 올림 */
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
