// 봇끼리 게임을 돌려 밸런스를 본다: node scripts/simulate.ts [게임수] [인원]
import { botBid, botCard } from '../src/shared/bot.ts';
import { addToPaper, createGame, draw, dropGear, mulberry32, settleExam, sleep } from '../src/shared/engine.ts';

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
let paperSum = 0;
let passed = 0;
let gearLeft = 0;
let roundsPerGame = 0;
let deckOut = 0;
for (let g = 0; g < games; g++) {
  const rng = mulberry32(1000 + g);
  const picks = Array.from({ length: seats }, (_, i) => BOTS[(g + i * 2) % BOTS.length]);
  let s = createGame(picks.map((_, i) => ({ name: `b${i}`, charId: 'x' })), rng);
  let guard = 0;
  while (s.phase !== 'gameOver' && guard++ < 2000) {
    if (s.phase === 'exam') {
      rounds++;
      paperSum += s.paper.length;
      gearLeft += s.gear.length;
      if (s.deck.length === 0) deckOut++;
      if (s.exam!.success) passed++;
      s = settleExam(s, rng);
      continue;
    }
    const bot = picks[s.turn];
    if (botBid(s, s.turn, bot.courage, rng) === 'sleep') {
      s = sleep(s);
      continue;
    }
    s = draw(s);
    const plan = botCard(s, s.turn, bot.courage, rng, 0.25 + 0.5 * bot.bluff);
    s = plan.choice.action === 'add' ? addToPaper(s) : dropGear(s, plan.choice.gear);
  }
  roundsPerGame += s.round;
}
console.log(
  JSON.stringify({
    seats,
    games,
    avgPaper: +(paperSum / rounds).toFixed(2),
    passRate: +(passed / rounds).toFixed(3),
    avgGearLeft: +(gearLeft / rounds).toFixed(2),
    roundsPerGame: +(roundsPerGame / games).toFixed(2),
    deckOutRate: +(deckOut / rounds).toFixed(3),
  }),
);
