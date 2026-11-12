// 봇끼리 게임을 돌려 균형을 본다: node scripts/simulate.ts [게임수] [인원]
import { botBid, botCard } from '../src/shared/bot.ts';
import { ART_ORDER } from '../src/shared/rules.ts';
import { addToPile, createGame, draw, dropArt, mulberry32, settleRaid, fold } from '../src/shared/engine.ts';

const games = Number(process.argv[2] ?? 150);
const seats = Number(process.argv[3] ?? 4);
const BOTS = [
  { courage: 0.55, bluff: 0.3 },
  { courage: 0.9, bluff: 0.6 },
  { courage: 0.6, bluff: 0.5 },
  { courage: 0.45, bluff: 0.9 },
  { courage: 0.2, bluff: 0.15 },
  { courage: 0.7, bluff: 0.75 },
];

let rounds = 0;
let pileSum = 0;
let passed = 0;
let artsLeft = 0;
let roundsPerGame = 0;
let deckOut = 0;
let boss = 0;
const dropped: Record<string, number> = Object.fromEntries(ART_ORDER.map((a) => [a, 0]));
for (let g = 0; g < games; g++) {
  const rng = mulberry32(1000 + g);
  const picks = Array.from({ length: seats }, (_, i) => BOTS[(g + i * 2) % BOTS.length]);
  let s = createGame(picks.map((_, i) => ({ name: `b${i}`, charId: 'x' })), rng);
  let guard = 0;
  while (s.phase !== 'gameOver' && guard++ < 2000) {
    if (s.phase === 'raid') {
      rounds++;
      pileSum += s.pile.length;
      artsLeft += s.arts.length;
      if (s.deck.length === 0) deckOut++;
      if (s.raid!.success) passed++;
      for (const a of ART_ORDER) if (!s.arts.includes(a)) dropped[a]++;
      if (s.pile.includes('cheonma')) boss++;
      s = settleRaid(s, rng);
      continue;
    }
    const bot = picks[s.turn];
    if (botBid(s, s.turn, bot.courage, rng) === 'fold') {
      s = fold(s);
      continue;
    }
    s = draw(s);
    const plan = botCard(s, s.turn, bot.courage, rng, 0.25 + 0.5 * bot.bluff);
    s = plan.choice.action === 'add' ? addToPile(s) : dropArt(s, plan.choice.art);
  }
  roundsPerGame += s.round;
}
console.log(
  JSON.stringify({
    seats,
    games,
    avgPile: +(pileSum / rounds).toFixed(2),
    successRate: +(passed / rounds).toFixed(3),
    avgArtsLeft: +(artsLeft / rounds).toFixed(2),
    roundsPerGame: +(roundsPerGame / games).toFixed(2),
    deckOutRate: +(deckOut / rounds).toFixed(3),
    bossRate: +(boss / rounds).toFixed(3),
    dropRate: Object.fromEntries(ART_ORDER.map((a) => [a, +(dropped[a] / rounds).toFixed(2)])),
  }),
);
