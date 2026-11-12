import { botBid, botCard, estimateSuccess } from '../shared/bot.ts';
import { CHARACTER_BY_ID, TUTORIAL_GUIDE, pickLine, type Emotion, type LineKey } from '../shared/characters.ts';
import { addToPaper, createGame, draw, dropGear, settleExam, sleep as goSleep, type GameState, type Seat } from '../shared/engine.ts';
import type { AiReply, AiRequest, ChatLine, TableView } from '../shared/protocol.ts';
import { GEARS, THREATS, type CardOutcome, type GearId } from '../shared/rules.ts';
import { aiMode, askAi, type AiMode } from './api.ts';
import { emitFx } from './fx.ts';
import { announce, play, setBgm, type Sfx } from './sound.ts';
import { GUIDE_TURNS, TUTORIAL_FIX, TUTORIAL_STEPS, tutorialDeck, type CoachExpect } from './tutorial.ts';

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

export interface ExamView {
  /** 지금까지 보여 준 사건 수 */
  revealed: number;
  finished: boolean;
  /** 사람이 직접 넘기는 중 */
  manual: boolean;
  /** 클릭을 기다리는 중 */
  waiting: boolean;
}

export interface Snapshot {
  game: GameState;
  human: number;
  chat: ChatMsg[];
  /** 자리별 지금 표정 */
  faces: Record<number, Emotion | undefined>;
  thinking: number | null;
  peeking: number | null;
  exam: ExamView | null;
  awaitingContinue: boolean;
  aiMode: AiMode;
  odds: number;
  tutorialStep: number;
  tutorialDone: boolean;
}

