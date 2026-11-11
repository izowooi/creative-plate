import test from 'node:test';
import assert from 'node:assert/strict';
import { GameController, josa } from '../src/game/controller.ts';
import { mulberry32 } from '../src/shared/engine.ts';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('조사는 받침 유무를 따른다', () => {
  assert.equal(josa('한서윤', '이', '가'), '한서윤이');
  assert.equal(josa('강도현', '이', '가'), '강도현이');
  assert.equal(josa('최예린', '은', '는'), '최예린은');
  assert.equal(josa('도시락', '을', '를'), '도시락을');
  assert.equal(josa('청심환', '을', '를'), '청심환을');
});

// 서버가 없으면 AI 호출은 실패하고, 봇 판단과 기본 대사만으로 끝까지 진행돼야 한다
test('AI 서버 없이도 사람 1명과 AI 3명이 게임을 끝까지 진행한다', async () => {
  for (const seed of [1, 2, 3]) {
    const rng = mulberry32(seed);
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '한서윤', charId: 'seoyun' },
        { name: '박재석', charId: 'jaeseok' },
        { name: '최예린', charId: 'yerin' },
      ],
      { pace: 0, rng },
    );
    c.start();
    let guard = 0;
    while (c.getSnapshot().game.phase !== 'gameOver') {
      assert.ok(guard++ < 20_000, '게임이 끝나지 않음');
      const s = c.getSnapshot();
      if (s.exam) c.advance();
      else if (c.canAct()) {
        if (s.game.pending) c.humanAdd();
        else if (s.odds < 0.6 && s.game.paper.length > 0) c.humanSleep();
        else c.humanDraw();
      }
      await tick();
    }
    const end = c.getSnapshot();
    assert.ok(end.game.winner !== null);
    assert.ok(end.chat.some((m) => m.seat >= 0 && m.seat !== end.human), 'AI 대사가 하나도 없음');
    assert.ok(end.chat.some((m) => m.text.includes('수능 대박')));
    c.dispose();
  }
});

test('튜토리얼은 안내한 행동만 받고, 대본대로 연필 굴리기·쉬는 시간·짝수형·도시락을 거쳐 통과한다', async () => {
  const { TUTORIAL_STEPS, coachFor } = await import('../src/game/tutorial.ts');
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '최예린', charId: 'yerin' },
    ],
    { pace: 0, tutorial: true },
  );
  c.start();

  c.humanDraw();
  assert.equal(c.getSnapshot().game.pending, null, '읽기 단계에서는 뽑기가 무시된다');

  let guard = 0;
  while (!c.getSnapshot().tutorialDone) {
    assert.ok(guard++ < 5000, '튜토리얼이 끝나지 않음');
    const s = c.getSnapshot();
    const exam = s.exam && s.game.exam ? { ...s.exam, events: s.game.exam.events, success: s.game.exam.success } : null;
    const coach = coachFor(s.tutorialStep, exam, c.canAct());
    assert.ok(coach && coach.text.length > 0, '안내가 비어 있음');
    if (s.exam) c.advance();
    else if (coach.expect === 'next') c.coachNext();
    else if (c.canAct()) {
      if (coach.expect === 'draw') c.humanDraw();
      else if (coach.expect === 'add') c.humanAdd();
      else if (coach.expect === 'drop') {
        c.humanDrop('lunch'); // 안내와 다른 준비물은 무시된다
        assert.ok(c.getSnapshot().game.gear.includes('lunch'));
        c.humanDrop(coach.gear!);
      }
    }
    await tick();
  }

  const end = c.getSnapshot();
  const g = end.game;
  assert.equal(end.tutorialStep, TUTORIAL_STEPS.length - 1);
  assert.equal(g.examinee, end.human);
  assert.deepEqual(g.paper, ['leg', 'nonfic', 'math']);
  assert.deepEqual(g.gear, ['lunch', 'even', 'guess', 'seal']);
  const exam = g.exam!;
  assert.equal(exam.success, true);
  assert.equal(exam.finalMental, 8);
  const outcomes = exam.events.filter((e) => e.type === 'card').map((e) => `${e.card}:${e.outcome}`);
  assert.deepEqual(outcomes, ['leg:hit', 'nonfic:guessed', 'math:blocked']);
  assert.deepEqual(g.players[end.human].discarded, ['panic']);
  c.dispose();
});
