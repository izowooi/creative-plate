import test from 'node:test';
import assert from 'node:assert/strict';
import { GameController, josa } from '../src/game/controller.ts';
import { mulberry32 } from '../src/shared/engine.ts';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('조사는 받침 유무를 따른다', () => {
  assert.equal(josa('권만석', '이', '가'), '권만석이');
  assert.equal(josa('서은재', '이', '가'), '서은재가');
  assert.equal(josa('나보람', '은', '는'), '나보람은');
  assert.equal(josa('이어폰', '을', '를'), '이어폰을');
  assert.equal(josa('택시비', '을', '를'), '택시비를');
});

// 서버가 없으면 AI 호출은 실패하고, 봇 판단과 기본 대사만으로 끝까지 진행돼야 한다
test('AI 서버 없이도 사람 1명과 AI 3명이 게임을 끝까지 진행한다', async () => {
  for (const seed of [1, 2, 3]) {
    const rng = mulberry32(seed);
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '권만석', charId: 'kwon' },
        { name: '문경희', charId: 'kyunghee' },
        { name: '나보람', charId: 'boram' },
      ],
      { pace: 0, rng },
    );
    c.start();
    let guard = 0;
    while (c.getSnapshot().game.phase !== 'gameOver') {
      assert.ok(guard++ < 20_000, '게임이 끝나지 않음');
      const s = c.getSnapshot();
      if (s.run) c.advance();
      else if (c.canAct()) {
        if (s.game.pending) c.humanAdd();
        else if (s.odds < 0.6 && s.game.route.length > 0) c.humanLeave();
        else c.humanDraw();
      }
      await tick();
    }
    const end = c.getSnapshot();
    assert.ok(end.game.winner !== null);
    assert.ok(end.chat.some((m) => m.seat >= 0 && m.seat !== end.human), 'AI 대사가 하나도 없음');
    assert.ok(end.chat.some((m) => m.text.includes('이달의 우수사원')));
    c.dispose();
  }
});

test('튜토리얼은 안내한 행동만 받고, 대본대로 앞으로 메기·교통카드·빈자리·택시를 거쳐 정시에 도착한다', async () => {
  const { TUTORIAL_STEPS, coachFor } = await import('../src/game/tutorial.ts');
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '나보람', charId: 'boram' },
    ],
    { pace: 0, tutorial: true },
  );
  c.start();

  c.humanDraw();
  assert.equal(c.getSnapshot().game.pending, null, '읽기 단계에서는 제보 확인이 무시된다');

  let guard = 0;
  while (!c.getSnapshot().tutorialDone) {
    assert.ok(guard++ < 5000, '튜토리얼이 끝나지 않음');
    const s = c.getSnapshot();
    const run = s.run && s.game.run ? { ...s.run, events: s.game.run.events, success: s.game.run.success } : null;
    const coach = coachFor(s.tutorialStep, run, c.canAct());
    assert.ok(coach && coach.text.length > 0, '안내가 비어 있음');
    if (s.run) c.advance();
    else if (coach.expect === 'next') c.coachNext();
    else if (c.canAct()) {
      if (coach.expect === 'draw') c.humanDraw();
      else if (coach.expect === 'add') c.humanAdd();
      else if (coach.expect === 'drop') {
        assert.equal(c.canDrop('coffee'), false);
        c.humanDrop('coffee'); // 안내와 다른 준비물은 무시된다
        assert.ok(c.getSnapshot().game.gear.includes('coffee'));
        assert.equal(c.canDrop(coach.gear!), true);
        c.humanDrop(coach.gear!);
      }
    }
    await tick();
  }

  const end = c.getSnapshot();
  const g = end.game;
  assert.equal(end.tutorialStep, TUTORIAL_STEPS.length - 1);
  assert.equal(g.commuter, end.human);
  assert.deepEqual(g.route, ['manspread', 'gate', 'skip']);
  assert.deepEqual(g.gear, ['coffee', 'card', 'frontpack', 'taxi']);
  const run = g.run!;
  assert.equal(run.success, true);
  assert.equal(run.finalStamina, 4);
  assert.equal(run.finalSlack, 5);
  const outcomes = run.events.filter((e) => e.type === 'card').map((e) => `${e.card}:${e.outcome}:${e.seated ? '자리' : '-'}`);
  assert.deepEqual(outcomes, ['manspread:blocked:-', 'gate:blocked:자리', 'skip:taxi:-']);
  assert.deepEqual(g.players[end.human].discarded, ['sindorim']);
  c.dispose();
});

test('개발용 데모 상태를 바로 띄운다', () => {
  for (const demo of ['prep', 'card', 'run', 'boss', 'taxi', 'win', 'fail', 'over'] as const) {
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '권만석', charId: 'kwon' },
        { name: '서은재', charId: 'eunjae' },
        { name: '나보람', charId: 'boram' },
      ],
      { pace: 0, demo, rng: mulberry32(4) },
    );
    c.start();
    const s = c.getSnapshot();
    assert.equal(c.canAct(), demo === 'prep' || demo === 'card');
    if (demo === 'card') assert.equal(s.game.pending, 'stairs');
    if (demo === 'win') assert.equal(s.game.run!.success, true);
    if (demo === 'fail') assert.equal(s.game.run!.success, false);
    if (demo === 'boss') assert.ok(s.game.run!.events.some((e) => e.type === 'card' && e.station === '신도림'));
    if (demo === 'taxi') assert.ok(s.game.run!.events.some((e) => e.type === 'card' && e.outcome === 'taxi'));
    c.dispose();
  }
});
