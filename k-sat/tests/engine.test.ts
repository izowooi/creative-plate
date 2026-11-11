import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botBid, botCard, estimateSuccess } from '../src/shared/bot.ts';
import {
  addToPaper,
  createGame,
  draw,
  dropGear,
  mulberry32,
  roundDeck,
  settleExam,
  sleep,
  unknownPool,
} from '../src/shared/engine.ts';
import { GEAR_ORDER, fullPool, simulateExam, startingMental, type ExamEvent, type GearId } from '../src/shared/rules.ts';

const never = () => 0.999;
const cards = (events: ExamEvent[]) => events.filter((e) => e.type === 'card');

test('시작 멘탈: 기본 3, 도시락 +2, 청심환 +3', () => {
  assert.equal(startingMental([]), 3);
  assert.equal(startingMental(GEAR_ORDER), 8);
});

test('교시 순서대로 공개되고, 같은 교시는 놓인 순서를 따른다', () => {
  const r = simulateExam(['blank', 'math', 'nonfic', 'timeout', 'math'], GEAR_ORDER, never);
  assert.deepEqual(
    cards(r.events).map((e) => e.card),
    ['nonfic', 'math', 'math', 'blank', 'timeout'],
  );
  assert.deepEqual(
    cards(r.events).map((e) => e.no),
    [1, 2, 3, 4, 5],
  );
});

test('환경 위협은 고정값으로 교시 배정, 모의고사로 무시', () => {
  const r = simulateExam(['leg', 'heels', 'omr'], ['mock'], never, { assign: [4, 1, 2], rolls: [] });
  const cs = cards(r.events);
  assert.deepEqual(
    cs.map((e) => [e.card, e.period]),
    [
      ['heels', 1],
      ['omr', 2],
      ['leg', 4],
    ],
  );
  assert.ok(cs.every((e) => e.outcome === 'blocked' && e.gear === 'mock'));
  assert.equal(r.success, true);
});

test('쉬는 시간 회복은 시작 멘탈을 넘지 않고, 도시락은 점심에 +3', () => {
  const r = simulateExam(['nonfic'], ['lunch'], never);
  // 시작 5, 1교시 -4 = 1, 쉬는 시간 +1 = 2, 다음 쉬는 시간 +1(+점심 3) = 6, 3교시 후 +0 (상한 초과)
  const breaks = r.events.filter((e) => e.type === 'break');
  assert.deepEqual(
    breaks.map((b) => [b.rest, b.lunch, b.mental]),
    [
      [1, 0, 2],
      [1, 3, 6],
      [0, 0, 6],
    ],
  );
  assert.equal(r.finalMental, 6);
});

test('가채점 봉인은 1교시 멘붕만, 짝수형은 2·4교시 첫 위협만 막는다', () => {
  const gear: GearId[] = ['seal', 'even', 'pill', 'lunch'];
  const r = simulateExam(['panic', 'math', 'math', 'timeout'], gear, never);
  const cs = cards(r.events);
  assert.deepEqual(
    cs.map((e) => [e.card, e.outcome, e.gear ?? null]),
    [
      ['panic', 'blocked', 'seal'],
      ['math', 'blocked', 'even'],
      ['math', 'hit', null],
      ['timeout', 'blocked', 'even'],
    ],
  );
});

test('엄마의 기도는 다음 위협 하나를 무시, 찍은 게 맞음은 +1', () => {
  const r = simulateExam(['prayer', 'panic', 'lucky'], [], never, { assign: [1, 1], rolls: [] });
  const cs = cards(r.events);
  assert.deepEqual(
    cs.map((e) => e.outcome),
    ['prayer', 'prayed', 'lucky'],
  );
  assert.equal(r.success, true);
});

test('듣기평가 방송 사고 강도 = 그때까지 나온 문항 수', () => {
  const r = simulateExam(['nonfic', 'math', 'listening'], GEAR_ORDER, never);
  const listening = cards(r.events).find((e) => e.card === 'listening')!;
  assert.equal(listening.no, 3);
  assert.equal(listening.power, 2);
});

