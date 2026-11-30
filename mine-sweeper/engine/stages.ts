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

/**
 * 판 구성(가로, 세로, 먹물 수)을 쉬운 것부터 늘어놓은 사다리. 그림이 2:3 세로라 판도 2:3 이다.
 * 쉬운 게임을 지향한다: 18번(12×18·33)이 고전 지뢰찾기 중급쯤이고, 맨 끝(12×18·42)은 먹물이 고급만큼 빽빽하지만 판이 작아 그보다 쉽다.
 * 12×18 보다 큰 판은 쓰지 않는다. 휴대폰에서 칸이 25px 쯤으로 작아져 잘못 누르기 쉽다.
 */
const LADDER: [number, number, number][] = [
  [6, 9, 3],
  [6, 9, 4],
  [6, 9, 5],
  [8, 12, 7],
  [6, 9, 7],
  [8, 12, 9],
  [8, 12, 10],
  [8, 12, 11],
  [8, 12, 12],
  [8, 12, 13],
  [10, 15, 16],
  [10, 15, 17],
  [10, 15, 19],
  [10, 15, 20],
  [10, 15, 22],
  [10, 15, 24],
  [12, 18, 28],
  [12, 18, 31],
  [12, 18, 33],
  [12, 18, 36],
  [12, 18, 38],
  [12, 18, 40],
  [12, 18, 42],
];
const MEDIUM = 18;
const TOP = LADDER.length - 1;

/**
 * 위인의 길: 한 사람이 지역 하나이고, 그 사람의 서로 다른 장면이 판 하나씩이 된다.
 * 널리 알려진 순서로 늘어놓았고, 뒤로 갈수록 장면 수가 줄어든다(6 → 4 → 3).
 */
const SIX = ["sejong", "yisunsin", "saimdang", "jangyeongsil", "heojun", "yugwansun", "anjunggeun", "kimgu", "gwanggaeto", "jeongjo", "kimyusin", "gangamchan", "jeongyakyong", "yihwang", "yii", "yunbonggil"];
const FOUR = ["dangun", "jumong", "wanggeon", "yiseonggye", "jangsu", "seondeok", "yeongjo", "euljimundeok", "gyebaek", "jangbogo", "seohui", "choeyeong", "gwonyul", "wonhyo", "jeongmongju", "ryuseongryong", "kimhongdo", "sinyunbok", "kimjeongho", "anchangho", "yundongju", "kimjwajin", "hongbeomdo", "bangjeonghwan"];
const THREE = ["onjo", "hyeokgeose", "suro", "daejoyeong", "geunchogo", "jinheung", "munmu", "choechiwon", "bakjiwon", "choemuseon", "munikjeom", "hongdaeyong", "yijema", "jiseokyeong", "ujangchun", "seokjumyeong", "ureuk", "bakyeon", "angyeon", "jeongseon", "kimjeonghui", "heonanseolheon", "yibongchang", "yihoeyeong", "namjahyeon", "kimmandeok", "jeonbongjun", "jusigyeong", "bakeseuteo", "gwongiok", "sonkijeong", "jeonhyeongpil"];
export const JOURNEYS = [...SIX, ...FOUR, ...THREE];
/** 처음부터 있던 여덟 명. 초상과 별개로 장면 여섯이 있고, 숨은 보너스 판을 둘씩 품는다 */
const FIRST = 8;
const sceneCount = (person: string): number => (SIX.includes(person) ? 6 : FOUR.includes(person) ? 4 : 3);
/** 그 사람의 장면 이름들. 처음 여덟 명은 `<사람>_s1..6`, 나머지는 초상(`<사람>`)이 첫 장면이고 `<사람>_s2..` 가 이어진다 */
const everyScene = (person: string): string[] => Array.from({ length: sceneCount(person) }, (_, k) => (JOURNEYS.indexOf(person) < FIRST ? `${person}_s${k + 1}` : k ? `${person}_s${k + 1}` : person));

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
const sceneIds = (person: string): string[] => everyScene(person).filter((id) => !(removed as string[]).includes(id));
export const BONUS_AT = [3, 6];

