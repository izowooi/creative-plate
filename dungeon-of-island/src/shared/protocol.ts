import type { Emotion } from './characters.ts';
import type { GearId, MonsterId } from './rules.ts';

/** pass: 패스하며 한마디, card: 뽑은 카드를 처리하며 한마디, react: 남의 행동·말에 반응 */
export type AiTask = 'pass' | 'card' | 'react';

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
  /** 지금 장비로 던전에 들어갔을 때의 성공 확률 추정 (0~1) */
  odds: number;
}

export interface ChatLine {
  name: string;
  text: string;
}

/** card 과제에서, 이미 정해진 행동. 대사는 이 행동과 어긋나지 않아야 한다 */
export interface CardDecision {
  card: MonsterId;
  /** null이면 던전에 넣음 */
  sacrificed: GearId | null;
  /** true면 끝까지 남아 직접 들어갈 속셈, false면 곧 빠질 속셈 */
  staying: boolean;
}

export interface AiRequest {
  charId: string;
  task: AiTask;
  view: TableView;
  chat: ChatLine[];
  decision?: CardDecision;
  /** react 과제에서 방금 일어난 일 */
  event?: string;
}

export interface AiReply {
  say: string;
  emotion: Emotion;
}

export const EMOTIONS: Emotion[] = ['calm', 'smug', 'nervous', 'happy', 'angry', 'shock'];
