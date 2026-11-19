// 웹판이 WebAudio로 즉석 합성하던 효과음을 WAV로 굽는다: node tools/bake-sfx.mjs
// 조합법은 wuxia-murim/src/game/sound.ts와 같고, 잡음은 시드를 고정해 매번 같은 파일이 나온다.
import { mkdirSync, writeFileSync } from 'node:fs';

const RATE = 44100;
const OUT = new URL('../assets/audio/sfx/', import.meta.url).pathname;

let seed = 20261119;
function rand() {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let buf = new Float32Array(0);

function room(seconds) {
  const need = Math.ceil(seconds * RATE) + 1;
  if (need > buf.length) {
    const next = new Float32Array(need);
    next.set(buf);
    buf = next;
  }
}

const expRamp = (a, b, k) => a * Math.pow(b / a, Math.min(1, Math.max(0, k)));

function wave(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === 'square') return p < 0.5 ? 1 : -1;
  if (type === 'sawtooth') return 2 * p - 1;
  if (type === 'triangle') return p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
  return Math.sin(2 * Math.PI * p);
}

function tone(freq, dur, o = {}) {
  const delay = o.delay ?? 0;
  const peak = o.gain ?? 0.2;
  const attack = o.attack ?? 0.01;
  room(delay + dur + 0.05);
  const start = Math.round(delay * RATE);
  let phase = 0;
  for (let i = 0; i < dur * RATE; i++) {
    const t = i / RATE;
    const f = o.to ? expRamp(freq, o.to, t / dur) : freq;
    phase += f / RATE;
    const g = t < attack ? expRamp(0.0001, peak, t / attack) : expRamp(peak, 0.0001, (t - attack) / (dur - attack));
    buf[start + i] += wave(o.type ?? 'sine', phase) * g;
  }
}

function noise(dur, o = {}) {
  const delay = o.delay ?? 0;
  const n = Math.ceil(dur * RATE);
  room(delay + dur + 0.05);
  const start = Math.round(delay * RATE);
  const type = o.type ?? 'bandpass';
  const q = o.q ?? 1;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const x = (rand() * 2 - 1) * (o.swell ? Math.sin(k * Math.PI) : 1 - k);
    const f = o.to ? expRamp(o.freq ?? 1800, o.to, k) : (o.freq ?? 1800);
    const w = (2 * Math.PI * Math.min(f, RATE * 0.45)) / RATE;
    const cos = Math.cos(w);
    // WebAudio의 lowpass는 Q를 dB로 읽는다
    const alpha = Math.sin(w) / (2 * (type === 'lowpass' ? Math.pow(10, q / 20) : q));
    const a0 = 1 + alpha;
    let b0, b1, b2;
    if (type === 'lowpass') {
      b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2;
    } else {
      b0 = alpha; b1 = 0; b2 = -alpha;
    }
    const y = (b0 * x + b1 * x1 + b2 * x2 - -2 * cos * y1 - (1 - alpha) * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    buf[start + i] += y * (o.gain ?? 0.2);
  }
}

function metal(freq, dur, gain = 0.12, delay = 0) {
  for (const [mul, g] of [[1, 1], [2.41, 0.6], [3.87, 0.4], [5.13, 0.25]]) {
    tone(freq * mul, dur * (1 - mul * 0.08), { type: 'triangle', gain: gain * g, delay, attack: 0.002 });
  }
}

function drumHit(freq, delay = 0, gain = 0.5) {
  tone(freq, 0.32, { to: freq * 0.45, gain, delay, attack: 0.003 });
  noise(0.06, { freq: 900, q: 0.8, gain: gain * 0.4, delay });
}

function gongHit(delay = 0, gain = 0.2) {
  for (const [f, g, d] of [[98, 1, 2.6], [147, 0.7, 2.2], [233, 0.45, 1.8], [311, 0.3, 1.4], [466, 0.18, 1]]) {
    tone(f, d, { gain: gain * g, delay, attack: 0.004, to: f * 0.97 });
  }
  noise(0.4, { freq: 2600, q: 0.5, gain: gain * 0.35, delay });
}

function pluck(freq, delay = 0, gain = 0.12, dur = 0.5) {
  tone(freq, dur, { type: 'triangle', gain, delay, attack: 0.002 });
  tone(freq * 2, dur * 0.5, { type: 'sine', gain: gain * 0.4, delay, attack: 0.002 });
}

