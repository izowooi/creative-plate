// 행동 지표(GameAnalytics). SDK 는 첫 화면이 뜬 뒤에 불러오고, 그 전에 생긴 이벤트는 모아 두었다가 보낸다.
// 이벤트 이름과 뜻은 docs/analytics.md 에 적어 둔다.
import type { Stage } from "../../engine/stages";
import { persist, save } from "./store";

declare const __RELEASE__: string;
const KEY = import.meta.env.VITE_GA_GAME_KEY as string | undefined;
const SECRET = import.meta.env.VITE_GA_SECRET_KEY as string | undefined;
const on = import.meta.env.PROD && !!KEY && !!SECRET;
/** 개발 중에는 보내지 않고 콘솔에 찍어 무엇이 나가는지 본다 */
const dev = !import.meta.env.PROD;

/** 어디서 켰는지: web, ios, android. GameAnalytics 의 맞춤 구분 01 로 나간다 */
export const platform: string = (window as { Capacitor?: { getPlatform?(): string } }).Capacitor?.getPlatform?.() ?? "web";
const PLATFORMS = ["web", "ios", "android"];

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
    ga.configureAvailableCustomDimensions01(PLATFORMS);
    if (PLATFORMS.includes(platform)) ga.setCustomDimension01(platform);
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
const size = (stage: Stage): string => `${stage.w}x${stage.h}`;
/** 판의 갈래: 여정, 오늘의 판, 자유 판, 협동 */
const modeOf = (region: string): string => (region === "daily" || region === "coop" ? region : region.startsWith("free_") ? "free" : "journey");

/** 그 밖의 행동. id 는 `갈래:행동:대상` 꼴의 영문 */
export const event = (id: string, value?: number): void => {
  if (dev) console.debug("[track]", id, value ?? "");
  run((ga) => (value === undefined ? ga.addDesignEvent(id) : ga.addDesignEvent(id, value)));
};

/** 판이 어떻게 끝났는지. game.ts 의 Outcome 과 같은 꼴 */
interface Result {
  won: boolean;
  stars: number;
  ms: number;
  /** 잃은 목숨 */
  lost: number;
  /** 길잡이를 켠 적이 있는지 */
  guide: boolean;
  /** 밝혀낸 넓이(%) */
  progress: number;
  /** 칸을 누른 횟수 */
  moves: number;
}

export const stageStart = (stage: Stage, region: string): void => {
  if (dev) console.debug("[track]", "progression:start", ...parts(stage, region));
  run((ga) => ga.addProgressionEvent(START, ...parts(stage, region)));
};
/** 판이 끝났다. 깼으면 별 수가 점수로 남는다 */
export const stageEnd = (stage: Stage, region: string, result: Result): void => {
  const how = result.won ? "clear" : "fail";
  if (dev) console.debug("[track]", `progression:${how}`, ...parts(stage, region), result.stars);
  run((ga) => (result.won ? ga.addProgressionEvent(COMPLETE, ...parts(stage, region), result.stars) : ga.addProgressionEvent(FAIL, ...parts(stage, region))));
  const mode = modeOf(region);
  event(`stage:${how}_seconds:${size(stage)}`, Math.round(result.ms / 1000));
  event(`stage:${how}_moves:${size(stage)}`, result.moves);
  event(`stage:guide_${result.guide ? "on" : "off"}:${how}:${mode}`);
  if (result.won) {
    event(`stage:stars_${result.stars}:${mode}:${size(stage)}`);
    event(`stage:hearts_lost:${mode}:${size(stage)}`, result.lost);
  } else event(`stage:fail_progress:${mode}:${size(stage)}`, result.progress);
};
/** 판을 하다 말고 나갔다. 얼마나 밝히고 나갔는지 남긴다 */
export const stageQuit = (stage: Stage, region: string, progress: number, moves: number): void => {
  event(`stage:quit:${modeOf(region)}:${size(stage)}`, progress);
  event(`stage:quit_moves:${modeOf(region)}`, moves);
  // 여정의 어느 판에서 그만두는지는 판 이름까지 남긴다
  if (modeOf(region) === "journey") event(`quit:${parts(stage, region).join(":")}`, progress);
};

/**
 * 처음 켠 사람이 어디까지 가는지 보는 퍼널. 한 사람이 단계마다 한 번만 보낸다.
 * 이름 앞에 차례 번호가 붙어 `funnel:05_stage1_start` 꼴로 나간다. 순서를 바꾸거나 사이에 끼워 넣으면 지난 수치와 못 견주므로 뒤에만 덧붙인다.
 */
const FUNNEL = [
  "boot", // 앱을 켰다
  "title", // 로딩이 끝나 타이틀을 봤다
  "play_tap", // 타이틀에서 놀이 버튼 가운데 하나를 눌렀다
  "map", // 위인의 지도를 봤다
  "stage1_start", // 첫 판에 들어갔다
  "first_open", // 처음으로 칸을 열었다
  "stage1_clear",
  "stage2_start",
  "stage2_clear",
  "stage3_start",
  "stage3_clear",
  "figure1_done", // 위인 한 명의 장면을 다 찾았다
  "figure2_start", // 다음 위인의 판에 들어갔다
  "figure2_done",
  "figure3_done",
  "scenes_25",
  "scenes_50",
  "scenes_100",
];
export function funnel(step: string): void {
  const at = FUNNEL.indexOf(step);
  if (at < 0 || save.funnel.includes(step) || save.funnel.includes("*")) return;
  save.funnel.push(step);
  persist();
  event(`funnel:${String(at + 1).padStart(2, "0")}_${step}`);
}
