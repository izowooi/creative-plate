import { afterPaint, ambient, banner, burst, flash, floater, fly, hitStop, onFx, punch, shake, zoom, type Target } from './fx.ts';

/** 수능 전날 밤과 시험장 테마의 연출 배치. 효과음과 같은 순간에 불린다 */

const PAPER = ['#f3efe6', '#e7e1d3', '#ffffff', '#cfc8b8'];
const GRAPHITE = ['#3a3d42', '#6b6f76', '#1f1d1a', '#9aa4ae'];
const OMR = ['#c8263a', '#ef5b5b', '#ff9a9a', '#7d1422'];
const LAMP = ['#f2c27a', '#ffe2ad', '#d99a3d', '#fff4dc'];
const STAMP_BLUE = ['#2a5db0', '#6f9be6', '#bcd3ff'];
const CHALK = ['rgba(232,239,230,0.7)', 'rgba(255,255,255,0.55)', 'rgba(200,214,204,0.5)'];
const SLIP = '<i></i><i></i><i></i>';

/** 문제를 뽑은 사람의 위치. 뽑은 뒤 넣거나 버릴 때까지 기억한다 */
let actor: Target = null;
/** 이미 가방에서 뺀 준비물. 방금 뺀 것을 찾아내는 데 쓴다 */
const goneGear = new Set<Element>();
/** 문항을 펼친 뒤 아직 결과음이 나지 않았는가. 'fail'은 문항 결과와 최종 결과 양쪽에 쓰인다 */
let awaitingOutcome = false;

function currentActor(): Target {
  return document.querySelector('.mini-ticket.turn .mini-photo') ?? document.querySelector('.my-zone');
}

function confetti(colors: string[]): void {
  for (let i = 0; i < 3; i++) {
    setTimeout(() => {
      burst({ x: innerWidth * 0.1, y: innerHeight + 10 }, { count: 30, colors, shape: 'rect', angle: -66, spread: 36, speed: [700, 1300], gravity: 1100, life: [1.4, 2.4], size: [6, 12], drag: 0.6, sway: 60 });
      burst({ x: innerWidth * 0.9, y: innerHeight + 10 }, { count: 30, colors, shape: 'rect', angle: -114, spread: 36, speed: [700, 1300], gravity: 1100, life: [1.4, 2.4], size: [6, 12], drag: 0.6, sway: 60 });
    }, i * 300);
  }
}

function mentalHit(big: boolean): void {
  const q = '.question';
  hitStop(big ? 150 : 90);
  shake(big ? 22 : 12, big ? 720 : 440);
  flash('#c8263a', big ? 600 : 320, big ? 0.55 : 0.38);
  burst(q, { count: big ? 60 : 28, colors: [...OMR, ...GRAPHITE], shape: ['spark', 'rect', 'dot'], speed: [240, big ? 1000 : 720], gravity: 800, life: [0.4, 1], size: [3, 9] });
  floater('.ecg-head b', document.querySelector('.question .q-head em')?.textContent?.replace(/[^\d]/g, '').replace(/^/, '−') ?? '', 'bad big');
  punch('.ecg', 1.06, 600);
}

