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
  /** 지도에 늘 떠다니는 입자: 중력 없이 제 빠르기로 흐르며 살랑거린다 */
  float?: boolean;
  /** 둥근 점(눈, 물보라). glow 면 은은하게 깜빡이며 빛난다(햇살 먼지, 반딧불) */
  dot?: boolean;
  glow?: boolean;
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
    if (p.float) p.vx += Math.sin(p.life * 2.2 + p.size) * 18 * dt;
    else {
      p.vy += (p.petal ? 60 : p.light ? 110 : 260) * dt;
      if (p.light) p.vx += Math.sin(p.life * 7 + p.spin) * 26 * dt;
      p.vx *= 0.99;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const fade = 1 - p.life / p.max;
    // 떠다니는 입자는 스르르 나타났다 사라지고, 빛나는 것은 깜빡인다
    g.globalAlpha = p.float ? Math.min(1, p.life * 2, fade * 2) * (p.glow ? 0.55 + 0.45 * Math.sin(p.life * 4 + p.size) : 0.9) : Math.min(1, fade * 1.6);
    g.fillStyle = p.color;
    g.save();
    g.translate(p.x, p.y);
    g.rotate(p.spin * p.life);
    if (p.dot) {
      if (p.glow) {
        g.shadowColor = p.color;
        g.shadowBlur = p.size * 3;
      }
      g.beginPath();
      g.arc(0, 0, p.size / 2, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    } else if (p.petal) {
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

export type AmbientKind = "petal" | "leaf" | "snow" | "mote" | "spray" | "firefly";
// [색, 내려오는 빠르기, 옆으로 흔들리는 폭, 크기, 수명(초), 모양, 뿌리는 간격(ms)]
const AMBIENT: { [kind in AmbientKind]: { colors: string[]; fall: [number, number]; drift: number; size: [number, number]; life: [number, number]; shape: "petal" | "dot" | "glow"; every: number } } = {
  petal: { colors: ["#ffc9d9", "#ffe3ec", "#ffd89a", "#fff4d6"], fall: [40, 120], drift: 70, size: [4, 9], life: [3.5, 6], shape: "petal", every: 420 },
  leaf: { colors: ["#f08a3c", "#e2553a", "#f5c04a", "#c96a2b"], fall: [50, 130], drift: 110, size: [5, 10], life: [3.5, 6], shape: "petal", every: 460 },
  snow: { colors: ["#ffffff", "#eef6ff", "#dcecff"], fall: [30, 90], drift: 40, size: [3, 7], life: [5, 8], shape: "dot", every: 240 },
  mote: { colors: ["#fff3b0", "#ffe27a", "#fffbe0"], fall: [-22, 14], drift: 26, size: [2, 5], life: [3, 5.5], shape: "glow", every: 380 },
  spray: { colors: ["#ffffff", "#d6f3ff", "#b9e6fb"], fall: [-70, -20], drift: 90, size: [2, 6], life: [1.8, 3.2], shape: "dot", every: 300 },
  firefly: { colors: ["#fff59a", "#d8ff8a", "#ffe9a8"], fall: [-18, 18], drift: 34, size: [3, 6], life: [3.5, 6], shape: "glow", every: 520 },
};

function drift(kind: AmbientKind): void {
  const a = AMBIENT[kind];
  const between = ([lo, hi]: [number, number]) => lo + Math.random() * (hi - lo);
  // 내려오는 것은 위에서, 떠오르거나 떠다니는 것은 화면 안 아무 데서나 나타난다
  const falls = a.fall[0] > 0;
  particles.push({
    x: Math.random() * innerWidth,
    y: falls ? -20 - Math.random() * 60 : kind === "spray" ? innerHeight * (0.35 + Math.random() * 0.65) : Math.random() * innerHeight,
    vx: (Math.random() - 0.5) * a.drift,
    vy: between(a.fall),
    life: 0,
    max: between(a.life),
    size: between(a.size),
    color: a.colors[Math.floor(Math.random() * a.colors.length)],
    spin: a.shape === "petal" ? (Math.random() - 0.5) * 6 : 0,
    petal: a.shape === "petal",
    float: true,
    dot: a.shape !== "petal",
    glow: a.shape === "glow",
  });
  start();
}

let ambientTimer = 0;
/** 타이틀·지도에 늘 흩날리는 것. 지도는 위인마다 다르다(꽃잎, 낙엽, 눈, 햇살 먼지, 물보라, 반딧불). 판 안에서는 끈다. */
export function ambient(kind: AmbientKind | null): void {
  clearInterval(ambientTimer);
  ambientTimer = 0;
  if (kind && !reduced) ambientTimer = window.setInterval(() => !document.hidden && particles.length < 70 && drift(kind), AMBIENT[kind].every);
}
