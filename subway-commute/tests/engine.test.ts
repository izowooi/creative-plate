import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botBid, botCard, estimateSuccess } from '../src/shared/bot.ts';
import {
  addToRoute,
  createGame,
  draw,
  dropGear,
  mulberry32,
  roundDeck,
  settleCommute,
  takeLeave,
  unknownPool,
} from '../src/shared/engine.ts';
import {
  GEAR_ORDER,
  SPECIAL_ORDER,
  clock,
  departureMin,
  fullPool,
  normalCards,
  simulateCommute,
  startingSlack,
  startingStamina,
  stationsFor,
  type CommuteCardEvent,
  type CommuteEvent,
  type GearId,
} from '../src/shared/rules.ts';

const cards = (events: CommuteEvent[]) => events.filter((e): e is CommuteCardEvent => e.type === 'card');

test('시작 자원: 기력 3(+아아 2), 여유 5분(+알림 앱 4분)', () => {
  assert.equal(startingStamina([]), 3);
  assert.equal(startingSlack([]), 5);
  assert.equal(startingStamina(GEAR_ORDER), 5);
  assert.equal(startingSlack(GEAR_ORDER), 9);
});

test('제보함: 일반 14장 + 스페셜 3종 중 2장', () => {
  assert.equal(normalCards().length, 14);
  const deck = roundDeck(mulberry32(3));
  assert.equal(deck.length, 16);
  assert.equal(deck.filter((c) => SPECIAL_ORDER.includes(c)).length, 2);
});

test('노선은 올린 순서대로 공개되고, 신도림 러시아워는 신도림역에서 나온다', () => {
  assert.deepEqual(stationsFor(['manspread', 'gate', 'delay']), ['대림', '구로디지털단지', '신대방']);
  assert.deepEqual(stationsFor(['manspread', 'gate', 'sindorim', 'delay']), ['영등포구청', '문래', '신도림', '대림']);
  const r = simulateCommute(['backpack', 'sindorim'], GEAR_ORDER);
  assert.deepEqual(
    cards(r.events).map((e) => [e.no, e.card, e.station]),
    [
      [1, 'backpack', '문래'],
      [2, 'sindorim', '신도림'],
    ],
  );
});

test('인파형은 기력을, 지연형은 여유 시간을 깎는다', () => {
  const r = simulateCommute(['stairs', 'delay'], []);
  const cs = cards(r.events);
  assert.deepEqual(
    cs.map((e) => [e.outcome, e.damage, e.stamina, e.slack]),
    [
      ['down', 3, 0, 5],
    ],
  );
  assert.equal(r.success, false);
  const r2 = simulateCommute(['backpack', 'delay'], []);
  assert.deepEqual(
    cards(r2.events).map((e) => [e.outcome, e.stamina, e.slack]),
    [
      ['hit', 1, 5],
      ['hit', 1, 1],
    ],
  );
  assert.equal(r2.success, true);
});

test('여유 시간이 0분이면 정각 도착, 0 미만이면 지각', () => {
  assert.equal(simulateCommute(['door'], []).success, true); // 5분 지연, 여유 0
  const late = simulateCommute(['door', 'gate'], []);
  assert.equal(late.success, false);
  assert.equal(cards(late.events).at(-1)!.outcome, 'late');
});

test('이어폰은 인파 피해 -1, 백팩 앞으로 메기는 약한 인파형을, 교통카드는 개찰구 오류를 무시', () => {
  const gear: GearId[] = ['earphone', 'frontpack', 'card', 'coffee'];
  const r = simulateCommute(['stairs', 'backpack', 'gate', 'sindorim'], gear);
  assert.deepEqual(
    cards(r.events).map((e) => [e.card, e.outcome, e.gear ?? null, e.damage]),
    [
      ['stairs', 'hit', 'earphone', 2],
      ['backpack', 'blocked', 'frontpack', 0],
      ['gate', 'blocked', 'card', 0],
      ['sindorim', 'down', 'earphone', 4],
    ],
  );
  // 시작 5, 계단 -2 = 3, 무사 통과 2연속으로 자리 +1 = 4, 신도림 -4 = 0 → 탈진
  assert.equal(r.success, false);
  const solo = cards(simulateCommute(['manspread'], ['earphone']).events)[0];
  assert.deepEqual([solo.outcome, solo.gear], ['blocked', 'earphone']);
});

