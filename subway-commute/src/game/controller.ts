import { botBid, botCard, estimateSuccess } from '../shared/bot.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE, pickLine, type Emotion, type LineKey } from '../shared/characters.ts';
import {
  addToRoute,
  createGame,
  draw,
  dropGear,
  settleCommute,
  takeLeave,
  type GameState,
  type Seat,
} from '../shared/engine.ts';
import type { AiReply, AiRequest, ChatLine, TableView } from '../shared/protocol.ts';
import { GEARS, THREATS, simulateCommute, type CommuteCardEvent, type GearId, type ThreatId } from '../shared/rules.ts';
import { aiMode, askAi, type AiMode } from './api.ts';
import { announce, play, setBgm, setRumble, type Sfx, type Voice } from './sound.ts';
import { GUIDE_TURNS, TUTORIAL_STEPS, tutorialDeck, type CoachExpect } from './tutorial.ts';

export interface ChatMsg {
  id: number;
  /** -1이면 진행 알림 */
  seat: number;
  name: string;
  text: string;
  emotion?: Emotion;
  /** 단톡 안 읽음 숫자 (시간이 지나면 0) */
  unread: number;
}

export interface RunView {
  /** 지금까지 보여 준 사건 수 */
  revealed: number;
  finished: boolean;
  /** 사람이 직접 넘기는 중 */
  manual: boolean;
  /** 클릭을 기다리는 중 */
  waiting: boolean;
}

/** 화면 연출을 깨우는 일회성 신호 */
export interface Fx {
  id: number;
  kind: 'draw' | 'place' | 'drop' | 'leave' | 'round';
  seat: number;
  gear?: GearId;
}

export interface Snapshot {
  game: GameState;
  human: number;
  chat: ChatMsg[];
  /** 자리별 지금 표정 */
  faces: Record<number, Emotion | undefined>;
  thinking: number | null;
  peeking: number | null;
  run: RunView | null;
  awaitingContinue: boolean;
  aiMode: AiMode;
  odds: number;
  tutorialStep: number;
  tutorialDone: boolean;
  fx: Fx | null;
}

/** 역에 들어선 뒤 제보가 공개되기까지 (ms). 화면 연출과 효과음이 같은 값을 쓴다 */
export const REVEAL_MS = 900;
/** 신도림은 풀스크린 타이포가 먼저 지나간다 */
export const BOSS_REVEAL_MS = 3000;
/** 공개 뒤 "자리 났다!"까지 */
export const SEAT_MS = 900;

export type Demo = 'prep' | 'card' | 'run' | 'boss' | 'taxi' | 'win' | 'fail' | 'over';

const OUTCOME_SFX: Record<CommuteCardEvent['outcome'], Sfx> = {
  blocked: 'block',
  hit: 'hit',
  bonus: 'bonus',
  taxi: 'taxi',
  down: 'hit',
  late: 'delayHit',
};

