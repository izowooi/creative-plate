import test from 'node:test';
import assert from 'node:assert/strict';
import { GameController, josa } from '../src/game/controller.ts';
import { mulberry32 } from '../src/shared/engine.ts';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('조사는 받침 유무를 따른다', () => {
  assert.equal(josa('로크', '이', '가'), '로크가');
  assert.equal(josa('브롬', '이', '가'), '브롬이');
  assert.equal(josa('크라켄', '을', '를'), '크라켄을');
});

// 서버가 없으면 AI 호출은 실패하고, 기본 봇과 기본 대사만으로 끝까지 진행돼야 한다
test('AI 서버 없이도 사람 1명과 AI 3명이 게임을 끝까지 진행한다', async () => {
  for (const seed of [1, 2, 3]) {
    const rng = mulberry32(seed);
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '로크', charId: 'rook' },
        { name: '핍', charId: 'pip' },
        { name: '브롬', charId: 'brom' },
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
        else if (s.odds < 0.6 && s.game.dungeon.length > 0) c.humanPass();
        else c.humanDraw();
      }
      await tick();
    }
    const end = c.getSnapshot();
    assert.ok(end.game.winner !== null);
    assert.ok(end.chat.some((m) => m.seat >= 0 && m.seat !== end.human), 'AI 대사가 하나도 없음');
    assert.ok(end.chat.some((m) => m.text.includes('우승')));
    c.dispose();
  }
});

test('튜토리얼은 안내한 행동만 받고, 대본대로 돌파에 성공하며 끝난다', async () => {
  const { TUTORIAL_STEPS, coachFor } = await import('../src/game/tutorial.ts');
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '세라핀', charId: 'seraphine' },
    ],
    { pace: 0, tutorial: true },
  );
  c.start();

  // 첫 단계는 읽기 단계라 카드 뽑기를 눌러도 아무 일도 일어나지 않는다
  c.humanDraw();
  assert.equal(c.getSnapshot().game.pending, null);
  assert.equal(c.getSnapshot().tutorialStep, 0);

  let guard = 0;
  while (!c.getSnapshot().tutorialDone) {
    assert.ok(guard++ < 5000, '튜토리얼이 끝나지 않음');
    const s = c.getSnapshot();
    const coach = coachFor(s.tutorialStep, s.run, c.canAct());
    assert.ok(coach, '안내가 비어 있음');
    assert.ok(coach.text.length > 0);
    if (s.run) c.advance();
    else if (coach.expect === 'next') c.coachNext();
    else if (c.canAct()) {
      if (coach.expect === 'draw') c.humanDraw();
      else if (coach.expect === 'add') c.humanAdd();
      else if (coach.expect === 'sacrifice') {
        c.humanSacrifice('armor'); // 안내와 다른 장비는 무시된다
        assert.ok(c.getSnapshot().game.gear.includes('armor'));
        c.humanSacrifice(coach.gear!);
      }
    }
    await tick();
  }

  const end = c.getSnapshot();
  assert.equal(end.tutorialStep, TUTORIAL_STEPS.length - 1);
  assert.equal(end.game.challenger, end.human);
  assert.equal(end.game.run!.success, true);
  assert.equal(end.game.run!.finalHp, 2);
  assert.deepEqual(end.game.run!.steps.map((x) => x.monster), ['captain', 'crab', 'wisp', 'slime']);
  assert.deepEqual(end.game.players[end.human].discarded, ['dragon']);
  c.dispose();
});
