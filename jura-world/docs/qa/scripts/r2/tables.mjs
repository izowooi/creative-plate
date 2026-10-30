// Prints markdown rows (medians over runs) for the report. usage: node tables.mjs
import {execSync} from 'child_process';
const T={relaxed:[4,6,9,12,15,19,22,25,30,33,37,39,44,48,52],normal:[3,6,9,11,14,17,21,24,28,31,35,38,43,46,51]};
const MINS=[1,2,3,5,7,10,12,15];
const G={
 'base relaxed auto':['t-relaxed','t-relaxed-a1','t-relaxed-a2'],'base relaxed human':['h3-relaxed'],
 'base normal auto':['t-normal','t-normal-a1','t-normal-a2'],'base normal human':['h3-normal'],
 'base challenge auto':['t-challenge-a1','t-challenge-a2'],
 'P-C relaxed':['pc-relaxed-a1','pc-relaxed-a2'],'P-C normal':['pc-normal-a1','pc-normal-a2'],'P-C challenge':['pc-challenge-a1','pc-challenge-a2'],
 'P-E relaxed':['pe-relaxed-a1','pe-relaxed-a2'],'P-E normal':['pe-normal-a1','pe-normal-a2'],'P-E challenge':['pe-challenge-a1','pe-challenge-a2'],
 'P-D normal':['pd-normal-a1','pd-normal-a2'],'P-D challenge':['pd-challenge-a1','pd-challenge-a2'],'P-D relaxed':['pd-relaxed-a1','pd-relaxed-a2'],
 'P-F challenge (petal22만)':['pf-challenge-a1','pf-challenge-a2'],
 'P-A normal':['pa-normal-a1','pa-normal-a2'],'P-A challenge':['pa-challenge-a1','pa-challenge-a2'],'P-B challenge (no petal)':['pb-challenge-a1','pb-challenge-a2'],
 'P-1 normal (xpMult .5)':['p1-normal-a1','p1-normal-a2'],'P-1 challenge':['p1-challenge-a1','p1-challenge-a2'],
};
const all=Object.values(G).flat();
const rows=JSON.parse(execSync(`JSON=1 node agg.mjs ${all.join(' ')}`,{maxBuffer:1<<28}).toString());
const by=Object.fromEntries(rows.map(r=>[r.f,r]));
const med=a=>{const v=a.filter(x=>Number.isFinite(x)).sort((x,y)=>x-y);if(!v.length)return NaN;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;};
const rng=a=>{const v=a.filter(Number.isFinite);return v.length>1?`${Math.min(...v)}–${Math.max(...v)}`:`${v[0]}`;};
console.log('| 그룹 | n | '+MINS.map(m=>m+'분 Lv').join(' | ')+' | 첫 상자 수집(s) | 첫 진화(s) | 보스 처치(s) | 금화 | 피격 | HP 최저 |');
console.log('|'+'---|'.repeat(MINS.length+8));
for(const [name,files] of Object.entries(G)){const rs=files.map(f=>by[f]);
  const lv=MINS.map(m=>rng(rs.map(r=>r.lv[m-1])));
  console.log(`| ${name} | ${rs.length} | ${lv.join(' | ')} | ${rng(rs.map(r=>r.firstChestCollect))} | ${rng(rs.map(r=>r.evo[0]??NaN))} | ${rng(rs.map(r=>r.bossSec))} | ${rng(rs.map(r=>r.coins))} | ${rng(rs.map(r=>r.hits))} | ${rng(rs.map(r=>r.minHpFrac))} |`);}
console.log('\n화면 안 적 수(분 평균), 1/3/5/7/10/13/15분 | 살아 있는 적');
for(const [name,files] of Object.entries(G)){const rs=files.filter(f=>by[f].onScr.some(v=>v>0)).map(f=>by[f]);if(!rs.length)continue;
  const on=[0,1,2,3,4,5,6].map(i=>med(rs.map(r=>r.onScr[i])).toFixed(0));const al=[0,1,2,3,4,5,6].map(i=>med(rs.map(r=>r.alive[i])).toFixed(0));
  console.log(`| ${name} | ${on.join(' / ')} | ${al.join(' / ')} |`);}
console.log('\n목표 Lv 느긋/보통 @',MINS.join(','),':',MINS.map(m=>T.relaxed[m-1]+'/'+T.normal[m-1]).join('  '));