function handle(name: string): void {
  const [kind, arg] = name.split(':');
  switch (kind) {
    case 'round':
      banner(`${arg}번째 밤`, { sub: 'D-1 · 23:40 · 아무도 안 잔다', tone: 'chalk', ms: 1400 });
      return;
    case 'exam':
      banner('실전', { sub: '11월 셋째 주 목요일 · 08:10 입실', tone: 'chalk', ms: 1700 });
      flash('#000', 800, 0.85);
      return;
    case 'period':
      banner(`${arg}교시`, { sub: '시험지를 넘기십시오', tone: 'chalk', ms: 1300 });
      burst({ x: innerWidth / 2, y: innerHeight * 0.42 }, { count: 36, colors: CHALK, shape: 'glow', speed: [40, 320], gravity: 60, life: [0.8, 1.6], size: [4, 12], drag: 2.4, scatter: 160 });
      return;
    case 'break':
      if (Number(arg) > 0) {
        afterPaint(() => {
          floater('.ecg-head b', `+${arg}`, 'good big');
          punch('.ecg', 1.08, 700);
          burst('.ecg-head b', { count: 22, colors: ['#6fcf97', '#d4ffe4', ...LAMP], shape: ['ring', 'dot'], speed: [70, 300], gravity: -220, life: [0.6, 1.3], size: [4, 9] });
        });
      }
      return;
  }
  switch (name) {
    case 'draw':
      actor = currentActor();
      fly('.deck-pile .index-cards', actor, { className: 'fx-slip', html: SLIP, ms: 460, arc: 60 });
      punch('.deck-pile .index-cards', 0.93, 380);
      break;
    case 'place': {
      const pile = '.paper-pile .paper-stack';
      fly(actor ?? currentActor(), pile, {
        className: 'fx-slip',
        html: SLIP,
        ms: 480,
        arc: 90,
        onArrive: (to) => {
          punch(pile, 1.1, 520);
          shake(3, 200);
          burst(to, { count: 12, colors: PAPER, shape: 'rect', speed: [80, 300], gravity: 500, life: [0.4, 0.9], size: [3, 7] });
        },
      });
      break;
    }
    case 'drop':
      afterPaint(() => {
        const now = new Set(document.querySelectorAll('.gear.gone'));
        for (const el of goneGear) if (!now.has(el)) goneGear.delete(el);
        for (const el of now) {
          if (goneGear.has(el)) continue;
          goneGear.add(el);
          punch(el, 0.82, 600);
          burst(el, { count: 20, colors: [...PAPER, ...LAMP], shape: ['rect', 'spark'], speed: [140, 480], gravity: 900, life: [0.4, 0.9], size: [3, 7] });
          floater(el, '가방에서 뺌', 'bad');
        }
        punch('.mental-num', 1.4, 600);
      });
      shake(4, 240);
      break;
    case 'sleep': {
      const who = currentActor();
      floater(who, '💤 먼저 잘게', 'muted');
      burst(who, { count: 10, colors: ['rgba(160,190,230,0.5)', 'rgba(220,230,250,0.4)'], shape: 'glow', speed: [20, 110], gravity: -50, life: [0.8, 1.5], size: [8, 16], drag: 2 });
      break;
    }
    case 'flip':
      awaitingOutcome = true;
      afterPaint(() => {
        zoom('.question', 1.05, 620);
        burst('.question', { count: 10, colors: PAPER, shape: 'rect', speed: [80, 260], gravity: 400, life: [0.4, 0.8], size: [3, 6] });
      });
      break;
    case 'roll':
      afterPaint(() => punch('.pencil-roll', 1.12, 600));
      break;
    case 'hit':
      awaitingOutcome = false;
      mentalHit(false);
      break;
    case 'block':
      awaitingOutcome = false;
      flash('#2a5db0', 260, 0.3);
      burst('.question', { count: 26, colors: STAMP_BLUE, shape: ['ring', 'spark'], speed: [200, 620], gravity: 200, life: [0.35, 0.8], size: [3, 9] });
      punch('.result-stamp', 1.3, 600);
      break;
    case 'lucky':
      awaitingOutcome = false;
      flash('#f2c27a', 320, 0.35);
      burst('.question', { count: 34, colors: LAMP, shape: ['spark', 'rect', 'ring'], speed: [200, 700], gravity: 500, life: [0.5, 1.1], size: [3, 9] });
      punch('.result-stamp', 1.3, 600);
      break;
    case 'heart':
      flash('#ef5b5b', 520, 0.2);
      setTimeout(() => flash('#ef5b5b', 520, 0.16), 420);
      punch('.ecg .heart', 1.8, 500);
      break;
    case 'stamp':
      hitStop(80);
      shake(10, 360);
      burst('.big-stamp', { count: 30, colors: document.querySelector('.big-stamp.pass') ? STAMP_BLUE : OMR, shape: ['dot', 'ring'], speed: [120, 520], gravity: 300, life: [0.4, 0.9], size: [3, 9] });
      break;
    case 'success':
      banner('실전 통과', { sub: '합격 도장 +1', tone: 'lamp', ms: 1600 });
      confetti([...PAPER, ...LAMP, '#6fcf97']);
      break;
    case 'fail':
      if (awaitingOutcome) {
        awaitingOutcome = false;
        mentalHit(true);
        break;
      }
      banner('멘탈 붕괴', { sub: '재수 도장 +1', tone: 'omr', ms: 1600 });
      break;
    case 'gameover':
      confetti([...PAPER, ...LAMP, ...STAMP_BLUE]);
      setTimeout(() => confetti([...PAPER, ...LAMP]), 1400);
      break;
    case 'chat':
      afterPaint(() => {
        const last = document.querySelector('.phone-list .msg:last-of-type .bubble');
        if (last) punch(last, 1.06, 400);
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
  // 스탠드 불빛 속에 떠다니는 먼지
  ambient({ rate: 4, colors: ['rgba(242,194,122,0.5)', 'rgba(255,244,220,0.35)'], shape: 'glow', speed: [3, 18], gravity: -6, life: [5, 9], size: [1, 2.6], drag: 0, sway: 14 });
  // 눌리는 버튼마다 연필 가루가 튄다
  document.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element | null)?.closest?.('button:not(:disabled)');
    if (btn) burst({ x: e.clientX, y: e.clientY }, { count: 7, colors: [...GRAPHITE, ...LAMP], shape: 'spark', speed: [90, 260], gravity: 500, life: [0.25, 0.5], size: [2, 4] });
  });
}
