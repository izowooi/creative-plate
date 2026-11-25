// 진행 상황은 브라우저(localStorage)에만 둔다. 같은 브라우저면 같은 사람으로 본다.
import { STAGES } from "../../engine/stages";
import { randomName } from "./content";

export interface Record {
  stars: number;
  bestMs: number;
  clears: number;
}

interface Save {
  uid: string;
  name: string;
  records: { [id: string]: Record };
  sound: boolean;
  music: boolean;
  guide: boolean;
}

const KEY = "kmine.v1";

function load(): Save {
  let raw: Partial<Save> = {};
  try {
    raw = JSON.parse(localStorage.getItem(KEY) ?? "{}");
  } catch {
    // 저장소를 못 쓰는 브라우저(사생활 보호 모드 등)에서는 이번 접속 동안만 기억한다
  }
  return {
    uid: raw.uid ?? crypto.randomUUID(),
    name: raw.name ?? randomName(),
    records: raw.records ?? {},
    sound: raw.sound ?? true,
    music: raw.music ?? true,
    guide: raw.guide ?? false,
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

/** 기록을 남기고, 처음 얻은 위인인지 돌려준다. */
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

export const isUnlocked = (index: number): boolean => index === 0 || !!save.records[STAGES[index - 1].id];
export const clearedCount = (): number => STAGES.filter((s) => save.records[s.id]).length;
export const totalStars = (): number => STAGES.reduce((sum, s) => sum + (save.records[s.id]?.stars ?? 0), 0);

export function formatTime(ms: number): string {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
