import assert from 'node:assert/strict';
import { test } from 'node:test';
import { botBid, botCard, cardOptions, estimateSuccess } from '../src/shared/bot.ts';
import { addToPile, createGame, draw, dropArt, fold, mulberry32, roundDeck, settleRaid, unknownPool } from '../src/shared/engine.ts';
import { ART_ORDER, fullPool, simulateRaid, startingHp, type ArtId, type RaidEvent } from '../src/shared/rules.ts';

const foes = (events: RaidEvent[]) => events.filter((e) => e.type === 'foe');
const seats = (n: number) => Array.from({ length: n }, (_, i) => ({ name: `p${i}`, charId: i === 0 ? null : 'harin' }));

test('시작 기혈: 기본 3, 금강불괴 +3', () => {
  assert.equal(startingHp([]), 3);
  assert.equal(startingHp(ART_ORDER), 6);
});

test('밀서 더미는 적 15장 + 변수 2장', () => {
  const deck = roundDeck(mulberry32(1));
  assert.equal(deck.length, 17);
  assert.equal(fullPool().length, 18);
  assert.equal(deck.filter((c) => c === 'cheonma').length, 1);
});

test('천마는 어디에 적혔든 맨 마지막 천마전에서 나온다', () => {
  const r = simulateRaid(['cheonma', 'ronin', 'guard', 'ronin'], ART_ORDER);
  const fs = foes(r.events);
  assert.deepEqual(
    fs.map((e) => [e.card, e.stage, e.slot]),
    [
      ['ronin', 1, 1],
      ['guard', 1, 2],
      ['ronin', 2, 3],
      ['cheonma', 3, 0],
    ],
  );
  assert.equal(fs[3].art, 'sword');
});

test('천마가 없으면 천마전은 비어 있고, 관문마다 운기조식 +1', () => {
  const r = simulateRaid(['elder'], []);
  // 기혈 3, 장로 4 → 쓰러짐
  assert.equal(r.success, false);
  const ok = simulateRaid(['ronin'], []);
  const stages = ok.events.filter((e) => e.type === 'stage');
  assert.deepEqual(
    stages.map((s) => [s.stage, s.rest, s.empty]),
    [
      [1, 0, false],
      [2, 1, true],
      [3, 1, true],
    ],
  );
  assert.equal(ok.finalHp, 3);
});

test('중독: 독 계열에게 맞으면 쌓이고, 이후 적을 만날 때마다 깎인다', () => {
  const r = simulateRaid(['cultist', 'cultist', 'elder'], ['vajra']);
  const fs = foes(r.events);
  // 6 → 4(중독1) → 중독 -1, 교도 -2 = 1(중독2) → 내원 +1 = 2 → 중독 -2 = 0 쓰러짐
  assert.deepEqual(
    fs.map((e) => [e.poisonTick, e.damage, e.poison, e.hp, e.outcome]),
    [
      [0, 2, 1, 4, 'hit'],
      [1, 2, 2, 1, 'hit'],
      [2, 0, 2, 0, 'down'],
    ],
  );
  assert.equal(fs[2].byPoison, true);
});

test('해독환: 중독되지 않고 독 피해는 절반(내림)', () => {
  const r = simulateRaid(['cultist', 'tangmun', 'ronin'], ['vajra', 'antidote']);
  const fs = foes(r.events);
  assert.deepEqual(
    fs.map((e) => [e.damage, e.poison]),
    [
      [1, 0],
      [2, 0],
      [2, 0],
    ],
  );
});

test('호신강기는 피해를 1 줄이지만 중독 피해는 못 줄인다', () => {
  const r = simulateRaid(['cultist', 'ronin'], ['vajra', 'aegis']);
  const fs = foes(r.events);
  assert.deepEqual([fs[0].damage, fs[0].poisoned], [1, true]);
  assert.deepEqual([fs[1].poisonTick, fs[1].damage], [1, 1]);
});

test('타구봉법은 잡졸을, 천잠보의는 암기·함정을 피해 없이 처치한다', () => {
  const r = simulateRaid(['ronin', 'guard', 'assassin', 'tangmun', 'trap'], ['staff', 'silk']);
  const fs = foes(r.events);
  assert.deepEqual(
    fs.map((e) => [e.outcome, e.art]),
    [
      ['slain', 'staff'],
      ['slain', 'staff'],
      ['slain', 'silk'],
      ['slain', 'silk'],
      ['slain', 'silk'],
    ],
  );
  // 기세 3에서 매화검법 +2, 다시 0부터
  assert.deepEqual(
    fs.map((e) => [e.plum, e.momentum]),
    [
      [false, 1],
      [false, 2],
      [true, 0],
      [false, 1],
      [false, 2],
    ],
  );
  assert.equal(r.finalHp, 3 + 2 + 1 + 1);
});

test('이기어검은 강도 6 이상인 첫 적에게 한 번만 저절로 발동한다', () => {
  const r = simulateRaid(['villain', 'guardian', 'bloodsword'], ['vajra', 'sword']);
  const fs = foes(r.events);
  // 사대악인(5)은 반응하지 않아 6 → 1, 호법(6)을 벰, 혈마검(7)에 쓰러짐
  assert.deepEqual(
    fs.map((e) => [e.card, e.outcome, e.art]),
    [
      ['villain', 'hit', undefined],
      ['guardian', 'slain', 'sword'],
      ['bloodsword', 'down', undefined],
    ],
  );
});

