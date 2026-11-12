import { afterPaint, ambient, banner, burst, flash, floater, fly, hitStop, onFx, pointOf, punch, shake, zoom, type Target } from './fx.ts';

/** 안개섬 선술집 테마의 연출 배치. 효과음과 같은 순간에 불린다 */

const GOLD = ['#ffe2a0', '#e3c07a', '#fff4d0', '#c9973f'];
const BLOOD = ['#ff5a45', '#d8604f', '#ffb199', '#8f1d12'];
const MIST = ['rgba(180,220,214,0.5)', 'rgba(120,180,172,0.4)', 'rgba(230,240,236,0.45)'];
const CARD_BACK = '<img src="/images/ui/back.jpg" alt="" />';

/** 카드를 뽑은 사람의 위치. 뽑은 뒤 넣거나 치울 때까지 기억한다 */
let actor: Target = null;
/** 이미 치운 장비 이름. 방금 치운 장비를 찾아내는 데 쓴다 */
const goneGear = new Set<string>();

function currentActor(): Target {
  return document.querySelector('.seat.turn .seat-portrait') ?? document.querySelector('.me-actions');
}

function slash(at: Target): void {
  const p = pointOf(at);
  if (!p) return;
  const el = document.createElement('div');
  el.className = 'fx-slash';
  el.style.left = `${p.x}px`;
  el.style.top = `${p.y}px`;
  document.querySelector('.fx-layer')?.append(el);
  setTimeout(() => el.remove(), 520);
}

function coins(): void {
  for (let i = 0; i < 4; i++) {
    setTimeout(() => {
      burst({ x: innerWidth * 0.12, y: innerHeight + 10 }, { count: 26, colors: GOLD, shape: ['rect', 'dot'], angle: -68, spread: 34, speed: [700, 1250], gravity: 1300, life: [1.2, 2.1], size: [5, 11], drag: 0.5 });
      burst({ x: innerWidth * 0.88, y: innerHeight + 10 }, { count: 26, colors: GOLD, shape: ['rect', 'dot'], angle: -112, spread: 34, speed: [700, 1250], gravity: 1300, life: [1.2, 2.1], size: [5, 11], drag: 0.5 });
    }, i * 260);
  }
}

