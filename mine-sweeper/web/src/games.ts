// 게임 서비스: iOS 는 Game Center, Android 는 Play Games Services. 앱에서만 움직이고 웹에서는 업적 지표만 남긴다.
// 스토어 쪽에 만들어야 하는 항목과 ID 는 docs/games.md 에 적어 둔다.
import { BONUS, CHAPTER_ITEMS, STAGES } from "../../engine/stages";
import { toast } from "./dom";
import { chapterProgress, persist, save, seals, totalSeals, totalStars } from "./store";
import { event } from "./track";

interface Native {
  signIn(options: { interactive: boolean }): Promise<{ available: boolean; signedIn: boolean }>;
  submitScore(options: { board: string; score: number }): Promise<void>;
  unlock(options: { id: string }): Promise<unknown>;
  showLeaderboards(): Promise<void>;
  showAchievements(): Promise<void>;
}
const native = (window as { Capacitor?: { Plugins?: { Games?: Native } } }).Capacitor?.Plugins?.Games;
let state = { available: !!native, signedIn: false };

const figuresDone = (): number => CHAPTER_ITEMS.filter((_, c) => chapterProgress(c)[0] >= chapterProgress(c)[1]).length;
const bonusFound = (): number => BONUS.flat().filter((item) => seals(item)).length;
const perfects = (): number => Object.values(save.records).filter((r) => r.stars >= 3).length;

/** 업적. 이름을 바꾸면 스토어에 만든 것과 어긋나므로 뒤에 덧붙이기만 한다 */
const ACHIEVEMENTS: [string, () => boolean][] = [
  ["first_scene", () => totalSeals() >= 1],
  ["scenes_10", () => totalSeals() >= 10],
  ["scenes_50", () => totalSeals() >= 50],
  ["scenes_100", () => totalSeals() >= 100],
  ["scenes_200", () => totalSeals() >= 200],
  ["scenes_all", () => totalSeals() >= STAGES.length],
  ["figure_1", () => figuresDone() >= 1],
  ["figure_3", () => figuresDone() >= 3],
  ["figure_12", () => figuresDone() >= 12],
  ["figure_36", () => figuresDone() >= 36],
  ["figure_all", () => figuresDone() >= CHAPTER_ITEMS.length],
  ["perfect_1", () => perfects() >= 1],
  ["stars_100", () => totalStars() >= 100],
  ["stars_300", () => totalStars() >= 300],
  ["bonus_1", () => bonusFound() >= 1],
  ["bonus_all", () => bonusFound() >= BONUS.flat().length],
  ["daily_1", () => save.daily.total >= 1],
  ["daily_7", () => save.daily.best >= 7],
  ["quiz_perfect", () => save.quizBest >= 10],
  ["coop_clear", () => save.coopClears >= 1],
  ["free_hard", () => !!save.free.hard],
];

/** 리더보드. `_time` 으로 끝나는 것은 걸린 시간(ms)이고 짧을수록 높다 */
const BOARDS: [string, () => number][] = [
  ["scenes", totalSeals],
  ["stars", totalStars],
  ["daily_streak", () => save.daily.best],
  ["free_normal_time", () => save.free.normal ?? 0],
  ["free_hard_time", () => save.free.hard ?? 0],
];

const sentAchievements = new Set<string>();
const sentScores: { [board: string]: number } = {};

/** 기록이 바뀔 때마다 부른다. 새로 이룬 업적을 남기고, 로그인해 있으면 스토어에도 올린다 */
export function progressed(): void {
  for (const [key, reached] of ACHIEVEMENTS) {
    if (!reached()) continue;
    if (!save.achieved.includes(key)) {
      save.achieved.push(key);
      persist();
      event(`achievement:unlock:${key}`);
    }
    if (native && state.signedIn && !sentAchievements.has(key)) {
      sentAchievements.add(key);
      native.unlock({ id: key }).catch(() => sentAchievements.delete(key));
    }
  }
  if (!native || !state.signedIn) return;
  for (const [board, read] of BOARDS) {
    const score = Math.round(read());
    if (score <= 0 || sentScores[board] === score) continue;
    sentScores[board] = score;
    native.submitScore({ board, score }).catch(() => delete sentScores[board]);
  }
}

async function signIn(interactive: boolean): Promise<boolean> {
  if (!native) return false;
  try {
    state = await native.signIn({ interactive });
  } catch {
    state = { available: state.available, signedIn: false };
  }
  event(`games:signin_${interactive ? "tap" : "auto"}:${state.signedIn ? "ok" : state.available ? "fail" : "off"}`);
  return state.signedIn;
}

/** 앱을 켤 때: 조용히 로그인해 보고, 되면 지금까지의 기록을 올린다 */
export async function startGames(): Promise<void> {
  await signIn(false);
  progressed();
}

/** 타이틀에 업적·순위 버튼을 보일지. 스토어 설정을 아직 안 넣은 앱과 웹에서는 숨긴다 */
export const gamesReady = (): boolean => !!native && state.available;

export async function openGames(kind: "achievements" | "leaderboards"): Promise<void> {
  if (!native) return;
  event(`games:open:${kind}`);
  if (!state.signedIn && !(await signIn(true))) return toast("게임 서비스에 로그인하지 못했어요");
  progressed();
  try {
    await (kind === "achievements" ? native.showAchievements() : native.showLeaderboards());
  } catch {
    toast("지금은 열 수 없어요. 잠시 뒤 다시 해 주세요.");
  }
}