test('찍기 신공: 짝수면 무효, 홀수면 실패. 한 번만 굴린다', () => {
  const ok = simulateExam(['panic'], ['guess'], never, { assign: [], rolls: [4] });
  assert.equal(ok.success, true);
  assert.equal(cards(ok.events)[0].outcome, 'guessed');
  const bad = simulateExam(['panic'], ['guess'], never, { assign: [], rolls: [3] });
  assert.equal(bad.success, false);
  assert.equal(cards(bad.events)[0].roll, 3);
  const twice = simulateExam(['panic', 'math'], ['guess'], never, { assign: [], rolls: [2, 2] });
  assert.equal(twice.success, false);
  assert.equal(cards(twice.events).filter((e) => e.roll).length, 1);
});

test('라운드 덱: 일반 12장 + 스페셜 2장', () => {
  const deck = roundDeck(mulberry32(3));
  assert.equal(deck.length, 14);
  assert.equal(deck.filter((c) => ['lucky', 'prayer', 'listening'].includes(c)).length, 2);
});

test('넣기·빼기·자기 흐름과 마지막 1명 실전', () => {
  const rng = mulberry32(7);
  let s = createGame(
    [
      { name: '나', charId: null },
      { name: 'A', charId: 'seoyun' },
    ],
    rng,
  );
  s.turn = 0;
  s = draw(s);
  const card = s.pending!;
  s = addToPaper(s);
  assert.deepEqual(s.players[0].placed, [card]);
  assert.equal(s.turn, 1);
  s = draw(s);
  s = dropGear(s, 'pill');
  assert.ok(!s.gear.includes('pill'));
  assert.equal(s.removed[0].by, 1);
  s = sleep(s);
  assert.equal(s.phase, 'exam');
  assert.equal(s.examinee, 1);
  assert.ok(s.exam);
  const next = settleExam(s, rng);
  assert.equal(next.players[1].passes + next.players[1].fails, 1);
  assert.equal(next.phase, 'night');
});

test('덱이 바닥나면 다음 차례가 실전을 치른다', () => {
  const rng = mulberry32(11);
  let s = createGame(
    [
      { name: 'A', charId: 'x' },
      { name: 'B', charId: 'x' },
    ],
    rng,
  );
  while (s.phase === 'night') {
    s = draw(s);
    s = addToPaper(s);
  }
  assert.equal(s.paper.length, 14);
  assert.equal(s.phase, 'exam');
});

test('모르는 풀에서 내가 넣은 문제는 빠진다', () => {
  const rng = mulberry32(5);
  let s = createGame(
    [
      { name: '나', charId: null },
      { name: 'A', charId: 'x' },
    ],
    rng,
  );
  s.turn = 0;
  s = draw(s);
  const c = s.pending!;
  s = addToPaper(s);
  const pool = unknownPool(s, 0);
  assert.equal(pool.length, 14);
  const count = (list: string[]) => list.filter((x) => x === c).length;
  assert.equal(count(pool), count(fullPool()) - 1);
});

test('봇: 빈 시험지에서는 뽑고, 판단이 범위를 벗어나지 않는다', () => {
  const rng = mulberry32(9);
  let s = createGame(
    [
      { name: 'A', charId: 'x' },
      { name: 'B', charId: 'x' },
      { name: 'C', charId: 'x' },
    ],
    rng,
  );
  assert.equal(botBid(s, s.turn, 0.1, rng), 'draw');
  s = draw(s);
  const plan = botCard(s, s.turn, 0.5, rng);
  assert.ok(plan.choice.action === 'add' || s.gear.includes(plan.choice.gear));
  const odds = estimateSuccess(s, s.turn, rng, { samples: 50 });
  assert.ok(odds >= 0 && odds <= 1);
});
