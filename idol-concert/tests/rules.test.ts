import test from 'node:test';
import assert from 'node:assert/strict';
import { performStage, roundDeck, startingStage, SUPPORT_ORDER } from '../src/shared/rules.ts';

const ALL = SUPPORT_ORDER;

test('기본 장악력 3, 떼창·AR이 각각 +2', () => {
  assert.equal(startingStage([]), 3);
  assert.equal(startingStage(ALL), 7);
  assert.equal(startingStage(['ar']), 5);
});

test('공연 카드는 사고 13장 + 이벤트 2장', () => {
  assert.equal(roundDeck(['fanservice', 'guest']).length, 15);
});

test('세트리스트는 넣은 순서대로 공연하고 마지막 곡에 앵콜 +2', () => {
  const r = performStage(['howl', 'extension'], []);
  assert.deepEqual(r.steps.map((s) => [s.card, s.power, s.encore]), [['howl', 2, false], ['extension', 3, true]]);
  assert.equal(r.success, false); // 3 - 2 - 3 = -2
});

test('떼창이 있으면 앵콜 보너스가 사라진다', () => {
  const r = performStage(['howl', 'extension'], ['lightsea']);
  assert.equal(r.steps[1].power, 1);
  assert.equal(r.finalStage, 5 - 2 - 1);
});

test('분류별 지원이 사고를 막는다', () => {
  const r = performStage(['extension', 'zipper', 'howl', 'lift', 'blackout', 'crack'], ['rehearsal', 'director', 'coach']);
  assert.ok(r.success);
  assert.deepEqual(r.steps.map((s) => s.by), ['rehearsal', 'rehearsal', 'director', 'director', 'director', 'coach']);
  assert.equal(r.finalStage, 3);
});

test('멤버 커버는 첫 컨디션 사고 하나만 막는다', () => {
  const r = performStage(['throat', 'throat'], ['cover', 'lightsea', 'ar']);
  assert.equal(r.steps[0].outcome, 'blocked');
  assert.equal(r.steps[1].outcome, 'hit');
  assert.equal(r.finalStage, 7 - 6);
});

test('목 풀기 루틴은 음이탈을 막고, 커버는 아껴 둔다', () => {
  const r = performStage(['crack', 'stamina', 'fanservice'], ['coach', 'cover']);
  assert.equal(r.steps[0].by, 'coach');
  assert.equal(r.steps[1].by, 'cover');
  assert.ok(r.success);
});

test('팬서비스는 +1, 게스트는 지원으로 못 막는 다음 사고 하나를 막는다', () => {
  const r = performStage(['guest', 'howl', 'throat', 'fanservice'], ['director']);
  assert.deepEqual(r.steps.map((s) => s.outcome), ['guest', 'blocked', 'saved', 'boost']);
  assert.equal(r.finalStage, 4);
});

test('리허설과 다른 동선은 남은 지원 수가 강도', () => {
  const r = performStage(['reroute', 'fanservice'], ['rehearsal', 'director', 'coach']);
  assert.equal(r.steps[0].power, 3);
  assert.equal(r.success, false);
});

test('장악력이 0 이하가 되면 그 곡에서 멈춘다', () => {
  const r = performStage(['lift', 'howl', 'extension'], []);
  assert.equal(r.steps.length, 1);
  assert.equal(r.steps[0].outcome, 'down');
});
