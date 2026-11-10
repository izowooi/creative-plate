import { botBid, botCard, estimateSuccess } from '../shared/bot.ts';
import { CHARACTER_BY_ID, pickLine, type Character, type Emotion, type LineKey } from '../shared/characters.ts';
import {
  addToDungeon,
  createGame,
  draw,
  pass,
  sacrifice,
  settleRun,
  type GameState,
  type Seat,
} from '../shared/engine.ts';
import type { AiReply, AiTask, ChatLine, TableView } from '../shared/protocol.ts';
import { GEARS, MONSTERS, type GearId, type MonsterId, type RunStep } from '../shared/rules.ts';
import { aiMode, askAi, type AiMode } from './api.ts';
import { play, type Sfx } from './sound.ts';

export interface ChatMsg {
  id: number;
  /** -1이면 진행 안내 */
  seat: number;
  name: string;
  text: string;
  emotion?: Emotion;
}

export interface Bubble {
  id: number;
  text: string;
  emotion: Emotion;
}

export interface RunView {
  /** 지금까지 뒤집은 카드 수 */
  revealed: number;
  finished: boolean;
  /** 사람이 직접 뒤집는 중이면 true */
  manual: boolean;
}

export interface Snapshot {
  game: GameState;
  human: number;
  chat: ChatMsg[];
  bubbles: Record<number, Bubble | undefined>;
  thinking: number | null;
  /** AI가 카드를 뽑아 들여다보는 중인 자리 */
  peeking: number | null;
  run: RunView | null;
  awaitingContinue: boolean;
  aiMode: AiMode;
  /** 사람 시점의 성공 확률 추정 */
  odds: number;
}

