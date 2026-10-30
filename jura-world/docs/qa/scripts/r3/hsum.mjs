// usage: node hsum.mjs [prefix=h-]  — 사람 근사 판 요약
import fs from 'fs';const dir='../../data/r3/';const p=process.argv[2]||'h-';
for(const f of fs.readdirSync(dir).filter(f=>f.startsWith(p)&&f.endsWith('.json')).sort()){
  const d=JSON.parse(fs.readFileSync(dir+f)),t=d.tel;const st=t.minutes;const lv=st.map(m=>m.endState.level);
  const hits=st.map(m=>m.counters.player.hitsTaken);const hits0=st.filter(m=>m.phase==='stage'&&m.minute<2).reduce((a,m)=>a+m.counters.player.hitsTaken,0);
  const minHp=Math.min(...st.map(m=>(m.endState.minHpFractionThisMinute ?? m.endState.minHpThisMinute/m.endState.maxHp)));
  const fps=d.samples.map(s=>s.fps).filter(x=>x>0);const avg=a=>a.reduce((x,y)=>x+y,0)/a.length;
  const sm=d.samples.filter(s=>s.t>=180&&!s.boss);
  console.log(f.replace('.json','').padEnd(22),'end',d.ctx.endScene,'active',t.activeSeconds.toFixed(0),'won',t.result?.won,'seed',t.seed,'assisted',t.assisted,'| Lv/min',lv.join(','),'| hits/min',hits.join(','),'(첫2분',hits0+')','total',t.totals.player.hitsTaken,'HP최저',minHp.toFixed(2),'| pops',t.totals.pops.total,'peakAlive',Math.max(...st.map(m=>m.endState.peakAlive)),'| fps avg',avg(fps).toFixed(0),'min',Math.min(...fps),'| 3분+ 화면안 평균',sm.length?avg(sm.map(s=>s.onScreen)).toFixed(1):'-','≤4:',sm.length?(sm.filter(s=>s.onScreen<=4).length/sm.length*100).toFixed(0)+'%':'-','| cards',d.ctx.levelCards,'rec',d.ctx.recPicked,'chests',d.ctx.chests,'revives',d.ctx.revives||0,'logs',d.logs.filter(l=>!l.includes('GPU stall')).length);
}
