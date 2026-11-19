// 웹판 규칙 엔진의 결과를 기준값으로 뽑는다: node tests/golden/gen.ts > tests/golden/golden.json
// Godot판은 같은 시드에서 이 값과 한 글자도 다르지 않아야 한다.
import { botBid, botCard } from '../../../wuxia-murim/src/shared/bot.ts';
import { addToPile, createGame, draw, dropArt, fold, mulberry32, settleRaid, shuffle } from '../../../wuxia-murim/src/shared/engine.ts';
import { ART_ORDER, fullPool, simulateRaid } from '../../../wuxia-murim/src/shared/rules.ts';

const rngHead = (() => {
  const r = mulberry32(12345);
  return Array.from({ length: 20 }, () => r());
})();

const raids = [];
{
  const rng = mulberry32(777);
  for (let i = 0; i < 400; i++) {
    const len = Math.floor(rng() * 14);
    const pile = shuffle(fullPool(), rng).slice(0, len);
    const arts = ART_ORDER.filter(() => rng() < 0.55);
    raids.push({ pile, arts, result: simulateRaid(pile, arts) });
  }
}

const BOTS = [
  { courage: 0.55, bluff: 0.3 },
  { courage: 0.9, bluff: 0.6 },
  { courage: 0.6, bluff: 0.5 },
  { courage: 0.45, bluff: 0.9 },
  { courage: 0.2, bluff: 0.15 },
  { courage: 0.7, bluff: 0.75 },
];

const games = [];
for (let g = 0; g < 12; g++) {
  const seats = 2 + (g % 3);
  const seed = 1000 + g;
  const rng = mulberry32(seed);
  const picks = Array.from({ length: seats }, (_, i) => BOTS[(g + i * 2) % BOTS.length]);
  let s = createGame(picks.map((_, i) => ({ name: `b${i}`, charId: 'x' })), rng);
  const log: string[] = [];
  let guard = 0;
  while (s.phase !== 'gameOver' && guard++ < 2000) {
    if (s.phase === 'raid') {
      log.push(`raid:${s.raider}:${s.raid!.success ? 1 : 0}:${s.raid!.finalHp}:${s.pile.join(',')}`);
      s = settleRaid(s, rng);
      continue;
    }
    const bot = picks[s.turn];
    if (botBid(s, s.turn, bot.courage, rng) === 'fold') {
      log.push(`fold:${s.turn}`);
      s = fold(s);
      continue;
    }
    s = draw(s);
    const plan = botCard(s, s.turn, bot.courage, rng, 0.25 + 0.5 * bot.bluff);
    log.push(plan.choice.action === 'add' ? `add:${s.turn}:${s.pending}` : `drop:${s.turn}:${s.pending}:${plan.choice.art}`);
    s = plan.choice.action === 'add' ? addToPile(s) : dropArt(s, plan.choice.art);
  }
  games.push({ seed, seats, log, winner: s.winner, round: s.round });
}

console.log(JSON.stringify({ rngHead, raids, games }));
