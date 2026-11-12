// 봇끼리 게임을 돌려 밸런스를 본다: node scripts/simulate.ts [게임수] [인원]
// 인원을 생략하면 2·3·4인을 모두 돌리고, 준비물별 기여도도 함께 출력한다.
import { botBid, botCard } from '../src/shared/bot.ts';
import { addToRoute, createGame, draw, dropGear, mulberry32, roundDeck, settleCommute, takeLeave } from '../src/shared/engine.ts';
import { GEARS, GEAR_ORDER, simulateCommute, type GearId } from '../src/shared/rules.ts';

const games = Number(process.argv[2] ?? 150);
const only = process.argv[3] ? Number(process.argv[3]) : null;
const BOTS = [
  { courage: 0.5, bluff: 0.3 },
  { courage: 0.9, bluff: 0.5 },
  { courage: 0.75, bluff: 0.8 },
  { courage: 0.45, bluff: 0.9 },
  { courage: 0.2, bluff: 0.15 },
  { courage: 0.7, bluff: 0.75 },
];

function run(seats: number) {
  let rounds = 0;
  let routeSum = 0;
  let passed = 0;
  let gearLeft = 0;
  let roundsPerGame = 0;
  let deckOut = 0;
  let down = 0;
  let late = 0;
  const dropped: Record<string, number> = {};
  for (let g = 0; g < games; g++) {
    const rng = mulberry32(1000 + g);
    const picks = Array.from({ length: seats }, (_, i) => BOTS[(g + i * 2) % BOTS.length]);
    let s = createGame(picks.map((_, i) => ({ name: `b${i}`, charId: 'x' })), rng);
    let guard = 0;
    while (s.phase !== 'gameOver' && guard++ < 2000) {
      if (s.phase === 'commute') {
        rounds++;
        routeSum += s.route.length;
        gearLeft += s.gear.length;
        for (const r of s.removed) dropped[r.gear] = (dropped[r.gear] ?? 0) + 1;
        if (s.deck.length === 0) deckOut++;
        if (s.run!.success) passed++;
        else {
          const last = s.run!.events.at(-1)!;
          if (last.type === 'card' && last.outcome === 'down') down++;
          else late++;
        }
        s = settleCommute(s, rng);
        continue;
      }
      const bot = picks[s.turn];
      if (botBid(s, s.turn, bot.courage, rng) === 'leave') {
        s = takeLeave(s);
        continue;
      }
      s = draw(s);
      const plan = botCard(s, s.turn, bot.courage, rng, 0.25 + 0.5 * bot.bluff);
      s = plan.choice.action === 'add' ? addToRoute(s) : dropGear(s, plan.choice.gear);
    }
    roundsPerGame += s.round;
  }
  console.log(
    JSON.stringify({
      seats,
      games,
      avgRoute: +(routeSum / rounds).toFixed(2),
      passRate: +(passed / rounds).toFixed(3),
      failDown: +(down / rounds).toFixed(3),
      failLate: +(late / rounds).toFixed(3),
      avgGearLeft: +(gearLeft / rounds).toFixed(2),
      roundsPerGame: +(roundsPerGame / games).toFixed(2),
      deckOutRate: +(deckOut / rounds).toFixed(3),
      droppedPerRound: Object.fromEntries(GEAR_ORDER.map((id) => [id, +((dropped[id] ?? 0) / rounds).toFixed(2)])),
    }),
  );
}

/** 무작위 노선 n칸에서, 준비물을 전부 든 경우와 하나씩 뺀 경우의 돌파율 */
function gearValue(n: number) {
  const rng = mulberry32(7);
  const trials = 6000;
  const routes = Array.from({ length: trials }, () => roundDeck(rng).slice(0, n));
  const rate = (gear: GearId[]) => routes.filter((r) => simulateCommute(r, gear).success).length / trials;
  const full = rate(GEAR_ORDER);
  const row: Record<string, number> = { n, full: +full.toFixed(3), none: +rate([]).toFixed(3) };
  for (const id of GEAR_ORDER) row[`-${GEARS[id].short}`] = +(full - rate(GEAR_ORDER.filter((g) => g !== id))).toFixed(3);
  console.log(JSON.stringify(row));
}

for (const seats of only ? [only] : [2, 3, 4]) run(seats);
if (!only) for (const n of [4, 6, 8]) gearValue(n);
