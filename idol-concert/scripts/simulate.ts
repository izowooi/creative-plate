// 봇끼리 돌려 밸런스를 본다: node scripts/simulate.ts [게임 수]
import { botBid, botCue } from '../src/shared/bot.ts';
import { addToSetlist, checkCue, createGame, dropSupport, mulberry32, settleStage, yieldEncore } from '../src/shared/engine.ts';

const games = Number(process.argv[2] ?? 300);
const courage = [0.8, 0.6, 0.5, 0.3];
const bluff = [0.3, 0.45, 0.75, 0.15];
let rounds = 0, setlistSum = 0, stages = 0, wins = 0, exhausted = 0, startSum = 0;
const dropCount: Record<string, number> = {};
for (let g = 0; g < games; g++) {
  const rng = mulberry32(1000 + g);
  let s = createGame(courage.map((_, i) => ({ name: `b${i}`, charId: `b${i}` })), rng);
  let guard = 0;
  while (s.phase !== 'gameOver' && guard++ < 5000) {
    if (s.phase === 'stage') {
      stages++; setlistSum += s.setlist.length; if (s.result!.success) wins++; if (s.deck.length === 0) exhausted++;
      startSum += s.result!.startStage;
      for (const d of s.dropped) dropCount[d.support] = (dropCount[d.support] ?? 0) + 1;
      s = settleStage(s, rng);
      rounds++;
      continue;
    }
    const v = s.turn;
    if (botBid(s, v, courage[v], rng) === 'yield') { s = yieldEncore(s); continue; }
    s = checkCue(s);
    const plan = botCue(s, v, courage[v], rng, 0.25 + 0.5 * bluff[v]);
    s = plan.choice.action === 'add' ? addToSetlist(s) : dropSupport(s, plan.choice.support);
  }
}
console.log({
  games,
  roundsPerGame: +(rounds / games).toFixed(2),
  avgSetlist: +(setlistSum / stages).toFixed(2),
  successRate: +(wins / stages).toFixed(3),
  deckExhaustedRate: +(exhausted / stages).toFixed(3),
  avgStartStage: +(startSum / stages).toFixed(2),
  dropsPerStage: Object.fromEntries(Object.entries(dropCount).map(([k, v]) => [k, +(v / stages).toFixed(2)])),
});
