// 진행 상황은 브라우저(localStorage)에만 둔다. 같은 브라우저면 같은 사람으로 본다.
import { JOURNEYS, STAGES } from "../../engine/stages";
import { randomName } from "./content";

export interface Record {
  stars: number;
  bestMs: number;
  clears: number;
}

interface Daily {
  /** 마지막으로 깬 날 (YYYY-MM-DD, 한국 시간) */
  last: string;
  streak: number;
  best: number;
  total: number;
}

interface Save {
  uid: string;
  name: string;
  /** 판 id 별 기록 */
  records: { [id: string]: Record };
  daily: Daily;
  /** 자유 판 난이도별 최고 기록(ms) */
  free: { [preset: string]: number };
  /** 그림 퀴즈 최고 점수 */
  quizBest: number;
  /** 마지막으로 다녀온 지역. '이어서 하기'가 이리로 간다 */
  lastChapter: number;
  /** 저장 형식의 판 */
  v: number;
  sound: boolean;
  music: boolean;
  guide: boolean;
  seenHelp: boolean;
  /** 이미 보낸 첫 방문 퍼널 단계(track.ts 의 FUNNEL). 한 사람이 단계마다 한 번만 보낸다 */
  funnel: string[];
  /** 이미 이룬 업적(games.ts 의 ACHIEVEMENTS) */
  achieved: string[];
  /** 협동으로 깬 판 수 */
  coopClears: number;
}

const KEY = "kmine.v1";

function load(): Save {
  let raw: Partial<Save> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 이번 접속 동안만 기억한다
  }
  const records: Save["records"] = {};
  // 그림 하나에 판이 하나였던 때의 기록(`sejong`)은 첫째 판(`sejong-1`) 기록으로 옮긴다
  // 여덟 위인이 판 셋짜리 그림이던 때의 기록(`sejong-2`)은 여정의 같은 번째 장면(`sejong_s2-1`) 기록으로 옮긴다
  for (const [id, record] of Object.entries(raw.records ?? {})) {
    const [item, round = "1"] = id.split("-");
    records[JOURNEYS.indexOf(item) >= 0 && JOURNEYS.indexOf(item) < 8 ? `${item}_s${round}-1` : `${item}-${round}`] = record;
  }
  return {
    uid: raw.uid ?? crypto.randomUUID(),
    name: raw.name ?? randomName(),
    records,
    daily: raw.daily ?? { last: "", streak: 0, best: 0, total: 0 },
    free: raw.free ?? {},
    quizBest: raw.quizBest ?? 0,
    // 위인 여덟 명씩의 묶음이 사람마다의 길로 풀리며 아홉 번째부터 지역 번호가 달라졌다
    lastChapter: raw.v === 3 || (raw.lastChapter ?? 0) < 8 ? (raw.lastChapter ?? 0) : 0,
    v: 3,
    sound: raw.sound ?? true,
    music: raw.music ?? true,
    guide: raw.guide ?? false,
    seenHelp: raw.seenHelp ?? false,
    // 퍼널을 심기 전부터 하던 사람은 처음 켠 사람이 아니므로 퍼널에서 뺀다
    funnel: raw.funnel ?? (Object.keys(records).length ? ["*"] : []),
    achieved: raw.achieved ?? [],
    coopClears: raw.coopClears ?? 0,
  };
}

export const save = load();

export function persist(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(save));
  } catch {
    // 위와 같음
  }
}
persist();

/** 기록을 남기고, 이 판을 처음 깬 것인지 돌려준다. */
export function recordClear(id: string, stars: number, ms: number): boolean {
  const prev = save.records[id];
  save.records[id] = {
    stars: Math.max(stars, prev?.stars ?? 0),
    bestMs: prev ? Math.min(prev.bestMs, ms) : ms,
    clears: (prev?.clears ?? 0) + 1,
  };
  persist();
  return !prev;
}

/** 장마다 첫 판은 열려 있고, 그다음부터는 같은 장의 앞 판을 깨야 열린다. */
export const isUnlocked = (index: number): boolean => {
  const stage = STAGES[index];
  if (stage.bonusAt) return chapterProgress(stage.chapter)[0] >= stage.bonusAt;
  return index === 0 || STAGES[index - 1].chapter !== stage.chapter || !!save.records[STAGES[index - 1].id];
};
/** 그 그림의 판을 깼으면 1, 아니면 0. 깼으면 도감에 그림이 실린다. */
export const seals = (item: string): number => (save.records[`${item}-1`] ? 1 : 0);
/** 그 지역에서 깬 판 수와 전체 판 수 (숨은 보너스 판은 세지 않는다) */
export const chapterProgress = (chapter: number): [number, number] => {
  const stages = STAGES.filter((s) => s.chapter === chapter && !s.bonusAt);
  return [stages.filter((s) => save.records[s.id]).length, stages.length];
};
export const totalSeals = (): number => STAGES.filter((s) => save.records[s.id]).length;
export const foundItems = (): string[] => [...new Set(STAGES.filter((s) => save.records[s.id]).map((s) => s.item))];
export const totalStars = (): number => STAGES.reduce((sum, s) => sum + (save.records[s.id]?.stars ?? 0), 0);

/** 한국 시간 기준 날짜. offset 으로 며칠 전후를 구한다. */
export function kstDate(offsetDays = 0): string {
  return new Date(Date.now() + 9 * 3600_000 + offsetDays * 86400_000).toISOString().slice(0, 10);
}
export const dailyDone = (): boolean => save.daily.last === kstDate();
/** 어제나 오늘 깼으면 이어지는 중이다. */
export const dailyStreak = (): number => (save.daily.last === kstDate() || save.daily.last === kstDate(-1) ? save.daily.streak : 0);
export function recordDaily(): void {
  if (dailyDone()) return;
  save.daily.streak = dailyStreak() + 1;
  save.daily.best = Math.max(save.daily.best, save.daily.streak);
  save.daily.total++;
  save.daily.last = kstDate();
  persist();
}

export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