/** 지역(위인)마다 들어 있는 장면 */
export const CHAPTER_ITEMS = JOURNEYS.map(sceneIds);
/** 처음 세 위인은 판마다 손으로 골랐다. 아주 천천히 오르고, 다음 위인으로 넘어가면 조금 내려왔다가 앞사람보다 살짝 높이 간다 */
const GENTLE = [
  [0, 1, 2, 3, 5, 6],
  [4, 5, 6, 7, 8, 10],
  [5, 7, 8, 10, 11, 12],
];
/**
 * 위인마다 사다리의 어디에서 시작해 어디에서 끝나는지.
 * 4~6번째는 중급보다 쉽게, 7~12번째는 마지막 한두 판만 중급, 13~18번째는 마지막 판이 고급에 조금 못 미치게,
 * 그 뒤(장면 3~4개)는 다시 내려와 중급에서 끝난다.
 */
const span = (chapter: number): [number, number] => {
  if (chapter < 3) return [GENTLE[chapter][0], GENTLE[chapter][5]];
  if (chapter < 6) return [[5, 13], [6, 14], [6, 15]][chapter - 3] as [number, number];
  if (chapter < 12) return [chapter < 9 ? 7 : 8, chapter < 9 ? MEDIUM : MEDIUM + 1];
  if (chapter < 16) return [9, chapter < 14 ? TOP - 2 : TOP - 1];
  if (chapter < 18) return [10, TOP];
  return [chapter < 40 ? 8 : 9, MEDIUM];
};
/** 그 위인의 k번째 장면이 사다리의 몇 번인지. 시작과 끝 사이를 고르게 나눈다 */
const rung = (chapter: number, k: number, count: number): number => {
  if (GENTLE[chapter]) return GENTLE[chapter][k];
  const [low, high] = span(chapter);
  return count > 1 ? Math.round(low + ((high - low) * k) / (count - 1)) : low;
};
/** 보너스 판은 그 길의 본 판보다 조금만 어렵다: 보물은 길의 가운데쯤, 명소는 마지막 판 바로 위 */
const bonusRung = (chapter: number, k: number): number => {
  const [low, high] = span(chapter);
  return Math.min(TOP, k ? high + 2 : Math.round((low + high) / 2) + 1);
};
const stage = (item: string, chapter: number, step: number): Stage => {
  const [w, h, mines] = LADDER[step];
  return { id: `${item}-1`, item, round: 0, chapter, w, h, mines, hearts: 3 };
};

// 보너스 판은 맨 뒤에 둔다. 앞쪽 판들의 순서(앞 판을 깨야 다음 판)가 그대로 남는다
export const STAGES: Stage[] = [
  ...CHAPTER_ITEMS.flatMap((items, chapter) => items.map((item, k) => stage(item, chapter, rung(chapter, k, items.length)))),
  ...BONUS.flatMap((pair, chapter) => pair.map((item, k) => ({ ...stage(item, chapter, bonusRung(chapter, k)), bonusAt: Math.min(BONUS_AT[k], CHAPTER_ITEMS[chapter].length) }))),
];
/** 도감에 실리는 모든 그림 */
export const ALL_ITEMS = [...CHAPTER_ITEMS.flat(), ...BONUS.flat()];
export const isBonus = (item: string): boolean => BONUS.some((pair) => pair.includes(item));
/** 후보 고르기(/pick)가 받는 이름: 뺀 것까지 장면 전부와 위인마다의 지도 배경 */
export const PICKABLE = [...JOURNEYS.flatMap(everyScene), ...JOURNEYS.map((person) => `bg_${person}`)];

export const stageById = (id: string): Stage | undefined => STAGES.find((s) => s.id === id);
