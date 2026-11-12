import { botBid, botCard, estimateSuccess } from '../shared/bot.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE, pickLine, type Emotion, type LineKey } from '../shared/characters.ts';
import { addToPile, canBurn, createGame, draw, dropArt, fold, settleRaid, type GameState, type Seat } from '../shared/engine.ts';
import type { AiReply, AiRequest, ChatLine, TableView } from '../shared/protocol.ts';
import { ARTS, FOES, PLUM_HEAL, type ArtId, type RaidEvent } from '../shared/rules.ts';
import { aiMode, askAi, type AiMode } from './api.ts';
import { announce, play, setBgm, type Sfx } from './sound.ts';
import { GUIDE_TURNS, TUTORIAL_STEPS, tutorialDeck, type CoachExpect } from './tutorial.ts';

export interface ChatMsg {
  id: number;
  /** -1이면 진행 알림 */
  seat: number;
  name: string;
  text: string;
  emotion?: Emotion;
}

/**
 * 잠입 연출의 박자.
 * intro: 잠입 개시 → stage: 관문 진입 → omen: 천마 강림 → enter: 적 등장 → tick: 중독 → resolve: 격돌 → plum: 매화검법
 */
export type RaidBeat = 'intro' | 'stage' | 'omen' | 'enter' | 'tick' | 'resolve' | 'plum';

export interface RaidView {
  /** 지금 보여 주는 사건의 번호 (-1이면 아직 시작 전) */
  index: number;
  beat: RaidBeat;
  finished: boolean;
  /** 사람이 직접 넘기는 중 */
  manual: boolean;
  /** 클릭을 기다리는 중 */
  waiting: boolean;
}

/** 탁자 위에서 방금 일어난 일. 화면이 이걸 보고 패를 날리고 불을 붙인다 */
export interface TableFx {
  id: number;
  kind: 'round' | 'draw' | 'add' | 'drop' | 'fold';
  seat: number;
  art?: ArtId;
}

export interface Snapshot {
  game: GameState;
  human: number;
  chat: ChatMsg[];
  /** 자리별 지금 표정 */
  faces: Record<number, Emotion | undefined>;
  /** 자리별 지금 떠 있는 말풍선 */
  bubbles: Record<number, ChatMsg | undefined>;
  thinking: number | null;
  peeking: number | null;
  raid: RaidView | null;
  fx: TableFx | null;
  awaitingContinue: boolean;
  aiMode: AiMode;
  odds: number;
  tutorialStep: number;
  tutorialDone: boolean;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 받침 유무에 맞춰 조사를 붙인다 */
export function josa(word: string, withBatchim: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (has ? withBatchim : without);
}

/** 주격 조사. 사람 이름이 '나'면 '내가'로 쓴다 */
export function subj(name: string): string {
  return name === '나' ? '내가' : josa(name, '이', '가');
}

const ROUND_NAMES = ['첫째', '둘째', '셋째', '넷째', '다섯째', '여섯째', '일곱째', '여덟째', '아홉째', '열째'];

export function roundName(n: number): string {
  return `${ROUND_NAMES[n - 1] ?? `${n}번째`} 판`;
}

export interface RaidHud {
  hp: number;
  poison: number;
  momentum: number;
  /** 이미 써 버린 이기어검 */
  swordUsed: boolean;
  /** 지금까지 지나온 살생부 자리 → 결과 */
  cleared: Record<number, 'slain' | 'passed' | 'down'>;
}

/** 지금 박자까지 반영한 상태창 수치. 피해는 격돌(resolve) 박자에, 매화검법 회복은 plum 박자에 들어간다 */
export function raidHud(events: readonly RaidEvent[], view: Pick<RaidView, 'index' | 'beat'>, startHp: number): RaidHud {
  const hud: RaidHud = { hp: startHp, poison: 0, momentum: 0, swordUsed: false, cleared: {} };
  for (let i = 0; i <= view.index && i < events.length; i++) {
    const ev = events[i];
    const current = i === view.index;
    if (ev.type === 'stage') {
      hud.hp = ev.hp;
      continue;
    }
    if (current && (view.beat === 'enter' || view.beat === 'omen')) break;
    if (current && view.beat === 'tick') {
      hud.hp -= ev.poisonTick;
      break;
    }
    hud.poison = ev.poison;
    if (ev.art === 'sword') hud.swordUsed = true;
    hud.cleared[ev.slot] = ev.outcome === 'down' ? 'down' : ev.outcome === 'slain' ? 'slain' : 'passed';
    if (current && view.beat === 'resolve' && ev.plum) {
      hud.hp = ev.hp - PLUM_HEAL;
      hud.momentum = 3;
    } else {
      hud.hp = ev.hp;
      hud.momentum = ev.momentum;
    }
  }
  return hud;
}

export class GameController {
  private snap: Snapshot;
  private listeners = new Set<() => void>();
  private nextId = 1;
  private pumping = false;
  private disposed = false;
  private clickWaiter: (() => void) | null = null;
  private chatBusy = false;
  private readonly pace: number;
  private readonly rng: () => number;
  private readonly tutorial: boolean;
  private guideTurn = 0;
  private started = false;

