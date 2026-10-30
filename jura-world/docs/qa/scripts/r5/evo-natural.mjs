// Natural-play DPS of a weapon slot: last full minute at max level (L6, not evolved) vs first full minute after evolution.
// Per-minute rows: counters.weapons[id].(base|evolved).effectiveDamage / activeSeconds. Same run, adjacent minutes, so enemy mix is comparable.
import fs from 'fs';
const dir='../../data/r4/';
const files=fs.readdirSync(dir).filter(f=>/^(s-|h-)/.test(f)&&f.endsWith('.json')&&!f.includes('mobile')&&!f.includes('repro'));
const out={};
for(const f of files){
  const d=JSON.parse(fs.readFileSync(dir+f));const rows=d.tel.minutes.filter(m=>m.phase==='stage');
  const ids=new Set();for(const m of rows)for(const w of m.endState.weapons)if(w.evolved)ids.add(w.id);
  for(const id of ids){
    const dps=(m,k)=>{const c=m.counters.weapons?.[id]?.[k];return c&&c.activeSeconds>=55?c.effectiveDamage/c.activeSeconds:null;};
    // first full evolved minute
    const iEvo=rows.findIndex(m=>dps(m,'evolved')!==null);if(iEvo<1)continue;
    let iBase=-1;for(let i=iEvo-1;i>=0;i--){const w=rows[i].endState.weapons.find(x=>x.id===id);if(dps(rows[i],'base')!==null&&w&&w.level>=6&&!w.evolved){iBase=i;break;}}
    if(iBase<0)continue;
    (out[id]??=[]).push({f,minBase:iBase+1,minEvo:iEvo+1,base:+dps(rows[iBase],'base').toFixed(1),evo:+dps(rows[iEvo],'evolved').toFixed(1)});
  }
}
for(const [id,r] of Object.entries(out)){const ratios=r.map(x=>x.evo/x.base);ratios.sort((a,b)=>a-b);const n=ratios.length;const med=n%2?ratios[(n-1)/2]:(ratios[n/2-1]+ratios[n/2])/2;
  console.log(id.padEnd(15),'n='+r.length,'ratio median',med.toFixed(2),'range',Math.min(...ratios).toFixed(2)+'–'+Math.max(...ratios).toFixed(2),'|',r.map(x=>`${x.base}→${x.evo}(${x.minBase}→${x.minEvo}분)`).join(' '));}
