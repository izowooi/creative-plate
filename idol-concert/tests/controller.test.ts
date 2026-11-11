import test from 'node:test';
import assert from 'node:assert/strict';
import { GameController, josa } from '../src/game/controller.ts';
import { mulberry32 } from '../src/shared/engine.ts';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('조사는 받침 유무를 따른다', () => {
  assert.equal(josa('한별', '이', '가'), '한별이');
  assert.equal(josa('루루', '이', '가'), '루루가');
});

test('AI 서버 없이도 사람 1명과 AI 3명이 게임을 끝까지 진행한다', async () => {
  for (const seed of [1, 2, 3]) {
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '서리', charId: 'seori' },
        { name: '콩이', charId: 'kongi' },
        { name: '다온', charId: 'daon' },
      ],
      { pace: 0, rng: mulberry32(seed) },
    );
    c.start();
    let guard = 0;
    while (c.getSnapshot().game.phase !== 'gameOver') {
      assert.ok(guard++ < 20_000, '게임이 끝나지 않음');
      const s = c.getSnapshot();
      if (s.stage) c.advance();
      else if (c.canAct()) {
        if (s.game.pending) c.humanAdd();
        else if (s.odds < 0.6 && s.game.setlist.length > 0) c.humanYield();
        else c.humanCheck();
      }
      await tick();
    }
    const end = c.getSnapshot();
    assert.ok(end.game.winner !== null);
    assert.ok(end.chat.some((m) => m.seat >= 0 && m.seat !== end.human), 'AI 대사가 없음');
    assert.ok(end.chat.some((m) => m.text.includes('월드투어')));
    c.dispose();
  }
});

test('튜토리얼은 안내한 행동만 받고, 대본대로 무대 성공으로 끝난다', async () => {
  const { TUTORIAL_STEPS, coachFor } = await import('../src/game/tutorial.ts');
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '한별', charId: 'hanbyeol' },
    ],
    { pace: 0, tutorial: true },
  );
  c.start();
  c.humanCheck(); // 읽기 단계라 무시
  assert.equal(c.getSnapshot().game.pending, null);

  let guard = 0;
  while (!c.getSnapshot().tutorialDone) {
    assert.ok(guard++ < 5000, '튜토리얼이 끝나지 않음');
    const s = c.getSnapshot();
    const step = TUTORIAL_STEPS[s.tutorialStep];
    if (s.stage) c.advance();
    else if (step?.expect === 'next') c.coachNext();
    else if (c.canAct()) {
      if (step.expect === 'check') {
        c.humanYield(); // 튜토리얼에선 양보 불가
        assert.equal(c.getSnapshot().game.phase, 'backstage');
        c.humanCheck();
      } else if (step.expect === 'add') {
        c.humanDrop('ar'); // 안내와 다른 행동은 무시
        assert.ok(c.getSnapshot().game.pending);
        c.humanAdd();
      } else if (step.expect === 'drop') {
        c.humanAdd();
        assert.ok(c.getSnapshot().game.pending, '넣기는 무시돼야 함');
        c.humanDrop(step.support!);
      }
    }
    assert.ok(coachFor(s.tutorialStep, s.stage, c.canAct()), '안내 문구가 비면 안 됨');
    await tick();
  }
  const g = c.getSnapshot().game;
  assert.deepEqual(g.setlist, ['howl', 'fanservice', 'throat', 'extension']);
  assert.deepEqual(g.support.sort(), ['ar', 'coach', 'cover', 'director', 'lightsea']);
  assert.ok(g.result!.success);
  assert.equal(g.result!.finalStage, 7);
  assert.equal(g.result!.steps[3].power, 1); // 떼창이 앵콜 보너스를 지운다
  assert.deepEqual(g.result!.steps.map((s) => s.outcome), ['blocked', 'boost', 'blocked', 'hit']);
  c.dispose();
});
