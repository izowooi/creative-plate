import type { Config } from "./board";

export interface Stage extends Config {
  /** 판의 이름. `<그림>-<1|2|3>` */
  id: string;
  /** 이 판을 깨면 도장을 받는 그림(위인·보물·명소) */
  item: string;
  /** 그 그림의 몇 번째 판인지 (0, 1, 2) */
  round: number;
  /** CHAPTER_ITEMS 의 몇 번째 장인지. 1 = 국보·보물, 2 = 명소, 나머지는 위인 */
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
  [14, 21, 54],
  [14, 21, 60],
  [14, 21, 64],
];
// 뒤쪽 장일수록 첫 판부터 조금 더 어렵게 시작한다
const CHAPTER_BASE = [0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 3];
const GUIDE_MAX_TIER = 4;

export const CHAPTER_ITEMS = [
  ["sejong", "saimdang", "jangyeongsil", "heojun", "yisunsin", "yugwansun", "anjunggeun", "kimgu"],
  ["cheomseongdae", "angbuilgu", "maebyeong", "heunginjimun", "bangasayusang", "hyangno", "sinjong", "seokguram"],
  ["gyeongbokgung", "hanok", "namsantower", "hwaseong", "bulguksa", "gwangan", "seongsan", "dokdo"],
  ["dangun", "jumong", "onjo", "hyeokgeose", "suro", "daejoyeong", "wanggeon", "yiseonggye"],
  ["gwanggaeto", "jangsu", "geunchogo", "jinheung", "seondeok", "munmu", "yeongjo", "jeongjo"],
  ["euljimundeok", "gyebaek", "kimyusin", "jangbogo", "seohui", "gangamchan", "choeyeong", "gwonyul"],
  ["wonhyo", "choechiwon", "jeongmongju", "yihwang", "yii", "ryuseongryong", "jeongyakyong", "bakjiwon"],
  ["choemuseon", "munikjeom", "hongdaeyong", "yijema", "kimjeongho", "jiseokyeong", "ujangchun", "seokjumyeong"],
  ["ureuk", "bakyeon", "angyeon", "jeongseon", "kimhongdo", "sinyunbok", "kimjeonghui", "heonanseolheon"],
  ["anchangho", "yunbonggil", "yibongchang", "kimjwajin", "hongbeomdo", "yihoeyeong", "namjahyeon", "yundongju"],
  ["kimmandeok", "jeonbongjun", "jusigyeong", "bangjeonghwan", "bakeseuteo", "gwongiok", "sonkijeong", "jeonhyeongpil"],
];
/** 초상이 있는 사람들(위인 장의 그림). 후보 고르기(/pick)가 받는 이름이기도 하다. */
export const PEOPLE = CHAPTER_ITEMS.filter((_, chapter) => chapter !== 1 && chapter !== 2).flat();

export const STAGES: Stage[] = CHAPTER_ITEMS.flatMap((items, chapter) =>
  items.flatMap((item, k) =>
    Array.from({ length: ROUNDS }, (_, round) => {
      const tier = CHAPTER_BASE[chapter] + k + round;
      const [w, h, mines] = TIERS[tier];
      return { id: `${item}-${round + 1}`, item, round, chapter, w, h, mines, hearts: 3, guide: tier <= GUIDE_MAX_TIER };
    }),
  ),
);

export const stageById = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);
