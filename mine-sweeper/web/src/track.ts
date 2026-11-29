// 행동 지표(GameAnalytics). SDK 는 첫 화면이 뜬 뒤에 불러오고, 그 전에 생긴 이벤트는 모아 두었다가 보낸다.
import type { Stage } from "../../engine/stages";

declare const __RELEASE__: string;
const KEY = import.meta.env.VITE_GA_GAME_KEY as string | undefined;
const SECRET = import.meta.env.VITE_GA_SECRET_KEY as string | undefined;
const on = import.meta.env.PROD && !!KEY && !!SECRET;

type Api = typeof import("gameanalytics").gameanalytics.GameAnalytics;
let api: Api | null = null;
const queue: ((ga: Api) => void)[] = [];
const run = (fn: (ga: Api) => void): void => {
  if (!on) return;
  if (api) fn(api);
  else queue.push(fn);
};

export async function startTracking(): Promise<void> {
  if (!on) return;
  try {
    const ga = (await import("gameanalytics")).gameanalytics.GameAnalytics;
    ga.configureBuild(__RELEASE__);
    ga.initialize(KEY, SECRET);
    api = ga;
    queue.splice(0).forEach((fn) => fn(ga));
  } catch {
    // 광고 차단기 등으로 못 불러오면 지표 없이 그대로 논다
    queue.length = 0;
  }
}

const START = 1;
const COMPLETE = 2;
const FAIL = 3;
/** 지표에 쓰는 판 이름 세 마디: 지역 : 그림 : 판 */
const parts = (stage: Stage, region: string): [string, string, string] => [region, stage.bonusAt ? `bonus_${stage.item}` : stage.item || "none", `r${stage.round + 1}_${stage.w}x${stage.h}`];

export const stageStart = (stage: Stage, region: string): void => run((ga) => ga.addProgressionEvent(START, ...parts(stage, region)));
/** 판이 끝났다. 깼으면 별 수가 점수로, 걸린 시간(초)은 따로 남는다 */
export const stageEnd = (stage: Stage, region: string, won: boolean, stars: number, ms: number): void =>
  run((ga) => {
    if (won) ga.addProgressionEvent(COMPLETE, ...parts(stage, region), stars);
    else ga.addProgressionEvent(FAIL, ...parts(stage, region));
    ga.addDesignEvent(`stage:${won ? "clear" : "fail"}_seconds:${stage.w}x${stage.h}`, Math.round(ms / 1000));
  });
/** 그 밖의 행동. id 는 `갈래:행동:대상` 꼴의 영문 */
export const event = (id: string, value?: number): void => run((ga) => (value === undefined ? ga.addDesignEvent(id) : ga.addDesignEvent(id, value)));
