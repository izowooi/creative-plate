/**
 * 연출 엔진: 파티클, 화면 흔들림, 플래시, 히트스톱, 비행, 키네틱 배너, 장면 전환.
 * 게임 로직과 분리돼 있고, DOM이 없으면(테스트) 아무 일도 하지 않는다.
 */

type Listener = (name: string) => void;
const listeners = new Set<Listener>();

/** 효과음이 울리는 순간마다 불린다. 연출을 소리와 같은 박자에 맞추기 위한 통로 */
export function emitFx(name: string): void {
  for (const l of listeners) l(name);
}

export function onFx(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const hasDom = typeof document !== 'undefined';

export function reduced(): boolean {
  return !hasDom || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** 작은 오버슛이 있는 스프링. linear()를 모르는 브라우저에서는 근사 곡선으로 대신한다 */
export const SPRING =
  'linear(0, 0.009, 0.035 2.1%, 0.141 4.4%, 0.723 12.9%, 0.938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, 0.991, 0.977 51%, 0.974 53.8%, 0.975 57.1%, 0.997 69.8%, 1.003 76.9%, 1.004 83.8%, 1)';
export const SPRING_SOFT =
  'linear(0, 0.006, 0.025 2.8%, 0.101 6.1%, 0.539 18.9%, 0.721 25.3%, 0.849 31.5%, 0.937 38.1%, 0.968 41.8%, 0.991 45.7%, 1.006 50.1%, 1.015 55%, 1.017 63.9%, 1.001 85.9%, 1)';

function animate(el: Element, frames: Keyframe[], opts: KeyframeAnimationOptions): Animation {
  try {
    return el.animate(frames, opts);
  } catch {
    return el.animate(frames, { ...opts, easing: 'cubic-bezier(0.2, 1.4, 0.4, 1)' });
  }
}

export interface Point {
  x: number;
  y: number;
}
export type Target = Point | Element | string | null | undefined;

export function pointOf(target: Target): Point | null {
  if (!hasDom || !target) return null;
  if (typeof target === 'string') return pointOf(document.querySelector(target));
  if (target instanceof Element) {
    const r = target.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) return null;
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return target;
}

let layerEl: HTMLDivElement | null = null;
let canvas: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;

function layer(): HTMLDivElement {
  if (!layerEl) {
    layerEl = document.createElement('div');
    layerEl.className = 'fx-layer';
    canvas = document.createElement('canvas');
    canvas.className = 'fx-canvas';
    layerEl.append(canvas);
    document.body.append(layerEl);
    ctx = canvas.getContext('2d');
    const fit = () => {
      const dpr = Math.min(2, devicePixelRatio || 1);
      canvas!.width = innerWidth * dpr;
      canvas!.height = innerHeight * dpr;
      ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    addEventListener('resize', fit);
  }
  return layerEl;
}

/* ───────── 파티클 ───────── */

export type Shape = 'dot' | 'rect' | 'spark' | 'ring' | 'petal' | 'glow';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  size: number;
  color: string;
  rot: number;
  vr: number;
  shape: Shape;
  gravity: number;
  drag: number;
  sway: number;
}

export interface BurstOptions {
  count?: number;
  colors?: string[];
  /** 초속(px) 범위 */
  speed?: [number, number];
  /** 퍼지는 방향(도, 0=오른쪽, -90=위)과 폭 */
  angle?: number;
  spread?: number;
  gravity?: number;
  life?: [number, number];
  size?: [number, number];
  shape?: Shape | Shape[];
  drag?: number;
  /** 좌우로 흔들리며 떨어지는 정도 */
  sway?: number;
  /** 시작 위치를 흩뿌리는 반경 */
  scatter?: number;
}

const particles: Particle[] = [];
let raf = 0;
let lastTime = 0;
const emitters = new Set<(dt: number) => void>();

const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

function spawn(p: Point, o: BurstOptions): void {
  const dir = ((o.angle ?? -90) + rand(-0.5, 0.5) * (o.spread ?? 360)) * (Math.PI / 180);
  const speed = rand(...(o.speed ?? [120, 420]));
  const shape = Array.isArray(o.shape) ? pick(o.shape) : (o.shape ?? 'dot');
  const scatter = o.scatter ?? 0;
  particles.push({
    x: p.x + rand(-scatter, scatter),
    y: p.y + rand(-scatter, scatter),
    vx: Math.cos(dir) * speed,
    vy: Math.sin(dir) * speed,
    age: 0,
    life: rand(...(o.life ?? [0.5, 1.1])),
    size: rand(...(o.size ?? [3, 7])),
    color: pick(o.colors ?? ['#fff']),
    rot: rand(0, Math.PI * 2),
    vr: rand(-8, 8),
    shape,
    gravity: o.gravity ?? 600,
    drag: o.drag ?? 1.6,
    sway: o.sway ?? 0,
  });
}

function drawParticle(c: CanvasRenderingContext2D, p: Particle): void {
  const t = p.age / p.life;
  const alpha = t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85;
  c.globalAlpha = Math.max(0, alpha);
  c.fillStyle = p.color;
  c.strokeStyle = p.color;
  switch (p.shape) {
    case 'rect':
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      // 색종이가 뒤집히는 것처럼 폭이 변한다
      c.fillRect(-p.size / 2, -p.size / 2, p.size * Math.abs(Math.cos(p.rot * 1.7)) + 1, p.size * 0.62);
      c.restore();
      break;
    case 'spark': {
      const len = Math.hypot(p.vx, p.vy) * 0.045 + p.size;
      const a = Math.atan2(p.vy, p.vx);
      c.lineWidth = Math.max(1, p.size * 0.35);
      c.lineCap = 'round';
      c.beginPath();
      c.moveTo(p.x, p.y);
      c.lineTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len);
      c.stroke();
      break;
    }
    case 'ring':
      c.lineWidth = Math.max(1, p.size * 0.18 * (1 - t));
      c.beginPath();
      c.arc(p.x, p.y, p.size * (0.4 + t * 2.6), 0, Math.PI * 2);
      c.stroke();
      break;
    case 'petal':
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.beginPath();
      c.ellipse(0, 0, p.size, p.size * 0.5 * Math.abs(Math.cos(p.rot * 1.3)) + 0.6, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
      break;
    case 'glow': {
      const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size * 2.2);
      g.addColorStop(0, p.color);
      g.addColorStop(1, 'transparent');
      c.fillStyle = g;
      c.beginPath();
      c.arc(p.x, p.y, p.size * 2.2, 0, Math.PI * 2);
      c.fill();
      break;
    }
    default:
      c.beginPath();
      c.arc(p.x, p.y, p.size / 2, 0, Math.PI * 2);
      c.fill();
  }
}

function frame(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
  lastTime = now;
  for (const emit of emitters) emit(dt);
  if (ctx && canvas) {
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      const drag = Math.exp(-p.drag * dt);
      p.vx *= drag;
      p.vy = p.vy * drag + p.gravity * dt;
      p.x += (p.vx + Math.sin(p.age * 3 + p.rot) * p.sway) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      drawParticle(ctx, p);
    }
    ctx.globalAlpha = 1;
  }
  raf = particles.length > 0 || emitters.size > 0 ? requestAnimationFrame(frame) : 0;
}