test('위협을 연속 2번 무사히 넘기면 자리가 나서 기력 +1, 피해를 입으면 연속 기록이 끊긴다', () => {
  const r = simulateCommute(['manspread', 'gate', 'backpack', 'stairs', 'manspread', 'manspread'], ['frontpack', 'card']);
  assert.deepEqual(
    cards(r.events).map((e) => [e.card, e.seated, e.streak, e.stamina]),
    [
      ['manspread', false, 1, 3],
      ['gate', true, 0, 4],
      ['backpack', false, 1, 4],
      ['stairs', false, 0, 1],
      ['manspread', false, 1, 1],
      ['manspread', true, 0, 2],
    ],
  );
});

test('택시비는 지각이 확정되는 순간 한 번만, 기력 3 이상일 때 발동한다', () => {
  const r = simulateCommute(['skip', 'door', 'gate'], ['taxi', 'coffee']);
  // 시작 기력 5, 여유 5. 무정차 7분 → 택시(기력 3). 출입문 5분 → 여유 0. 개찰구 3분 → 택시는 이미 썼으니 지각
  assert.deepEqual(
    cards(r.events).map((e) => [e.card, e.outcome, e.stamina, e.slack]),
    [
      ['skip', 'taxi', 3, 5],
      ['door', 'hit', 3, 0],
      ['gate', 'late', 3, -3],
    ],
  );
  const weak = simulateCommute(['backpack', 'skip'], ['taxi']);
  // 기력 3 → 1. 택시를 잡을 기력이 없다
  assert.equal(cards(weak.events).at(-1)!.outcome, 'late');
});

test('스페셜: 급행 +3분, 앞사람이 내림 기력 +2, 통로 공사는 지나온 역 수만큼 지연', () => {
  const r = simulateCommute(['express', 'seat', 'works'], []);
  assert.deepEqual(
    cards(r.events).map((e) => [e.card, e.outcome, e.damage, e.stamina, e.slack]),
    [
      ['express', 'bonus', 0, 3, 8],
      ['seat', 'bonus', 0, 6, 8], // +2에 무사 통과 2연속 자리 +1
      ['works', 'hit', 2, 6, 6],
    ],
  );
  const first = cards(simulateCommute(['works'], []).events)[0];
  assert.deepEqual([first.outcome, first.damage], ['blocked', 0]);
});

test('도착 사건과 시계 계산', () => {
  const r = simulateCommute(['gate'], []);
  assert.equal(r.events.at(-1)!.type, 'arrive');
  assert.equal(r.finalSlack, 2);
  assert.equal(clock(540 - r.finalSlack), '08:58');
  assert.equal(clock(departureMin(6, 9)), '08:37');
});

test('반차를 쓰면 차례가 넘어가고, 마지막 한 명이 출근길에 오른다', () => {
  const rng = mulberry32(5);
  let s = createGame(
    [
      { name: 'a', charId: null },
      { name: 'b', charId: 'kwon' },
      { name: 'c', charId: 'eunjae' },
    ],
    rng,
  );
  const first = s.turn;
  s = draw(s);
  const card = s.pending!;
  s = addToRoute(s);
  assert.deepEqual(s.route, [card]);
  assert.deepEqual(s.players[first].placed, [card]);
  assert.notEqual(s.turn, first);
  const second = s.turn;
  s = takeLeave(s);
  assert.equal(s.players[second].away, true);
  assert.equal(s.phase, 'prep');
  const third = s.turn;
  s = draw(s);
  const buried = s.pending!;
  s = dropGear(s, 'coffee');
  assert.deepEqual(s.players[third].discarded, [buried]);
  assert.ok(!s.gear.includes('coffee'));
  assert.equal(s.turn, first);
  s = takeLeave(s);
  assert.equal(s.phase, 'commute');
  assert.equal(s.commuter, third);
  assert.ok(s.run);
  assert.throws(() => draw(s));
});

