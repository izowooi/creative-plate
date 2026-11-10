import type { Emotion } from './characters.ts';
import type { GearId, MonsterId } from './rules.ts';

export type AiTask = 'bid' | 'card' | 'react';

export interface SeatView {
  name: string;
  treasures: number;
  wounds: number;
  eliminated: boolean;
  passed: boolean;
}

export interface TableView {
  round: number;
  /** 요청받는 캐릭터의 자리 번호 */
  me: number;
  seats: SeatView[];
  dungeonCount: number;
  deckCount: number;
  gear: GearId[];
  removed: { gear: GearId; by: string }[];
  myPlaced: MonsterId[];
  myDiscarded: MonsterId[];
  pending: MonsterId | null;
  /** 지금 장비로 던전에 들어갔을 때의 성공 확률 추정 (0~1) */
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

export interface AiRequest {
  charId: string;
  task: AiTask;
  view: TableView;
  chat: ChatLine[];
  /** react 과제에서 방금 일어난 일 */
  event?: string;
}

export type AiAction = 'pass' | 'draw' | 'add' | 'sacrifice' | 'none';

export interface AiReply {
  action: AiAction;
  gear: GearId | 'none';
  say: string;
  emotion: Emotion;
}

export const EMOTIONS: Emotion[] = ['calm', 'smug', 'nervous', 'happy', 'angry', 'shock'];
