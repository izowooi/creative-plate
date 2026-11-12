/** 효과음은 모두 WebAudio 합성, 배경음·음성은 mp3 */
export type Sfx =
  | 'click'
  | 'pick'
  | 'draw'
  | 'add'
  | 'burn'
  | 'drop'
  | 'fold'
  | 'chat'
  | 'drum'
  | 'gong'
  | 'whoosh'
  | 'unsheathe'
  | 'slash'
  | 'swordqi'
  | 'staff'
  | 'deflect'
  | 'hit'
  | 'block'
  | 'poison'
  | 'boon'
  | 'alarm'
  | 'heart'
  | 'plum'
  | 'omen'
  | 'stamp'
  | 'tick'
  | 'fail'
  | 'success';

export type Bgm = 'inn' | 'raid' | 'boss' | 'victory';
export type Voice = 'start' | 'inner' | 'empty' | 'success' | 'fail' | 'cheonma' | 'cheonmaWin' | 'cheonmaLose' | 'sword' | 'plum';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
/** 개발용 화면 확인(?demo=...)에서는 소리를 아예 만들지 않는다 */
let disabled = false;
let bgm: HTMLAudioElement | null = null;
let bgmName: Bgm | null = null;
let voice: HTMLAudioElement | null = null;
let fadeTimer: ReturnType<typeof setInterval> | null = null;
let fading: HTMLAudioElement | null = null;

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

interface NoiseOpts {
  gain?: number;
  freq?: number;
  /** 필터 주파수를 여기까지 쓸어 올리거나 내린다 (칼바람) */
  to?: number;
  q?: number;
  delay?: number;
  type?: BiquadFilterType;
  /** true면 소리가 점점 커졌다가 끊긴다 */
  swell?: boolean;
}

