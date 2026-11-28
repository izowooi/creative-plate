import type { Config } from "./board";

export interface Stage extends Config {
  /** 판의 이름. `<그림>-<1|2|3>` */
  id: string;
  /** 이 판을 깨면 도장을 받는 그림(위인·보물·명소) */
  item: string;
  /** 그 그림의 몇 번째 판인지 (0, 1, 2). 여정의 장면은 언제나 0 */
  round: number;
  /** CHAPTER_ITEMS 의 몇 번째 지역인지 */
  chapter: number;
  /** 길잡이(확률 색칠)를 켤 수 있는 쉬운 임무인지 */
  guide: boolean;
  /** 숨은 보너스 판이면, 그 여정에서 장면을 몇 개 찾아야 열리는지 */
  bonusAt?: number;
}

/** 그림 하나에 판 셋(위인 여정의 장면은 그림마다 판 하나) */
export const ROUNDS = 3;

// 그림이 2:3 세로라 판도 2:3 으로 맞춘다. 뒤로 갈수록 한 계단씩 어려워진다.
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
const GUIDE_MAX_TIER = 4;

/** 위인 여정: 한 사람이 지역 하나이고, 그 사람의 서로 다른 장면 여섯이 판 여섯이 된다 */
export const JOURNEYS = ["sejong", "yisunsin", "saimdang", "jangyeongsil", "heojun", "yugwansun", "anjunggeun", "kimgu"];
export const SCENES = 6;
// 여정 하나 안에서 6×9 로 시작해 12×18 로 끝난다
const SCENE_TIERS = [0, 2, 3, 5, 6, 8];
const sceneIds = (person: string): string[] => Array.from({ length: SCENES }, (_, k) => `${person}_s${k + 1}`);

/** 여정마다 숨어 있는 보너스 판 둘: 장면 셋을 찾으면 보물이, 여섯을 다 찾으면 명소가 열린다 */
export const BONUS: [string, string][] = [
  ["angbuilgu", "gyeongbokgung"],
  ["sinjong", "gwangan"],
  ["maebyeong", "hanok"],
  ["cheomseongdae", "hwaseong"],
  ["hyangno", "seongsan"],
  ["bangasayusang", "namsantower"],
  ["heunginjimun", "dokdo"],
  ["seokguram", "bulguksa"],
];
export const BONUS_AT = [3, SCENES];
const BONUS_TIERS = [4, 8];

/** 지역(장)마다 들어 있는 그림. 앞의 여덟은 위인 여정, 그 뒤는 그림 여덟에 판 셋씩인 모음 */
export const CHAPTER_ITEMS = [
  ...JOURNEYS.map(sceneIds),
  ["dangun", "jumong", "onjo", "hyeokgeose", "suro", "daejoyeong", "wanggeon", "yiseonggye"],
  ["gwanggaeto", "jangsu", "geunchogo", "jinheung", "seondeok", "munmu", "yeongjo", "jeongjo"],
  ["euljimundeok", "gyebaek", "kimyusin", "jangbogo", "seohui", "gangamchan", "choeyeong", "gwonyul"],
  ["wonhyo", "choechiwon", "jeongmongju", "yihwang", "yii", "ryuseongryong", "jeongyakyong", "bakjiwon"],
  ["choemuseon", "munikjeom", "hongdaeyong", "yijema", "kimjeongho", "jiseokyeong", "ujangchun", "seokjumyeong"],
  ["ureuk", "bakyeon", "angyeon", "jeongseon", "kimhongdo", "sinyunbok", "kimjeonghui", "heonanseolheon"],
  ["anchangho", "yunbonggil", "yibongchang", "kimjwajin", "hongbeomdo", "yihoeyeong", "namjahyeon", "yundongju"],
  ["kimmandeok", "jeonbongjun", "jusigyeong", "bangjeonghwan", "bakeseuteo", "gwongiok", "sonkijeong", "jeonhyeongpil"],
];
export const isJourney = (chapter: number): boolean => chapter < JOURNEYS.length;
// 모음은 뒤쪽일수록 첫 판부터 조금 더 어렵게 시작한다
const COLLECTION_BASE = [0, 1, 1, 1, 2, 2, 3, 3];
/** 후보 고르기(/pick)가 받는 이름: 여정의 장면 마흔여덟과 초상이 있는 위인 예순넷 */
export const PICKABLE = [...CHAPTER_ITEMS.slice(0, JOURNEYS.length).flat(), ...CHAPTER_ITEMS.slice(JOURNEYS.length).flat()];

const late = (chapter: number): number => (chapter >= JOURNEYS.length / 2 ? 1 : 0);
const stage = (item: string, round: number, chapter: number, tier: number): Stage => {
  const [w, h, mines] = TIERS[tier];
  return { id: `${item}-${round + 1}`, item, round, chapter, w, h, mines, hearts: 3, guide: tier <= GUIDE_MAX_TIER };
};

// 보너스 판은 맨 뒤에 둔다. 앞쪽 판들의 순서(앞 판을 깨야 다음 판)가 그대로 남는다
export const STAGES: Stage[] = [
  ...CHAPTER_ITEMS.flatMap((items, chapter) =>
    items.flatMap((item, k) =>
      Array.from({ length: isJourney(chapter) ? 1 : ROUNDS }, (_, round) => stage(item, round, chapter, isJourney(chapter) ? SCENE_TIERS[k] + late(chapter) : COLLECTION_BASE[chapter - JOURNEYS.length] + k + round)),
    ),
  ),
  ...BONUS.flatMap((pair, chapter) => pair.map((item, k) => ({ ...stage(item, 0, chapter, BONUS_TIERS[k] + late(chapter)), bonusAt: BONUS_AT[k] }))),
];
/** 도감에 실리는 모든 그림 */
export const ALL_ITEMS = [...CHAPTER_ITEMS.flat(), ...BONUS.flat()];
export const isBonus = (item: string): boolean => BONUS.some((pair) => pair.includes(item));

export const stageById = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);
/** 그 그림에 판이 몇 개인지 */
export const roundsOf = (item: string): number => (/_s\d$/.test(item) || isBonus(item) ? 1 : ROUNDS);