function run(): void {
  if (!raf) {
    lastTime = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

export function burst(at: Target, options: BurstOptions = {}): void {
  if (reduced()) return;
  layer();
  const p = pointOf(at);
  if (!p) return;
  const count = options.count ?? 24;
  for (let i = 0; i < count; i++) spawn(p, options);
  run();
}

/** 화면 전체에 계속 흩날리는 입자. 돌려받은 함수를 부르면 멈춘다 */
export function ambient(options: BurstOptions & { rate: number; from?: 'top' | 'bottom' | 'any' }): () => void {
  if (reduced()) return () => {};
  layer();
  let carry = 0;
  const emit = (dt: number) => {
    if (document.hidden) return;
    carry += options.rate * dt;
    while (carry >= 1) {
      carry -= 1;
      const from = options.from ?? 'any';
      const y = from === 'top' ? -10 : from === 'bottom' ? innerHeight + 10 : rand(0, innerHeight);
      spawn({ x: rand(0, innerWidth), y }, options);
    }
  };
  emitters.add(emit);
  run();
  return () => emitters.delete(emit);
}

/* ───────── 화면 효과 ───────── */

const stage = () => document.getElementById('root');

/** 감쇠하는 화면 흔들림 */
export function shake(power = 10, ms = 420): void {
  const el = stage();
  if (reduced() || !el) return;
  const steps = Math.max(6, Math.round(ms / 34));
  const frames: Keyframe[] = [];
  for (let i = 0; i <= steps; i++) {
    const k = power * (1 - i / steps) ** 1.6;
    frames.push({ transform: i === steps ? 'none' : `translate(${rand(-k, k)}px, ${rand(-k, k)}px) rotate(${rand(-k, k) * 0.03}deg)` });
  }
  el.animate(frames, { duration: ms, easing: 'linear' });
}

/** 한 프레임 번쩍이는 임팩트 플래시 */
export function flash(color = '#fff', ms = 260, peak = 0.7): void {
  if (reduced()) return;
  const el = document.createElement('div');
  el.className = 'fx-flash';
  el.style.background = color;
  layer().append(el);
  el.animate([{ opacity: peak }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }).onfinish = () => el.remove();
}

/** 타격 순간 모든 CSS 애니메이션을 잠깐 멈춘다 */
export function hitStop(ms = 90): void {
  if (reduced()) return;
  const root = document.documentElement;
  root.classList.add('fx-hitstop');
  setTimeout(() => root.classList.remove('fx-hitstop'), ms);
}

/** 대상을 향해 카메라가 밀고 들어갔다가 돌아온다 */
export function zoom(at: Target, scale = 1.08, ms = 700): void {
  const el = stage();
  const p = pointOf(at);
  if (reduced() || !el || !p) return;
  el.style.transformOrigin = `${p.x}px ${p.y}px`;
  animate(el, [{ transform: 'scale(1)' }, { transform: `scale(${scale})`, offset: 0.28 }, { transform: 'scale(1)' }], {
    duration: ms,
    easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
  });
}

/** 요소를 스프링으로 튕긴다 */
export function punch(target: Target, scale = 1.14, ms = 520): void {
  if (reduced() || !hasDom) return;
  const el = typeof target === 'string' ? document.querySelector(target) : target;
  if (!(el instanceof Element)) return;
  animate(el, [{ scale: String(scale) }, { scale: '1' }], { duration: ms, easing: SPRING });
}

export interface FlyOptions {
  className?: string;
  html?: string;
  ms?: number;
  /** 포물선 높이(px). 음수면 아래로 휜다 */
  arc?: number;
  spin?: number;
  /** 도착 크기 배율 */
  shrink?: number;
  onArrive?: (to: Point) => void;
}

/** 무언가가 포물선을 그리며 날아간다 (카드 뽑기, 장비 던지기 등) */
export function fly(from: Target, to: Target, o: FlyOptions = {}): void {
  const a = pointOf(from);
  const b = pointOf(to);
  if (!a || !b) return;
  if (reduced()) {
    o.onArrive?.(b);
    return;
  }
  const el = document.createElement('div');
  el.className = `fx-fly ${o.className ?? ''}`;
  if (o.html) el.innerHTML = o.html;
  layer().append(el);
  const arc = o.arc ?? 70;
  const mid = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - arc };
  const spin = o.spin ?? 14;
  const at = (p: Point, r: number, s: number) => `translate(${p.x}px, ${p.y}px) translate(-50%, -50%) rotate(${r}deg) scale(${s})`;
  const anim = el.animate(
    [
      { transform: at(a, -spin, 0.6), opacity: 0 },
      { transform: at(a, -spin, 1), opacity: 1, offset: 0.12 },
      { transform: at(mid, spin * 0.4, 1.12), opacity: 1, offset: 0.55 },
      { transform: at(b, spin, o.shrink ?? 0.7), opacity: 1 },
    ],
    { duration: o.ms ?? 520, easing: 'cubic-bezier(0.4, 0, 0.3, 1)' },
  );
  anim.onfinish = () => {
    el.remove();
    o.onArrive?.(b);
  };
}

/** 위로 떠오르며 사라지는 글자 (피해량, +1 등) */
export function floater(at: Target, text: string, className = ''): void {
  const p = pointOf(at);
  if (!p || reduced()) return;
  const el = document.createElement('div');
  el.className = `fx-floater ${className}`;
  el.textContent = text;
  layer().append(el);
  const base = `translate(${p.x}px, ${p.y}px) translate(-50%, -50%)`;
  animate(
    el,
    [
      { transform: `${base} scale(0.3)`, opacity: 0 },
      { transform: `${base} translateY(-24px) scale(1.25)`, opacity: 1, offset: 0.22 },
      { transform: `${base} translateY(-42px) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `${base} translateY(-96px) scale(0.9)`, opacity: 0 },
    ],
    { duration: 1100, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)' },
  ).onfinish = () => el.remove();
}

export interface BannerOptions {
  sub?: string;
  tone?: string;
  ms?: number;
}

/** 화면을 가로지르는 키네틱 타이포 배너. 글자가 하나씩 스프링으로 꽂힌다 */
export function banner(text: string, o: BannerOptions = {}): void {
  if (!hasDom) return;
  const ms = o.ms ?? 1500;
  document.querySelectorAll('.fx-banner').forEach((el) => el.remove());
  const el = document.createElement('div');
  el.className = `fx-banner ${o.tone ? `tone-${o.tone}` : ''}`;
  el.style.setProperty('--hold', `${ms}ms`);
  const bar = document.createElement('div');
  bar.className = 'fx-banner-bar';
  const title = document.createElement('strong');
  [...text].forEach((ch, i) => {
    const span = document.createElement('span');
    span.textContent = ch === ' ' ? ' ' : ch;
    span.style.setProperty('--i', String(i));
    title.append(span);
  });
  bar.append(title);
  if (o.sub) {
    const sub = document.createElement('em');
    sub.textContent = o.sub;
    bar.append(sub);
  }
  el.append(bar);
  layer().append(el);
  setTimeout(() => el.remove(), ms + 500);
}

/** 장면 전환: 화면을 덮은 뒤 장면을 바꾸고 다시 연다 */
export function wipe(change: () => void, tone = ''): void {
  if (reduced()) {
    change();
    return;
  }
  const el = document.createElement('div');
  el.className = `fx-wipe ${tone ? `tone-${tone}` : ''}`;
  layer().append(el);
  const cover = el.animate([{ clipPath: 'circle(0% at 50% 50%)' }, { clipPath: 'circle(75% at 50% 50%)' }], {
    duration: 420,
    easing: 'cubic-bezier(0.7, 0, 0.3, 1)',
    fill: 'forwards',
  });
  cover.onfinish = () => {
    change();
    requestAnimationFrame(() => {
      el.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(1.3)' }], {
        duration: 460,
        easing: 'cubic-bezier(0.3, 0, 0.2, 1)',
        fill: 'forwards',
      }).onfinish = () => el.remove();
    });
  };
}

/** React가 화면을 그린 다음에 DOM을 읽어야 할 때 쓴다 */
export function afterPaint(fn: () => void): void {
  if (!hasDom) return;
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