function noise(dur: number, opts: NoiseOpts = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const k = i / data.length;
    data[i] = (Math.random() * 2 - 1) * (opts.swell ? Math.sin(k * Math.PI) : 1 - k);
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = opts.type ?? 'bandpass';
  filter.frequency.setValueAtTime(opts.freq ?? 1800, t0);
  if (opts.to) filter.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
  filter.Q.value = opts.q ?? 1;
  const g = ac.createGain();
  g.gain.value = opts.gain ?? 0.2;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

/** 쇠붙이 울림: 어긋난 배음 여러 개 */
function metal(freq: number, dur: number, gain = 0.12, delay = 0) {
  for (const [mul, g] of [
    [1, 1],
    [2.41, 0.6],
    [3.87, 0.4],
    [5.13, 0.25],
  ]) {
    tone(freq * mul, dur * (1 - mul * 0.08), { type: 'triangle', gain: gain * g, delay, attack: 0.002 });
  }
}

/** 북: 낮게 떨어지는 사인파 + 가죽 치는 잡음 */
function drumHit(freq: number, delay = 0, gain = 0.5) {
  tone(freq, 0.32, { to: freq * 0.45, gain, delay, attack: 0.003 });
  noise(0.06, { freq: 900, q: 0.8, gain: gain * 0.4, delay });
}

/** 징: 길게 울리는 낮은 쇳소리 */
function gongHit(delay = 0, gain = 0.2) {
  for (const [f, g, d] of [
    [98, 1, 2.6],
    [147, 0.7, 2.2],
    [233, 0.45, 1.8],
    [311, 0.3, 1.4],
    [466, 0.18, 1],
  ]) {
    tone(f, d, { gain: gain * g, delay, attack: 0.004, to: f * 0.97 });
  }
  noise(0.4, { freq: 2600, q: 0.5, gain: gain * 0.35, delay });
}

/** 뜯는 현 (고쟁·가야금 느낌) */
function pluck(freq: number, delay = 0, gain = 0.12, dur = 0.5) {
  tone(freq, dur, { type: 'triangle', gain, delay, attack: 0.002 });
  tone(freq * 2, dur * 0.5, { type: 'sine', gain: gain * 0.4, delay, attack: 0.002 });
}

const SYNTH: Record<Sfx, () => void> = {
  // 나무 패를 손끝으로 톡
  click: () => {
    tone(520, 0.05, { type: 'triangle', gain: 0.1 });
    noise(0.03, { freq: 2400, q: 2, gain: 0.08 });
  },
  pick: () => pluck(587, 0, 0.1, 0.3),
  // 두루마리를 펼치는 소리
  draw: () => {
    noise(0.28, { freq: 1400, to: 4200, q: 0.6, gain: 0.2, swell: true });
    tone(180, 0.08, { gain: 0.1, delay: 0.24 });
  },
  // 붓으로 한 획 긋고 인장을 찍는다
  add: () => {
    noise(0.3, { freq: 900, to: 300, q: 0.7, gain: 0.22, swell: true });
    tone(95, 0.2, { to: 55, gain: 0.45, delay: 0.3 });
    noise(0.05, { freq: 500, gain: 0.3, type: 'lowpass', delay: 0.3 });
  },
  // 밀서가 촛불에 타는 소리
  burn: () => {
    noise(0.7, { freq: 3200, to: 900, q: 0.4, gain: 0.16, swell: true });
    for (let i = 0; i < 6; i++) noise(0.02, { freq: 5000, q: 3, gain: 0.12, delay: 0.1 + i * 0.09 });
  },
  // 무공 패를 탁자에 내던진다
  drop: () => {
    noise(0.14, { freq: 700, to: 2600, q: 0.8, gain: 0.14, swell: true });
    tone(310, 0.09, { to: 180, type: 'triangle', gain: 0.3, delay: 0.14 });
    tone(250, 0.07, { to: 160, type: 'triangle', gain: 0.18, delay: 0.26 });
    tone(230, 0.05, { type: 'triangle', gain: 0.1, delay: 0.34 });
  },
  // 잔을 내려놓고 자리에서 물러난다
  fold: () => {
    tone(240, 0.1, { to: 150, type: 'triangle', gain: 0.25 });
    pluck(294, 0.12, 0.1, 0.7);
    pluck(220, 0.3, 0.1, 0.9);
  },
  chat: () => {
    pluck(880, 0, 0.07, 0.25);
    pluck(1175, 0.07, 0.06, 0.3);
  },
  drum: () => {
    drumHit(92, 0, 0.55);
    drumHit(92, 0.22, 0.4);
    drumHit(70, 0.44, 0.65);
  },
  gong: () => gongHit(0, 0.22),
  whoosh: () => noise(0.32, { freq: 500, to: 3200, q: 0.9, gain: 0.26, swell: true }),
  // 검집에서 검이 빠져나온다
  unsheathe: () => {
    noise(0.34, { freq: 2600, to: 7200, q: 2.5, gain: 0.2, swell: true });
    metal(1900, 0.9, 0.07, 0.3);
  },
  slash: () => {
    noise(0.16, { freq: 6500, to: 900, q: 0.8, gain: 0.34 });
    metal(1400, 0.35, 0.05, 0.03);
  },
  // 이기어검: 1초 동안 검이 울다가(컷인) 화면을 가르는 순간에 터진다
  swordqi: () => {
    tone(900, 1.0, { to: 3600, type: 'sine', gain: 0.08, attack: 0.3 });
    noise(1.0, { freq: 1200, to: 8000, q: 2, gain: 0.14, swell: true });
    noise(0.3, { freq: 8000, to: 600, q: 0.6, gain: 0.5, delay: 1.0 });
    tone(60, 0.6, { to: 30, gain: 0.6, delay: 1.02 });
    metal(1700, 1.4, 0.09, 1.02);
  },
  // 타구봉법: 대나무 봉 연타
  staff: () => {
    for (let i = 0; i < 4; i++) {
      tone(420 + i * 60, 0.06, { to: 240, type: 'square', gain: 0.14, delay: i * 0.08 });
      noise(0.03, { freq: 1800, q: 1.5, gain: 0.2, delay: i * 0.08 });
    }
    drumHit(80, 0.34, 0.5);
  },
  // 천잠보의: 암기가 튕겨 나간다
  deflect: () => {
    metal(2600, 0.3, 0.09);
    metal(3200, 0.25, 0.07, 0.07);
    metal(2100, 0.4, 0.07, 0.15);
  },
  hit: () => {
    tone(80, 0.4, { to: 34, gain: 0.6 });
    noise(0.2, { freq: 320, gain: 0.4, type: 'lowpass' });
    noise(0.08, { freq: 4200, to: 700, gain: 0.2 });
  },
  block: () => {
    metal(900, 0.5, 0.12);
    noise(0.05, { freq: 3000, gain: 0.15 });
  },
  poison: () => {
    noise(0.6, { freq: 5200, to: 2200, q: 3, gain: 0.14, swell: true });
    tone(196, 0.5, { to: 174, type: 'sawtooth', gain: 0.05 });
    tone(207, 0.5, { to: 185, type: 'sawtooth', gain: 0.05 });
  },
  boon: () => [587, 740, 880, 1175, 1480].forEach((f, i) => pluck(f, i * 0.08, 0.1, 0.9)),
  // 봉화: 뿔나팔과 경고 북
  alarm: () => {
    tone(146, 1.1, { to: 196, type: 'sawtooth', gain: 0.12, attack: 0.15 });
    tone(147.5, 1.1, { to: 198, type: 'sawtooth', gain: 0.1, attack: 0.15 });
    for (let i = 0; i < 5; i++) drumHit(110, 0.15 + i * 0.16, 0.3);
  },
  heart: () => {
    tone(55, 0.14, { gain: 0.5 });
    tone(50, 0.16, { gain: 0.4, delay: 0.2 });
  },
  // 매화검법: 반짝이는 현의 물결
  plum: () => {
    [523, 659, 784, 988, 1175, 1568, 1976].forEach((f, i) => pluck(f, i * 0.055, 0.1, 1.1));
    noise(0.9, { freq: 6000, to: 9000, q: 4, gain: 0.06, swell: true });
  },
  // 천마 강림: 땅이 우는 소리
  omen: () => {
    tone(41, 2.6, { to: 30, type: 'sawtooth', gain: 0.22, attack: 0.5 });
    tone(43.5, 2.6, { to: 31, type: 'sawtooth', gain: 0.2, attack: 0.5 });
    noise(2.4, { freq: 120, q: 0.4, gain: 0.5, type: 'lowpass', swell: true });
    gongHit(1.1, 0.26);
  },
  stamp: () => {
    tone(90, 0.25, { to: 48, gain: 0.6 });
    noise(0.08, { freq: 600, gain: 0.4, type: 'lowpass' });
  },
  tick: () => tone(1500, 0.02, { type: 'square', gain: 0.03 }),
  fail: () => {
    tone(196, 1.6, { to: 92, type: 'sawtooth', gain: 0.09 });
    tone(52, 1.8, { gain: 0.35 });
    gongHit(0.2, 0.16);
  },
  success: () => {
    [392, 523, 659, 784, 1047].forEach((f, i) => pluck(f, i * 0.11, 0.14, 1.2));
    drumHit(100, 0.55, 0.5);
    gongHit(0.6, 0.14);
  },
};

export function disableAudio(): void {
  disabled = true;
}

export function play(name: Sfx): void {
  if (muted || disabled) return;
  if (!audio()) return;
  SYNTH[name]();
}

function bgmVolume(name: Bgm | null): number {
  return name === 'inn' ? 0.26 : 0.32;
}

/** 내레이션·천마·기합. 배경음을 잠시 줄인다 */
export function announce(name: Voice): void {
  if (muted || disabled || typeof window === 'undefined') return;
  voice?.pause();
  voice = new Audio(`/audio/voice/${name}.mp3`);
  voice.volume = 1;
  if (bgm) bgm.volume = 0.1;
  voice.onended = () => {
    if (bgm) bgm.volume = bgmVolume(bgmName);
  };
  voice.play().catch(() => {});
}

export function setBgm(name: Bgm | null): void {
  if (typeof window === 'undefined' || disabled || name === bgmName) return;
  bgmName = name;
  const old = bgm;
  bgm = null;
  if (fadeTimer) {
    clearInterval(fadeTimer);
    fadeTimer = null;
    fading?.pause();
    fading = null;
  }
  if (old) {
    // 장면이 끊기지 않게 이전 곡은 짧게 줄이며 내보낸다
    fading = old;
    fadeTimer = setInterval(() => {
      old.volume = Math.max(0, old.volume - 0.04);
      if (old.volume <= 0) {
        old.pause();
        fading = null;
        if (fadeTimer) clearInterval(fadeTimer);
        fadeTimer = null;
      }
    }, 40);
  }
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
