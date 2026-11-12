import { useEffect, useRef } from 'react';

/** 화면 전체를 덮는 입자 캔버스. 꽃잎·불티는 늘 흩날리고, 사건마다 먹물·검기·불꽃이 터진다 */
export type Ambient = 'petals' | 'embers' | 'none';
export type BurstKind = 'petal' | 'ember' | 'ink' | 'spark' | 'qi' | 'poison' | 'gold' | 'blood';

interface P {
  kind: BurstKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  spin: number;
  hue: number;
}

const parts: P[] = [];
let ambient: Ambient = 'none';
let width = 0;
let height = 0;

export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function setAmbient(next: Ambient): void {
  ambient = next;
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function make(kind: BurstKind, x: number, y: number, power = 1): P {
  const angle = rand(0, Math.PI * 2);
  const base: P = { kind, x, y, vx: 0, vy: 0, life: 0, max: 1, size: 4, rot: rand(0, 6.28), spin: rand(-3, 3), hue: 0 };
  switch (kind) {
    case 'petal':
      return { ...base, vx: Math.cos(angle) * rand(40, 260) * power, vy: Math.sin(angle) * rand(40, 260) * power - 60, max: rand(1.6, 3.2), size: rand(5, 11), hue: rand(335, 352) };
    case 'ember':
      return { ...base, vx: rand(-40, 40) * power, vy: -rand(60, 240) * power, max: rand(0.7, 1.8), size: rand(1.5, 3.5), hue: rand(14, 42) };
    case 'ink':
      return { ...base, vx: Math.cos(angle) * rand(60, 520) * power, vy: Math.sin(angle) * rand(60, 520) * power, max: rand(0.5, 1.1), size: rand(3, 16) };
    case 'spark':
      return { ...base, vx: Math.cos(angle) * rand(200, 900) * power, vy: Math.sin(angle) * rand(200, 900) * power, max: rand(0.2, 0.5), size: rand(1, 2.4), hue: rand(30, 55) };
    case 'qi':
      return { ...base, vx: Math.cos(angle) * rand(300, 1100) * power, vy: Math.sin(angle) * rand(300, 1100) * power, max: rand(0.25, 0.6), size: rand(1.5, 3.5), hue: rand(195, 225) };
    case 'poison':
      return { ...base, vx: rand(-50, 50), vy: -rand(30, 150), max: rand(0.8, 1.6), size: rand(3, 9), hue: rand(95, 140) };
    case 'gold':
      return { ...base, vx: rand(-70, 70), vy: -rand(40, 200), max: rand(0.8, 1.6), size: rand(1.5, 4), hue: rand(40, 52) };
    case 'blood':
      return { ...base, vx: Math.cos(angle) * rand(100, 700) * power, vy: Math.sin(angle) * rand(100, 700) * power, max: rand(0.3, 0.8), size: rand(2, 6), hue: rand(345, 358) };
  }
}

/** 화면 좌표 (x, y)에서 입자를 터뜨린다 */
export function burst(kind: BurstKind, x: number, y: number, count: number, power = 1): void {
  if (typeof window === 'undefined') return;
  const n = reducedMotion() ? Math.min(4, count) : count;
  for (let i = 0; i < n && parts.length < 900; i++) parts.push(make(kind, x, y, power));
}

/** 요소의 한가운데에서 터뜨린다 */
export function burstAt(el: Element | null | undefined, kind: BurstKind, count: number, power = 1): void {
  if (!el) return;
  const r = el.getBoundingClientRect();
  burst(kind, r.left + r.width / 2, r.top + r.height / 2, count, power);
}

function spawnAmbient(dt: number): void {
  if (ambient === 'none' || reducedMotion()) return;
  if (ambient === 'petals' && Math.random() < dt * 3.2) {
    const p = make('petal', rand(-40, width), -20);
    p.vx = rand(30, 110);
    p.vy = rand(40, 110);
    p.max = rand(6, 11);
    parts.push(p);
  }
  if (ambient === 'embers' && Math.random() < dt * 16) {
    const p = make('ember', rand(0, width), height + 10);
    p.vy = -rand(40, 150);
    p.vx = rand(-30, 60);
    p.max = rand(2.5, 5);
    parts.push(p);
  }
}

function step(ctx: CanvasRenderingContext2D, dt: number, t: number): void {
  ctx.clearRect(0, 0, width, height);
  spawnAmbient(dt);
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life += dt;
    if (p.life >= p.max || p.y > height + 60 || p.x > width + 80) {
      parts.splice(i, 1);
      continue;
    }
    const k = p.life / p.max;
    const fade = 1 - k;
    if (p.kind === 'petal') {
      p.vx += Math.sin(t * 1.3 + p.rot) * 18 * dt;
      p.vy += 26 * dt;
      p.vx *= 1 - 0.6 * dt;
    } else if (p.kind === 'ink' || p.kind === 'blood') {
      p.vx *= 1 - 5 * dt;
      p.vy = p.vy * (1 - 5 * dt) + 300 * dt;
    } else if (p.kind === 'spark' || p.kind === 'qi') {
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
    } else {
      p.vx += Math.sin(t * 2 + p.rot) * 30 * dt;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.spin * dt;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'petal') {
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, fade * 2.2) * 0.9;
      ctx.fillStyle = `hsl(${p.hue} 90% ${68 + Math.sin(p.rot * 2) * 10}%)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.5 * Math.abs(Math.cos(p.rot * 1.7)) + 1, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ink') {
      ctx.globalAlpha = fade * 0.92;
      ctx.fillStyle = '#05040a';
      ctx.beginPath();
      ctx.arc(0, 0, p.size * (0.6 + k * 0.9), 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark' || p.kind === 'qi' || p.kind === 'blood') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade;
      ctx.strokeStyle = `hsl(${p.hue} 100% ${p.kind === 'blood' ? 55 : 78}%)`;
      ctx.lineWidth = p.size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-p.vx * 0.045, -p.vy * 0.045);
      ctx.stroke();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fade * (p.kind === 'poison' ? 0.55 : 0.9);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, p.size * 2.4);
      g.addColorStop(0, `hsl(${p.hue} 100% 72%)`);
      g.addColorStop(1, `hsl(${p.hue} 100% 50% / 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.size * 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export default function Particles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d')!;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      step(ctx, dt, now / 1000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={ref} className="particles" aria-hidden />;
}