  constructor(seats: Seat[], opts: { pace?: number; rng?: () => number; tutorial?: boolean } = {}) {
    this.pace = opts.pace ?? 1;
    this.rng = opts.rng ?? Math.random;
    this.tutorial = opts.tutorial ?? false;
    const game = createGame(seats, this.rng);
    const human = seats.findIndex((s) => s.charId === null);
    if (this.tutorial) {
      // 안내 문구와 맞도록 뽑히는 밀서와 시작 순서를 고정한다
      game.deck = tutorialDeck();
      game.turn = human;
    }
    this.snap = {
      game,
      human,
      chat: [],
      faces: {},
      bubbles: {},
      thinking: null,
      peeking: null,
      raid: null,
      fx: null,
      awaitingContinue: false,
      aiMode: aiMode(),
      odds: 1,
      tutorialStep: this.tutorial ? 0 : -1,
      tutorialDone: false,
    };
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): Snapshot => this.snap;

  /** 개발용: 화면 확인을 위해 판의 중간 상태를 그대로 올린다 (?demo=...) */
  loadDemo(patch: Partial<Snapshot>): void {
    this.started = true;
    this.set(patch);
  }

  dispose(): void {
    this.disposed = true;
  }

  start(): void {
    // 개발 모드(StrictMode)는 effect를 정리했다가 다시 실행하므로, 두 번째 start는 이어서 진행만 한다
    this.disposed = false;
    if (this.started) {
      if (!this.tutorial || this.snap.game.turn !== this.snap.human) void this.pump();
      return;
    }
    this.started = true;
    const g = this.snap.game;
    setBgm('inn');
    this.fx('round', g.turn);
    play('drum');
    if (this.tutorial) {
      this.system('연습 판을 시작합니다. 객잔 매화루, 술시(戌時).');
      const guide = this.guideSeat();
      setTimeout(() => this.say(guide, '연습 판이니까 편하게 하세요! 화산의 서하린이 옆에서 알려 드릴게요!', 'happy'), 500 * this.pace);
      return;
    }
    this.system(`${roundName(g.round)}. ${subj(g.players[g.turn].name)} 먼저 밀서를 뽑습니다.`);
    g.players.forEach((p, seat) => {
      if (p.charId) setTimeout(() => this.sayCanned(seat, 'greet'), 700 + seat * 900 * this.pace);
    });
    void this.pump();
  }

  private guideSeat(): number {
    return this.snap.game.players.findIndex((p) => p.charId === TUTORIAL_GUIDE);
  }

  // ───────────── 사람의 행동 ─────────────

  private isHumanTurn(): boolean {
    const g = this.snap.game;
    return g.phase === 'inn' && g.turn === this.snap.human && !this.pumping;
  }