const CARD_VOICE: Partial<Record<ThreatId, Voice>> = {
  sindorim: 'sindorim',
  delay: 'delay',
  door: 'door',
  skip: 'skip',
  express: 'express',
};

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
  private readonly demo: Demo | null;
  private readonly demoAt: number;
  /** 출근길 데모는 화면만 띄우고 진행하지 않는다 */
  private readonly frozen: boolean;
  private guideTurn = 0;
  private started = false;

  constructor(
    seats: Seat[],
    opts: { pace?: number; rng?: () => number; tutorial?: boolean; demo?: Demo | null; demoAt?: number } = {},
  ) {
    this.pace = opts.pace ?? 1;
    this.rng = opts.rng ?? Math.random;
    this.tutorial = opts.tutorial ?? false;
    this.demo = opts.demo ?? null;
    this.demoAt = opts.demoAt ?? 0;
    this.frozen = this.demo !== null && this.demo !== 'prep' && this.demo !== 'card' && this.demoAt >= 0;
    const game = createGame(seats, this.rng);
    const human = seats.findIndex((s) => s.charId === null);
    if (this.tutorial) {
      // 안내 문구와 맞도록 확인하는 제보와 시작 순서를 고정한다
      game.deck = tutorialDeck();
      game.turn = human;
    }
    this.snap = {
      game,
      human,
      chat: [],
      faces: {},
      thinking: null,
      peeking: null,
      run: null,
      awaitingContinue: false,
      aiMode: aiMode(),
      odds: 1,
      tutorialStep: this.tutorial ? 0 : -1,
      tutorialDone: false,
      fx: null,
    };
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  getSnapshot = (): Snapshot => this.snap;

  dispose(): void {
    this.disposed = true;
    setRumble(false);
  }

  start(): void {
    // 개발 모드(StrictMode)는 effect를 정리했다가 다시 실행하므로, 두 번째 start는 이어서 진행만 한다
    this.disposed = false;
    if (this.started) {
      if (this.frozen) return;
      if (!this.tutorial || this.snap.game.turn !== this.snap.human) void this.pump();
      return;
    }
    this.started = true;
    const g = this.snap.game;
    setBgm('lobby');
    if (this.demo) {
      this.startDemo(this.demo);
      if (!this.frozen && this.snap.game.phase === 'commute') void this.pump();
      return;
    }
    this.emit('round', g.turn);
    if (this.tutorial) {
      this.system('연습 판을 시작합니다. 전날 밤 22:40');
      const guide = this.guideSeat();
      setTimeout(() => this.say(guide, '연습 판이니까 편하게 하세용~ 제가 옆에서 알려드릴게요!', 'happy'), 500 * this.pace);
      return;
    }
    this.system(`전날 밤 22:40 · 1번째 판. ${subj(g.players[g.turn].name)} 먼저 시작합니다.`);
    g.players.forEach((p, seat) => {
      if (p.charId) setTimeout(() => this.sayCanned(seat, 'greet'), 500 + seat * 900 * this.pace);
    });
    void this.pump();
  }

  private guideSeat(): number {
    return this.snap.game.players.findIndex((p) => p.charId === TUTORIAL_GUIDE);
  }

  // ───────────── 사람의 행동 ─────────────

  private isHumanTurn(): boolean {
    const g = this.snap.game;
    return g.phase === 'prep' && g.turn === this.snap.human && !this.pumping && !this.frozen;
  }

  canAct(): boolean {
    return this.isHumanTurn();
  }

  private coachAllows(kind: CoachExpect, gear?: GearId): boolean {
    if (!this.tutorial) return true;
    const step = TUTORIAL_STEPS[this.snap.tutorialStep];
    return step?.expect === kind && (kind !== 'drop' || step.gear === gear);
  }

  /** 튜토리얼에서 지금 이 준비물을 뺄 수 있는가 (화면에서 버튼을 잠글 때 쓴다) */
  canDrop(gear: GearId): boolean {
    return this.isHumanTurn() && this.snap.game.pending !== null && this.coachAllows('drop', gear);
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

  humanLeave(): void {
    if (this.tutorial || !this.isHumanTurn() || this.snap.game.pending) return;
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(takeLeave(this.snap.game));
    play('leave');
    this.emit('leave', this.snap.human);
    this.system(`${subj(name)} 내일 반차를 썼습니다.`);
    void this.afterHuman(`${subj(name)} "내일 반차 쓸게요" 하고 이번 판에서 빠졌다.`);
  }

  humanDraw(): void {
    if (!this.isHumanTurn() || this.snap.game.pending || !this.coachAllows('draw')) return;
    this.coachAdvance();
    this.apply(draw(this.snap.game));
    play('draw');
    this.emit('draw', this.snap.human);
  }

  humanAdd(): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('add')) return;
    this.coachAdvance();
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(addToRoute(this.snap.game));
    play('place');
    this.emit('place', this.snap.human);
    this.system(`${subj(name)} 제보 하나를 노선에 올렸습니다.`);
    void this.afterHuman(`${subj(name)} 출근길 제보를 하나 확인하고는 노선에 올렸다. 무슨 제보인지는 ${name}만 안다.`);
  }

  humanDrop(gear: GearId): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('drop', gear)) return;
    this.coachAdvance();
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(dropGear(this.snap.game, gear));
    play('drop');
    this.emit('drop', this.snap.human, gear);
    this.system(`${subj(name)} 제보를 묻으면서 [${GEARS[gear].short}]을 가방에서 뺐습니다.`);
    void this.afterHuman(
      `${subj(name)} 출근길 제보를 하나 확인하고는 묻으면서 ${GEARS[gear].name}을(를) 가방에서 뺐다. 이제 출근러는 그 준비물 없이 출근한다.`,
    );
  }

  /** 출근길에서 다음 역으로 넘기거나 결과 화면을 닫는다 */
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
        if (g.phase === 'commute') {
          await this.playCommute();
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

    if (botBid(this.snap.game, seat, char.courage, this.rng) === 'leave') {
      const line = this.ask(seat, { task: 'leave' });
      this.apply(takeLeave(this.snap.game));
      play('leave');
      this.emit('leave', seat);
      this.system(`${subj(player.name)} 내일 반차를 썼습니다.`);
      const reply = await line;
      if (this.disposed) return;
      this.set({ thinking: null });
      this.sayOrCanned(seat, reply, 'leave');
      await wait(900 * this.pace);
      await this.maybeReact(seat, `${subj(player.name)} "내일 반차 쓸게요" 하고 이번 판에서 빠졌다.`, 0.3);
      return;
    }

    this.apply(draw(this.snap.game));
    this.set({ peeking: seat });
    play('draw');
    this.emit('draw', seat);
    const card = this.snap.game.pending!;
    const plan = botCard(this.snap.game, seat, char.courage, this.rng, 0.25 + 0.5 * char.bluff);
    const choice = plan.choice;
    const [reply] = await Promise.all([
      this.ask(seat, {
        task: 'card',
        decision: { card, dropped: choice.action === 'drop' ? choice.gear : null, staying: plan.staying },
      }),
      wait(1300 * this.pace),
    ]);
    if (this.disposed) return;

    let event: string;
    if (choice.action === 'add') {
      this.apply(addToRoute(this.snap.game));
      play('place');
      this.emit('place', seat);
      this.system(`${subj(player.name)} 제보 하나를 노선에 올렸습니다.`);
      event = `${subj(player.name)} 출근길 제보를 확인하고는 노선에 올렸다. 무슨 제보인지는 ${player.name}만 안다.`;
    } else {
      this.apply(dropGear(this.snap.game, choice.gear));
      play('drop');
      this.emit('drop', seat, choice.gear);
      this.system(`${subj(player.name)} 제보를 묻으면서 [${GEARS[choice.gear].short}]을 가방에서 뺐습니다.`);
      event = `${subj(player.name)} 출근길 제보를 확인하고는 묻으면서 ${GEARS[choice.gear].name}을(를) 가방에서 뺐다.`;
    }
    this.set({ thinking: null, peeking: null });
    const said = this.sayOrCanned(seat, reply, choice.action === 'add' ? 'add' : 'drop');
    await wait(1100 * this.pace);
    await this.maybeReact(seat, `${event} 그러면서 단톡에 이렇게 보냈다: "${said}"`, 0.3);
  }

  /** 튜토리얼 안내 캐릭터는 정해진 대로 행동하고 말한다 (AI 호출 없음) */
  private async guideTurnStep(seat: number): Promise<void> {
    const name = this.snap.game.players[seat].name;
    const turn = GUIDE_TURNS[Math.min(this.guideTurn++, GUIDE_TURNS.length - 1)];
    await wait(900 * this.pace);
    if (this.disposed) return;
    if (turn.action === 'leave') {
      this.apply(takeLeave(this.snap.game));
      play('leave');
      this.emit('leave', seat);
      this.system(`${subj(name)} 내일 반차를 썼습니다.`);
    } else {
      this.apply(draw(this.snap.game));
      this.set({ peeking: seat });
      play('draw');
      this.emit('draw', seat);
      await wait(1300 * this.pace);
      if (this.disposed) return;
      if (turn.action === 'add') {
        this.apply(addToRoute(this.snap.game));
        play('place');
        this.emit('place', seat);
        this.system(`${subj(name)} 제보 하나를 노선에 올렸습니다.`);
      } else {
        this.apply(dropGear(this.snap.game, turn.gear!));
        play('drop');
        this.emit('drop', seat, turn.gear);
        this.system(`${subj(name)} 제보를 묻으면서 [${GEARS[turn.gear!].short}]을 가방에서 뺐습니다.`);
      }
    }
    this.set({ thinking: null, peeking: null });
    this.say(seat, turn.say, turn.action === 'leave' ? 'happy' : 'smug');
    await wait(1200 * this.pace);
  }

  private setRun(patch: Partial<RunView>): void {
    this.set({ run: { ...(this.snap.run ?? { revealed: 0, finished: false, manual: false, waiting: false }), ...patch } });
  }

  private async step(manual: boolean): Promise<void> {
    if (manual) {
      this.setRun({ waiting: true });
      await this.waitClick();
      this.setRun({ waiting: false });
    }
  }

  private async playCommute(): Promise<void> {
    const g = this.snap.game;
    const who = g.commuter!;
    const commuter = g.players[who];
    const run = g.run!;
    const manual = who === this.snap.human;

    this.system(`${subj(commuter.name)} 끝까지 버텼습니다. 내일 발표자 확정! ${g.route.length}개 역을 뚫고 9시까지 출근합니다.`);
    if (commuter.charId) this.sayCanned(who, 'enter');
    await wait(1400 * this.pace);
    if (this.disposed) return;
    setBgm('commute');
    play('doorChime');
    this.set({ run: { revealed: 0, finished: false, manual, waiting: false }, thinking: null, peeking: null });
    await wait(700 * this.pace);
    announce('depart');
    await wait(500 * this.pace);
    // 출발 전: 교통카드를 찍는다
    await this.step(manual);
    if (!manual) await wait(1500 * this.pace);
    if (this.disposed) return;
    play('tag');
    await wait(450 * this.pace);

    for (let i = 0; i < run.events.length; i++) {
      if (this.disposed) return;
      const ev = run.events[i];
      if (ev.type === 'depart') {
        play('doorChime');
        setTimeout(() => announce('doors'), 300 * this.pace);
        this.setRun({ revealed: i + 1 });
        setTimeout(() => setRumble(true), 900 * this.pace);
        await wait(1700 * this.pace);
        continue;
      }
      if (ev.type === 'arrive') {
        await wait(500 * this.pace);
        play('whoosh');
        this.setRun({ revealed: i + 1 });
        await wait(900 * this.pace);
        play('brake');
        setRumble(false);
        await wait(700 * this.pace);
        continue;
      }
      if (manual) await this.step(true);
      else await wait(1000 * this.pace);
      if (this.disposed) return;

      const boss = ev.card === 'sindorim';
      play('whoosh');
      this.setRun({ revealed: i + 1 });
      if (boss) {
        setTimeout(() => play('boss'), 350 * this.pace);
        setTimeout(() => announce('sindorim'), 500 * this.pace);
        setTimeout(() => play('slam'), 1250 * this.pace);
      } else {
        setTimeout(() => play('brake'), 250 * this.pace);
      }
      await wait((boss ? BOSS_REVEAL_MS : REVEAL_MS) * this.pace);
      if (this.disposed) return;
      play('flip');
      await wait(260 * this.pace);
      play(ev.outcome === 'hit' && ev.kind !== 'crowd' ? 'delayHit' : OUTCOME_SFX[ev.outcome]);
      const line = CARD_VOICE[ev.card];
      if (line && !boss && ev.outcome !== 'blocked') announce(line);
      if (ev.seated) {
        await wait(SEAT_MS * this.pace);
        play('seat');
      }
      await wait((ev.outcome === 'taxi' ? 1900 : 1150) * this.pace);
    }

    if (this.disposed) return;
    await wait(300 * this.pace);
    setRumble(false);
    this.setRun({ finished: true });
    const last = [...run.events].reverse().find((e): e is CommuteCardEvent => e.type === 'card');
    const lateFail = !run.success && last?.outcome === 'late';
    play('doorsMove');
    announce(run.success ? 'arrive' : lateFail ? 'late' : 'doors');
    setTimeout(() => play('stamp'), 1100 * this.pace);
    setTimeout(() => play(run.success ? 'success' : 'fail'), 1250 * this.pace);
    const summary = run.success
      ? `${subj(commuter.name)} 출근길을 뚫고 9시 전에 도착해 칼출근 도장을 받았다! 남은 기력 ${run.finalStamina}, 여유 ${run.finalSlack}분.`
      : `${subj(commuter.name)} ${last ? `${last.station}역에서 ${THREATS[last.card].name}에 걸려 ` : ''}${lateFail ? '지각했다' : '탈진해 쓰러졌다'}. 지각 도장 하나.`;
    this.system(
      run.success
        ? `${commuter.name} 정시 출근! 칼출근 도장 +1`
        : `${commuter.name} ${lateFail ? '지각' : '탈진'}… 지각 도장 +1`,
    );

    if (this.tutorial) {
      this.sayCanned(this.guideSeat(), run.success ? 'otherSuccess' : 'otherFail');
    } else {
      const downAt = !run.success && last ? last.no - 1 : -1;
      const placedBy = downAt >= 0 ? g.routeBy[downAt] : null;
      await this.commuteReactions(who, summary, run.success, placedBy);
    }

    this.set({ awaitingContinue: true });
    await this.waitClick();
    if (this.disposed) return;

    if (this.tutorial) {
      setBgm('lobby');
      this.set({ awaitingContinue: false, tutorialDone: true });
      return;
    }

    const next = settleCommute(this.snap.game, this.rng);
    this.set({ game: next, run: null, awaitingContinue: false, odds: 1 });
    if (next.phase === 'gameOver') {
      setBgm('victory');
      const winner = next.players[next.winner!];
      this.system(`${subj(winner.name)} 「이달의 우수사원」! 최종 우승입니다.`);
      if (winner.charId) this.sayCanned(next.winner!, 'win');
      return;
    }
    setBgm('lobby');
    if (next.players[who].out) {
      this.system(`${josa(commuter.name, '은', '는')} 지각 도장 2개로 「시말서」, 탈락했습니다.`);
      if (commuter.charId) this.sayCanned(who, 'out');
    }
    this.emit('round', next.turn);
    this.system(`${next.round}번째 판. 다시 전날 밤입니다. ${subj(next.players[next.turn].name)} 먼저 시작합니다.`);
  }

  private async commuteReactions(who: number, summary: string, success: boolean, placedBy: number | null): Promise<void> {
    const g = this.snap.game;
    const jobs: Promise<void>[] = [];
    if (g.players[who].charId) {
      jobs.push(this.react(who, `네가 직접 출근길에 올랐다. 결과: ${summary}`, success ? 'success' : 'fail'));
    }
    const others = this.aiSeats().filter((s) => s !== who);
    const gloater = placedBy !== null && others.includes(placedBy) ? placedBy : this.pickWeighted(others);
    if (gloater !== null) {
      const extra = gloater === placedBy ? ' 마지막에 출근러를 무너뜨린 그 제보는 바로 네가 노선에 올린 것이다.' : '';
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
    if (this.tutorial || this.snap.game.phase !== 'prep' || aiMode() === 'offline') return;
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
      this.say(this.guideSeat(), '오 잘하시는데요! 본 게임에선 다들 훨씬 능청스럽게 받아칠 거예용 ㅋㅋ', 'happy');
      return;
    }
    if (this.chatBusy) return;
    this.chatBusy = true;
    try {
      const seats = this.aiSeats();
      const named = seats.filter((s) => {
        const p = this.snap.game.players[s];
        const c = CHARACTER_BY_ID[p.charId!];
        return text.includes(p.name) || text.includes(c.nick) || text.includes(c.rank);
      });
      const first = named[0] ?? this.pickWeighted(seats);
      if (first === null) return;
      const event = `${subj(name)} 단톡에 이렇게 보냈다: "${text}"`;
      await this.react(first, event, null);
      const rest = seats.filter((s) => s !== first);
      if (rest.length && this.rng() < 0.35) {
        await wait(500 * this.pace);
        const second = this.pickWeighted(rest)!;
        await this.react(second, `${event} (방금 ${this.snap.game.players[first].name}도 답했다)`, null);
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
      seats: g.players.map((p) => ({ name: p.name, wins: p.wins, fails: p.fails, out: p.out, away: p.away })),
      routeCount: g.route.length,
      deckCount: g.deck.length,
      gear: g.gear,
      removed: g.removed.map((r) => ({ gear: r.gear, by: g.players[r.by].name })),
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

  private system(text: string): void {
    this.pushChat({ seat: -1, name: '', text });
  }

  private pushChat(msg: Omit<ChatMsg, 'id' | 'unread'>): number {
    const id = this.nextId++;
    // 단톡의 안 읽음 숫자: 나를 뺀 남아 있는 사람 수에서 시작해 곧 사라진다
    const present = this.snap.game.players.filter((p, i) => !p.away && i !== msg.seat).length;
    const unread = msg.seat < 0 ? 0 : Math.max(0, present - 1);
    this.set({ chat: [...this.snap.chat.slice(-120), { ...msg, id, unread }] });
    if (unread > 0) {
      setTimeout(() => {
        this.set({ chat: this.snap.chat.map((m) => (m.id === id ? { ...m, unread: 0 } : m)) });
      }, 1600 + this.rng() * 2400);
    }
    return id;
  }

  private emit(kind: Fx['kind'], seat: number, gear?: GearId): void {
    this.set({ fx: { id: this.nextId++, kind, seat, gear } });
  }

  private apply(game: GameState): void {
    const odds = game.phase === 'prep' ? estimateSuccess(game, this.snap.human, this.rng, { samples: 200 }) : this.snap.odds;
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

  // ───────────── 개발용 화면 확인 (?demo=...) ─────────────

  /** 게임 중간 상태를 바로 띄운다. 준비 단계 데모는 거기서부터 실제로 이어서 할 수 있고, 출근길 데모는 화면만 확인한다 */
  private startDemo(demo: Demo): void {
    const g = structuredClone(this.snap.game);
    const human = this.snap.human;
    const others = g.players.map((_, i) => i).filter((i) => i !== human);
    const by = (i: number) => others[i % others.length];
    g.route = ['backpack', 'gate', 'manspread', 'delay'];
    g.routeBy = [by(0), human, by(1), by(2)];
    g.players[human].placed = ['gate'];
    g.gear = ['coffee', 'earphone', 'card', 'taxi'];
    g.removed = [
      { gear: 'frontpack', by: by(1) },
      { gear: 'app', by: by(0) },
    ];
    g.deck = g.deck.slice(0, 9);
    g.players[by(0)].wins = 1;
    g.players[by(1)].fails = 1;
    if (others.length > 2) g.players[by(2)].away = true;
    g.turn = human;
    g.round = 2;
    const chat: ChatMsg[] = [
      { id: 9001, seat: -1, name: '', text: '2번째 판. 다시 전날 밤입니다.', unread: 0 },
      { id: 9002, seat: by(0), name: g.players[by(0)].name, text: '별거 아닌 걸 올렸네. 나 때는 이런 건 일도 아니었어.', emotion: 'smug', unread: 1 },
      { id: 9003, seat: human, name: g.players[human].name, text: '부장님 그 말씀 어제도 하셨는데요', unread: 0 },
      { id: 9004, seat: by(1), name: g.players[by(1)].name, text: '이건 빼는 게 합리적입니다. 앞으로 메기 뺐습니다.', emotion: 'calm', unread: 0 },
      { id: 9005, seat: -1, name: '', text: `${subj(g.players[by(1)].name)} 제보를 묻으면서 [앞으로 메기]를 가방에서 뺐습니다.`, unread: 0 },
    ];
    const faces = { [by(0)]: 'smug' as Emotion, [by(1)]: 'calm' as Emotion };
    if (demo === 'prep' || demo === 'card') {
      if (demo === 'card') g.pending = 'stairs';
      this.set({ game: g, chat, faces, odds: 0.62 });
      return;
    }
    if (demo === 'over') {
      g.phase = 'gameOver';
      g.winner = by(0);
      g.players[by(0)].wins = 2;
      this.set({ game: g, chat, faces });
      return;
    }
    const routes: Record<string, ThreatId[]> = {
      run: ['backpack', 'gate', 'manspread', 'delay', 'stairs', 'seat'],
      boss: ['backpack', 'gate', 'sindorim', 'delay'],
      taxi: ['gate', 'manspread', 'skip', 'delay'],
      win: ['backpack', 'gate', 'manspread'],
      fail: ['stairs', 'delay', 'door', 'gate'],
    };
    g.route = routes[demo];
    g.routeBy = g.route.map((_, i) => (i % 2 ? human : by(i)));
    if (demo === 'taxi' || demo === 'win') g.gear = ['coffee', 'earphone', 'card', 'frontpack', 'taxi'];
    if (demo === 'fail') g.gear = ['coffee', 'earphone', 'frontpack'];
    g.phase = 'commute';
    g.commuter = demo === 'boss' ? by(0) : human;
    g.run = simulateCommute(g.route, g.gear);
    if (this.demoAt < 0) {
      // at=live: 출근길을 처음부터 실제 속도로 재생한다
      this.set({ game: g, chat, faces });
      return;
    }
    const total = g.run.events.length;
    const ends = demo === 'win' || demo === 'fail';
    const revealed = ends ? total : Math.min(total, this.demoAt || 3);
    this.set({
      game: g,
      chat,
      faces,
      run: { revealed, finished: ends, manual: g.commuter === human, waiting: !ends },
      awaitingContinue: ends,
    });
  }
}
