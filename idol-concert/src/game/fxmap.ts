import { afterPaint, ambient, banner, burst, flash, floater, fly, hitStop, onFx, punch, shake, zoom, type Target } from './fx.ts';

/** 백스테이지와 라이브 무대 테마의 연출 배치. 효과음과 같은 순간에 불린다 */

const POP = ['#ff5fa2', '#ffd23f', '#4fd6a6', '#6cc4ff', '#b49cff', '#ff9a6b', '#ffffff'];
const PINK = ['#ff5fa2', '#ff9ac6', '#ffd6e8', '#e83f87'];
const LEMON = ['#ffd23f', '#fff1a8', '#ffffff', '#ff9a6b'];
const MINT = ['#4fd6a6', '#b6f5df', '#6cc4ff', '#ffffff'];
const NOISE = ['#3a2148', '#ff3b5c', '#6f5480', '#ffffff'];
const CUE = '<b>♪</b>';

/** 큐를 확인한 사람의 위치. 확인한 뒤 넣거나 지원을 뺄 때까지 기억한다 */
let actor: Target = null;
/** 이미 뺀 지원. 방금 뺀 것을 찾아내는 데 쓴다 */
const goneSupport = new Set<Element>();

function currentActor(): Target {
  return document.querySelector('.member.turn .member-card') ?? document.querySelector('.dock');
}

function cannons(colors: string[], rounds = 3): void {
  for (let i = 0; i < rounds; i++) {
    setTimeout(() => {
      burst({ x: innerWidth * 0.08, y: innerHeight + 10 }, { count: 34, colors, shape: ['rect', 'dot'], angle: -64, spread: 38, speed: [760, 1400], gravity: 1000, life: [1.5, 2.6], size: [6, 13], drag: 0.6, sway: 70 });
      burst({ x: innerWidth * 0.92, y: innerHeight + 10 }, { count: 34, colors, shape: ['rect', 'dot'], angle: -116, spread: 38, speed: [760, 1400], gravity: 1000, life: [1.5, 2.6], size: [6, 13], drag: 0.6, sway: 70 });
    }, i * 280);
  }
}

/** 객석 전체에서 펜라이트가 일렁인다 */
function penlights(colors: string[], count = 60): void {
  burst({ x: innerWidth / 2, y: innerHeight * 0.95 }, { count, colors, shape: 'glow', angle: -90, spread: 150, speed: [120, 520], gravity: -40, life: [0.9, 1.8], size: [4, 10], drag: 1.6, scatter: innerWidth * 0.45 });
}

const nowTrack = '.stage-track.now';

function accident(big: boolean): void {
  hitStop(big ? 150 : 90);
  shake(big ? 24 : 13, big ? 760 : 460);
  flash('#ff3b5c', big ? 620 : 320, big ? 0.5 : 0.34);
  burst(nowTrack, { count: big ? 64 : 30, colors: NOISE, shape: ['spark', 'rect', 'ring'], speed: [260, big ? 1100 : 760], gravity: 700, life: [0.4, 1.1], size: [3, 10] });
  punch('.stage-meters', 1.1, 600);
}

