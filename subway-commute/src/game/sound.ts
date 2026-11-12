/** 효과음은 모두 WebAudio 합성, 배경음·안내 방송은 mp3 */
export type Sfx =
  | 'click'
  | 'tag'
  | 'tagFail'
  | 'draw'
  | 'place'
  | 'leave'
  | 'drop'
  | 'chat'
  | 'doorChime'
  | 'doorsMove'
  | 'whoosh'
  | 'brake'
  | 'flip'
  | 'hit'
  | 'delayHit'
  | 'block'
  | 'bonus'
  | 'seat'
  | 'taxi'
  | 'boss'
  | 'slam'
  | 'stamp'
  | 'fail'
  | 'success';

export type Bgm = 'lobby' | 'commute' | 'victory';
export type Voice = 'depart' | 'doors' | 'sindorim' | 'delay' | 'skip' | 'door' | 'express' | 'arrive' | 'late';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;
let bgm: HTMLAudioElement | null = null;
let bgmName: Bgm | null = null;
let voice: HTMLAudioElement | null = null;
let rumble: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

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

/** 역 안내 차임처럼 맑은 종소리 */
function bell(freq: number, delay: number, dur = 1.1, gain = 0.14) {
  tone(freq, dur, { delay, gain, attack: 0.004 });
  tone(freq * 2, dur * 0.6, { delay, gain: gain * 0.3, attack: 0.004 });
  tone(freq * 3.01, dur * 0.3, { delay, gain: gain * 0.12, attack: 0.004 });
}

interface NoiseOpts {
  gain?: number;
  freq?: number;
  /** 필터 주파수를 여기까지 쓸어 간다 */
  to?: number;
  q?: number;
  delay?: number;
  type?: BiquadFilterType;
  /** true면 서서히 커졌다 작아진다 */
  swell?: boolean;
}