function handle(name: string): void {
  if (name.startsWith('round:')) {
    banner(`${name.slice(6)}라운드`, { sub: '누가 끝까지 버틸까', tone: 'gold', ms: 1300 });
    goneGear.clear();
    return;
  }
  switch (name) {
    case 'draw': {
      actor = currentActor();
      fly('.pile:not(.dungeon) .pile-stack', actor, { className: 'fx-card', html: CARD_BACK, ms: 460, arc: 60 });
      punch('.pile:not(.dungeon) .pile-stack', 0.92, 380);
      break;
    }
    case 'place': {
      const pile = '.pile.dungeon .pile-stack';
      fly(actor ?? currentActor(), pile, {
        className: 'fx-card',
        html: CARD_BACK,
        ms: 480,
        arc: 90,
        onArrive: (to) => {
          punch(pile, 1.12, 520);
          shake(3, 220);
          burst(to, { count: 14, colors: MIST, shape: 'glow', speed: [40, 190], gravity: -30, life: [0.5, 1], size: [6, 14], drag: 3 });
        },
      });
      break;
    }
    case 'gear':
      afterPaint(() => {
        for (const el of document.querySelectorAll('.gear.gone')) {
          const key = el.querySelector('.gear-name')?.textContent ?? '';
          if (goneGear.has(key)) continue;
          goneGear.add(key);
          punch(el, 0.8, 600);
          burst(el, { count: 22, colors: GOLD, shape: ['spark', 'rect'], speed: [160, 520], gravity: 900, life: [0.4, 0.9], size: [3, 7] });
          floater(el, '장비 제거', 'bad');
        }
        punch('.explorer-hero .hp b', 1.5, 600);
      });
      shake(4, 260);
      break;
    case 'pass': {
      const who = currentActor();
      burst(who, { count: 16, colors: MIST, shape: 'glow', speed: [30, 160], gravity: -40, life: [0.6, 1.2], size: [8, 16], drag: 2.5 });
      floater(who, '패스', 'muted');
      break;
    }
    case 'enter':
      // 로비에서 누르는 시작 버튼도 같은 소리를 쓴다. 그때는 장면 전환이 대신한다
      if (document.querySelector('.lobby')) break;
      banner('던전 돌파', { sub: '남은 장비만 믿고 들어간다', tone: 'gold', ms: 1500 });
      flash('#000', 700, 0.85);
      break;
    case 'flip':
      afterPaint(() => {
        zoom('.spot .mcard', 1.06, 620);
        burst('.spot .mcard', { count: 12, colors: MIST, shape: 'glow', speed: [60, 220], gravity: -20, life: [0.4, 0.9], size: [6, 12], drag: 3 });
      });
      break;
    case 'hit': {
      const card = '.spot .mcard';
      hitStop(90);
      shake(13, 460);
      flash('#c81e14', 320, 0.4);
      burst(card, { count: 30, colors: BLOOD, shape: ['spark', 'dot'], speed: [260, 780], gravity: 700, life: [0.35, 0.8], size: [3, 8] });
      floater('.hearts', document.querySelector('.spot .stamp')?.textContent ?? '', 'bad big');
      punch('.hearts', 1.25, 600);
      break;
    }
    case 'slain': {
      const card = '.spot .mcard';
      hitStop(70);
      slash(card);
      flash('#fff', 220, 0.55);
      shake(6, 300);
      burst(card, { count: 34, colors: GOLD, shape: ['spark', 'ring'], speed: [300, 900], gravity: 300, life: [0.35, 0.75], size: [3, 9] });
      break;
    }
    case 'evade':
      burst('.spot .mcard', { count: 40, colors: MIST, shape: 'glow', speed: [60, 380], gravity: -60, life: [0.8, 1.6], size: [14, 34], drag: 2.2, scatter: 40 });
      break;
    case 'revive':
      flash('#7fd08a', 420, 0.35);
      burst('.hearts', { count: 30, colors: ['#7fd08a', '#d4ffd9', '#4fb3a5'], shape: ['ring', 'dot'], speed: [80, 360], gravity: -260, life: [0.6, 1.3], size: [4, 10] });
      floater('.hearts', '부활!', 'good big');
      punch('.hearts', 1.4, 700);
      break;
    case 'dead':
      hitStop(150);
      shake(24, 760);
      flash('#c81e14', 620, 0.6);
      burst('.spot .mcard', { count: 60, colors: BLOOD, shape: ['spark', 'dot', 'ring'], speed: [300, 1100], gravity: 800, life: [0.5, 1.2], size: [3, 10] });
      break;
    case 'success':
      banner('돌파 성공', { sub: '보물 +1', tone: 'gold', ms: 1700 });
      flash('#ffe2a0', 500, 0.45);
      coins();
      break;
    case 'fail':
      banner('돌파 실패', { sub: '상처 +1', tone: 'blood', ms: 1700 });
      break;
    case 'gameover':
      coins();
      setTimeout(coins, 1300);
      break;
    case 'chat':
      afterPaint(() => {
        const last = document.querySelector('.chat-log .chat-msg:last-of-type');
        if (last) punch(last, 1.04, 380);
      });
      break;
  }
}

let installed = false;

/** 앱 시작 때 한 번 부른다 */
export function installFx(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  onFx(handle);
  // 선술집 공기 중에 떠다니는 금빛 먼지
  ambient({ rate: 5, colors: ['rgba(255,226,160,0.55)', 'rgba(227,192,122,0.4)'], shape: 'glow', speed: [4, 22], gravity: -10, life: [5, 9], size: [1.2, 3], drag: 0, sway: 18 });
  // 눌리는 모든 버튼에서 작은 불티가 튄다
  document.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element | null)?.closest?.('button:not(:disabled)');
    if (btn) burst({ x: e.clientX, y: e.clientY }, { count: 7, colors: GOLD, shape: 'spark', speed: [90, 260], gravity: 500, life: [0.25, 0.5], size: [2, 4] });
  });
}
