// cumulative modified-absorbed XP vs minimum cumulative XP for the target level (balance-notes 2b table)
import fs from 'fs';
const T={relaxed:[4,6,9,12,15,19,22,25,30,33,37,39,44,48,52],normal:[3,6,9,11,14,17,21,24,28,31,35,38,43,46,51]};
const X=L=>6*(L-1)+2.5*(L-1)*(L-2);
const dir=process.env.DIR||'../../data/r2/';
const groups=JSON.parse(process.argv[2]);
for(const [diff,files] of Object.entries(groups)){
  const tg=T[diff]||T.normal;
  const R=files.map(f=>{const d=JSON.parse(fs.readFileSync(dir+f+'.json'));let cum=0;return d.tel.minutes.filter(m=>m.phase==='stage').map(m=>cum+=m.counters.xp.modifiedAbsorbed);});
  const out=[];const ratios=[];
  for(let i=0;i<15;i++){const vals=R.map(r=>r[i]).filter(v=>v!==undefined);if(!vals.length)continue;const avg=vals.reduce((a,b)=>a+b,0)/vals.length;const r=avg/X(tg[i]);ratios.push(r);out.push(`${i+1}분 ${avg.toFixed(0)}/${X(tg[i]).toFixed(0)}=${r.toFixed(2)}`);}
  console.log(diff,files.length,'runs\n ',out.join(' | '));
  console.log('  mean ratio',(ratios.reduce((a,b)=>a+b,0)/ratios.length).toFixed(2),'min',Math.min(...ratios).toFixed(2),'max',Math.max(...ratios).toFixed(2));
}
