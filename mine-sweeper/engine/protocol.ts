// 협동 방에서 브라우저와 서버가 주고받는 메시지.
import type { Status } from "./board";

export const MAX_PLAYERS = 4;
export const PLAYER_COLORS = ["#ff7a59", "#4cc9f0", "#ffd166", "#b28dff"];
export const EMOTES = ["👍", "👀", "😱", "🎉"];

export interface PlayerInfo {
  id: string;
  name: string;
  color: string;
  /** 이번 판에서 연 칸 수 */
  opened: number;
  /** 이번 판에서 밟은 지뢰 수 */
  booms: number;
  online: boolean;
}

export type Phase = "lobby" | "playing" | "won" | "lost";

export interface GameSnap {
  w: number;
  h: number;
  mines: number;
  hearts: number;
  heartsLeft: number;
  status: Status;
  state: number[];
  /** 열린 칸의 숫자만 담는다. 닫힌 칸은 0 */
  nums: number[];
  elapsedMs: number;
  running: boolean;
  /** 판이 끝난 뒤에만 채워지는 지뢰 위치 */
  mineAt: number[];
}

export interface RoomSnap {
  code: string;
  /** 판을 새로 시작할 때마다 1씩 오른다 */
  round: number;
  you: string;
  host: string;
  players: PlayerInfo[];
  stageId: string;
  phase: Phase;
  game: GameSnap | null;
}

export interface MoveMsg {
  t: "move";
  by: string;
  opened: [i: number, n: number, d: number][];
  booms: number[];
  flag: { i: number; on: boolean } | null;
  heartsLeft: number;
  status: Status;
  players: PlayerInfo[];
  elapsedMs: number;
  mineAt: number[];
}

export type ServerMsg =
  | { t: "snap"; room: RoomSnap }
  | MoveMsg
  | { t: "emote"; by: string; e: number }
  | { t: "error"; code: "no-room" | "full" };

export type ClientMsg =
  | { t: "stage"; id: string }
  | { t: "start" }
  | { t: "lobby" }
  | { t: "reveal"; i: number }
  | { t: "chord"; i: number }
  | { t: "flag"; i: number }
  | { t: "emote"; e: number };