test('칼출근 2번이면 우승, 지각 2번이면 탈락하고 혼자 남으면 우승', () => {
  const rng = mulberry32(9);
  let s = createGame(
    [
      { name: 'a', charId: null },
      { name: 'b', charId: 'kwon' },
    ],
    rng,
  );
  // 빈 노선으로 두 번 출근하면 우승
  for (let i = 0; i < 2; i++) {
    s = structuredClone(s);
    s.turn = 0;
    s = takeLeave(s);
    assert.equal(s.commuter, 1);
    assert.equal(s.run!.success, true);
    s = settleCommute(s, rng);
  }
  assert.equal(s.phase, 'gameOver');
  assert.ok(s.winner !== null && s.players[s.winner].wins === 2);

  let t = createGame(
    [
      { name: 'a', charId: null },
      { name: 'b', charId: 'kwon' },
    ],
    rng,
  );
  for (let i = 0; i < 2; i++) {
    t = structuredClone(t);
    t.turn = 0;
    t.deck = ['sindorim'];
    t = draw(t);
    t = dropGear(t, 'coffee');
    // 제보함이 비어 다음 사람(1번)이 출근길에 오른다. 노선을 실패하게 바꿔 둔다
    assert.equal(t.phase, 'commute');
    assert.equal(t.commuter, 1);
    t.run = simulateCommute(['sindorim'], []);
    t = settleCommute(t, rng);
  }
  assert.equal(t.phase, 'gameOver');
  assert.equal(t.players[1].out, true);
  assert.equal(t.winner, 0);
});

test('모르는 카드 풀에서 내가 아는 카드는 빠진다', () => {
  const rng = mulberry32(11);
  let s = createGame(
    [
      { name: 'a', charId: null },
      { name: 'b', charId: 'kwon' },
    ],
    rng,
  );
  const me = s.turn;
  s = draw(s);
  const card = s.pending!;
  assert.equal(unknownPool(s, me).length, fullPool().length - 1);
  assert.equal(unknownPool(s, 1 - me).length, fullPool().length);
  s = addToRoute(s);
  const pool = unknownPool(s, me);
  assert.equal(pool.filter((c) => c === card).length, fullPool().filter((c) => c === card).length - 1);
});

test('봇: 빈 노선에서는 버티고, 승산 추정은 0~1, 선택은 유효한 행동이다', () => {
  const rng = mulberry32(21);
  let s = createGame(
    [
      { name: 'a', charId: 'kwon' },
      { name: 'b', charId: 'eunjae' },
      { name: 'c', charId: 'boram' },
    ],
    rng,
  );
  assert.equal(botBid(s, s.turn, 0.1, rng), 'draw');
  assert.equal(estimateSuccess(s, s.turn, rng), 1);
  s = draw(s);
  const plan = botCard(s, s.turn, 0.5, rng);
  if (plan.choice.action === 'drop') assert.ok(s.gear.includes(plan.choice.gear));
  s = plan.choice.action === 'add' ? addToRoute(s) : dropGear(s, plan.choice.gear);
  const odds = estimateSuccess(s, s.turn, rng);
  assert.ok(odds >= 0 && odds <= 1);
});

test('봇끼리 여러 판을 돌려도 항상 끝난다', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const rng = mulberry32(seed);
    let s = createGame(
      Array.from({ length: 2 + (seed % 3) }, (_, i) => ({ name: `b${i}`, charId: 'x' })),
      rng,
    );
    let guard = 0;
    while (s.phase !== 'gameOver') {
      assert.ok(guard++ < 3000, '게임이 끝나지 않음');
      if (s.phase === 'commute') {
        s = settleCommute(s, rng);
        continue;
      }
      if (botBid(s, s.turn, 0.3 + (s.turn % 3) * 0.25, rng) === 'leave') {
        s = takeLeave(s);
        continue;
      }
      s = draw(s);
      const plan = botCard(s, s.turn, 0.5, rng, 0.6);
      s = plan.choice.action === 'add' ? addToRoute(s) : dropGear(s, plan.choice.gear);
    }
    assert.ok(s.winner !== null);
  }
});
