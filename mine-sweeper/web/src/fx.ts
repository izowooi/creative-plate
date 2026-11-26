// 축하 연출용 입자(꽃잎·빛가루). 화면 전체를 덮는 캔버스 하나에 그린다.
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  spin: number;
  petal: boolean;
  /** 반짝이는 네 갈래 별 */
  star?: boolean;
  /** 중력을 덜 받는 색종이 */
  light?: boolean;
}

const canvas = document.createElement("canvas");
canvas.className = "fx";
const g = canvas.getContext("2d")!;
let particles: Particle[] = [];
let running = false;
let last = 0;

export function mountFx(): void {
  document.body.append(canvas);
  const fit = () => {
    canvas.width = innerWidth * devicePixelRatio;
    canvas.height = innerHeight * devicePixelRatio;
  };
  fit();
  addEventListener("resize", fit);
}

function loop(now: number): void {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  g.clearRect(0, 0, innerWidth, innerHeight);
  particles = particles.filter((p) => (p.life += dt) < p.max);
  for (const p of particles) {
    p.vy += (p.petal ? 60 : p.light ? 110 : 260) * dt;
    if (p.light) p.vx += Math.sin(p.life * 7 + p.spin) * 26 * dt;
    p.vx *= 0.99;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const fade = 1 - p.life / p.max;
    g.globalAlpha = Math.min(1, fade * 1.6);
    g.fillStyle = p.color;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.spin * p.life);
    if (p.petal) {
      g.beginPath();
      g.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      g.fill();
    } else if (p.star) {
      const r = p.size * (0.6 + 0.4 * Math.sin(p.life * 16));
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const radius = k % 2 ? r * 0.32 : r;
        g.lineTo(Math.cos((k * Math.PI) / 4) * radius, Math.sin((k * Math.PI) / 4) * radius);
      }
      g.fill();
    } else {
      g.fillRect(-p.size / 2, -(p.light ? p.size * 0.3 : p.size / 2), p.size, p.light ? p.size * 0.6 : p.size);
    }
    g.restore();
  }
  g.globalAlpha = 1;
  if (particles.length) requestAnimationFrame(loop);
  else running = false;
}

function start(): void {
  if (running) return;
  running = true;
  last = performance.now();
  requestAnimationFrame(loop);
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

export function burst(x: number, y: number, count: number, colors: string[], power = 320): void {
  if (reduced) return;
  for (let k = 0; k < count; k++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = power * (0.3 + Math.random() * 0.9);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - power * 0.35,
      life: 0,
      max: 0.7 + Math.random() * 0.9,
      size: 3 + Math.random() * 5,
      color: colors[k % colors.length],
      spin: (Math.random() - 0.5) * 12,
      petal: false,
    });
  }
  start();
}

export function petals(count: number): void {
  if (reduced) return;
  const colors = ["#ffc9d9", "#ffe3ec", "#ffd89a", "#fff4d6"];
  for (let k = 0; k < count; k++) {
    particles.push({
      x: Math.random() * innerWidth,
      y: -20 - Math.random() * innerHeight * 0.5,
      vx: (Math.random() - 0.5) * 70,
      vy: 40 + Math.random() * 80,
      life: 0,
      max: 3.5 + Math.random() * 2.5,
      size: 4 + Math.random() * 5,
      color: colors[k % colors.length],
      spin: (Math.random() - 0.5) * 6,
      petal: true,
    });
  }
  start();
}

const FESTIVE = ["#f5b82e", "#ef5b4c", "#35c2aa", "#7f8cf0", "#ff9fc4", "#fff3c4"];

/** 누른 자리에 톡 튀는 별가루 */
export function sparkle(x: number, y: number, count = 6): void {
  if (reduced) return;
  for (let k = 0; k < count; k++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 60 + Math.random() * 130;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 60, life: 0, max: 0.35 + Math.random() * 0.35, size: 4 + Math.random() * 5, color: k % 2 ? "#fff3c4" : "#ffd35a", spin: 0, petal: false, star: true });
  }
  start();
}

/** 위에서 쏟아지는 색종이 */
export function confetti(count: number): void {
  if (reduced) return;
  for (let k = 0; k < count; k++) {
    particles.push({ x: Math.random() * innerWidth, y: -20 - Math.random() * innerHeight * 0.4, vx: (Math.random() - 0.5) * 120, vy: 120 + Math.random() * 160, life: 0, max: 2.6 + Math.random() * 1.8, size: 7 + Math.random() * 6, color: FESTIVE[k % FESTIVE.length], spin: (Math.random() - 0.5) * 14, petal: false, light: true });
  }
  start();
}

/** 불꽃 한 송이: 고리 모양으로 퍼지는 별가루와 색종이 */
export function firework(x: number, y: number, color = FESTIVE[Math.floor(Math.random() * FESTIVE.length)]): void {
  if (reduced) return;
  const count = 34;
  for (let k = 0; k < count; k++) {
    const angle = (k / count) * Math.PI * 2;
    const speed = 240 + Math.random() * 60;
    particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 40, life: 0, max: 0.8 + Math.random() * 0.4, size: 4 + Math.random() * 4, color: k % 3 ? color : "#fff3c4", spin: 0, petal: false, star: k % 2 === 0 });
  }
  start();
}

let ambientTimer = 0;
/** 타이틀·지도에 늘 흩날리는 꽃잎. 판 안에서는 끈다. */
export function ambient(on: boolean): void {
  clearInterval(ambientTimer);
  ambientTimer = 0;
  if (on && !reduced) ambientTimer = window.setInterval(() => !document.hidden && particles.length < 60 && petals(1), 420);
}
