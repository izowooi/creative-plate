import { emitFx } from './fx.ts';

/** 효과음은 모두 WebAudio 합성, 배경음·안내 방송은 mp3 */
export type Sfx =
  | 'click'
  | 'draw'
  | 'place'
  | 'sleep'
  | 'drop'
  | 'chat'
  | 'chime'
  | 'flip'
  | 'pencil'
  | 'hit'
  | 'block'
  | 'lucky'
  | 'roll'
  | 'heart'
  | 'stamp'
  | 'fail'
  | 'success';

export type Bgm = 'lobby' | 'exam' | 'victory';
export type Voice = 'p1' | 'p2' | 'p3' | 'p4' | 'lunch' | 'end' | 'stop';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let bgm: HTMLAudioElement | null = null;
let bgmName: Bgm | null = null;
let voice: HTMLAudioElement | null = null;

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

interface ToneOpts {
  type?: OscillatorType;
  to?: number;
  gain?: number;
  delay?: number;
  attack?: number;
}

function tone(freq: number, dur: number, opts: ToneOpts = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.2, t0 + (opts.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 학교 종처럼 배음이 섞인 종소리 */
function bell(freq: number, delay: number, dur = 1.6, gain = 0.16) {
  tone(freq, dur, { delay, gain, attack: 0.005 });
  tone(freq * 2.76, dur * 0.5, { delay, gain: gain * 0.35, attack: 0.005 });
  tone(freq * 5.4, dur * 0.25, { delay, gain: gain * 0.15, attack: 0.005 });
}

function noise(dur: number, opts: { gain?: number; freq?: number; q?: number; delay?: number; type?: BiquadFilterType } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.value = opts.freq ?? 1800;
  filter.Q.value = opts.q ?? 1;
  const g = ac.createGain();
  g.gain.value = opts.gain ?? 0.2;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

const SYNTH: Record<Sfx, () => void> = {
  click: () => tone(1400, 0.03, { type: 'square', gain: 0.05 }),
  // 종이 한 장 넘기는 소리
  draw: () => {
    noise(0.09, { freq: 3800, q: 0.7, gain: 0.18 });
    noise(0.16, { freq: 2200, q: 0.5, gain: 0.12, delay: 0.06 });
  },
  // 시험지 더미에 끼워 넣기
  place: () => {
    noise(0.12, { freq: 1500, gain: 0.2 });
    tone(140, 0.08, { gain: 0.15, delay: 0.05 });
  },
  // 스탠드 불 끄기
  sleep: () => {
    tone(2400, 0.02, { type: 'square', gain: 0.08 });
    tone(330, 0.5, { to: 160, type: 'sine', gain: 0.1, delay: 0.05 });
  },
  // 가방 지퍼
  drop: () => {
    for (let i = 0; i < 9; i++) noise(0.025, { freq: 2600 + i * 120, q: 3, gain: 0.16, delay: i * 0.028 });
  },
  // 단톡 알림
  chat: () => {
    tone(1318, 0.09, { type: 'triangle', gain: 0.1 });
    tone(1760, 0.14, { type: 'triangle', gain: 0.09, delay: 0.08 });
  },
  // 딩동댕동
  chime: () => [659, 523, 587, 392].forEach((f, i) => bell(f, i * 0.55)),
  flip: () => noise(0.22, { freq: 3000, q: 0.6, gain: 0.22 }),
  // 연필로 사각사각
  pencil: () => {
    for (let i = 0; i < 6; i++) noise(0.05, { freq: 5200, q: 2, gain: 0.07, delay: i * 0.07 });
  },
  hit: () => {
    tone(70, 0.35, { to: 38, type: 'sine', gain: 0.4 });
    noise(0.18, { freq: 300, gain: 0.25 });
  },
  block: () => {
    tone(880, 0.12, { type: 'triangle', gain: 0.12 });
    tone(1320, 0.2, { type: 'triangle', gain: 0.1, delay: 0.07 });
  },
  lucky: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, { delay: i * 0.07, type: 'triangle', gain: 0.12 })),
  // 연필이 책상 위를 굴러가는 소리
  roll: () => {
    for (let i = 0; i < 12; i++) noise(0.03, { freq: 1200 + (i % 3) * 300, q: 4, gain: 0.18, delay: i * (0.05 + i * 0.006) });
  },
  heart: () => {
    tone(55, 0.14, { gain: 0.45 });
    tone(50, 0.16, { gain: 0.35, delay: 0.2 });
  },
  // 도장 쾅
  stamp: () => {
    tone(90, 0.25, { to: 50, gain: 0.5 });
    noise(0.08, { freq: 600, gain: 0.35, type: 'lowpass' });
  },
  fail: () => {
    tone(196, 1.4, { to: 98, type: 'sawtooth', gain: 0.08 });
    tone(55, 1.6, { gain: 0.3 });
  },
  success: () => [523, 659, 784, 1047].forEach((f, i) => bell(f, i * 0.14, 1.2, 0.12)),
};

export function play(name: Sfx): void {
  // 소리를 꺼도 연출은 같은 박자에 나온다
  emitFx(name);
  if (muted) return;
  if (!audio()) return;
  SYNTH[name]();
}

/** 감독관 안내 방송. 배경음을 잠시 줄인다 */
export function announce(name: Voice): void {
  if (muted || typeof window === 'undefined') return;
  voice?.pause();
  voice = new Audio(`/audio/voice/${name}.mp3`);
  voice.volume = 0.9;
  if (bgm) bgm.volume = 0.08;
  voice.onended = () => {
    if (bgm) bgm.volume = bgmVolume(bgmName);
  };
  voice.play().catch(() => {});
}

function bgmVolume(name: Bgm | null): number {
  return name === 'exam' ? 0.3 : 0.24;
}

export function setBgm(name: Bgm | null): void {
  if (typeof window === 'undefined' || name === bgmName) return;
  bgmName = name;
  bgm?.pause();
  bgm = null;
  if (!name) return;
  bgm = new Audio(`/audio/${name}.mp3`);
  bgm.loop = name !== 'victory';
  bgm.volume = bgmVolume(name);
  bgm.muted = muted;
  bgm.play().catch(() => {
    // 자동재생이 막히면 다음 입력 때 unlockAudio가 다시 시도한다
  });
}

/** 첫 사용자 입력 뒤에 호출한다 (브라우저 자동재생 정책) */
export function unlockAudio(): void {
  audio();
  if (bgm && bgm.paused) bgm.play().catch(() => {});
}

export function setMuted(value: boolean): void {
  muted = value;
  if (bgm) bgm.muted = value;
  if (value) voice?.pause();
}

export function isMuted(): boolean {
  return muted;
}
