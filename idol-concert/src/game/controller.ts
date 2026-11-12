import { botBid, botCue, estimateSuccess } from '../shared/bot.ts';
import { CHARACTER_BY_ID, pickLine, type Emotion, type LineKey } from '../shared/characters.ts';
import {
  addToSetlist,
  checkCue,
  createGame,
  dropSupport,
  settleStage,
  yieldEncore,
  type GameState,
  type Seat,
} from '../shared/engine.ts';
import type { AiReply, AiRequest, ChatLine, TableView } from '../shared/protocol.ts';
import { SUPPORTS, THREATS, type StageStep, type SupportId } from '../shared/rules.ts';
import { aiMode, askAi, type AiMode } from './api.ts';
import { emitFx } from './fx.ts';
import { play, setBgm, type Sfx } from './sound.ts';
import { GUIDE_TURNS, TUTORIAL_SPECIALS, TUTORIAL_STEPS, tutorialDeck, type CoachExpect } from './tutorial.ts';

export interface ChatMsg {
  id: number;
  /** -1이면 진행 안내 */
  seat: number;
  name: string;
  text: string;
  emotion?: Emotion;
}

export interface StageView {
  /** 지금까지 공연한 곡 수 */
  shown: number;
  finished: boolean;
  /** 사람이 직접 넘기는 중 */
  manual: boolean;
}