const OUTCOME_SFX: Record<CardOutcome, Sfx> = {
  blocked: 'block',
  prayed: 'lucky',
  hit: 'hit',
  lucky: 'lucky',
  prayer: 'lucky',
  guessed: 'lucky',
  down: 'fail',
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
  private guideTurn = 0;
  private started = false;

  constructor(seats: Seat[], opts: { pace?: number; rng?: () => number; tutorial?: boolean } = {}) {
    this.pace = opts.pace ?? 1;
    this.rng = opts.rng ?? Math.random;
    this.tutorial = opts.tutorial ?? false;
    const game = createGame(seats, this.rng);
    const human = seats.findIndex((s) => s.charId === null);
    if (this.tutorial) {
      // 안내 문구와 맞도록 뽑히는 문제·시작 순서·실전 결과를 고정한다
      game.deck = tutorialDeck();
      game.turn = human;
      game.examFix = TUTORIAL_FIX;
    }
    this.snap = {
      game,
      human,
      chat: [],
      faces: {},
      thinking: null,
      peeking: null,
      exam: null,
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
    setBgm('lobby');
    if (this.tutorial) {
      this.system('연습 게임을 시작합니다. 23:40');
      const guide = this.guideSeat();
      setTimeout(() => this.say(guide, '연습 판이니까 편하게 해~ 반장이 옆에서 알려줄게!', 'happy'), 500 * this.pace);
      return;
    }
    setTimeout(() => {
      if (!this.disposed) emitFx('round:1');
    }, 600);
    this.system(`D-1 23:40 · 1번째 판. ${subj(g.players[g.turn].name)} 먼저 시작합니다.`);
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
    return g.phase === 'night' && g.turn === this.snap.human && !this.pumping;
  }

  canAct(): boolean {
    return this.isHumanTurn();
  }

  private coachAllows(kind: CoachExpect, gear?: GearId): boolean {
    if (!this.tutorial) return true;
    const step = TUTORIAL_STEPS[this.snap.tutorialStep];
    return step?.expect === kind && (kind !== 'drop' || step.gear === gear);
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

  humanSleep(): void {
    if (this.tutorial || !this.isHumanTurn() || this.snap.game.pending) return;
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(goSleep(this.snap.game));
    play('sleep');
    this.system(`${subj(name)} 먼저 잤습니다. 💤`);
    void this.afterHuman(`${subj(name)} "먼저 잘게" 하고 이번 판에서 빠졌다.`);
  }

  humanDraw(): void {
    if (!this.isHumanTurn() || this.snap.game.pending || !this.coachAllows('draw')) return;
    this.coachAdvance();
    this.apply(draw(this.snap.game));
    play('draw');
  }

  humanAdd(): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('add')) return;
    this.coachAdvance();
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(addToPaper(this.snap.game));
    play('place');
    this.system(`${subj(name)} 문제 하나를 시험지에 넣었습니다.`);
    void this.afterHuman(`${subj(name)} 예상 문제를 하나 뽑아 보고는 시험지에 넣었다. 무슨 문제인지는 ${name}만 안다.`);
  }

  humanDrop(gear: GearId): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('drop', gear)) return;
    this.coachAdvance();
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(dropGear(this.snap.game, gear));
    play('drop');
    this.system(`${subj(name)} 문제를 버리면서 [${GEARS[gear].short}]을 가방에서 뺐습니다.`);
    void this.afterHuman(
      `${subj(name)} 예상 문제를 하나 뽑아 보고는 버리면서 ${GEARS[gear].name}을(를) 가방에서 뺐다. 이제 수험생은 그 준비물 없이 시험을 본다.`,
    );
  }

  /** 실전에서 다음으로 넘기거나 결과 화면을 닫는다 */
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
        if (g.phase === 'exam') {
          await this.playExam();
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

    if (botBid(this.snap.game, seat, char.courage, this.rng) === 'sleep') {
      const line = this.ask(seat, { task: 'sleep' });
      this.apply(goSleep(this.snap.game));
      play('sleep');
      this.system(`${subj(player.name)} 먼저 잤습니다. 💤`);
      const reply = await line;
      if (this.disposed) return;
      this.set({ thinking: null });
      this.sayOrCanned(seat, reply, 'sleep');
      await wait(900 * this.pace);
      await this.maybeReact(seat, `${subj(player.name)} "먼저 잘게" 하고 이번 판에서 빠졌다.`, 0.3);
      return;
    }

    this.apply(draw(this.snap.game));
    this.set({ peeking: seat });
    play('draw');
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
      this.apply(addToPaper(this.snap.game));
      play('place');
      this.system(`${subj(player.name)} 문제 하나를 시험지에 넣었습니다.`);
      event = `${subj(player.name)} 예상 문제를 뽑아 보고는 시험지에 넣었다. 무슨 문제인지는 ${player.name}만 안다.`;
    } else {
      this.apply(dropGear(this.snap.game, choice.gear));
      play('drop');
      this.system(`${subj(player.name)} 문제를 버리면서 [${GEARS[choice.gear].short}]을 가방에서 뺐습니다.`);
      event = `${subj(player.name)} 예상 문제를 뽑아 보고는 버리면서 ${GEARS[choice.gear].name}을(를) 가방에서 뺐다.`;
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
    if (turn.action === 'sleep') {
      this.apply(goSleep(this.snap.game));
      play('sleep');
      this.system(`${subj(name)} 먼저 잤습니다. 💤`);
    } else {
      this.apply(draw(this.snap.game));
      this.set({ peeking: seat });
      play('draw');
      await wait(1300 * this.pace);
      if (this.disposed) return;
      if (turn.action === 'add') {
        this.apply(addToPaper(this.snap.game));
        play('place');
        this.system(`${subj(name)} 문제 하나를 시험지에 넣었습니다.`);
      } else {
        this.apply(dropGear(this.snap.game, turn.gear!));
        play('drop');
        this.system(`${subj(name)} 문제를 버리면서 [${GEARS[turn.gear!].short}]을 가방에서 뺐습니다.`);
      }
    }
    this.set({ thinking: null, peeking: null });
    this.say(seat, turn.say, turn.action === 'sleep' ? 'happy' : 'smug');
    await wait(1200 * this.pace);
  }

  private setExam(patch: Partial<ExamView>): void {
    this.set({ exam: { ...(this.snap.exam ?? { revealed: 0, finished: false, manual: false, waiting: false }), ...patch } });
  }

  private async step(manual: boolean): Promise<void> {
    if (manual) {
      this.setExam({ waiting: true });
      await this.waitClick();
      this.setExam({ waiting: false });
    }
  }

  private async playExam(): Promise<void> {
    const g = this.snap.game;
    const who = g.examinee!;
    const examinee = g.players[who];
    const exam = g.exam!;
    const manual = who === this.snap.human;

    this.system(`${subj(examinee.name)} 끝까지 버텼습니다. 내일의 시험지(${g.paper.length}문항)로 실전을 치릅니다!`);
    if (examinee.charId) this.sayCanned(who, 'enter');
    await wait(1400 * this.pace);
    setBgm('exam');
    this.set({ exam: { revealed: 0, finished: false, manual, waiting: false }, thinking: null, peeking: null });
    emitFx('exam');
    await wait(900 * this.pace);
    await this.step(manual);

    for (let i = 0; i < exam.events.length; i++) {
      if (this.disposed) return;
      const ev = exam.events[i];
      if (ev.type === 'period') {
        play('chime');
        await wait(1500 * this.pace);
        announce(`p${ev.period}`);
        this.setExam({ revealed: i + 1 });
        emitFx(`period:${ev.period}`);
        await wait(2600 * this.pace);
        continue;
      }
      if (ev.type === 'break') {
        play('chime');
        if (ev.lunch) setTimeout(() => announce('lunch'), 1400 * this.pace);
        this.setExam({ revealed: i + 1 });
        emitFx(`break:${ev.rest + ev.lunch}`);
        await wait((ev.lunch ? 3600 : 2200) * this.pace);
        continue;
      }
      if (manual) await this.step(true);
      else await wait(1100 * this.pace);
      play('flip');
      this.setExam({ revealed: i + 1 });
      if (ev.roll) {
        // 연필 굴리기 연출이 끝난 뒤에 결과음을 낸다
        play('roll');
        await wait(2100 * this.pace);
      } else {
        await wait(450 * this.pace);
      }
      play(OUTCOME_SFX[ev.outcome]);
      if (ev.outcome === 'hit' && ev.mental <= 2) setTimeout(() => play('heart'), 500 * this.pace);
      await wait(1100 * this.pace);
    }

    await wait(500 * this.pace);
    this.setExam({ finished: true });
    announce(exam.success ? 'end' : 'stop');
    setTimeout(() => play('stamp'), 900 * this.pace);
    play(exam.success ? 'success' : 'fail');
    const last = [...exam.events].reverse().find((e) => e.type === 'card');
    const summary = exam.success
      ? `${subj(examinee.name)} 실전을 무사히 통과해 합격 도장을 받았다! 남은 멘탈 ${exam.finalMental}.`
      : `${subj(examinee.name)} ${last && last.type === 'card' ? THREATS[last.card].name : '시험'}에 무너져 실전에 실패했다. 재수 도장 하나.`;
    this.system(exam.success ? `🎉 ${examinee.name} 실전 통과! 합격 도장 +1` : `📕 ${examinee.name} 실전 실패… 재수 도장 +1`);

    if (this.tutorial) {
      this.sayCanned(this.guideSeat(), exam.success ? 'otherSuccess' : 'otherFail');
    } else {
      const downAt = exam.events.findIndex((e) => e.type === 'card' && e.outcome === 'down');
      let placedBy: number | null = null;
      if (downAt >= 0) {
        const ev = exam.events[downAt];
        if (ev.type === 'card') {
          // 같은 문제가 두 장일 수 있으니, 놓인 순서상 해당 교시에서 그 카드를 넣은 사람 중 첫 번째로 본다
          const idx = g.paper.findIndex((c) => c === ev.card);
          placedBy = idx >= 0 ? g.paperBy[idx] : null;
        }
      }
      await this.examReactions(who, summary, exam.success, placedBy);
    }

    this.set({ awaitingContinue: true });
    await this.waitClick();
    if (this.disposed) return;

    if (this.tutorial) {
      setBgm('lobby');
      this.set({ awaitingContinue: false, tutorialDone: true });
      return;
    }

    const next = settleExam(this.snap.game, this.rng);
    this.set({ game: next, exam: null, awaitingContinue: false, odds: 1 });
    if (next.phase === 'gameOver') {
      setBgm('victory');
      emitFx('gameover');
      const winner = next.players[next.winner!];
      this.system(`🌸 ${subj(winner.name)} 「수능 대박」! 최종 우승입니다.`);
      if (winner.charId) this.sayCanned(next.winner!, 'win');
      return;
    }
    setBgm('lobby');
    if (next.players[who].out) {
      this.system(`${josa(examinee.name, '은', '는')} 재수 도장 2개로 「재수 확정」, 탈락했습니다.`);
      if (examinee.charId) this.sayCanned(who, 'out');
    }
    emitFx(`round:${next.round}`);
    this.system(`${next.round}번째 판. 다시 밤이 깊어 갑니다. ${subj(next.players[next.turn].name)} 먼저 시작합니다.`);
  }

  private async examReactions(who: number, summary: string, success: boolean, placedBy: number | null): Promise<void> {
    const g = this.snap.game;
    const jobs: Promise<void>[] = [];
    if (g.players[who].charId) {
      jobs.push(this.react(who, `네가 직접 실전을 치렀다. 결과: ${summary}`, success ? 'success' : 'fail'));
    }
    const others = this.aiSeats().filter((s) => s !== who);
    const gloater = placedBy !== null && others.includes(placedBy) ? placedBy : this.pickWeighted(others);
    if (gloater !== null) {
      const extra = gloater === placedBy ? ' 마지막에 수험생을 무너뜨린 그 문제는 바로 네가 시험지에 넣은 것이다.' : '';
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
    if (this.tutorial || this.snap.game.phase !== 'night' || aiMode() === 'offline') return;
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
      this.say(this.guideSeat(), '오 잘한다! 실전에선 다들 훨씬 능청스럽게 받아칠 거야 ㅋㅋ', 'happy');
      return;
    }
    if (this.chatBusy) return;
    this.chatBusy = true;
    try {
      const seats = this.aiSeats();
      const named = seats.filter((s) => {
        const p = this.snap.game.players[s];
        return text.includes(p.name) || text.includes(CHARACTER_BY_ID[p.charId!].nick);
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
      seats: g.players.map((p) => ({ name: p.name, passes: p.passes, fails: p.fails, out: p.out, asleep: p.asleep })),
      paperCount: g.paper.length,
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
    // 단톡의 안 읽음 숫자: 나를 뺀 깨어 있는 사람 수에서 시작해 곧 사라진다
    const awake = this.snap.game.players.filter((p, i) => !p.asleep && i !== msg.seat).length;
    const unread = msg.seat < 0 ? 0 : Math.max(0, awake - 1);
    this.set({ chat: [...this.snap.chat.slice(-120), { ...msg, id, unread }] });
    if (unread > 0) {
      setTimeout(() => {
        this.set({ chat: this.snap.chat.map((m) => (m.id === id ? { ...m, unread: 0 } : m)) });
      }, 1600 + this.rng() * 2400);
    }
    return id;
  }

  private apply(game: GameState): void {
    const odds = game.phase === 'night' ? estimateSuccess(game, this.snap.human, this.rng, { samples: 200 }) : this.snap.odds;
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
