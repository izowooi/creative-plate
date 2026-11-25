import type { Config } from "./board";

export interface Stage extends Config {
  id: string;
  /** 길잡이(확률 색칠)를 켤 수 있는 쉬운 임무인지 */
  guide: boolean;
}

// 그림이 2:3 세로라 판도 2:3 으로 맞춘다.
export const STAGES: Stage[] = [
  { id: "sejong", w: 8, h: 12, mines: 10, hearts: 3, guide: true },
  { id: "saimdang", w: 8, h: 12, mines: 13, hearts: 3, guide: true },
  { id: "jangyeongsil", w: 8, h: 12, mines: 16, hearts: 3, guide: true },
  { id: "heojun", w: 10, h: 15, mines: 22, hearts: 3, guide: true },
  { id: "yisunsin", w: 10, h: 15, mines: 27, hearts: 3, guide: false },
  { id: "yugwansun", w: 10, h: 15, mines: 31, hearts: 3, guide: false },
  { id: "anjunggeun", w: 12, h: 18, mines: 40, hearts: 3, guide: false },
  { id: "kimgu", w: 12, h: 18, mines: 46, hearts: 3, guide: false },
];

export const stageById = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);