export interface Snapshot {
  game: GameState;
  human: number;
  chat: ChatMsg[];
  /** 자리별 최근 표정 */
  faces: Record<number, Emotion | undefined>;
  thinking: number | null;
  /** AI가 큐를 확인하는 중인 자리 */
  peeking: number | null;
  stage: StageView | null;
  awaitingContinue: boolean;
  aiMode: AiMode;
  odds: number;
  tutorialStep: number;
  tutorialDone: boolean;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function josa(word: string, withBatchim: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (has ? withBatchim : without);
}

function stepSfx(step: StageStep): Sfx {
  switch (step.outcome) {
    case 'boost':
      return 'boost';
    case 'guest':
    case 'saved':
      return 'guest';
    case 'blocked':
      return 'blocked';
    case 'down':
      return 'down';
    default:
      return step.card === 'howl' ? 'howl' : 'hit';
  }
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

  constructor(seats: Seat[], opts: { pace?: number; rng?: () => number; tutorial?: boolean } = {}) {
    this.pace = opts.pace ?? 1;
    this.rng = opts.rng ?? Math.random;
    this.tutorial = opts.tutorial ?? false;
    const game = createGame(seats, this.rng);
    const human = seats.findIndex((s) => s.charId === null);
    if (this.tutorial) {
      game.specials = [...TUTORIAL_SPECIALS];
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
      stage: null,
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
    this.clickWaiter?.();
  }

  start(): void {
    const g = this.snap.game;
    setBgm('lobby');
    if (this.tutorial) {
      this.system('연습 앵콜 회의를 시작합니다.');
      const guide = g.members.findIndex((m) => m.charId !== null);
      setTimeout(() => this.say(guide, '반가워! 내가 옆에서 하나씩 알려 줄게. 천천히 해도 돼!', 'happy'), 400 * this.pace);
      return;
    }
    setTimeout(() => {
      if (!this.disposed) emitFx('round:1');
    }, 600);
    this.system(`첫 번째 공연의 앵콜 회의 시작! ${josa(g.members[g.turn].name, '이', '가')} 먼저 합니다.`);
    g.members.forEach((m, seat) => {
      if (m.charId) setTimeout(() => this.sayCanned(seat, 'greet'), 400 + seat * 900 * this.pace);
    });
    void this.pump();
  }

  // ───────────── 사람의 행동 ─────────────

  private isHumanTurn(): boolean {
    const g = this.snap.game;
    return g.phase === 'backstage' && g.turn === this.snap.human && !this.pumping;
  }

  private coachAllows(kind: CoachExpect, support?: SupportId): boolean {
    if (!this.tutorial) return true;
    const step = TUTORIAL_STEPS[this.snap.tutorialStep];
    return step?.expect === kind && (kind !== 'drop' || step.support === support);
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

  humanYield(): void {
    if (this.tutorial) return;
    if (!this.isHumanTurn() || this.snap.game.pending) return;
    const name = this.snap.game.members[this.snap.human].name;
    this.apply(yieldEncore(this.snap.game));
    play('yield');
    this.system(`${josa(name, '이', '가')} 이번 앵콜을 양보했습니다.`);
    void this.afterHuman(`${josa(name, '이', '가')} 이번 앵콜을 양보해서 이번 공연에서 빠졌다.`);
  }

  humanCheck(): void {
    if (!this.isHumanTurn() || this.snap.game.pending || !this.coachAllows('check')) return;
    this.coachAdvance();
    this.apply(checkCue(this.snap.game));
    play('cue');
  }

  humanAdd(): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('add')) return;
    this.coachAdvance();
    const name = this.snap.game.members[this.snap.human].name;
    this.apply(addToSetlist(this.snap.game));
    play('add');
    this.system(`${josa(name, '이', '가')} 세트리스트에 곡을 넣었습니다. (지금 앵콜 자리)`);
    void this.afterHuman(`${josa(name, '이', '가')} 큐를 확인하고는 세트리스트 맨 뒤(앵콜 자리)에 넣었다. 무슨 곡인지는 ${name}만 안다.`);
  }

  humanDrop(support: SupportId): void {
    if (!this.isHumanTurn() || !this.snap.game.pending || !this.coachAllows('drop', support)) return;
    this.coachAdvance();
    const name = this.snap.game.members[this.snap.human].name;
    this.apply(dropSupport(this.snap.game, support));
    play('drop');
    this.system(`${josa(name, '이', '가')} [${SUPPORTS[support].name}] 없이 가겠다며 큐 하나를 버렸습니다.`);
    void this.afterHuman(
      `${josa(name, '이', '가')} 큐를 확인하고는 "${SUPPORTS[support].name} 없이 간다"며 그 지원을 빼고 큐를 버렸다.`,
    );
  }

  /** 무대에서 다음 곡으로, 또는 결과 화면을 넘긴다 */
  advance(): void {
    this.clickWaiter?.();
  }

  sendChat(text: string): void {
    const clean = text.trim().slice(0, 200);
    if (!clean) return;
    const human = this.snap.human;
    const name = this.snap.game.members[human].name;
    this.pushChat({ seat: human, name, text: clean });
    play('chat');
    void this.replyToChat(name, clean);
  }

  // ───────────── 진행 루프 ─────────────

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
        if (g.phase === 'stage') {
          await this.playStage();
          continue;
        }
        if (g.members[g.turn].charId === null) break;
        await this.aiTurn();
      }
    } finally {
      this.pumping = false;
      this.set({});
    }
  }

  private async aiTurn(): Promise<void> {
    const seat = this.snap.game.turn;
    const member = this.snap.game.members[seat];
    const char = CHARACTER_BY_ID[member.charId!];
    this.set({ thinking: seat });
    if (this.tutorial) return this.guideTurnStep(seat);

    await sleep(800 * this.pace);
    if (this.disposed) return;

    if (botBid(this.snap.game, seat, char.courage, this.rng) === 'yield') {
      const line = this.ask(seat, { task: 'yield' });
      this.apply(yieldEncore(this.snap.game));
      play('yield');
      this.system(`${josa(member.name, '이', '가')} 이번 앵콜을 양보했습니다.`);
      const reply = await line;
      if (this.disposed) return;
      this.set({ thinking: null });
      this.sayOrCanned(seat, reply, 'yield');
      await sleep(900 * this.pace);
      await this.maybeReact(seat, `${josa(member.name, '이', '가')} 이번 앵콜을 양보해서 빠졌다.`, 0.3);
      return;
    }

    this.apply(checkCue(this.snap.game));
    this.set({ peeking: seat });
    play('cue');
    const card = this.snap.game.pending!;
    const plan = botCue(this.snap.game, seat, char.courage, this.rng, 0.25 + 0.5 * char.bluff);
    const choice = plan.choice;
    const [reply] = await Promise.all([
      this.ask(seat, {
        task: 'cue',
        decision: { card, dropped: choice.action === 'drop' ? choice.support : null, staying: plan.staying },
      }),
      sleep(1300 * this.pace),
    ]);
    if (this.disposed) return;

    let event: string;
    if (choice.action === 'add') {
      this.apply(addToSetlist(this.snap.game));
      play('add');
      this.system(`${josa(member.name, '이', '가')} 세트리스트에 곡을 넣었습니다. (지금 앵콜 자리)`);
      event = `${josa(member.name, '이', '가')} 큐를 확인하고는 세트리스트 맨 뒤(앵콜 자리)에 넣었다. 무슨 곡인지는 ${member.name}만 안다.`;
    } else {
      this.apply(dropSupport(this.snap.game, choice.support));
      play('drop');
      this.system(`${josa(member.name, '이', '가')} [${SUPPORTS[choice.support].name}] 없이 가겠다며 큐 하나를 버렸습니다.`);
      event = `${josa(member.name, '이', '가')} 큐를 확인하고는 ${SUPPORTS[choice.support].name}을(를) 빼면서 그 큐를 버렸다. 이제 앵콜 무대는 그 지원을 쓸 수 없다.`;
    }
    this.set({ thinking: null, peeking: null });
    const said = this.sayOrCanned(seat, reply, choice.action === 'add' ? 'add' : 'drop');
    await sleep(1100 * this.pace);
    await this.maybeReact(seat, `${event} 그러면서 이렇게 말했다: "${said}"`, 0.3);
  }

  private async guideTurnStep(seat: number): Promise<void> {
    const turn = GUIDE_TURNS[Math.min(this.guideTurn++, GUIDE_TURNS.length - 1)];
    const name = this.snap.game.members[seat].name;
    await sleep(900 * this.pace);
    if (this.disposed) return;
    if (turn.action === 'yield') {
      this.apply(yieldEncore(this.snap.game));
      play('yield');
      this.system(`${josa(name, '이', '가')} 이번 앵콜을 양보했습니다.`);
    } else {
      this.apply(checkCue(this.snap.game));
      this.set({ peeking: seat });
      play('cue');
      await sleep(1300 * this.pace);
      if (this.disposed) return;
      this.apply(addToSetlist(this.snap.game));
      play('add');
      this.system(`${josa(name, '이', '가')} 세트리스트에 곡을 넣었습니다. (지금 앵콜 자리)`);
    }
    this.set({ thinking: null, peeking: null });
    this.say(seat, turn.say, turn.action === 'yield' ? 'happy' : 'smug');
    await sleep(1200 * this.pace);
  }

  private async playStage(): Promise<void> {
    const g = this.snap.game;
    const who = g.performer!;
    const performer = g.members[who];
    const result = g.result!;
    const manual = who === this.snap.human;

    this.system(`🎤 ${josa(performer.name, '이', '가')} 앵콜 무대에 섭니다! (세트리스트 ${g.setlist.length}곡)`);
    if (performer.charId) this.sayCanned(who, 'onstage');
    await sleep(1200 * this.pace);
    setBgm('stage');
    play('call');
    this.set({ stage: { shown: 0, finished: false, manual }, thinking: null, peeking: null });
    await sleep(2200 * this.pace);

    for (let i = 0; i < result.steps.length; i++) {
      if (this.disposed) return;
      if (manual) await this.waitClick();
      else await sleep(1700 * this.pace);
      const step = result.steps[i];
      if (step.encore) {
        play('encore');
        await sleep(1300 * this.pace);
      }
      play('track');
      this.set({ stage: { shown: i + 1, finished: false, manual } });
      await sleep(450 * this.pace);
      play(stepSfx(step));
      if (step.outcome === 'blocked' && THREATS[step.card].kind === 'tech') play('cheer');
      await sleep(700 * this.pace);
    }

    await sleep(600 * this.pace);
    this.set({ stage: { shown: result.steps.length, finished: true, manual } });
    if (result.success) {
      play('success');
      setTimeout(() => play('cheer'), 300 * this.pace);
    } else {
      play('fail');
    }
    const last = result.steps[result.steps.length - 1];
    const summary = result.success
      ? `${josa(performer.name, '이', '가')} 앵콜 무대를 무사히 마쳤다! 남은 장악력 ${result.finalStage}.`
      : `${josa(performer.name, '이', '가')} ${THREATS[last.card].name} 때문에 무대 사고를 냈다. 사고 영상이 퍼지기 시작했다.`;
    this.system(result.success ? `🌟 ${performer.name} 무대 성공!` : `📉 ${performer.name} 무대 사고… 직캠이 돌기 시작했다`);

    const placedBy = result.success ? null : g.setlistBy[result.steps.length - 1];
    if (this.tutorial) {
      const guide = g.members.findIndex((m) => m.charId !== null);
      this.sayCanned(guide, result.success ? 'otherSuccess' : 'otherFail');
    } else {
      await this.stageReactions(who, summary, result.success, placedBy);
    }

    this.set({ awaitingContinue: true });
    await this.waitClick();
    if (this.disposed) return;
    setBgm('lobby');

    if (this.tutorial) {
      this.set({ awaitingContinue: false, tutorialDone: true });
      return;
    }

    const next = settleStage(this.snap.game, this.rng);
    this.set({ game: next, stage: null, awaitingContinue: false, odds: 1 });
    if (next.phase === 'gameOver') {
      const winner = next.members[next.winner!];
      this.system(`✈️ ${josa(winner.name, '이', '가')} 월드투어를 확정했습니다!`);
      if (winner.charId) this.sayCanned(next.winner!, 'win');
      play('tour');
      return;
    }
    if (next.members[who].out) {
      this.system(`${josa(performer.name, '은', '는')} 무대 사고 2번으로 탈락했습니다. 영상은 역주행 중…`);
      if (performer.charId) this.sayCanned(who, 'out');
    }
    emitFx(`round:${next.round}`);
    this.system(`${next.round}번째 공연 앵콜 회의! ${josa(next.members[next.turn].name, '이', '가')} 먼저 합니다.`);
  }

  private async stageReactions(who: number, summary: string, success: boolean, placedBy: number | null): Promise<void> {
    const g = this.snap.game;
    const jobs: Promise<void>[] = [];
    if (g.members[who].charId) {
      jobs.push(this.react(who, `네가 직접 앵콜 무대에 섰다. 결과: ${summary}`, success ? 'success' : 'fail'));
    }
    const others = this.aiSeats().filter((s) => s !== who);
    const gloater = placedBy !== null && others.includes(placedBy) ? placedBy : this.pickWeighted(others);
    if (gloater !== null) {
      const extra = gloater === placedBy ? ' 무대 사고를 낸 그 곡은 바로 네가 세트리스트에 넣은 곡이다.' : '';
      jobs.push(sleep(1400 * this.pace).then(() => this.react(gloater, summary + extra, success ? 'otherSuccess' : 'otherFail')));
    }
    await Promise.all(jobs);
  }

  // ───────────── AI 대사 ─────────────

  private aiSeats(): number[] {
    return this.snap.game.members.map((m, i) => (m.charId && !m.out ? i : -1)).filter((i) => i >= 0);
  }

  private pickWeighted(seats: number[]): number | null {
    if (seats.length === 0) return null;
    const weights = seats.map((s) => CHARACTER_BY_ID[this.snap.game.members[s].charId!].chatty);
    let roll = this.rng() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < seats.length; i++) {
      roll -= weights[i];
      if (roll <= 0) return seats[i];
    }
    return seats[seats.length - 1];
  }

  private async maybeReact(actor: number, event: string, chance: number): Promise<void> {
    if (this.tutorial || this.snap.game.phase !== 'backstage' || aiMode() === 'offline') return;
    if (this.rng() > chance) return;
    const seat = this.pickWeighted(this.aiSeats().filter((s) => s !== actor));
    if (seat === null) return;
    await this.react(seat, event, null);
    await sleep(700 * this.pace);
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
      const guide = this.snap.game.members.findIndex((m) => m.charId !== null);
      await sleep(600 * this.pace);
      this.say(guide, '좋아, 그렇게 말 걸면 돼! 실전에선 다들 훨씬 능청스럽게 받아칠 거야.', 'happy');
      return;
    }
    if (this.chatBusy) return;
    this.chatBusy = true;
    try {
      const seats = this.aiSeats();
      const named = seats.filter((s) => text.includes(this.snap.game.members[s].name));
      const first = named[0] ?? this.pickWeighted(seats);
      if (first === null) return;
      const event = `${josa(name, '이', '가')} 단톡에 이렇게 보냈다: "${text}"`;
      await this.react(first, event, null);
      const rest = seats.filter((s) => s !== first);
      if (rest.length && this.rng() < 0.35) {
        await sleep(500 * this.pace);
        const second = this.pickWeighted(rest)!;
        await this.react(second, `${event} (방금 ${this.snap.game.members[first].name}도 대꾸했다)`, null);
      }
    } finally {
      this.chatBusy = false;
    }
  }

  private viewFor(seat: number): TableView {
    const g = this.snap.game;
    const me = g.members[seat];
    const lastBy = g.setlistBy[g.setlistBy.length - 1];
    return {
      round: g.round,
      me: seat,
      seats: g.members.map((m) => ({ name: m.name, wins: m.wins, fails: m.fails, out: m.out, yielded: m.yielded })),
      setlistCount: g.setlist.length,
      deckCount: g.deck.length,
      specials: g.specials,
      support: g.support,
      dropped: g.dropped.map((d) => ({ support: d.support, by: g.members[d.by].name })),
      myAdded: me.added,
      myDropped: me.dropped,
      myEncore: lastBy === seat ? g.setlist[g.setlist.length - 1] : null,
      odds: estimateSuccess(g, seat, this.rng, { samples: 150 }),
    };
  }

  private recentChat(): ChatLine[] {
    return this.snap.chat.slice(-14).map((m) => ({ name: m.seat < 0 ? '진행' : m.name, text: m.text }));
  }

  private async ask(seat: number, what: Pick<AiRequest, 'task' | 'decision' | 'event'>): Promise<AiReply | null> {
    const charId = this.snap.game.members[seat].charId!;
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
    const char = CHARACTER_BY_ID[this.snap.game.members[seat].charId!];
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
    const name = this.snap.game.members[seat].name;
    this.pushChat({ seat, name, text, emotion });
    play('chat');
    this.set({ faces: { ...this.snap.faces, [seat]: emotion } });
  }

  // ───────────── 상태 ─────────────

  private system(text: string): void {
    this.pushChat({ seat: -1, name: '', text });
  }

  private pushChat(msg: Omit<ChatMsg, 'id'>): number {
    const id = this.nextId++;
    this.set({ chat: [...this.snap.chat.slice(-120), { ...msg, id }] });
    return id;
  }

  private apply(game: GameState): void {
    const odds =
      game.phase === 'backstage' ? estimateSuccess(game, this.snap.human, this.rng, { samples: 200 }) : this.snap.odds;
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

  canAct(): boolean {
    return this.isHumanTurn();
  }
}
