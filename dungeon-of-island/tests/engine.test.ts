import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addToDungeon, createGame, draw, mulberry32, pass, sacrifice, settleRun, unknownPool, type GameState,
} from '../src/shared/engine.ts';
import { fullDeck, simulateRun, startingHp, GEAR_ORDER } from '../src/shared/rules.ts';
import { botBid, botCard, estimateSuccess } from '../src/shared/bot.ts';

const seats = [
  { name: '나', charId: null },
  { name: '로크', charId: 'rook' },
  { name: '브롬', charId: 'brom' },
];

test('덱은 13장이고 전체 장비 체력은 8이다', () => {
  assert.equal(fullDeck().length, 13);
  assert.equal(startingHp(GEAR_ORDER), 8);
  assert.equal(startingHp([]), 3);
});

test('작살과 종은 해당 종류를 피해 없이 처치한다', () => {
  const r = simulateRun(['kraken', 'captain', 'wisp'], ['harpoon', 'bell']);
  assert.equal(r.success, true);
  assert.equal(r.finalHp, 3);
  assert.deepEqual(r.steps.map((s) => s.outcome), ['slain', 'slain', 'slain']);
  // 집게게와 세이렌은 작살로 잡히지 않는다
  assert.equal(simulateRun(['crab'], ['harpoon', 'amulet']).finalHp, 2);
});

test('연막탄은 못 막는 강적을 처음 한 번만 따돌린다', () => {
  const r = simulateRun(['golem', 'dragon'], ['smoke', 'armor', 'amulet']);
  assert.equal(r.steps[0].outcome, 'evaded');
  assert.equal(r.steps[1].outcome, 'dead');
  // 작살로 잡는 크라켄에는 연막탄을 쓰지 않는다
  const r2 = simulateRun(['kraken', 'golem'], ['smoke', 'harpoon']);
  assert.deepEqual(r2.steps.map((s) => s.gear), ['harpoon', 'smoke']);
});

test('생명의 열매는 한 번만 되살린다', () => {
  const r = simulateRun(['dragon', 'crab'], ['fruit']);
  assert.deepEqual(r.steps.map((s) => s.outcome), ['revived', 'dead']);
  assert.equal(r.success, false);
  const ok = simulateRun(['dragon', 'slime'], ['fruit']);
  assert.equal(ok.success, true);
  assert.equal(ok.finalHp, 1);
});

test('체력이 정확히 0이 되면 실패다', () => {
  assert.equal(simulateRun(['crab'], []).success, false);
  assert.equal(simulateRun(['wisp'], []).success, true);
});

test('한 명만 남으면 그 사람이 도전자가 되고, 던전은 마지막 카드부터 뒤집는다', () => {
  let s = createGame(seats, mulberry32(7));
  const first = s.turn;
  s = draw(s);
  const card = s.pending!;
  s = addToDungeon(s);
  assert.deepEqual(s.players[first].placed, [card]);
  s = pass(s);
  s = pass(s);
  assert.equal(s.phase, 'dungeon');
  assert.equal(s.challenger, first);
  assert.equal(s.run!.steps[0].monster, card);
});

test('장비를 치우면 카드는 던전에 들어가지 않는다', () => {
  let s = createGame(seats, mulberry32(3));
  const who = s.turn;
  s = draw(s);
  const card = s.pending!;
  s = sacrifice(s, 'armor');
  assert.equal(s.dungeon.length, 0);
  assert.ok(!s.gear.includes('armor'));
  assert.deepEqual(s.players[who].discarded, [card]);
  assert.deepEqual(s.removed, [{ gear: 'armor', by: who }]);
  assert.throws(() => sacrifice(draw(s), 'armor'));
});

test('뽑은 카드를 든 채로는 패스할 수 없다', () => {
  const s = draw(createGame(seats, mulberry32(1)));
  assert.throws(() => pass(s));
  assert.throws(() => draw(s));
});

test('덱이 비면 다음 차례 플레이어가 도전자가 된다', () => {
  let s = createGame(seats.slice(0, 2), mulberry32(5));
  while (s.phase === 'bidding') s = addToDungeon(draw(s));
  assert.equal(s.dungeon.length, 13);
  assert.equal(s.phase, 'dungeon');
  assert.equal(s.challenger, s.turn);
});

test('보물 2개면 승리, 상처 2개면 탈락하고 마지막 생존자가 이긴다', () => {
  const rng = mulberry32(11);
  let s: GameState = createGame(seats.slice(0, 2), rng);
  const force = (state: GameState, who: number, success: boolean): GameState => {
    const c = structuredClone(state);
    c.phase = 'dungeon';
    c.challenger = who;
    c.run = { steps: [], success, startHp: 3, finalHp: success ? 3 : 0 };
    return settleRun(c, rng);
  };
  s = force(s, 0, true);
  assert.equal(s.phase, 'bidding');
  assert.equal(s.round, 2);
  assert.equal(s.turn, 0);
  s = force(s, 0, true);
  assert.equal(s.phase, 'gameOver');
  assert.equal(s.winner, 0);

  let t: GameState = createGame(seats, rng);
  t = force(t, 1, false);
  t = force(t, 1, false);
  assert.equal(t.players[1].eliminated, true);
  assert.equal(t.phase, 'bidding');
  assert.equal(t.players[1].passed, true);
  assert.notEqual(t.turn, 1);
  t = force(t, 2, false);
  t = force(t, 2, false);
  assert.equal(t.phase, 'gameOver');
  assert.equal(t.winner, 0);
});

test('모르는 카드 풀은 자신이 본 카드를 뺀다', () => {
  let s = createGame(seats, mulberry32(9));
  const who = s.turn;
  s = draw(s);
  assert.equal(unknownPool(s, who).length, 12);
  assert.equal(unknownPool(s, (who + 1) % 3).length, 13);
});

test('봇만으로 여러 판을 끝까지 진행할 수 있다', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = mulberry32(seed);
    let s = createGame(seats, rng);
    let guard = 0;
    while (s.phase !== 'gameOver') {
      assert.ok(guard++ < 2000, '게임이 끝나지 않음');
      if (s.phase === 'dungeon') { s = settleRun(s, rng); continue; }
      const courage = [0.3, 0.6, 0.9][s.turn];
      if (botBid(s, s.turn, courage, rng) === 'pass') { s = pass(s); continue; }
      s = draw(s);
      const c = botCard(s, s.turn, courage, rng).choice;
      s = c.action === 'add' ? addToDungeon(s) : sacrifice(s, c.gear);
    }
    assert.ok(s.winner !== null);
  }
});

test('빈 던전의 성공 확률 추정은 1이다', () => {
  const s = createGame(seats, mulberry32(2));
  assert.equal(estimateSuccess(s, 0, mulberry32(1)), 1);
});
