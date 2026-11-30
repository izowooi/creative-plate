import type { Config } from "./board";
import removed from "./removed.json";

export interface Stage extends Config {
  /** 판의 이름. `<그림>-1` (그림마다 판이 하나다) */
  id: string;
  /** 이 판을 깨면 도장을 받는 그림(위인·보물·명소) */
  item: string;
  /** 언제나 0. 그림 하나에 판이 셋이던 때의 흔적으로, 협동 통신 규약에 남아 있다 */
  round: number;
  /** CHAPTER_ITEMS 의 몇 번째 지역(위인)인지 */
  chapter: number;
  /** 숨은 보너스 판이면, 그 여정에서 장면을 몇 개 찾아야 열리는지 */
  bonusAt?: number;
}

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

/**
 * 위인의 길: 한 사람이 지역 하나이고, 그 사람의 서로 다른 장면이 판 하나씩이 된다.
 * 널리 알려진 순서로 늘어놓았고, 뒤로 갈수록 장면 수가 줄어든다(6 → 4 → 3).
 */
const SIX = [
  "sejong",
  "yisunsin",
  "saimdang",
  "jangyeongsil",
  "heojun",
  "yugwansun",
  "anjunggeun",
  "kimgu",
  "gwanggaeto",
  "jeongjo",
  "kimyusin",
  "gangamchan",
  "jeongyakyong",
  "yihwang",
  "yii",
  "yunbonggil",
];
const FOUR = [
  "dangun",
  "jumong",
  "wanggeon",
  "yiseonggye",
  "jangsu",
  "seondeok",
  "yeongjo",
  "euljimundeok",
  "gyebaek",
  "jangbogo",
  "seohui",
  "choeyeong",
  "gwonyul",
  "wonhyo",
  "jeongmongju",
  "ryuseongryong",
  "kimhongdo",
  "sinyunbok",
  "kimjeongho",
  "anchangho",
  "yundongju",
  "kimjwajin",
  "hongbeomdo",
  "bangjeonghwan",
];
const THREE = [
  "onjo",
  "hyeokgeose",
  "suro",
  "daejoyeong",
  "geunchogo",
  "jinheung",
  "munmu",
  "choechiwon",
  "bakjiwon",
  "choemuseon",
  "munikjeom",
  "hongdaeyong",
  "yijema",
  "jiseokyeong",
  "ujangchun",
  "seokjumyeong",
  "ureuk",
  "bakyeon",
  "angyeon",
  "jeongseon",
  "kimjeonghui",
  "heonanseolheon",
  "yibongchang",
  "yihoeyeong",
  "namjahyeon",
  "kimmandeok",
  "jeonbongjun",
  "jusigyeong",
  "bakeseuteo",
  "gwongiok",
  "sonkijeong",
  "jeonhyeongpil",
];
export const JOURNEYS = [...SIX, ...FOUR, ...THREE];
/** 처음부터 있던 여덟 명. 초상과 별개로 장면 여섯이 있고, 숨은 보너스 판을 둘씩 품는다 */
const FIRST = 8;
const sceneCount = (person: string): number =>
  SIX.includes(person) ? 6 : FOUR.includes(person) ? 4 : 3;
// 여정 하나 안에서 작은 판으로 시작해 점점 커진다
const SCENE_TIERS: { [count: number]: number[] } = {
  6: [0, 2, 3, 5, 6, 8],
  4: [0, 2, 4, 6],
  3: [1, 3, 5],
};
/** 그 사람의 장면 이름들. 처음 여덟 명은 `<사람>_s1..6`, 나머지는 초상(`<사람>`)이 첫 장면이고 `<사람>_s2..` 가 이어진다 */
const everyScene = (person: string): string[] =>
  Array.from({ length: sceneCount(person) }, (_, k) =>
    JOURNEYS.indexOf(person) < FIRST
      ? `${person}_s${k + 1}`
      : k
        ? `${person}_s${k + 1}`
        : person,
  );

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
/** 고르기 화면(/pick)에서 뺀 장면(engine/removed.json)은 길에 놓지 않는다. 그만큼 그 사람의 장면 수가 줄어든다 */
const sceneIds = (person: string): string[] =>
  everyScene(person).filter((id) => !(removed as string[]).includes(id));
export const BONUS_AT = [3, 6];
const BONUS_TIERS = [4, 8];

/** 지역(위인)마다 들어 있는 장면 */
export const CHAPTER_ITEMS = JOURNEYS.map(sceneIds);
// 뒤쪽 위인일수록 같은 번째 장면이 한 계단씩 어렵다
const late = (chapter: number): number =>
  chapter < 4 ? 0 : chapter < 40 ? 1 : 2;
/**
 * 처음 세 위인은 아주 천천히 어려워진다. 다음 위인으로 넘어가면 조금 내려왔다가 앞사람보다 살짝 높은 데까지 오른다.
 * 판을 끝내는 데 필요한 최소 클릭 수(3BV)로 4→14, 10→21, 11→27 쯤이다.
 */
const GENTLE: [number, number, number][][] = [
  [
    [6, 9, 3],
    [6, 9, 4],
    [6, 9, 5],
    [8, 12, 7],
    [8, 12, 9],
    [8, 12, 10],
  ],
  [
    [6, 9, 7],
    [8, 12, 9],
    [8, 12, 10],
    [8, 12, 11],
    [8, 12, 12],
    [10, 15, 16],
  ],
  [
    [8, 12, 9],
    [8, 12, 11],
    [8, 12, 12],
    [10, 15, 16],
    [10, 15, 17],
    [10, 15, 19],
  ],
];
const stage = (
  item: string,
  chapter: number,
  size: [number, number, number],
): Stage => {
  const [w, h, mines] = size;
  return { id: `${item}-1`, item, round: 0, chapter, w, h, mines, hearts: 3 };
};

// 보너스 판은 맨 뒤에 둔다. 앞쪽 판들의 순서(앞 판을 깨야 다음 판)가 그대로 남는다
export const STAGES: Stage[] = [
  ...CHAPTER_ITEMS.flatMap((items, chapter) =>
    items.map((item, k) =>
      stage(
        item,
        chapter,
        GENTLE[chapter]?.[k] ??
          TIERS[SCENE_TIERS[sceneCount(JOURNEYS[chapter])][k] + late(chapter)],
      ),
    ),
  ),
  ...BONUS.flatMap((pair, chapter) =>
    pair.map((item, k) => ({
      ...stage(item, chapter, TIERS[BONUS_TIERS[k] + late(chapter)]),
      bonusAt: Math.min(BONUS_AT[k], CHAPTER_ITEMS[chapter].length),
    })),
  ),
];
/** 도감에 실리는 모든 그림 */
export const ALL_ITEMS = [...CHAPTER_ITEMS.flat(), ...BONUS.flat()];
export const isBonus = (item: string): boolean =>
  BONUS.some((pair) => pair.includes(item));
/** 후보 고르기(/pick)가 받는 이름: 뺀 것까지 장면 전부와 위인마다의 지도 배경 */
export const PICKABLE = [
  ...JOURNEYS.flatMap(everyScene),
  ...JOURNEYS.map((person) => `bg_${person}`),
];

export const stageById = (id: string): Stage | undefined =>
  STAGES.find((s) => s.id === id);
