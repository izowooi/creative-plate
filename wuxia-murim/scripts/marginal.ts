// 무공별 한계 가치: 무작위 살생부에서 무공 하나를 뺐을 때 성공률이 얼마나 떨어지는지 본다. node scripts/marginal.ts [장수]
import { mulberry32, roundDeck } from '../src/shared/engine.ts';
import { ART_ORDER, simulateRaid } from '../src/shared/rules.ts';

const rng = mulberry32(7);
const N = 4000;
for (const len of process.argv[2] ? [Number(process.argv[2])] : [4, 5, 6, 7, 8]) {
  const piles = Array.from({ length: N }, () => roundDeck(rng).slice(0, len));
  const rate = (arts: readonly (typeof ART_ORDER)[number][]) => piles.filter((p) => simulateRaid(p, arts).success).length / N;
  const full = rate(ART_ORDER);
  const row = Object.fromEntries(ART_ORDER.map((a) => [a, +(full - rate(ART_ORDER.filter((x) => x !== a))).toFixed(2)]));
  console.log(JSON.stringify({ len, full: +full.toFixed(2), none: +rate([]).toFixed(2), loss: row }));
}