  canAct(): boolean {
    return this.isHumanTurn();
  }

  private coachAllows(kind: CoachExpect, art?: ArtId): boolean {
    if (!this.tutorial) return true;
    const step = TUTORIAL_STEPS[this.snap.tutorialStep];
    return step?.expect === kind && (kind !== 'drop' || step.art === art);
  }

  private coachAdvance(): void {
    if (this.tutorial) this.set({ tutorialStep: this.snap.tutorialStep + 1 });
  }

  coachNext(): void {
    if (this.tutorial && TUTORIAL_STEPS[this.snap.tutorialStep]?.expect === 'next') {
      play('click');
      this.coachAdvance();
    }
  }

  humanFold(): void {
    if (this.tutorial || !this.isHumanTurn() || this.snap.game.pending) return;
    const human = this.snap.human;
    const name = this.snap.game.players[human].name;
    this.apply(fold(this.snap.game));
    this.fx('fold', human);
    play('fold');
    this.system(`${subj(name)} "이만 빠지겠소" 하고 물러났습니다.`);
    void this.afterHuman(`${subj(name)} "이만 빠지겠소" 하고 이번 판에서 빠졌다.`);
  }

  humanDraw(): void {
    if (!this.isHumanTurn() || this.snap.game.pending || !this.coachAllows('draw')) return;
    this.coachAdvance();
    this.apply(draw(this.snap.game));
    this.fx('draw', this.snap.human);
    play('draw');
  }

