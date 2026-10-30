// 난이도별 요약(범위·중앙값) — 시드 자동 조종 4판(s-<diff>-10x). usage: node summ.mjs
import {execSync} from 'child_process';
const rows=JSON.parse(execSync('node agg.mjs s- json',{encoding:'utf8'})).filter(r=>/^s-(relaxed|normal|challenge)-10\d$/.test(r.f));
const med=a=>{a=a.filter(x=>x!=null&&!Number.isNaN(x)).sort((x,y)=>x-y);const n=a.length;return n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2;};
const rng=a=>`${Math.min(...a)}–${Math.max(...a)}`;
const T={relaxed:{lv5:15,lv10:33,lv15:52,chest:'195~215',evo:'300~480'},normal:{lv5:14,lv10:31,lv15:51,chest:'200~225',evo:'300~540'},challenge:{lv5:14,lv10:31,lv15:51,chest:'200~225',evo:'300~540'}};
for(const d of ['relaxed','normal','challenge']){const r=rows.filter(x=>x.diff===d);
 console.log(`${d} n=${r.length} | 5분 ${rng(r.map(x=>x.lv5))} (목표 ${T[d].lv5}) | 10분 ${rng(r.map(x=>x.lv10))} (${T[d].lv10}) | 15분 ${rng(r.map(x=>x.lv15))} (${T[d].lv15}) | 첫상자 ${rng(r.map(x=>x.firstChest))} 중앙 ${med(r.map(x=>x.firstChest))} (${T[d].chest}) | 첫진화 ${rng(r.map(x=>x.firstEvo))} 중앙 ${med(r.map(x=>x.firstEvo))} (${T[d].evo}) | 보스 ${rng(r.map(x=>x.boss))} 중앙 ${med(r.map(x=>x.boss))} | 금화 ${rng(r.map(x=>x.coins))} 중앙 ${med(r.map(x=>x.coins))} | 3~10분 화면 ${rng(r.map(x=>x.onScr))} 평균 ${(r.reduce((a,x)=>a+x.onScr,0)/r.length).toFixed(1)} | 피격합 ${rng(r.map(x=>x.hits))} | HP최저 ${rng(r.map(x=>x.minHp))} | 퐁 ${rng(r.map(x=>x.pops))}`);}
