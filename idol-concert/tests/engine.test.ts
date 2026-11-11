import test from 'node:test';
import assert from 'node:assert/strict';
import { botBid, botCue, estimateSuccess } from '../src/shared/bot.ts';
import {
  addToSetlist, checkCue, createGame, dropSupport, mulberry32, settleStage, unknownPool, yieldEncore,
} from '../src/shared/engine.ts';

const seats = [
  { name: '나', charId: null },
  { name: '한별', charId: 'hanbyeol' },
  { name: '루루', charId: 'lulu' },
];

test('새 공연은 이벤트 2장을 공개하고 큐시트 15장, 지원 6개로 시작한다', () => {
  const g = createGame(seats, mulberry32(1));
  assert.equal(g.specials.length, 2);
  assert.equal(g.deck.length, 15);
  assert.equal(g.support.length, 6);
  for (const s of g.specials) assert.ok(g.deck.includes(s));
});

test('넣기·빼기·양보 후 마지막 한 명이 무대에 선다', () => {
  let g = createGame(seats, mulberry32(2));
  g.turn = 0;
  g = addToSetlist(checkCue(g));
  assert.equal(g.setlist.length, 1);
  assert.equal(g.turn, 1);
  g = dropSupport(checkCue(g), 'ar');
  assert.ok(!g.support.includes('ar'));
  assert.equal(g.members[1].dropped.length, 1);
  g = yieldEncore(g);
  assert.equal(g.phase, 'backstage');
  g = yieldEncore(g);
  assert.equal(g.phase, 'stage');
  assert.equal(g.performer, 1);
  assert.ok(g.result);
});

test('큐시트가 바닥나면 다음 차례가 무대에 선다', () => {
  let g = createGame(seats, mulberry32(3));
  while (g.phase === 'backstage') g = addToSetlist(checkCue(g));
  assert.equal(g.setlist.length, 15);
  assert.equal(g.phase, 'stage');
});

test('성공 2번이면 월드투어 확정으로 게임이 끝난다', () => {
  let g = createGame(seats, mulberry32(4));
  g.members[0].wins = 1;
  g.turn = 1;
  g = yieldEncore(yieldEncore(g)); // 1, 2가 양보 → 0이 무대 (빈 세트리스트는 성공)
  assert.equal(g.performer, 0);
  g = settleStage(g, mulberry32(5));
  assert.equal(g.phase, 'gameOver');
  assert.equal(g.winner, 0);
});

test('모르는 카드 풀에서 내가 넣은 카드와 확인 중인 카드는 빠진다', () => {
  let g = createGame(seats, mulberry32(6));
  g.turn = 0;
  g = checkCue(g);
  const seen = g.pending!;
  assert.equal(unknownPool(g, 0).length, 14);
  g = addToSetlist(g);
  assert.equal(unknownPool(g, 0).length, 14);
  assert.equal(unknownPool(g, 1).length, 15);
  assert.ok(g.members[0].added.includes(seen));
});

test('봇은 빈 세트리스트에서 양보하지 않고, 승산 추정은 0~1', () => {
  const rng = mulberry32(7);
  const g = createGame(seats, rng);
  assert.equal(botBid(g, g.turn, 0, rng), 'check');
  const odds = estimateSuccess(g, 0, rng);
  assert.ok(odds >= 0 && odds <= 1);
  const plan = botCue(checkCue(g), g.turn, 0.5, rng);
  assert.ok(plan.choice.action === 'add' || g.support.includes(plan.choice.support));
});
