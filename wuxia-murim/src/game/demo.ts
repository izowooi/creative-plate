// 개발용 화면 확인: ?demo=lobby|inn|pending|intro|stage|enter|tick|raid|hit|sword|plum|omen|boss|empty|down|done|over 로 판의 중간 상태를 바로 띄운다
import { CHARACTER_BY_ID } from '../shared/characters.ts';
import { createGame, mulberry32, type Seat } from '../shared/engine.ts';
import { simulateRaid, type ArtId, type FoeId } from '../shared/rules.ts';
import { GameController, type RaidView, type Snapshot } from './controller.ts';

export const DEMO_SEATS: Seat[] = [
  { name: '나', charId: null },
  ...['hwi', 'chaeryeon', 'manseok'].map((id) => ({ name: CHARACTER_BY_ID[id].name, charId: id })),
];

export function demoKind(): string | null {
  if (typeof window === 'undefined') return null;
  return new URLSearchParams(window.location.search).get('demo');
}

export function demoController(kind: string): GameController {
  const c = new GameController(DEMO_SEATS, { pace: 1, rng: mulberry32(7) });
  const g = createGame(DEMO_SEATS, mulberry32(7));
  const pile: FoeId[] = ['cultist', 'ronin', 'assassin', 'guard', 'guardian', 'cheonma'];
  const arts: ArtId[] = ['vajra', 'antidote', 'staff', 'sword'];
  g.pile = kind === 'inn' || kind === 'pending' ? pile.slice(0, 4) : kind === 'empty' ? pile.slice(0, 5) : pile;
  g.pileBy = [1, 0, 2, 3, 0, 1].slice(0, g.pile.length);
  g.players[0].placed = ['ronin', 'guardian'].slice(0, kind === 'inn' || kind === 'pending' ? 1 : 2) as FoeId[];
  g.arts = kind === 'down' ? ['antidote', 'staff'] : arts;
  g.removed = [
    { art: 'aegis', by: 2 },
    { art: 'silk', by: 1 },
  ];
  g.deck = g.deck.slice(0, 9);
  g.turn = 0;
  g.players[1].wins = 1;
  g.players[3].fails = 1;
  g.players[2].folded = kind !== 'inn' && kind !== 'pending';
  g.round = 3;
  const patch: Partial<Snapshot> = { game: g, odds: 0.58 };
  const say = (seat: number, text: string, id: number) => ({ id, seat, name: g.players[seat].name, text, emotion: 'smug' as const });
  const chat = [
    { id: 1, seat: -1, name: '', text: '셋째 판. 남궁휘가 먼저 밀서를 뽑습니다.' },
    say(1, '올렸다. 하찮은 놈이더군.', 2),
    { id: 3, seat: -1, name: '', text: '당채련이 밀서를 태우며 [호신강기]를 내려놓았습니다.' },
    say(2, '이 무공은 없어도 되지요? 믿으셔요, 후후.', 4),
    say(3, '오, 올렸습니다요. 아, 아마 괜찮을 겁니다…', 5),
  ];
  patch.chat = chat;
  patch.faces = { 1: 'smug', 2: 'smug', 3: 'nervous' };
  patch.bubbles = { 2: chat[3], 3: chat[4] };

  if (kind === 'pending') g.pending = 'bloodsword';
  if (kind === 'over') {
    g.phase = 'gameOver';
    g.winner = 0;
    g.players[0].wins = 2;
  }
  const raidAt: Record<string, Pick<RaidView, 'beat'> & { foe?: number; finished?: boolean }> = {
    raid: { beat: 'resolve', foe: 2 },
    hit: { beat: 'resolve', foe: 3 },
    empty: { beat: 'stage' },
    enter: { beat: 'enter', foe: 3 },
    tick: { beat: 'tick', foe: 3 },
    stage: { beat: 'stage' },
    sword: { beat: 'resolve', foe: 5 },
    plum: { beat: 'plum', foe: 5 },
    omen: { beat: 'omen', foe: 6 },
    boss: { beat: 'enter', foe: 6 },
    down: { beat: 'resolve', foe: 99 },
    done: { beat: 'resolve', foe: 99, finished: true },
    intro: { beat: 'intro' },
  };
  const at = raidAt[kind];
  if (at) {
    g.phase = 'raid';
    g.raider = 0;
    g.raid = simulateRaid(g.pile, g.arts);
    const ev = g.raid.events;
    let index = -1;
    if (at.beat === 'stage') index = ev.findIndex((e) => e.type === 'stage' && e.stage === (kind === 'empty' ? 3 : 2));
    else if (at.foe) {
      const foes = ev.map((e, i) => (e.type === 'foe' ? i : -1)).filter((i) => i >= 0);
      index = foes[Math.min(at.foe, foes.length) - 1];
    }
    patch.raid = { index, beat: at.beat, finished: at.finished ?? false, manual: true, waiting: kind === 'intro' };
    patch.awaitingContinue = at.finished ?? false;
    patch.bubbles = {};
  }
  c.loadDemo(patch);
  return c;
}

/** 개발용: ?demo=...&at=1500 이면 모든 CSS 애니메이션을 그 시각(ms)에 멈춰 세운다. 연출의 한 프레임을 스크린샷으로 확인할 때 쓴다 */
export function freezeAnimationsForDemo(): void {
  const at = Number(new URLSearchParams(window.location.search).get('at'));
  if (!Number.isFinite(at) || at <= 0) return;
  const freeze = () => {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = at;
    }
  };
  setTimeout(freeze, 400);
  setTimeout(freeze, 1200);
}