function handle(name: string): void {
  if (name.startsWith('round:')) {
    banner(`${name.slice(6)}번째 공연`, { sub: 'ENCORE MEETING · 누가 무대에 설까', tone: 'pink', ms: 1400 });
    return;
  }
  switch (name) {
    case 'cue':
      actor = currentActor();
      fly('.deck-stack', actor, { className: 'fx-cue', html: CUE, ms: 460, arc: 60 });
      punch('.deck-stack', 0.92, 380);
      break;
    case 'add':
      fly(actor ?? currentActor(), '.setlist', {
        className: 'fx-cue',
        html: CUE,
        ms: 480,
        arc: 90,
        onArrive: () =>
          afterPaint(() => {
            const row = document.querySelector('.setlist .track:last-child');
            punch(row ?? '.setlist', 1.08, 520);
            burst(row ?? '.setlist', { count: 16, colors: PINK, shape: ['dot', 'ring'], speed: [80, 320], gravity: 200, life: [0.4, 0.9], size: [3, 8] });
          }),
      });
      break;
    case 'drop':
      afterPaint(() => {
        const now = new Set(document.querySelectorAll('.support.gone'));
        for (const el of goneSupport) if (!now.has(el)) goneSupport.delete(el);
        for (const el of now) {
          if (goneSupport.has(el)) continue;
          goneSupport.add(el);
          punch(el, 0.82, 600);
          burst(el, { count: 22, colors: [...PINK, ...LEMON], shape: ['rect', 'spark'], speed: [140, 480], gravity: 900, life: [0.4, 0.9], size: [3, 8] });
          floater(el, '지원 취소', 'bad');
        }
      });
      shake(4, 240);
      break;
    case 'yield': {
      const who = currentActor();
      floater(who, '양보할게~', 'muted');
      burst(who, { count: 12, colors: ['rgba(180,156,255,0.6)', 'rgba(255,255,255,0.6)'], shape: 'glow', speed: [20, 130], gravity: -50, life: [0.7, 1.3], size: [8, 16], drag: 2 });
      break;
    }
    case 'call':
      // 로비의 시작 버튼도 같은 소리를 쓴다. 그때는 장면 전환이 대신한다
      if (document.querySelector('.lobby')) break;
      banner('SHOW TIME', { sub: '앵콜까지, 라이브로', tone: 'pink', ms: 1900 });
      flash('#fff', 700, 0.8);
      penlights(POP, 80);
      break;
    case 'encore':
      banner('앵콜!', { sub: 'ENCORE · 마지막 곡 +2', tone: 'lemon', ms: 1200 });
      penlights(LEMON, 90);
      shake(5, 500);
      break;
    case 'track':
      afterPaint(() => {
        zoom(nowTrack, 1.05, 620);
        burst(nowTrack, { count: 14, colors: POP, shape: 'glow', speed: [60, 260], gravity: -40, life: [0.4, 0.9], size: [4, 9], drag: 2 });
      });
      break;
    case 'blocked':
      flash('#4fd6a6', 260, 0.3);
      burst(nowTrack, { count: 30, colors: MINT, shape: ['ring', 'spark', 'dot'], speed: [200, 640], gravity: 200, life: [0.4, 0.9], size: [3, 9] });
      floater(nowTrack, '완벽 커버!', 'good');
      break;
    case 'boost':
    case 'guest':
      flash('#ffd23f', 320, 0.35);
      burst(nowTrack, { count: 36, colors: LEMON, shape: ['spark', 'rect', 'ring'], speed: [200, 720], gravity: 400, life: [0.5, 1.1], size: [3, 9] });
      penlights(LEMON, 40);
      break;
    case 'hit':
      accident(false);
      break;
    case 'howl':
      accident(false);
      // 하울링은 화면이 한 번 더 찢어지듯 떤다
      setTimeout(() => shake(9, 300), 240);
      break;
    case 'down':
      accident(true);
      break;
    case 'cheer':
      penlights(POP, 50);
      break;
    case 'success':
      banner('ENCORE CLEAR', { sub: '앵콜 성공 · 별 +1', tone: 'pink', ms: 1700 });
      flash('#fff', 500, 0.5);
      cannons(POP);
      break;
    case 'fail':
      banner('무대 사고', { sub: '직캠 조회수가 오르는 중…', tone: 'noise', ms: 1700 });
      break;
    case 'tour':
      cannons(POP, 4);
      setTimeout(() => cannons(POP, 3), 1500);
      penlights(POP, 90);
      break;
    case 'chat':
      afterPaint(() => {
        const last = document.querySelector('.phone-list .msg:last-of-type .msg-text');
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
  // 대기실 조명 아래 반짝이는 글리터
  ambient({ rate: 6, colors: ['rgba(255,95,162,0.5)', 'rgba(255,210,63,0.5)', 'rgba(108,196,255,0.45)', 'rgba(255,255,255,0.7)'], shape: 'glow', speed: [4, 24], gravity: -12, life: [4, 8], size: [1.2, 3], drag: 0, sway: 20 });
  // 눌리는 버튼마다 별가루가 튄다
  document.addEventListener('pointerdown', (e) => {
    const btn = (e.target as Element | null)?.closest?.('button:not(:disabled)');
    if (btn) burst({ x: e.clientX, y: e.clientY }, { count: 9, colors: POP, shape: ['dot', 'spark'], speed: [90, 280], gravity: 400, life: [0.3, 0.6], size: [2, 5] });
  });
}
