import type { Config } from "./board";

export interface Stage extends Config {
  /** 판의 이름. `<그림>-<1|2|3>` */
  id: string;
  /** 이 판을 깨면 도장을 받는 그림(위인·보물·명소) */
  item: string;
  /** 그 그림의 몇 번째 판인지 (0, 1, 2) */
  round: number;
  /** 0 = 위인, 1 = 국보·보물, 2 = 명소 */
  chapter: number;
  /** 길잡이(확률 색칠)를 켤 수 있는 쉬운 임무인지 */
  guide: boolean;
}

export const ROUNDS = 3;

// 그림이 2:3 세로라 판도 2:3 으로 맞춘다. 그림 하나에 판 셋, 뒤로 갈수록 한 계단씩 어려워진다.
const TIERS: [number, number, number][] = [
  [6, 9, 5],
  [6, 9, 7],
  [8, 12, 10],
  [8, 12, 13],
  [8, 12, 16],
  [10, 15, 22],
  [10, 15, 27],
  [10, 15, 31],
  [12, 18, 40],
  [12, 18, 46],
];
const GUIDE_MAX_TIER = 4;

export const CHAPTER_ITEMS = [
  ["sejong", "saimdang", "jangyeongsil", "heojun", "yisunsin", "yugwansun", "anjunggeun", "kimgu"],
  ["cheomseongdae", "angbuilgu", "maebyeong", "heunginjimun", "bangasayusang", "hyangno", "sinjong", "seokguram"],
  ["gyeongbokgung", "hanok", "namsantower", "hwaseong", "bulguksa", "gwangan", "seongsan", "dokdo"],
];

export const STAGES: Stage[] = CHAPTER_ITEMS.flatMap((items, chapter) =>
  items.flatMap((item, k) =>
    Array.from({ length: ROUNDS }, (_, round) => {
      const tier = k + round;
      const [w, h, mines] = TIERS[tier];
      return { id: `${item}-${round + 1}`, item, round, chapter, w, h, mines, hearts: 3, guide: tier <= GUIDE_MAX_TIER };
    }),
  ),
);

export const stageById = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);
