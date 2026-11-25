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
    p.vy += (p.petal ? 60 : 260) * dt;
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
    } else {
      g.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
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