function noise(dur: number, opts: NoiseOpts = {}) {
  const ac = audio();
  if (!ac || !master) return;
  const t0 = ac.currentTime + (opts.delay ?? 0);
  const buf = ac.createBuffer(1, Math.ceil(ac.sampleRate * dur), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const p = i / data.length;
    const env = opts.swell ? Math.sin(Math.PI * p) : 1 - p;
    data[i] = (Math.random() * 2 - 1) * env;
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

const SYNTH: Record<Sfx, () => void> = {
  click: () => tone(1500, 0.03, { type: 'square', gain: 0.045 }),
  // 교통카드 태그: 삑
  tag: () => {
    tone(2350, 0.09, { type: 'square', gain: 0.07 });
    tone(3130, 0.16, { type: 'square', gain: 0.06, delay: 0.09 });
  },
  // 잔액 부족: 삐빅 삐빅
  tagFail: () => [0, 0.16, 0.42, 0.58].forEach((d) => tone(1180, 0.1, { type: 'square', gain: 0.08, delay: d })),
  // 휴대폰에 제보 알림이 뜬다
  draw: () => {
    noise(0.1, { freq: 4200, q: 0.8, gain: 0.12 });
    tone(1568, 0.08, { type: 'triangle', gain: 0.1, delay: 0.04 });
    tone(2093, 0.16, { type: 'triangle', gain: 0.09, delay: 0.11 });
  },
  // 노선도에 역 표지를 꽂는다
  place: () => {
    noise(0.07, { freq: 1300, gain: 0.25 });
    tone(196, 0.12, { to: 110, gain: 0.25, delay: 0.02 });
    tone(880, 0.1, { type: 'triangle', gain: 0.07, delay: 0.06 });
  },
  // 반차: 사무실 문이 닫히고 발소리가 멀어진다
  leave: () => {
    tone(520, 0.12, { type: 'triangle', gain: 0.1 });
    tone(390, 0.3, { to: 220, type: 'triangle', gain: 0.1, delay: 0.1 });
    noise(0.12, { freq: 400, gain: 0.2, delay: 0.38, type: 'lowpass' });
  },
  // 가방 지퍼
  drop: () => {
    for (let i = 0; i < 10; i++) noise(0.024, { freq: 2400 + i * 140, q: 3, gain: 0.15, delay: i * 0.026 });
    noise(0.1, { freq: 500, gain: 0.2, delay: 0.3, type: 'lowpass' });
  },
  // 메신저 알림
  chat: () => {
    tone(1175, 0.07, { type: 'triangle', gain: 0.09 });
    tone(1568, 0.12, { type: 'triangle', gain: 0.08, delay: 0.07 });
  },
  // 출입문 닫힘 차임
  doorChime: () => [784, 659, 784, 659].forEach((f, i) => bell(f, i * 0.2, 0.5, 0.11)),
  // 스크린도어가 미끄러지는 공기 소리
  doorsMove: () => {
    noise(0.55, { freq: 900, to: 2600, q: 0.6, gain: 0.16, swell: true });
    tone(120, 0.12, { gain: 0.25, delay: 0.5 });
    noise(0.06, { freq: 700, gain: 0.25, delay: 0.5, type: 'lowpass' });
  },
  // 열차가 역 사이를 달려 지나간다
  whoosh: () => {
    noise(0.75, { freq: 300, to: 1500, q: 0.5, gain: 0.3, swell: true });
    for (let i = 0; i < 4; i++) tone(70, 0.06, { gain: 0.22, delay: 0.1 + i * 0.14 + (i % 2) * 0.03 });
  },
  // 역에 들어서며 제동
  brake: () => {
    tone(2900, 0.5, { to: 1500, type: 'sawtooth', gain: 0.018 });
    noise(0.5, { freq: 2600, to: 700, q: 2, gain: 0.07 });
  },
  flip: () => noise(0.2, { freq: 3000, q: 0.6, gain: 0.2 }),
  // 인파에 치인다
  hit: () => {
    tone(82, 0.32, { to: 36, type: 'sine', gain: 0.5 });
    noise(0.2, { freq: 260, gain: 0.3, type: 'lowpass' });
    noise(0.12, { freq: 1800, gain: 0.1, delay: 0.03 });
  },
  // 시간이 깎인다: 시계 초침이 빨라지다 덜컥
  delayHit: () => {
    for (let i = 0; i < 6; i++) tone(1900, 0.03, { type: 'square', gain: 0.06, delay: i * (0.09 - i * 0.009) });
    tone(140, 0.3, { to: 60, type: 'triangle', gain: 0.3, delay: 0.42 });
  },
  block: () => {
    tone(880, 0.1, { type: 'triangle', gain: 0.12 });
    tone(1320, 0.18, { type: 'triangle', gain: 0.1, delay: 0.07 });
    noise(0.08, { freq: 5000, q: 2, gain: 0.06 });
  },
  bonus: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.28, { delay: i * 0.065, type: 'triangle', gain: 0.11 })),
  // 자리 났다!
  seat: () => {
    noise(0.14, { freq: 500, gain: 0.22, type: 'lowpass' });
    [659, 880, 1319].forEach((f, i) => bell(f, 0.08 + i * 0.09, 0.6, 0.12));
  },
  // 택시: 경적 두 번에 급출발
  taxi: () => {
    [0, 0.22].forEach((d) => {
      tone(415, 0.16, { type: 'square', gain: 0.08, delay: d });
      tone(523, 0.16, { type: 'square', gain: 0.07, delay: d });
    });
    noise(0.7, { freq: 500, to: 2400, q: 0.7, gain: 0.2, delay: 0.5, swell: true });
  },
  // 신도림: 낮게 깔리는 경보
  boss: () => {
    tone(55, 2.2, { gain: 0.45, attack: 0.3 });
    tone(58, 2.2, { gain: 0.3, attack: 0.3 });
    [0, 0.55, 1.1].forEach((d) => tone(440, 0.4, { to: 330, type: 'sawtooth', gain: 0.05, delay: d }));
    noise(2, { freq: 200, to: 900, q: 0.6, gain: 0.22, swell: true });
  },
  // 큰 글자가 화면에 꽂힌다
  slam: () => {
    tone(110, 0.3, { to: 45, gain: 0.5 });
    noise(0.1, { freq: 900, gain: 0.3, type: 'lowpass' });
  },
  // 도장 쾅
  stamp: () => {
    tone(90, 0.25, { to: 50, gain: 0.5 });
    noise(0.08, { freq: 600, gain: 0.35, type: 'lowpass' });
  },
  fail: () => {
    tone(196, 1.3, { to: 98, type: 'sawtooth', gain: 0.07 });
    tone(55, 1.5, { gain: 0.3 });
  },
  success: () => [523, 659, 784, 1047, 1319].forEach((f, i) => bell(f, i * 0.11, 1, 0.11)),
};

export function play(name: Sfx): void {
  if (muted) return;
  if (!audio()) return;
  SYNTH[name]();
}

/** 객차 안에 깔리는 주행음. 덜컹거리는 느낌이 나게 음량을 느리게 흔든다 */
export function setRumble(on: boolean): void {
  if (!on) {
    if (rumble && ctx) {
      rumble.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
      const old = rumble;
      setTimeout(() => old.src.stop(), 900);
    }
    rumble = null;
    return;
  }
  if (rumble || muted) return;
  const ac = audio();
  if (!ac || !master) return;
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.03 * (Math.random() * 2 - 1)) / 1.03;
    const clack = Math.sin((i / ac.sampleRate) * Math.PI * 2 * 2.5) > 0.93 ? 1.9 : 1;
    data[i] = last * 14 * clack;
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240;
  const gain = ac.createGain();
  gain.gain.value = 0;
  gain.gain.setTargetAtTime(0.16, ac.currentTime, 0.4);
  src.connect(filter).connect(gain).connect(master);
  src.start();
  rumble = { src, gain };
}

/** 지하철 안내 방송. 배경음을 잠시 줄인다 */
export function announce(name: Voice): void {
  if (muted || typeof window === 'undefined') return;
  voice?.pause();
  voice = new Audio(`/audio/voice/${name}.mp3`);
  voice.volume = 0.95;
  if (bgm) bgm.volume = 0.07;
  voice.onended = () => {
    if (bgm) bgm.volume = bgmVolume(bgmName);
  };
  voice.play().catch(() => {});
}

function bgmVolume(name: Bgm | null): number {
  return name === 'commute' ? 0.26 : 0.22;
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
  if (value) {
    voice?.pause();
    setRumble(false);
  }
}

export function isMuted(): boolean {
  return muted;
}
