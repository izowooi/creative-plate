import { emitFx } from './fx.ts';

export type Sfx =
  | 'click'
  | 'cue'
  | 'add'
  | 'drop'
  | 'yield'
  | 'chat'
  | 'track'
  | 'blocked'
  | 'hit'
  | 'howl'
  | 'boost'
  | 'guest'
  | 'down'
  | 'cheer'
  | 'call'
  | 'encore'
  | 'success'
  | 'tour'
  | 'fail';

/** 파일이 있으면 파일, 없으면 합성음 */
const FILES: Partial<Record<Sfx, string>> = {
  cheer: '/audio/cheer.mp3',
  call: '/audio/call.mp3',
  encore: '/audio/encore.mp3',
  success: '/audio/fanfare.mp3',
  tour: '/audio/tour.mp3',
  fail: '/audio/oops.mp3',
};

export type Bgm = 'lobby' | 'stage' | 'none';
const BGM_FILES: Record<Exclude<Bgm, 'none'>, string> = {
  lobby: '/audio/bgm-lobby.mp3',
  stage: '/audio/bgm-stage.mp3',
};
const BGM_VOLUME = 0.24;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let unlocked = false;
let currentBgm: Bgm = 'none';
const tracks = new Map<Bgm, HTMLAudioElement>();
const buffers = new Map<Sfx, AudioBuffer | null>();

function audio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as any).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.55;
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
    // 파일이 없으면 합성음
  }
}

function tone(freq: number, dur: number, o: { type?: OscillatorType; to?: number; gain?: number; delay?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (o.delay ?? 0);
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(o.gain ?? 0.2, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noise(dur: number, o: { gain?: number; freq?: number; delay?: number; q?: number } = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (o.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = o.freq ?? 1800;
  f.Q.value = o.q ?? 1;
  const g = ac.createGain();
  g.gain.value = o.gain ?? 0.2;
  src.connect(f).connect(g).connect(master);
  src.start(t0);
}

/** 반짝이는 글로켄 아르페지오 */
function sparkle(base = 1568, n = 5, gap = 0.045, gain = 0.09) {
  for (let i = 0; i < n; i++) tone(base * Math.pow(2, (i * 4) / 12), 0.35, { type: 'triangle', gain, delay: i * gap });
}

const SYNTH: Record<Sfx, () => void> = {
  click: () => tone(1320, 0.05, { type: 'triangle', gain: 0.08 }),
  cue: () => {
    noise(0.12, { freq: 5000, gain: 0.12 });
    sparkle(1760, 3, 0.04, 0.07);
  },
  add: () => {
    tone(523, 0.12, { type: 'square', gain: 0.06 });
    tone(784, 0.18, { type: 'triangle', gain: 0.12, delay: 0.07 });
  },
  drop: () => {
    noise(0.18, { freq: 900, gain: 0.25 });
    tone(660, 0.25, { to: 330, type: 'sawtooth', gain: 0.07 });
  },
  yield: () => [988, 784, 659].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.1, delay: i * 0.08 })),
  chat: () => tone(880, 0.06, { to: 1320, gain: 0.08 }),
  track: () => {
    noise(0.35, { freq: 3000, gain: 0.16, q: 0.5 });
    tone(220, 0.4, { to: 440, type: 'sawtooth', gain: 0.05 });
  },
  blocked: () => {
    sparkle(1319, 6, 0.035, 0.08);
    noise(0.6, { freq: 1500, gain: 0.12, q: 0.4, delay: 0.1 });
  },
  hit: () => {
    tone(80, 0.35, { to: 40, type: 'square', gain: 0.25 });
    noise(0.25, { freq: 300, gain: 0.3 });
  },
  howl: () => {
    tone(2900, 0.7, { to: 3400, type: 'sine', gain: 0.07 });
    tone(2930, 0.7, { to: 3350, type: 'sine', gain: 0.06 });
  },
  boost: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.3, { type: 'sine', gain: 0.12, delay: i * 0.07 })),
  guest: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.12, delay: i * 0.1 })),
  down: () => {
    // 음이탈 '삑'
    tone(1760, 0.18, { to: 2600, type: 'square', gain: 0.1 });
    tone(196, 1.0, { to: 60, type: 'sawtooth', gain: 0.18, delay: 0.2 });
  },
  cheer: () => noise(1.5, { freq: 1400, gain: 0.25, q: 0.3 }),
  call: () => sparkle(1046, 6, 0.06, 0.1),
  encore: () => [0, 0.5, 1, 1.5].forEach((d) => noise(0.25, { freq: 900, gain: 0.25, delay: d })),
  success: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.45, { delay: i * 0.1, type: 'triangle', gain: 0.18 })),
  tour: () => sparkle(2093, 8, 0.05, 0.08),
  fail: () => [392, 370, 349, 311].forEach((f, i) => tone(f, 0.4, { delay: i * 0.18, type: 'sawtooth', gain: 0.1 })),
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

function track(name: Exclude<Bgm, 'none'>): HTMLAudioElement {
  let a = tracks.get(name);
  if (!a) {
    a = new Audio(BGM_FILES[name]);
    a.loop = true;
    a.volume = 0;
    a.muted = muted;
    tracks.set(name, a);
  }
  return a;
}

function fade(a: HTMLAudioElement, to: number, ms = 900) {
  const from = a.volume;
  const start = performance.now();
  const step = (now: number) => {
    // rAF 타임스탬프가 start 보다 앞설 수 있어 음수가 되지 않게 묶는다
    const t = Math.min(1, Math.max(0, (now - start) / ms));
    a.volume = Math.min(1, Math.max(0, from + (to - from) * t));
    if (t < 1) requestAnimationFrame(step);
    else if (to === 0) a.pause();
  };
  requestAnimationFrame(step);
}

/** 배경음 전환 (교차 페이드) */
export function setBgm(name: Bgm): void {
  if (name === currentBgm) return;
  currentBgm = name;
  if (!unlocked) return;
  for (const [key, a] of tracks) if (key !== name) fade(a, 0);
  if (name === 'none') return;
  const a = track(name);
  a.play().catch(() => {});
  fade(a, BGM_VOLUME);
}

/** 첫 사용자 입력 뒤에 호출 (자동재생 정책) */
export function unlockAudio(): void {
  if (!audio()) return;
  for (const name of Object.keys(FILES) as Sfx[]) void loadFile(name);
  if (!unlocked) {
    unlocked = true;
    const want = currentBgm;
    currentBgm = 'none';
    setBgm(want === 'none' ? 'lobby' : want);
  }
}

export function setMuted(value: boolean): void {
  muted = value;
  for (const a of tracks.values()) a.muted = value;
}

export function isMuted(): boolean {
  return muted;
}
