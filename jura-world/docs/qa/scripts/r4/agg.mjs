// usage: node agg.mjs [prefix=s-]  — table of seeded autopilot runs (data/r4/<prefix>*.json)
import fs from 'fs';
const dir='../../data/r4/';const prefix=process.argv[2]||'s-';
const files=fs.readdirSync(dir).filter(f=>f.startsWith(prefix)&&f.endsWith('.json')).sort();
const order={relaxed:0,normal:1,challenge:2};
const rows=[];
for(const f of files){
  const d=JSON.parse(fs.readFileSync(dir+f));const t=d.tel;const stage=t.minutes.filter(m=>m.phase==='stage');
  const ev=(ty)=>t.events.filter(e=>e.type===ty);
  const lv=i=>stage[i]?.endState.level??null;
  const boss=ev('bossDefeat')[0];const bs=ev('bossSpawn')[0];
  const sm=d.samples.filter(s=>s.t>=180&&s.t<600&&!s.boss);
  const avg=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:NaN;
  const mh=Math.min(...t.minutes.map(m=>(m.endState.minHpFractionThisMinute ?? m.endState.minHpThisMinute/m.endState.maxHp)));
  const hits3=stage.filter(m=>m.minute>=3).reduce((a,m)=>a+m.counters.player.hitsTaken,0);
  const hits0=stage.filter(m=>m.minute<3).reduce((a,m)=>a+m.counters.player.hitsTaken,0);
  const evos=ev('evolution').map(e=>`${e.id}@${e.activeSeconds.toFixed(0)}`);
  rows.push({f:f.replace('.json',''),diff:t.difficultyId,seed:t.seed,won:t.result?.won,lv5:lv(4),lv10:lv(9),lv15:lv(14),
    firstLv:+(ev('firstLevelUp')[0]?.activeSeconds??NaN).toFixed(1),
    firstChest:+(ev('chestCollect')[0]?.activeSeconds??NaN).toFixed(1),firstEvo:+(ev('evolution')[0]?.activeSeconds??NaN).toFixed(1),evos,
    boss:boss&&bs?+(boss.activeSeconds-bs.activeSeconds).toFixed(1):null,coins:t.result?.awardedThisRun,earned:t.totals.coins.earned,persisted:t.totals.coins.persistedDelta,
    onScr:+avg(sm.map(s=>s.onScreen)).toFixed(1),onScrLe4:+(sm.filter(s=>s.onScreen<=4).length/Math.max(1,sm.length)*100).toFixed(0),
    hits:t.totals.player.hitsTaken,dmgTaken:+t.totals.player.damageTaken.toFixed(1),hits0_3:hits0,hits3p:hits3,minHp:+mh.toFixed(2),pops:t.totals.pops.total,
    maxLvGain:Math.max(...stage.map(m=>m.counters.levels.gained)),peakAlive:Math.max(...stage.map(m=>m.endState.peakAlive)),
    fps:+avg(d.samples.map(s=>s.fps)).toFixed(0),logs:d.logs.filter(l=>!l.includes('GPU stall')).length,assisted:t.assisted,revivals:t.totals.player.revivals,
    lvPerMin:stage.map(m=>m.endState.level).join(','),popMilestones:t.totals.coins.popMilestones,chestCoins:t.totals.coins.chest});
}
rows.sort((a,b)=>(order[a.diff]-order[b.diff])||(a.f<b.f?-1:1));
if(process.argv[3]==='json')console.log(JSON.stringify(rows,null,1));
else{console.log('| run | diff | seed | won | 5분 | 10분 | 15분 | 첫Lv | 첫상자 | 첫진화 | 보스(s) | 금화 | 3~10분 화면 | ≤4 % | 피격 0~3분/3분+ | 받은 피해 | 최대Lv+/분 | 최대 적 | fps | logs |');
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
for(const r of rows)console.log(`| ${r.f} | ${r.diff} | ${r.seed} | ${r.won} | ${r.lv5} | ${r.lv10} | ${r.lv15} | ${r.firstLv} | ${r.firstChest} | ${r.firstEvo} | ${r.boss} | ${r.coins} | ${r.onScr} | ${r.onScrLe4} | ${r.hits0_3}/${r.hits3p} | ${r.dmgTaken} | ${r.maxLvGain} | ${r.peakAlive} | ${r.fps} | ${r.logs} |`);}