  humanAdd(): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('add')) return;
    this.coachAdvance();
    const human = this.snap.human;
    const name = this.snap.game.players[human].name;
    this.apply(addToPile(this.snap.game));
    this.fx('add', human);
    play('add');
    this.system(`${subj(name)} 밀서 한 장을 살생부에 올렸습니다.`);
    void this.afterHuman(`${subj(name)} 밀서를 한 장 뽑아 보고는 살생부에 올렸다. 무슨 밀서인지는 ${name}만 안다.`);
  }

  humanDrop(art: ArtId): void {
    const g = this.snap.game;
    if (!this.isHumanTurn() || !g.pending || !canBurn(g.pending) || !g.arts.includes(art) || !this.coachAllows('drop', art)) return;
    this.coachAdvance();
    const human = this.snap.human;
    const name = g.players[human].name;
    this.apply(dropArt(g, art));
    this.fx('drop', human, art);
    play('drop');
    setTimeout(() => play('burn'), 260 * this.pace);
    this.system(`${subj(name)} 밀서를 태우며 [${ARTS[art].short}]${pickEul(ARTS[art].short)} 내려놓았습니다.`);
    void this.afterHuman(
      `${subj(name)} 밀서를 한 장 뽑아 보고는 촛불에 태우면서 ${ARTS[art].name}을(를) 내려놓았다. 이제 잠입객은 그 무공 없이 총단에 들어간다.`,
    );
  }

  /** 잠입에서 다음으로 넘기거나 결과 화면을 닫는다 */
  advance(): void {
    this.clickWaiter?.();
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 200);
    if (!clean) return;
    const human = this.snap.human;
    const name = this.snap.game.players[human].name;
    this.pushChat({ seat: human, name, text: clean });
    play('chat');
    void this.replyToChat(name, clean);
  }

  // ───────────── 진행 ─────────────

  private async afterHuman(event: string): Promise<void> {
    this.pumping = true;
    this.set({});
    try {
      await wait(500 * this.pace);
      await this.maybeReact(this.snap.human, event, 0.55);
    } finally {
      this.pumping = false;
    }
    await this.pump();
  }

  private async pump(): Promise<void> {
    if (this.pumping) return;
    this.pumping = true;
    try {
      while (!this.disposed) {
        const g = this.snap.game;
        if (g.phase === 'gameOver' || this.snap.tutorialDone) break;
        if (g.phase === 'raid') {
          await this.playRaid();
          continue;
        }
        if (g.players[g.turn].charId === null) break;
        await this.aiTurn();
      }
    } finally {
      this.pumping = false;
      this.set({});
    }
  }

  private async aiTurn(): Promise<void> {
    const seat = this.snap.game.turn;
    const player = this.snap.game.players[seat];
    const char = CHARACTER_BY_ID[player.charId!];
    this.set({ thinking: seat });
    if (this.tutorial) return this.guideTurnStep(seat);

    await wait(800 * this.pace);
    if (this.disposed) return;

    if (botBid(this.snap.game, seat, char.courage, this.rng) === 'fold') {
      const line = this.ask(seat, { task: 'fold' });
      this.apply(fold(this.snap.game));
      this.fx('fold', seat);
      play('fold');
      this.system(`${subj(player.name)} "이만 빠지겠소" 하고 물러났습니다.`);
      const reply = await line;
      if (this.disposed) return;
      this.set({ thinking: null });
      this.sayOrCanned(seat, reply, 'fold');
      await wait(1000 * this.pace);
      await this.maybeReact(seat, `${subj(player.name)} "이만 빠지겠소" 하고 이번 판에서 빠졌다.`, 0.3);
      return;
    }

    this.apply(draw(this.snap.game));
    this.set({ peeking: seat });
    this.fx('draw', seat);
    play('draw');
    const card = this.snap.game.pending!;
    const plan = botCard(this.snap.game, seat, char.courage, this.rng, 0.25 + 0.5 * char.bluff);
    const choice = plan.choice;
    const [reply] = await Promise.all([
      this.ask(seat, {
        task: 'card',
        decision: { card, dropped: choice.action === 'drop' ? choice.art : null, staying: plan.staying },
      }),
      wait(1400 * this.pace),
    ]);
    if (this.disposed) return;

    let event: string;
    if (choice.action === 'add') {
      this.apply(addToPile(this.snap.game));
      this.fx('add', seat);
      play('add');
      this.system(`${subj(player.name)} 밀서 한 장을 살생부에 올렸습니다.`);
      event = `${subj(player.name)} 밀서를 뽑아 보고는 살생부에 올렸다. 무슨 밀서인지는 ${player.name}만 안다.`;
    } else {
      this.apply(dropArt(this.snap.game, choice.art));
      this.fx('drop', seat, choice.art);
      play('drop');
      setTimeout(() => play('burn'), 260 * this.pace);
      this.system(`${subj(player.name)} 밀서를 태우며 [${ARTS[choice.art].short}]${pickEul(ARTS[choice.art].short)} 내려놓았습니다.`);
      event = `${subj(player.name)} 밀서를 뽑아 보고는 촛불에 태우면서 ${ARTS[choice.art].name}을(를) 내려놓았다.`;
    }
    this.set({ thinking: null, peeking: null });
    const said = this.sayOrCanned(seat, reply, choice.action === 'add' ? 'add' : 'drop');
    await wait(1200 * this.pace);
    await this.maybeReact(seat, `${event} 그러면서 좌중에 이렇게 말했다: "${said}"`, 0.3);
  }

  /** 튜토리얼 안내 캐릭터는 정해진 대로 행동하고 말한다 (AI 호출 없음) */
  private async guideTurnStep(seat: number): Promise<void> {
    const name = this.snap.game.players[seat].name;
    const turn = GUIDE_TURNS[Math.min(this.guideTurn++, GUIDE_TURNS.length - 1)];
    await wait(900 * this.pace);
    if (this.disposed) return;
    if (turn.action === 'fold') {
      this.apply(fold(this.snap.game));
      this.fx('fold', seat);
      play('fold');
      this.system(`${subj(name)} "이만 빠지겠소" 하고 물러났습니다.`);
    } else {
      this.apply(draw(this.snap.game));
      this.set({ peeking: seat });
      this.fx('draw', seat);
      play('draw');
      await wait(1400 * this.pace);
      if (this.disposed) return;
      if (turn.action === 'add') {
        this.apply(addToPile(this.snap.game));
        this.fx('add', seat);
        play('add');
        this.system(`${subj(name)} 밀서 한 장을 살생부에 올렸습니다.`);
      } else {
        this.apply(dropArt(this.snap.game, turn.art!));
        this.fx('drop', seat, turn.art!);
        play('drop');
        this.system(`${subj(name)} 밀서를 태우며 [${ARTS[turn.art!].short}]${pickEul(ARTS[turn.art!].short)} 내려놓았습니다.`);
      }
    }
    this.set({ thinking: null, peeking: null });
    this.say(seat, turn.say, turn.action === 'fold' ? 'happy' : 'smug');
    await wait(1200 * this.pace);
  }

  private setRaid(patch: Partial<RaidView>): void {
    this.set({ raid: { ...(this.snap.raid ?? { index: -1, beat: 'intro', finished: false, manual: false, waiting: false }), ...patch } });
  }

  private async step(manual: boolean): Promise<void> {
    if (manual) {
      this.setRaid({ waiting: true });
      await this.waitClick();
      this.setRaid({ waiting: false });
    }
  }

  private async playRaid(): Promise<void> {
    const g = this.snap.game;
    const who = g.raider!;
    const raider = g.players[who];
    const raid = g.raid!;
    const manual = who === this.snap.human;
    const hasBoss = g.pile.includes('cheonma');

    this.system(`${subj(raider.name)} 끝까지 버텼습니다. 살생부(${g.pile.length}장)를 품고 마교 총단에 잠입합니다!`);
    if (raider.charId) this.sayCanned(who, 'enter');
    await wait(1600 * this.pace);
    if (this.disposed) return;

    // 잠입 개시: 검을 뽑고, 먹물이 화면을 덮는다
    setBgm('raid');
    play('unsheathe');
    this.set({ raid: { index: -1, beat: 'intro', finished: false, manual, waiting: false }, thinking: null, peeking: null, bubbles: {} });
    setTimeout(() => announce('start'), 500 * this.pace);
    await wait(2600 * this.pace);
    await this.step(manual);

    for (let i = 0; i < raid.events.length; i++) {
      if (this.disposed) return;
      const ev = raid.events[i];
      if (ev.type === 'stage') {
        play('drum');
        this.setRaid({ index: i, beat: 'stage' });
        if (ev.stage === 2) setTimeout(() => announce('inner'), 500 * this.pace);
        if (ev.stage === 3) {
          if (ev.empty) {
            setTimeout(() => announce('empty'), 700 * this.pace);
            setTimeout(() => play('boon'), 2400 * this.pace);
          } else {
            setBgm('boss');
          }
        }
        await wait((ev.stage === 3 && ev.empty ? 3400 : ev.stage === 2 ? 3000 : 2200) * this.pace);
        continue;
      }

      if (manual) await this.step(true);
      else await wait(700 * this.pace);

      if (ev.card === 'cheonma') {
        // 천마 강림: 화면 전체가 두 글자로 덮인다
        play('omen');
        this.setRaid({ index: i, beat: 'omen' });
        setTimeout(() => play('stamp'), 1200 * this.pace);
        setTimeout(() => play('stamp'), 2400 * this.pace);
        setTimeout(() => announce('cheonma'), 900 * this.pace);
        await wait(6800 * this.pace);
      }

      play('whoosh');
      this.setRaid({ index: i, beat: 'enter' });
      await wait(950 * this.pace);

      if (ev.poisonTick > 0) {
        play('poison');
        this.setRaid({ beat: 'tick' });
        await wait(800 * this.pace);
      }

      this.setRaid({ beat: 'resolve' });
      this.resolveSound(ev);
      const long = ev.art === 'sword' ? 2400 : ev.outcome === 'down' ? 1700 : 1150;
      if (ev.outcome === 'hit' && ev.hp <= 2) setTimeout(() => play('heart'), 500 * this.pace);
      await wait(long * this.pace);

      if (ev.plum) {
        play('plum');
        announce('plum');
        this.setRaid({ beat: 'plum' });
        await wait(1900 * this.pace);
      }
      if (ev.card === 'cheonma' && ev.outcome !== 'down') {
        announce('cheonmaLose');
        await wait(1500 * this.pace);
      }
    }

    await wait(500 * this.pace);
    this.setRaid({ finished: true });
    const last = [...raid.events].reverse().find((e) => e.type === 'foe');
    const fellToBoss = !raid.success && last?.type === 'foe' && last.card === 'cheonma';
    // 成·功 두 글자가 내려앉는 순간마다 도장 소리
    play('gong');
    setTimeout(() => play('stamp'), 430 * this.pace);
    setTimeout(() => play('stamp'), 690 * this.pace);
    setTimeout(() => play(raid.success ? 'success' : 'fail'), 900 * this.pace);
    setTimeout(() => announce(raid.success ? 'success' : fellToBoss ? 'cheonmaWin' : 'fail'), 1500 * this.pace);
    const downBy = last && last.type === 'foe' ? (last.byPoison ? '몸에 퍼진 독' : FOES[last.card].name) : '총단의 어둠';
    const summary = raid.success
      ? `${subj(raider.name)} 마교 총단을 뚫고 살아 돌아와 공적을 세웠다! 남은 기혈 ${raid.finalHp}.${hasBoss ? ' 천마까지 넘었다.' : ''}`
      : `${subj(raider.name)} ${downBy}에 쓰러져 잠입에 실패했다. 내상 하나.`;
    this.system(raid.success ? `${raider.name} 잠입 성공! 공적 +1` : `${raider.name} 잠입 실패… 내상 +1`);

    if (this.tutorial) {
      this.sayCanned(this.guideSeat(), raid.success ? 'otherSuccess' : 'otherFail');
    } else {
      let placedBy: number | null = null;
      if (!raid.success && last?.type === 'foe') placedBy = g.pileBy[last.slot] ?? null;
      await this.raidReactions(who, summary, raid.success, placedBy);
    }

    this.set({ awaitingContinue: true });
    await this.waitClick();
    if (this.disposed) return;

    if (this.tutorial) {
      setBgm('inn');
      this.set({ awaitingContinue: false, tutorialDone: true });
      return;
    }

    const next = settleRaid(this.snap.game, this.rng);
    this.set({ game: next, raid: null, awaitingContinue: false, odds: 1, bubbles: {} });
    if (next.phase === 'gameOver') {
      setBgm('victory');
      play('success');
      const winner = next.players[next.winner!];
      this.system(`${subj(winner.name)} 「강호제일」! 최종 우승입니다.`);
      if (winner.charId) this.sayCanned(next.winner!, 'win');
      return;
    }
    setBgm('inn');
    this.fx('round', next.turn);
    play('drum');
    if (next.players[who].out) {
      this.system(`${josa(raider.name, '은', '는')} 내상 둘로 「폐관 요양」, 탈락했습니다.`);
      if (raider.charId) this.sayCanned(who, 'out');
    }
    this.system(`${roundName(next.round)}. 객잔에 다시 술이 돕니다. ${subj(next.players[next.turn].name)} 먼저 밀서를 뽑습니다.`);
  }

  /** 격돌 순간의 소리. 화면의 임팩트 프레임과 같은 박자에 난다 */
  private resolveSound(ev: Extract<RaidEvent, { type: 'foe' }>): void {
    const at = (ms: number, name: Sfx) => setTimeout(() => play(name), ms * this.pace);
    if (ev.outcome === 'boon') return play('boon');
    if (ev.outcome === 'alarm') return play('alarm');
    if (ev.outcome === 'down') {
      play('hit');
      at(350, 'fail');
      return;
    }
    if (ev.outcome === 'slain') {
      if (ev.art === 'sword') {
        announce('sword');
        play('swordqi');
      } else if (ev.art === 'staff') play('staff');
      else play('deflect');
      return;
    }
    if (ev.outcome === 'graze') {
      play('block');
      return;
    }
    play('slash');
    at(120, 'hit');
  }

  private async raidReactions(who: number, summary: string, success: boolean, placedBy: number | null): Promise<void> {
    const g = this.snap.game;
    const jobs: Promise<void>[] = [];
    if (g.players[who].charId) {
      jobs.push(this.react(who, `네가 직접 잠입했다. 결과: ${summary}`, success ? 'success' : 'fail'));
    }
    const others = this.aiSeats().filter((s) => s !== who);
    const gloater = placedBy !== null && others.includes(placedBy) ? placedBy : this.pickWeighted(others);
    if (gloater !== null) {
      const extra = gloater === placedBy ? ' 마지막에 잠입객을 쓰러뜨린 그 적은 바로 네가 살생부에 올린 것이다.' : '';
      jobs.push(wait(1400 * this.pace).then(() => this.react(gloater, summary + extra, success ? 'otherSuccess' : 'otherFail')));
    }
    await Promise.all(jobs);
  }

  // ───────────── AI 대사 ─────────────

  private aiSeats(): number[] {
    return this.snap.game.players.map((p, i) => (p.charId && !p.out ? i : -1)).filter((i) => i >= 0);
  }

  private pickWeighted(seats: number[]): number | null {
    if (seats.length === 0) return null;
    const weights = seats.map((s) => CHARACTER_BY_ID[this.snap.game.players[s].charId!].chatty);
    let roll = this.rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < seats.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return seats[i];
    }
    return seats[seats.length - 1];
  }

  private async maybeReact(actor: number, event: string, chance: number): Promise<void> {
    if (this.tutorial || this.snap.game.phase !== 'inn' || aiMode() === 'offline') return;
    if (this.rng() > chance) return;
    const seat = this.pickWeighted(this.aiSeats().filter((s) => s !== actor));
    if (seat === null) return;
    await this.react(seat, event, null);
    await wait(700 * this.pace);
  }

  private async react(seat: number, event: string, fallback: LineKey | null): Promise<void> {
    this.set({ thinking: this.snap.thinking ?? seat });
    const reply = await this.ask(seat, { task: 'react', event });
    if (this.disposed) return;
    if (this.snap.thinking === seat) this.set({ thinking: null });
    if (reply?.say) this.say(seat, reply.say, reply.emotion);
    else if (fallback) this.sayCanned(seat, fallback);
  }

  private async replyToChat(name: string, text: string): Promise<void> {
    if (this.tutorial) {
      await wait(700 * this.pace);
      this.say(this.guideSeat(), '오, 말씀 잘하시네요! 진짜 판에서는 다들 훨씬 능청스럽게 받아칠 거예요, 헤헤.', 'happy');
      return;
    }
    if (this.chatBusy) return;
    this.chatBusy = true;
    try {
      const seats = this.aiSeats();
      const named = seats.filter((s) => {
        const p = this.snap.game.players[s];
        const c = CHARACTER_BY_ID[p.charId!];
        return text.includes(p.name) || text.includes(c.nick) || text.includes(c.title);
      });
      const first = named[0] ?? this.pickWeighted(seats);
      if (first === null) return;
      const event = `${subj(name)} 좌중에 이렇게 말했다: "${text}"`;
      await this.react(first, event, null);
      const rest = seats.filter((s) => s !== first);
      if (rest.length && this.rng() < 0.35) {
        await wait(500 * this.pace);
        const second = this.pickWeighted(rest)!;
        await this.react(second, `${event} (방금 ${this.snap.game.players[first].name}도 대꾸했다)`, null);
      }
    } finally {
      this.chatBusy = false;
    }
  }

  private viewFor(seat: number): TableView {
    const g = this.snap.game;
    const me = g.players[seat];
    return {
      round: g.round,
      me: seat,
      seats: g.players.map((p) => ({ name: p.name, wins: p.wins, fails: p.fails, out: p.out, folded: p.folded })),
      pileCount: g.pile.length,
      deckCount: g.deck.length,
      arts: g.arts,
      removed: g.removed.map((r) => ({ art: r.art, by: g.players[r.by].name })),
      myPlaced: me.placed,
      myDiscarded: me.discarded,
      odds: estimateSuccess(g, seat, this.rng, { samples: 150 }),
    };
  }

  private recentChat(): ChatLine[] {
    return this.snap.chat.slice(-14).map((m) => ({ name: m.seat < 0 ? '알림' : m.name, text: m.text }));
  }

  private async ask(seat: number, what: Pick<AiRequest, 'task' | 'decision' | 'event'>): Promise<AiReply | null> {
    const charId = this.snap.game.players[seat].charId!;
    const reply = await askAi({ charId, view: this.viewFor(seat), chat: this.recentChat(), ...what });
    if (aiMode() !== this.snap.aiMode) this.set({ aiMode: aiMode() });
    return reply;
  }

  private sayOrCanned(seat: number, reply: AiReply | null, key: LineKey): string {
    if (reply?.say) {
      this.say(seat, reply.say, reply.emotion);
      return reply.say;
    }
    return this.sayCanned(seat, key);
  }

  private sayCanned(seat: number, key: LineKey): string {
    const char = CHARACTER_BY_ID[this.snap.game.players[seat].charId!];
    const emotion: Emotion =
      key === 'success' || key === 'win' || key === 'otherSuccess'
        ? 'happy'
        : key === 'fail' || key === 'out'
          ? 'shock'
          : key === 'otherFail' || key === 'drop'
            ? 'smug'
            : 'calm';
    const text = pickLine(char, key, this.rng);
    this.say(seat, text, emotion);
    return text;
  }

  private say(seat: number, text: string, emotion: Emotion): void {
    if (this.disposed) return;
    const name = this.snap.game.players[seat].name;
    this.pushChat({ seat, name, text, emotion });
    play('chat');
    this.set({ faces: { ...this.snap.faces, [seat]: emotion } });
  }

  // ───────────── 상태 ─────────────

  private fx(kind: TableFx['kind'], seat: number, art?: ArtId): void {
    this.set({ fx: { id: this.nextId++, kind, seat, art } });
  }

  private system(text: string): void {
    this.pushChat({ seat: -1, name: '', text });
  }

  private pushChat(msg: Omit<ChatMsg, 'id'>): number {
    const id = this.nextId++;
    const full = { ...msg, id };
    const bubbles = msg.seat >= 0 ? { ...this.snap.bubbles, [msg.seat]: full } : this.snap.bubbles;
    this.set({ chat: [...this.snap.chat.slice(-120), full], bubbles });
    if (msg.seat >= 0) {
      // 말풍선은 읽을 만큼 떠 있다가 사라진다
      setTimeout(() => {
        if (this.snap.bubbles[msg.seat]?.id === id) this.set({ bubbles: { ...this.snap.bubbles, [msg.seat]: undefined } });
      }, 4200 + msg.text.length * 55);
    }
    return id;
  }

  private apply(game: GameState): void {
    const odds = game.phase === 'inn' ? estimateSuccess(game, this.snap.human, this.rng, { samples: 200 }) : this.snap.odds;
    this.set({ game, odds });
  }

  private waitClick(): Promise<void> {
    return new Promise((resolve) => {
      this.clickWaiter = () => {
        this.clickWaiter = null;
        resolve();
      };
    });
  }

  private set(patch: Partial<Snapshot>): void {
    this.snap = { ...this.snap, ...patch };
    for (const fn of this.listeners) fn();
  }
}

/** 목적격 조사만 돌려준다 */
function pickEul(word: string): string {
  return josa(word, '을', '를').slice(word.length);
}
