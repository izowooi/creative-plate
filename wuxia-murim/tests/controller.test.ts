import test from 'node:test';
import assert from 'node:assert/strict';
import { GameController, josa, raidHud } from '../src/game/controller.ts';
import { mulberry32 } from '../src/shared/engine.ts';

const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

test('조사는 받침 유무를 따른다', () => {
  assert.equal(josa('서하린', '이', '가'), '서하린이');
  assert.equal(josa('남궁휘', '이', '가'), '남궁휘가');
  assert.equal(josa('마두팔', '은', '는'), '마두팔은');
  assert.equal(josa('해독환', '을', '를'), '해독환을');
  assert.equal(josa('호신강기', '을', '를'), '호신강기를');
});

// 서버가 없으면 AI 호출은 실패하고, 봇 판단과 기본 대사만으로 끝까지 진행돼야 한다
test('AI 서버 없이도 사람 1명과 AI 3명이 게임을 끝까지 진행한다', async () => {
  for (const seed of [1, 2, 3]) {
    const rng = mulberry32(seed);
    const c = new GameController(
      [
        { name: '나', charId: null },
        { name: '남궁휘', charId: 'hwi' },
        { name: '당채련', charId: 'chaeryeon' },
        { name: '진만석', charId: 'manseok' },
      ],
      { pace: 0, rng },
    );
    c.start();
    let guard = 0;
    while (c.getSnapshot().game.phase !== 'gameOver') {
      assert.ok(guard++ < 20_000, '게임이 끝나지 않음');
      const s = c.getSnapshot();
      if (s.raid) c.advance();
      else if (c.canAct()) {
        if (s.game.pending) c.humanAdd();
        else if (s.odds < 0.6 && s.game.pile.length > 0) c.humanFold();
        else c.humanDraw();
      }
      await tick();
    }
    const end = c.getSnapshot();
    assert.ok(end.game.winner !== null);
    assert.ok(end.chat.some((m) => m.seat >= 0 && m.seat !== end.human), 'AI 대사가 하나도 없음');
    assert.ok(end.chat.some((m) => m.text.includes('강호제일')));
    c.dispose();
  }
});

test('사람은 천마의 밀서를 태울 수 없다', async () => {
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '서하린', charId: 'harin' },
    ],
    { pace: 0, rng: mulberry32(5) },
  );
  const g = c.getSnapshot().game;
  g.turn = 0;
  g.deck.push('cheonma');
  c.humanDraw();
  assert.equal(c.getSnapshot().game.pending, 'cheonma');
  c.humanDrop('vajra');
  assert.equal(c.getSnapshot().game.pending, 'cheonma', '태우기가 무시된다');
  assert.equal(c.getSnapshot().game.arts.length, 6);
  c.dispose();
});

test('튜토리얼은 안내한 행동만 받고, 대본대로 타구봉법·해독환·이기어검·매화검법을 거쳐 성공한다', async () => {
  const { TUTORIAL_STEPS, coachFor } = await import('../src/game/tutorial.ts');
  const c = new GameController(
    [
      { name: '나', charId: null },
      { name: '서하린', charId: 'harin' },
    ],
    { pace: 0, tutorial: true },
  );
  c.start();

  c.humanDraw();
  assert.equal(c.getSnapshot().game.pending, null, '읽기 단계에서는 뽑기가 무시된다');

  let guard = 0;
  const beats = new Set<string>();
  while (!c.getSnapshot().tutorialDone) {
    assert.ok(guard++ < 5000, '튜토리얼이 끝나지 않음');
    const s = c.getSnapshot();
    const raid = s.raid && s.game.raid ? { ...s.raid, events: s.game.raid.events, success: s.game.raid.success } : null;
    const coach = coachFor(s.tutorialStep, raid, c.canAct());
    assert.ok(coach && coach.text.length > 0, '안내가 비어 있음');
    if (s.raid) {
      beats.add(s.raid.beat);
      c.advance();
    } else if (coach.expect === 'next') c.coachNext();
    else if (c.canAct()) {
      if (coach.expect === 'draw') c.humanDraw();
      else if (coach.expect === 'add') c.humanAdd();
      else if (coach.expect === 'drop') {
        c.humanDrop('vajra'); // 안내와 다른 무공은 무시된다
        assert.ok(c.getSnapshot().game.arts.includes('vajra'));
        c.humanDrop(coach.art!);
      }
    }
    await tick();
  }

  const end = c.getSnapshot();
  const g = end.game;
  assert.equal(end.tutorialStep, TUTORIAL_STEPS.length - 1);
  assert.equal(g.raider, end.human);
  assert.deepEqual(g.pile, ['ronin', 'guard', 'cultist', 'cheonma']);
  assert.deepEqual(g.arts, ['vajra', 'antidote', 'staff', 'silk', 'sword']);
  const raid = g.raid!;
  assert.equal(raid.success, true);
  assert.equal(raid.finalHp, 9);
  const outcomes = raid.events.filter((e) => e.type === 'foe').map((e) => `${e.card}:${e.outcome}${e.art ? `:${e.art}` : ''}${e.plum ? ':plum' : ''}`);
  assert.deepEqual(outcomes, ['ronin:slain:staff', 'guard:slain:staff', 'cultist:hit', 'cheonma:slain:sword:plum']);
  assert.deepEqual(g.players[end.human].discarded, ['bloodsword']);
  assert.ok(beats.has('omen') && beats.has('plum'), '천마 강림·매화검법 박자가 빠짐');
  c.dispose();
});

test('상태창 수치는 박자를 따라간다: 중독 → 격돌 → 매화검법', async () => {
  const { simulateRaid } = await import('../src/shared/rules.ts');
  // 교도에게 중독(기혈 6→4), 낭인·수문위사는 타구봉법, 호법은 이기어검으로 기세 3
  const r = simulateRaid(['cultist', 'ronin', 'guard', 'guardian'], ['vajra', 'staff', 'sword']);
  const ev = r.events;
  const at = (index: number, beat: 'enter' | 'tick' | 'resolve' | 'plum') => raidHud(ev, { index, beat }, r.startHp);
  assert.equal(at(1, 'enter').hp, 6);
  assert.deepEqual([at(1, 'resolve').hp, at(1, 'resolve').poison], [4, 1]);
  assert.equal(at(2, 'tick').hp, 3, '낭인을 만나며 중독 1');
  assert.deepEqual([at(2, 'resolve').hp, at(2, 'resolve').momentum], [3, 1]);
  const last = ev.map((e) => e.type).lastIndexOf('foe');
  assert.equal(ev[last].type === 'foe' && ev[last].plum, true);
  assert.equal(at(last, 'resolve').momentum, 3);
  assert.equal(at(last, 'plum').hp, at(last, 'resolve').hp + 2);
  assert.equal(at(last, 'plum').swordUsed, true);
  assert.equal(r.success, true);
});