const OUTCOME_SFX: Record<RunStep['outcome'], Sfx> = {
  slain: 'slain',
  evaded: 'evade',
  hit: 'hit',
  revived: 'revive',
  dead: 'dead',
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 받침 유무에 맞춰 조사를 붙인다 */
export function josa(word: string, withBatchim: string, without: string): string {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  const has = code >= 0 && code <= 11171 && code % 28 !== 0;
  return word + (has ? withBatchim : without);
}

export class GameController {
  private snap: Snapshot;
  private listeners = new Set<() => void>();
  private nextId = 1;
  private pumping = false;
  private disposed = false;
  private clickWaiter: (() => void) | null = null;
  private chatBusy = false;
  /** 연출 대기 시간 배율. 테스트에서 0으로 둔다 */
  private readonly pace: number;
  private readonly rng: () => number;

  constructor(seats: Seat[], opts: { pace?: number; rng?: () => number } = {}) {
    this.pace = opts.pace ?? 1;
    this.rng = opts.rng ?? Math.random;
    const game = createGame(seats, this.rng);
    const human = seats.findIndex((s) => s.charId === null);
    this.snap = {
      game,
      human,
      chat: [],
      bubbles: {},
      thinking: null,
      peeking: null,
      run: null,
      awaitingContinue: false,
      aiMode: aiMode(),
      odds: 1,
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
    this.system(`1라운드 시작! ${josa(g.players[g.turn].name, '이', '가')} 먼저 시작합니다.`);
    g.players.forEach((p, seat) => {
      if (p.charId) setTimeout(() => this.sayCanned(seat, 'greet'), 400 + seat * 900 * this.pace);
    });
    void this.pump();
  }

  // ───────────── 사람의 행동 ─────────────

  private isHumanTurn(): boolean {
    const g = this.snap.game;
    return g.phase === 'bidding' && g.turn === this.snap.human && !this.pumping;
  }

  humanPass(): void {
    if (!this.isHumanTurn() || this.snap.game.pending) return;
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(pass(this.snap.game));
    play('pass');
    this.system(`${josa(name, '이', '가')} 패스했습니다.`);
    void this.afterHuman(`${josa(name, '이', '가')} 패스해서 이번 라운드에서 빠졌다.`);
  }

  humanDraw(): void {
    if (!this.isHumanTurn() || this.snap.game.pending) return;
    this.apply(draw(this.snap.game));
    play('draw');
  }

  humanAdd(): void {
    if (!this.isHumanTurn() || !this.snap.game.pending) return;
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(addToDungeon(this.snap.game));
    play('place');
    this.system(`${josa(name, '이', '가')} 카드를 던전에 넣었습니다.`);
    void this.afterHuman(`${josa(name, '이', '가')} 카드를 한 장 뽑아 보고는 던전에 넣었다. 무슨 카드인지는 ${name}만 안다.`);
  }

  humanSacrifice(gear: GearId): void {
    if (!this.isHumanTurn() || !this.snap.game.pending) return;
    const name = this.snap.game.players[this.snap.human].name;
    this.apply(sacrifice(this.snap.game, gear));
    play('gear');
    this.system(`${josa(name, '이', '가')} 카드와 함께 [${GEARS[gear].name}]을 치웠습니다.`);
    void this.afterHuman(
      `${josa(name, '이', '가')} 카드를 한 장 뽑아 보고는 ${GEARS[gear].name}와 함께 치워 버렸다. 이제 탐험가는 그 장비를 쓸 수 없다.`,
    );
  }

  /** 던전에서 다음 카드를 뒤집거나, 결과 화면을 넘긴다 */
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
        if (g.phase === 'gameOver') break;
        if (g.phase === 'dungeon') {
          await this.playRun();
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

    // 뽑을 경우를 대비해 맨 위 카드에 대한 판단도 동시에 미리 받아 둔다 (턴 대기 시간을 절반으로)
    const top = this.snap.game.deck[this.snap.game.deck.length - 1];
    const cardPlan = this.ask(seat, 'card', undefined, top);

    // 빈 던전에서 패스하면 다음 사람이 공짜로 보물을 얻으므로 첫 장은 무조건 뽑는다
    let bid: 'pass' | 'draw' = 'draw';
    let passReply: AiReply | null = null;
    if (this.snap.game.dungeon.length > 0) {
      const [reply] = await Promise.all([this.ask(seat, 'bid'), sleep(900 * this.pace)]);
      if (this.disposed) return;
      if (reply && (reply.action === 'pass' || reply.action === 'draw')) {
        bid = reply.action;
        passReply = reply;
      } else {
        bid = botBid(this.snap.game, seat, char.courage, this.rng).action;
      }
    } else {
      await sleep(700 * this.pace);
    }

    if (bid === 'pass') {
      this.apply(pass(this.snap.game));
      this.set({ thinking: null });
      play('pass');
      this.system(`${josa(player.name, '이', '가')} 패스했습니다.`);
      this.sayOrCanned(seat, passReply, 'pass');
      await sleep(900 * this.pace);
      await this.maybeReact(seat, `${josa(player.name, '이', '가')} 패스해서 이번 라운드에서 빠졌다.`, 0.3);
      return;
    }

    this.apply(draw(this.snap.game));
    this.set({ peeking: seat });
    play('draw');
    const [reply] = await Promise.all([cardPlan, sleep(1300 * this.pace)]);
    if (this.disposed) return;

    let choice = botCard(this.snap.game, seat, char.courage, this.rng);
    if (reply?.action === 'add') choice = { action: 'add' };
    else if (reply?.action === 'sacrifice' && reply.gear !== 'none') choice = { action: 'sacrifice', gear: reply.gear };

    let event: string;
    if (choice.action === 'add') {
      this.apply(addToDungeon(this.snap.game));
      play('place');
      this.system(`${josa(player.name, '이', '가')} 카드를 던전에 넣었습니다.`);
      event = `${josa(player.name, '이', '가')} 카드를 한 장 뽑아 보고는 던전에 넣었다. 무슨 카드인지는 ${player.name}만 안다.`;
    } else {
      this.apply(sacrifice(this.snap.game, choice.gear));
      play('gear');
      this.system(`${josa(player.name, '이', '가')} 카드와 함께 [${GEARS[choice.gear].name}]을 치웠습니다.`);
      event = `${josa(player.name, '이', '가')} 카드를 한 장 뽑아 보고는 ${GEARS[choice.gear].name}와 함께 치워 버렸다. 이제 탐험가는 그 장비를 쓸 수 없다.`;
    }
    this.set({ thinking: null, peeking: null });
    const said = this.sayOrCanned(seat, reply, choice.action === 'add' ? 'add' : 'sacrifice');
    await sleep(1100 * this.pace);
    await this.maybeReact(seat, `${event} 그러면서 이렇게 말했다: "${said}"`, 0.3);
  }

  private async playRun(): Promise<void> {
    const g = this.snap.game;
    const who = g.challenger!;
    const challenger = g.players[who];
    const run = g.run!;
    const manual = who === this.snap.human;

    this.system(`${josa(challenger.name, '이', '가')} 탐험가가 되어 던전에 들어갑니다! (카드 ${g.dungeon.length}장)`);
    if (challenger.charId) this.sayCanned(who, 'enter');
    await sleep(1200 * this.pace);
    play('enter');
    this.set({ run: { revealed: 0, finished: false, manual }, thinking: null, peeking: null });
    await sleep(1600 * this.pace);

    for (let i = 0; i < run.steps.length; i++) {
      if (this.disposed) return;
      if (manual) await this.waitClick();
      else await sleep(1500 * this.pace);
      play('flip');
      this.set({ run: { revealed: i + 1, finished: false, manual } });
      await sleep(450 * this.pace);
      play(OUTCOME_SFX[run.steps[i].outcome]);
      await sleep(650 * this.pace);
    }

    await sleep(500 * this.pace);
    this.set({ run: { revealed: run.steps.length, finished: true, manual } });
    play(run.success ? 'success' : 'fail');
    const last = run.steps[run.steps.length - 1];
    const summary = run.success
      ? `${josa(challenger.name, '이', '가')} 던전 돌파에 성공해 보물을 얻었다! 남은 체력 ${run.finalHp}.`
      : `${josa(challenger.name, '이', '가')} ${MONSTERS[last.monster].name}에게 쓰러져 던전 돌파에 실패했다. 상처를 하나 입었다.`;
    this.system(run.success ? `🏆 ${challenger.name} 돌파 성공! 보물 +1` : `💀 ${challenger.name} 돌파 실패… 상처 +1`);

    const placedBy = run.success ? null : g.dungeonBy[g.dungeon.length - run.steps.length];
    await this.runReactions(who, summary, run.success, placedBy);

    this.set({ awaitingContinue: true });
    await this.waitClick();
    if (this.disposed) return;

    const next = settleRun(this.snap.game, this.rng);
    this.set({ game: next, run: null, awaitingContinue: false, odds: 1 });
    if (next.phase === 'gameOver') {
      const winner = next.players[next.winner!];
      this.system(`👑 ${josa(winner.name, '이', '가')} 최종 우승했습니다!`);
      if (winner.charId) this.sayCanned(next.winner!, 'win');
      return;
    }
    if (next.players[who].eliminated) {
      this.system(`${josa(challenger.name, '은', '는')} 상처 2개로 탈락했습니다.`);
      if (challenger.charId) this.sayCanned(who, 'out');
    }
    this.system(`${next.round}라운드 시작! ${josa(next.players[next.turn].name, '이', '가')} 먼저 시작합니다.`);
  }

  private async runReactions(who: number, summary: string, success: boolean, placedBy: number | null): Promise<void> {
    const g = this.snap.game;
    const jobs: Promise<void>[] = [];
    if (g.players[who].charId) {
      jobs.push(this.react(who, `네가 직접 던전에 들어갔다. 결과: ${summary}`, success ? 'success' : 'fail'));
    }
    const others = this.aiSeats().filter((s) => s !== who);
    // 치명타 카드를 넣은 AI가 있으면 그 캐릭터가 우선 반응한다
    const gloater = placedBy !== null && others.includes(placedBy) ? placedBy : this.pickWeighted(others);
    if (gloater !== null) {
      const extra = gloater === placedBy ? ' 마지막에 탐험가를 쓰러뜨린 그 카드는 바로 네가 던전에 넣은 카드다.' : '';
      jobs.push(
        sleep(1400 * this.pace).then(() => this.react(gloater, summary + extra, success ? 'otherSuccess' : 'otherFail')),
      );
    }
    await Promise.all(jobs);
  }

  // ───────────── AI 대사 ─────────────

  private aiSeats(): number[] {
    return this.snap.game.players
      .map((p, i) => (p.charId && !p.eliminated ? i : -1))
      .filter((i) => i >= 0);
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
    if (this.snap.game.phase !== 'bidding' || aiMode() === 'offline') return;
    if (this.rng() > chance) return;
    const seat = this.pickWeighted(this.aiSeats().filter((s) => s !== actor));
    if (seat === null) return;
    await this.react(seat, event, null);
    await sleep(700 * this.pace);
  }

  /** LLM 반응을 받아 말하게 하고, 실패하면 fallback 대사를 쓴다(없으면 침묵). */
  private async react(seat: number, event: string, fallback: LineKey | null): Promise<void> {
    this.set({ thinking: this.snap.thinking ?? seat });
    const reply = await this.ask(seat, 'react', event);
    if (this.disposed) return;
    if (this.snap.thinking === seat) this.set({ thinking: null });
    if (reply?.say) this.say(seat, reply.say, reply.emotion);
    else if (fallback) this.sayCanned(seat, fallback);
  }

  private async replyToChat(name: string, text: string): Promise<void> {
    if (this.chatBusy) return;
    this.chatBusy = true;
    try {
      const seats = this.aiSeats();
      const named = seats.filter((s) => text.includes(this.snap.game.players[s].name));
      const first = named[0] ?? this.pickWeighted(seats);
      if (first === null) return;
      const event = `${josa(name, '이', '가')} 테이블에서 이렇게 말했다: "${text}"`;
      await this.react(first, event, null);
      const rest = seats.filter((s) => s !== first);
      if (rest.length && this.rng() < 0.35) {
        await sleep(500 * this.pace);
        const second = this.pickWeighted(rest)!;
        await this.react(second, `${event} (방금 ${this.snap.game.players[first].name}도 대꾸했다)`, null);
      }
    } finally {
      this.chatBusy = false;
    }
  }

  private viewFor(seat: number, pending?: MonsterId): TableView {
    const g = this.snap.game;
    const me = g.players[seat];
    return {
      round: g.round,
      me: seat,
      seats: g.players.map((p) => ({
        name: p.name,
        treasures: p.treasures,
        wounds: p.wounds,
        eliminated: p.eliminated,
        passed: p.passed,
      })),
      dungeonCount: g.dungeon.length,
      deckCount: g.deck.length,
      gear: g.gear,
      removed: g.removed.map((r) => ({ gear: r.gear, by: g.players[r.by].name })),
      myPlaced: me.placed,
      myDiscarded: me.discarded,
      pending: pending ?? (g.turn === seat ? g.pending : null),
      odds: estimateSuccess(g, seat, this.rng, { samples: 150 }),
    };
  }

  private recentChat(): ChatLine[] {
    return this.snap.chat.slice(-14).map((m) => ({ name: m.seat < 0 ? '진행' : m.name, text: m.text }));
  }

  private async ask(seat: number, task: AiTask, event?: string, pending?: MonsterId): Promise<AiReply | null> {
    const charId = this.snap.game.players[seat].charId!;
    const reply = await askAi({ charId, task, view: this.viewFor(seat, pending), chat: this.recentChat(), event });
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
    const char: Character = CHARACTER_BY_ID[this.snap.game.players[seat].charId!];
    const emotion: Emotion =
      key === 'success' || key === 'win' || key === 'otherSuccess'
        ? 'happy'
        : key === 'fail' || key === 'out'
          ? 'shock'
          : key === 'otherFail'
            ? 'smug'
            : 'calm';
    const text = pickLine(char, key, this.rng);
    this.say(seat, text, emotion);
    return text;
  }

  private say(seat: number, text: string, emotion: Emotion): void {
    if (this.disposed) return;
    const name = this.snap.game.players[seat].name;
    const id = this.pushChat({ seat, name, text, emotion });
    play('chat');
    this.set({ bubbles: { ...this.snap.bubbles, [seat]: { id, text, emotion } } });
    setTimeout(() => {
      if (this.snap.bubbles[seat]?.id === id) this.set({ bubbles: { ...this.snap.bubbles, [seat]: undefined } });
    }, 5200 + text.length * 40);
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
      game.phase === 'bidding' ? estimateSuccess(game, this.snap.human, this.rng, { samples: 200 }) : this.snap.odds;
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
    this.emit();
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  /** 사람이 지금 행동할 수 있는가 (UI 버튼 활성화용) */
  canAct(): boolean {
    return this.isHumanTurn();
  }
}
