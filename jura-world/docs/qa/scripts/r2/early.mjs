// Summarise early.sh output: survival of the first 120 sim-seconds, human bot v1, baseline (e0) vs proposal P-E (e1).
import fs from 'fs';
const dir='../../data/r2/';
for(const diff of ['normal','challenge']){
  for(const [tag,label] of [["f0","현재 빌드"],["f1","P-E"]]){
    const rows=[];
    for(let i=1;i<=4;i++){const f=`${dir}${tag}-${diff}-${i}.json`;if(!fs.existsSync(f))continue;const d=JSON.parse(fs.readFileSync(f));const t=d.tel;
      const died=d.ctx.endScene==='Result';const st=t.minutes;const hits=t.totals.player.hitsTaken;const lv=Math.max(...st.map(m=>m.endState.level));
      const minHp=Math.min(...st.map(m=>m.endState.minHpThisMinute/m.endState.maxHp));const peak=Math.max(...st.map(m=>m.endState.peakAlive));const pops=t.totals.pops.total;
      const fps=d.samples.length?d.samples.reduce((a,x)=>a+x.fps,0)/d.samples.length:NaN;
      rows.push({i,fps:+fps.toFixed(0),died,diedAt:died?+t.activeSeconds.toFixed(0):null,hits,minHp:+minHp.toFixed(2),lv,peak,pops,assisted:t.assisted});}
    const n=rows.length,dead=rows.filter(r=>r.died).length;
    console.log(`${diff} ${label}: n=${n} 사망 ${dead}/${n} (${rows.filter(r=>r.died).map(r=>r.diedAt+'초').join(', ')||'-'}) | HP 최저 ${rows.map(r=>r.minHp).join(' ')} | 피격 ${rows.map(r=>r.hits).join(' ')} | 120초 Lv ${rows.map(r=>r.lv).join(' ')} | 120초 퐁 ${rows.map(r=>r.pops).join(' ')} | 적 최고 동시 ${rows.map(r=>r.peak).join(' ')} | 평균 FPS ${rows.map(r=>r.fps).join(' ')} | assisted ${[...new Set(rows.map(r=>r.assisted))].join(',')}`);
  }
}
