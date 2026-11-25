// 효과음은 WebAudio 로 직접 합성한다(가야금 줄을 뜯는 느낌의 5음 음계). 배경 음악만 파일로 튼다.
import { save } from "./store";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bgm: HTMLAudioElement | null = null;

// 황-태-중-임-남 에 해당하는 5음 음계(도 레 미 솔 라)
const SCALE = [0, 2, 4, 7, 9];
const noteHz = (step: number, base = 392): number => base * 2 ** ((SCALE[((step % 5) + 5) % 5] + 12 * Math.floor(step / 5)) / 12);

function audio(): AudioContext | null {
  if (!save.sound) return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function pluck(hz: number, at = 0, dur = 0.22, vol = 0.5, type: OscillatorType = "triangle"): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(hz * 1.02, t);
  osc.frequency.exponentialRampToValueAtTime(hz, t + 0.04);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function thud(at = 0, from = 150, to = 45, dur = 0.45, vol = 0.8): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + at;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(master!);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  tap: () => pluck(noteHz(5, 330), 0, 0.07, 0.18, "sine"),
  /** 번져 나가는 칸: 고리(ring)마다 한 음씩 올라간다 */
  open: (ring: number, at: number) => {
    pluck(noteHz(Math.min(ring, 14)), at, 0.2, 0.34);
    pluck(noteHz(Math.min(ring, 14)) * 2, at, 0.08, 0.08, "sine");
  },
  flag: () => {
    pluck(noteHz(7), 0, 0.09, 0.3, "square");
    pluck(noteHz(9), 0.05, 0.12, 0.25);
  },
  unflag: () => pluck(noteHz(3), 0, 0.12, 0.25),
  boom: () => {
    thud();
    // 먹물이 통통 튀는 소리
    [9, 7, 9, 6, 8, 5].forEach((step, k) => pluck(noteHz(step, 440), 0.28 + k * 0.075, 0.07, 0.16, "square"));
  },
  caught: (k: number) => pluck(noteHz(4 + k), 0, 0.14, 0.26),
  win: () => {
    [0, 2, 4, 5, 7, 9, 10, 12, 14].forEach((step, k) => pluck(noteHz(step), k * 0.07, 0.6, 0.3));
    [10, 12, 14].forEach((step) => pluck(noteHz(step), 0.75, 1.6, 0.22, "sine"));
    thud(0.7, 110, 60, 0.5, 0.35);
  },
  lose: () => [7, 5, 3, 1].forEach((step, k) => pluck(noteHz(step, 262), k * 0.17, 0.4, 0.3)),
  star: (k: number) => {
    pluck(noteHz(10 + k * 2), 0, 0.5, 0.3);
    pluck(noteHz(10 + k * 2) * 2, 0.02, 0.4, 0.1, "sine");
  },
  /** 도장이 쿵 찍히는 소리 */
  stamp: () => {
    thud(0, 220, 70, 0.22, 0.9);
    pluck(noteHz(12), 0.05, 0.5, 0.22);
  },
  join: () => [5, 7].forEach((step, k) => pluck(noteHz(step), k * 0.09, 0.25, 0.25)),
};

export function vibrate(pattern: number | number[]): void {
  if (save.sound) navigator.vibrate?.(pattern);
}

/** 브라우저는 사용자가 한 번 누른 뒤에만 소리를 허용한다. 누름 이벤트에서 부른다. */
export function syncMusic(): void {
  if (!bgm) {
    bgm = new Audio("/audio/bgm.mp3");
    bgm.loop = true;
    bgm.volume = 0.32;
  }
  if (save.music && bgm.paused) void bgm.play().catch(() => {});
  if (!save.music && !bgm.paused) bgm.pause();
}

document.addEventListener("visibilitychange", () => {
  if (!bgm) return;
  if (document.hidden) bgm.pause();
  else syncMusic();
});
