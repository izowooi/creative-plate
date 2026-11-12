/** 화면 전체에 깔리는 canvas 파티클. 테마 고유: 인파 실루엣, 커피 얼음, LED 불티, 태그 링, 색종이 */
export type ParticleKind = 'crowd' | 'walker' | 'ice' | 'spark' | 'ring' | 'confetti' | 'steam';

interface P {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
  phase: number;
}

let canvas: HTMLCanvasElement | null = null;
let g: CanvasRenderingContext2D | null = null;
let items: P[] = [];
let raf = 0;
let last = 0;

const CONFETTI = ['#19a04b', '#ffb21a', '#ffffff', '#6fd3a0', '#e5484d', '#6fa8dc'];

function reduced(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function attachCanvas(el: HTMLCanvasElement | null): void {
  canvas = el;
  g = el ? el.getContext('2d') : null;
  if (el) resize();
}

export function resize(): void {
  if (!canvas) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  g?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** (x, y)는 화면 좌표. opts.dir: 인파가 흘러가는 방향(1 오른쪽, -1 왼쪽) */
export function burst(kind: ParticleKind, x: number, y: number, count = 12, opts: { dir?: number; color?: string } = {}): void {
  if (!canvas || reduced()) return;
  for (let i = 0; i < count; i++) {
    const p: P = { kind, x, y, vx: 0, vy: 0, life: 0, max: 1, size: 8, rot: 0, vr: 0, color: opts.color ?? '#fff', phase: Math.random() * 6.28 };
    if (kind === 'crowd') {
      // 화면 양옆에서 밀려드는 사람 그림자
      const dir = opts.dir ?? (i % 2 ? 1 : -1);
      p.x = dir > 0 ? rand(-260, -40) : window.innerWidth + rand(40, 260);
      p.y = y + rand(-90, 120);
      p.vx = dir * rand(520, 980);
      p.size = rand(46, 96);
      p.max = rand(0.9, 1.5);
      p.color = `rgba(${rand(8, 30)},${rand(14, 34)},${rand(20, 44)},${rand(0.55, 0.9)})`;
    } else if (kind === 'walker') {
      const dir = opts.dir ?? (Math.random() < 0.5 ? 1 : -1);
      const depth = Math.random();
      p.x = dir > 0 ? -80 : window.innerWidth + 80;
      p.size = 60 + depth * 110;
      p.y = y + depth * 70;
      p.vx = dir * (40 + depth * 90);
      p.max = (window.innerWidth + 200) / Math.abs(p.vx);
      p.color = `rgba(14,24,30,${0.1 + depth * 0.26})`;
    } else if (kind === 'ice') {
      const a = rand(-Math.PI, 0);
      const s = rand(160, 460);
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s - 120;
      p.size = rand(7, 16);
      p.max = rand(0.7, 1.2);
      p.vr = rand(-7, 7);
      p.color = i % 3 === 0 ? 'rgba(92,52,24,0.85)' : 'rgba(225,245,255,0.9)';
    } else if (kind === 'spark') {
      const a = rand(0, Math.PI * 2);
      const s = rand(120, 520);
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.size = rand(3, 7);
      p.max = rand(0.35, 0.8);
      p.color = opts.color ?? '#ffb21a';
    } else if (kind === 'ring') {
      p.size = 10 + i * 14;
      p.max = 0.55 + i * 0.12;
      p.color = opts.color ?? '#4dff8a';
    } else if (kind === 'steam') {
      p.x += rand(-30, 30);
      p.vx = rand(-20, 20);
      p.vy = rand(-90, -40);
      p.size = rand(14, 30);
      p.max = rand(0.8, 1.4);
      p.color = 'rgba(255,255,255,0.5)';
    } else {
      p.x = x + rand(-60, 60);
      const a = rand(-Math.PI * 0.9, -Math.PI * 0.1);
      const s = rand(260, 820);
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.size = rand(6, 12);
      p.max = rand(1.4, 2.6);
      p.vr = rand(-9, 9);
      p.color = CONFETTI[i % CONFETTI.length];
    }
    items.push(p);
  }
  if (!raf) {
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }
}

function person(c: CanvasRenderingContext2D, x: number, y: number, s: number, color: string, bob: number): void {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y - s * 0.86 + bob, s * 0.2, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.roundRect(x - s * 0.34, y - s * 0.62 + bob, s * 0.68, s * 1.4, s * 0.24);
  c.fill();
}

function frame(now: number): void {
  raf = 0;
  if (!g || !canvas) {
    items = [];
    return;
  }
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  g.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const next: P[] = [];
  for (const p of items) {
    p.life += dt;
    if (p.life >= p.max) continue;
    const t = p.life / p.max;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.kind === 'ice' || p.kind === 'confetti') p.vy += (p.kind === 'ice' ? 1300 : 900) * dt;
    if (p.kind === 'confetti') p.vx *= 1 - 1.2 * dt;
    if (p.kind === 'spark') {
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
    }
    g.save();
    if (p.kind === 'crowd' || p.kind === 'walker') {
      g.globalAlpha = p.kind === 'crowd' ? Math.min(1, t * 6) * Math.min(1, (1 - t) * 4) : 1;
      person(g, p.x, p.y, p.size, p.color, Math.sin(p.life * (p.kind === 'crowd' ? 16 : 7) + p.phase) * p.size * 0.03);
    } else if (p.kind === 'ring') {
      g.globalAlpha = 1 - t;
      g.strokeStyle = p.color;
      g.lineWidth = 3 * (1 - t) + 1;
      g.beginPath();
      g.arc(p.x, p.y, p.size + t * 90, 0, Math.PI * 2);
      g.stroke();
    } else if (p.kind === 'steam') {
      g.globalAlpha = (1 - t) * 0.6;
      g.fillStyle = p.color;
      g.beginPath();
      g.arc(p.x, p.y, p.size * (1 + t), 0, Math.PI * 2);
      g.fill();
    } else {
      g.globalAlpha = p.kind === 'spark' ? 1 - t : Math.min(1, (1 - t) * 3);
      g.translate(p.x, p.y);
      g.rotate(p.rot);
      g.fillStyle = p.color;
      if (p.kind === 'ice') {
        g.beginPath();
        g.roundRect(-p.size / 2, -p.size / 2, p.size, p.size, p.size * 0.25);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.7)';
        g.fillRect(-p.size / 4, -p.size / 4, p.size / 4, p.size / 4);
      } else if (p.kind === 'spark') {
        g.shadowColor = p.color;
        g.shadowBlur = 8;
        g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
      } else {
        g.fillRect(-p.size / 2, -p.size * 0.3 * Math.cos(p.life * 9 + p.phase), p.size, p.size * 0.6);
      }
    }
    g.restore();
    next.push(p);
  }
  items = next;
  if (items.length) raf = requestAnimationFrame(frame);
}

/** 요소의 화면 중심 좌표 */
export function centerOf(el: Element | null): { x: number; y: number } {
  if (!el) return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