test('봉화는 이후 적의 강도를 1 올리고, 그래서 사대악인도 이기어검에 걸린다', () => {
  const r = simulateRaid(['beacon', 'villain', 'ronin'], ['vajra', 'sword']);
  const fs = foes(r.events);
  assert.deepEqual([fs[1].power, fs[1].outcome, fs[1].art], [6, 'slain', 'sword']);
  assert.deepEqual([fs[2].power, fs[2].damage], [3, 3]);
});

test('기관 함정의 강도는 그때까지 쓰러뜨린 적의 수, 은거 기인은 기혈 +2', () => {
  const r = simulateRaid(['ronin', 'hermit', 'ronin', 'trap'], ['vajra']);
  const fs = foes(r.events);
  assert.deepEqual(
    fs.map((e) => [e.card, e.power, e.hp]),
    [
      ['ronin', 2, 4],
      ['hermit', 0, 6],
      ['ronin', 2, 5],
      ['trap', 2, 3],
    ],
  );
  assert.equal(r.success, true);
});

test('내공만으로 천마를 버티려면 한 대도 맞지 않아야 한다', () => {
  // 6 + 운기조식 2 = 8, 호신강기로 8 → 7
  assert.equal(simulateRaid(['cheonma'], ['vajra', 'aegis']).finalHp, 1);
  assert.equal(simulateRaid(['cheonma'], ['vajra']).success, false);
  assert.equal(simulateRaid(['ronin', 'cheonma'], ['vajra', 'aegis']).success, false);
});

test('천마의 밀서는 태울 수 없다', () => {
  let s = createGame(seats(2), mulberry32(3));
  s.deck.push('cheonma');
  s = draw(s);
  assert.equal(s.pending, 'cheonma');
  assert.throws(() => dropArt(s, 'vajra'));
  const opts = cardOptions(s, s.turn, 'cheonma', mulberry32(1), 20);
  assert.equal(opts.length, 1);
  s = addToPile(s);
  assert.deepEqual(s.pile, ['cheonma']);
});

test('한 명만 남으면 그 사람이 잠입하고, 성공 2번이면 우승한다', () => {
  const rng = mulberry32(11);
  let s = createGame(seats(3), rng);
  const first = s.turn;
  s = fold(s);
  s = fold(s);
  assert.equal(s.phase, 'raid');
  assert.notEqual(s.raider, first);
  const raider = s.raider!;
  assert.equal(s.raid!.success, true);
  s = settleRaid(s, rng);
  assert.equal(s.players[raider].wins, 1);
  assert.equal(s.turn, raider);
  s = fold(s);
  s = fold(s);
  s = settleRaid(s, rng);
  // 두 번째 판은 다른 사람이 성공했을 수 있다
  assert.ok(s.phase === 'inn' || s.winner !== null);
});

test('실패 2번이면 탈락하고, 혼자 남으면 우승', () => {
  const rng = mulberry32(2);
  let s = createGame(seats(2), rng);
  for (let round = 0; round < 2; round++) {
    const loser = s.turn;
    s.deck.push('bloodsword');
    s = draw(s);
    s = addToPile(s);
    for (const art of ['sword', 'vajra'] as ArtId[]) {
      s.deck.push('ronin');
      s = draw(s);
      s = dropArt(s, art);
    }
    // 차례는 상대 → 나 → 상대 순으로 돌았다. 상대가 빠지면 내가 잠입한다
    const other = s.turn;
    assert.notEqual(other, loser);
    s = fold(s);
    assert.equal(s.raider, loser);
    assert.equal(s.raid!.success, false);
    s = settleRaid(s, rng);
    if (round === 0) {
      assert.equal(s.players[loser].fails, 1);
      assert.equal(s.turn, loser);
    } else {
      assert.equal(s.players[loser].out, true);
      assert.equal(s.phase, 'gameOver');
      assert.equal(s.winner, other);
    }
  }
});

test('모르는 풀: 내가 올리거나 태운 밀서는 빠진다', () => {
  let s = createGame(seats(2), mulberry32(4));
  const me = s.turn;
  s.deck.push('elder');
  s = draw(s);
  assert.equal(unknownPool(s, me).filter((c) => c === 'elder').length, 0);
  s = addToPile(s);
  assert.equal(unknownPool(s, me).length, fullPool().length - 1);
  assert.equal(unknownPool(s, s.turn).length, fullPool().length);
});

test('봇: 빈 살생부에서는 버티고, 승산 추정은 0~1', () => {
  const rng = mulberry32(9);
  let s = createGame(seats(4), rng);
  assert.equal(botBid(s, s.turn, 0, rng), 'draw');
  s = draw(s);
  const plan = botCard(s, s.turn, 0.5, rng);
  assert.ok(plan.choice.action === 'add' || ART_ORDER.includes(plan.choice.art));
  const odds = estimateSuccess(s, s.turn, rng, { samples: 50 });
  assert.ok(odds >= 0 && odds <= 1);
});

test('봇끼리 서버 없이 100판을 끝까지 돈다', () => {
  for (let g = 0; g < 100; g++) {
    const rng = mulberry32(500 + g);
    let s = createGame(seats(2 + (g % 3)), rng);
    let guard = 0;
    while (s.phase !== 'gameOver') {
      assert.ok(guard++ < 3000);
      if (s.phase === 'raid') {
        s = settleRaid(s, rng);
        continue;
      }
      if (botBid(s, s.turn, 0.5, rng) === 'fold') {
        s = fold(s);
        continue;
      }
      s = draw(s);
      const plan = botCard(s, s.turn, 0.5, rng);
      s = plan.choice.action === 'add' ? addToPile(s) : dropArt(s, plan.choice.art);
    }
    assert.ok(s.winner !== null);
  }
});
