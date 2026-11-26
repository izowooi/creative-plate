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

/** 바람 가르는 소리: 걸러 낸 잡음의 높이를 쓸어 올리거나 내린다 */
function swish(at = 0, from = 500, to = 2600, dur = 0.28, vol = 0.22): void {
  const ac = audio();
  if (!ac) return;
  const t = ac.currentTime + at;
  const buffer = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = ac.createBufferSource();
  source.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.Q.value = 1.4;
  filter.frequency.setValueAtTime(from, t);
  filter.frequency.exponentialRampToValueAtTime(to, t + dur);
  const gain = ac.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  source.connect(filter).connect(gain).connect(master!);
  source.start(t);
}

export const sfx = {
  /** 화면이 바뀔 때 */
  whoosh: () => swish(0, 400, 2400, 0.3, 0.16),
  /** 큰 글자가 쿵 떨어질 때 */
  slam: () => {
    swish(0, 2600, 300, 0.16, 0.2);
    thud(0.12, 190, 50, 0.4, 0.9);
    [7, 9, 12].forEach((step) => pluck(noteHz(step), 0.14, 0.9, 0.2));
  },
  /** 불꽃이 터질 때 */
  firework: (at = 0) => {
    swish(at, 300, 3200, 0.22, 0.1);
    thud(at + 0.2, 240, 90, 0.18, 0.35);
    [12, 14, 16].forEach((step, k) => pluck(noteHz(step), at + 0.22 + k * 0.03, 0.35, 0.12, "sine"));
  },
  /** 한 번에 많이 열렸을 때. 클수록 높고 길다 */
  combo: (size: number) => {
    const top = Math.min(4, Math.floor(size / 8));
    for (let k = 0; k <= top; k++) pluck(noteHz(9 + k * 2), 0.05 + k * 0.06, 0.4, 0.22);
  },
  /** 여정을 다 끝냈을 때의 팡파르 */
  fanfare: () => {
    [5, 5, 7, 10, 12, 14].forEach((step, k) => pluck(noteHz(step), k * 0.13, 0.5, 0.34, "square"));
    [5, 7, 10].forEach((step) => pluck(noteHz(step), 0.82, 1.8, 0.24));
    [12, 14, 17].forEach((step) => pluck(noteHz(step), 0.82, 2.2, 0.16, "sine"));
    thud(0.8, 130, 55, 0.7, 0.5);
  },
  /** 지도에서 새 칸이 열릴 때 */
  unlock: () => [7, 9, 12].forEach((step, k) => pluck(noteHz(step), k * 0.07, 0.3, 0.26)),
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