const SYNTH = {
  click: () => {
    tone(520, 0.05, { type: 'triangle', gain: 0.1 });
    noise(0.03, { freq: 2400, q: 2, gain: 0.08 });
  },
  pick: () => pluck(587, 0, 0.1, 0.3),
  draw: () => {
    noise(0.28, { freq: 1400, to: 4200, q: 0.6, gain: 0.2, swell: true });
    tone(180, 0.08, { gain: 0.1, delay: 0.24 });
  },
  add: () => {
    noise(0.3, { freq: 900, to: 300, q: 0.7, gain: 0.22, swell: true });
    tone(95, 0.2, { to: 55, gain: 0.45, delay: 0.3 });
    noise(0.05, { freq: 500, gain: 0.3, type: 'lowpass', delay: 0.3 });
  },
  burn: () => {
    noise(0.7, { freq: 3200, to: 900, q: 0.4, gain: 0.16, swell: true });
    for (let i = 0; i < 6; i++) noise(0.02, { freq: 5000, q: 3, gain: 0.12, delay: 0.1 + i * 0.09 });
  },
  drop: () => {
    noise(0.14, { freq: 700, to: 2600, q: 0.8, gain: 0.14, swell: true });
    tone(310, 0.09, { to: 180, type: 'triangle', gain: 0.3, delay: 0.14 });
    tone(250, 0.07, { to: 160, type: 'triangle', gain: 0.18, delay: 0.26 });
    tone(230, 0.05, { type: 'triangle', gain: 0.1, delay: 0.34 });
  },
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
  unsheathe: () => {
    noise(0.34, { freq: 2600, to: 7200, q: 2.5, gain: 0.2, swell: true });
    metal(1900, 0.9, 0.07, 0.3);
  },
  slash: () => {
    noise(0.16, { freq: 6500, to: 900, q: 0.8, gain: 0.34 });
    metal(1400, 0.35, 0.05, 0.03);
  },
  swordqi: () => {
    tone(900, 1.0, { to: 3600, type: 'sine', gain: 0.08, attack: 0.3 });
    noise(1.0, { freq: 1200, to: 8000, q: 2, gain: 0.14, swell: true });
    noise(0.3, { freq: 8000, to: 600, q: 0.6, gain: 0.5, delay: 1.0 });
    tone(60, 0.6, { to: 30, gain: 0.6, delay: 1.02 });
    metal(1700, 1.4, 0.09, 1.02);
  },
  staff: () => {
    for (let i = 0; i < 4; i++) {
      tone(420 + i * 60, 0.06, { to: 240, type: 'square', gain: 0.14, delay: i * 0.08 });
      noise(0.03, { freq: 1800, q: 1.5, gain: 0.2, delay: i * 0.08 });
    }
    drumHit(80, 0.34, 0.5);
  },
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
  alarm: () => {
    tone(146, 1.1, { to: 196, type: 'sawtooth', gain: 0.12, attack: 0.15 });
    tone(147.5, 1.1, { to: 198, type: 'sawtooth', gain: 0.1, attack: 0.15 });
    for (let i = 0; i < 5; i++) drumHit(110, 0.15 + i * 0.16, 0.3);
  },
  heart: () => {
    tone(55, 0.14, { gain: 0.5 });
    tone(50, 0.16, { gain: 0.4, delay: 0.2 });
  },
  plum: () => {
    [523, 659, 784, 988, 1175, 1568, 1976].forEach((f, i) => pluck(f, i * 0.055, 0.1, 1.1));
    noise(0.9, { freq: 6000, to: 9000, q: 4, gain: 0.06, swell: true });
  },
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

function wav(samples) {
  const out = Buffer.alloc(44 + samples.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + samples.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(RATE, 24);
  out.writeUInt32LE(RATE * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  }
  return out;
}

mkdirSync(OUT, { recursive: true });
for (const [name, make] of Object.entries(SYNTH)) {
  buf = new Float32Array(0);
  make();
  let peak = 0;
  for (const v of buf) peak = Math.max(peak, Math.abs(v));
  // 웹판의 마스터 음량(0.5)에 해당하는 여유를 두되, 넘치는 소리만 눌러 준다
  const scale = peak > 0.95 ? 0.95 / peak : 1;
  writeFileSync(`${OUT}${name}.wav`, wav(buf.map((v) => v * scale)));
  console.log(name.padEnd(10), (buf.length / RATE).toFixed(2) + 's', 'peak', peak.toFixed(2));
}
