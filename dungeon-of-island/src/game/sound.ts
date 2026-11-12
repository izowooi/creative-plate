import { emitFx } from './fx.ts';

export type Sfx =
  | 'draw'
  | 'place'
  | 'pass'
  | 'gear'
  | 'chat'
  | 'flip'
  | 'slain'
  | 'evade'
  | 'hit'
  | 'revive'
  | 'dead'
  | 'success'
  | 'fail'
  | 'enter'
  | 'click';

/** public/audio 에 파일이 있으면 그걸 쓰고, 없으면 합성음으로 대체한다 */
const FILES: Partial<Record<Sfx, string>> = {
  enter: '/audio/enter.mp3',
  success: '/audio/success.mp3',
  fail: '/audio/fail.mp3',
  hit: '/audio/hit.mp3',
  slain: '/audio/slain.mp3',
  flip: '/audio/flip.mp3',
};
const BGM_FILE = '/audio/bgm.mp3';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let bgm: HTMLAudioElement | null = null;
const buffers = new Map<Sfx, AudioBuffer | null>();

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

async function loadFile(name: Sfx): Promise<void> {
  const url = FILES[name];
  const ac = audio();
  if (!url || !ac || buffers.has(name)) return;
  buffers.set(name, null);
  try {
    const res = await fetch(url);
    if (!res.ok || !(res.headers.get('content-type') ?? '').startsWith('audio')) return;
    buffers.set(name, await ac.decodeAudioData(await res.arrayBuffer()));
  } catch {
    // 파일이 없으면 합성음을 쓴다
  }
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; to?: number; gain?: number; delay?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = opts.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (opts.to) osc.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(opts.gain ?? 0.25, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur: number, opts: { gain?: number; freq?: number; delay?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = opts.freq ?? 1800;
  const g = ac.createGain();
  g.gain.value = opts.gain ?? 0.25;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

const SYNTH: Record<Sfx, () => void> = {
  click: () => tone(520, 0.06, { type: 'triangle', gain: 0.12 }),
  draw: () => noise(0.14, { freq: 2600, gain: 0.22 }),
  place: () => {
    noise(0.1, { freq: 900, gain: 0.3 });
    tone(110, 0.14, { gain: 0.25 });
  },
  pass: () => tone(330, 0.25, { to: 180, type: 'triangle', gain: 0.18 }),
  gear: () => {
    tone(880, 0.08, { type: 'square', gain: 0.08 });
    tone(440, 0.22, { to: 220, type: 'sawtooth', gain: 0.1, delay: 0.05 });
  },
  chat: () => tone(760, 0.07, { to: 980, gain: 0.1 }),
  flip: () => noise(0.18, { freq: 3200, gain: 0.25 }),
  slain: () => {
    noise(0.2, { freq: 5000, gain: 0.3 });
    tone(1200, 0.25, { to: 300, type: 'sawtooth', gain: 0.12 });
  },
  evade: () => noise(0.5, { freq: 700, gain: 0.25 }),
  hit: () => {
    tone(90, 0.3, { to: 40, type: 'square', gain: 0.3 });
    noise(0.2, { freq: 400, gain: 0.35 });
  },
  revive: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, { delay: i * 0.09, gain: 0.15 })),
  dead: () => tone(220, 0.9, { to: 45, type: 'sawtooth', gain: 0.25 }),
  enter: () => {
    tone(73, 1.2, { type: 'sawtooth', gain: 0.18 });
    tone(110, 1.2, { type: 'sine', gain: 0.2, delay: 0.15 });
  },
  success: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.45, { delay: i * 0.11, type: 'triangle', gain: 0.2 })),
  fail: () => [392, 349, 311, 233].forEach((f, i) => tone(f, 0.5, { delay: i * 0.16, type: 'sawtooth', gain: 0.12 })),
};

export function play(name: Sfx): void {
  // 소리를 꺼도 연출은 같은 박자에 나온다
  emitFx(name);
  if (muted) return;
  const ac = audio();
  if (!ac || !master) return;
  const buf = buffers.get(name);
  if (buf) {
    const src = ac.createBufferSource();
    src.buffer = buf;
    src.connect(master);
    src.start();
    return;
  }
  SYNTH[name]();
}

/** 첫 사용자 입력 뒤에 호출한다 (브라우저 자동재생 정책) */
export function unlockAudio(): void {
  if (!audio()) return;
  for (const name of Object.keys(FILES) as Sfx[]) void loadFile(name);
  if (!bgm) {
    bgm = new Audio(BGM_FILE);
    bgm.loop = true;
    bgm.volume = 0.22;
    bgm.muted = muted;
    bgm.play().catch(() => {});
  }
}

export function setMuted(value: boolean): void {
  muted = value;
  if (bgm) bgm.muted = value;
}

export function isMuted(): boolean {
  return muted;
}
