// time-scale invariance: per-minute timer-driven spawn attempts must be identical for 1x realtime, 8x realtime, and advance().
import fs from 'fs';
const dir='../../data/r2/';
const groups={relaxed:['h-relaxed','x8-relaxed','t-relaxed','t-relaxed-a1','t-relaxed-a2'],normal:['h-normal','x8-normal','t-normal','t-normal-a1','t-normal-a2']};
const per=(f,key)=>{const d=JSON.parse(fs.readFileSync(dir+f+'.json'));const st=d.tel.minutes.filter(m=>m.phase==='stage');
  return {label:f,ts:d.tel.timeScale,assisted:d.tel.assisted,vals:st.map(m=>key(m)),durs:st.map(m=>m.durationSeconds)};};
const timer=m=>m.counters.spawn.byReason?.timer?.actual??0;
const top=m=>m.counters.spawn.byReason?.minimumTopUp?.actual??0;
const att=m=>m.counters.spawn.attempted;
const xpPerPop=m=>{const p=m.counters.pops.total;return p?+(m.counters.xp.rawGenerated/p).toFixed(2):null;};
for(const [diff,files] of Object.entries(groups)){
  console.log('##',diff);
  for(const [name,key] of [['timer-spawn',timer],['minimumTopUp',top],['rawXp/pop',xpPerPop]]){
    console.log(' ',name,'(minutes 1..15)');
    for(const f of files){const r=per(f,key);console.log('   ',r.label.padEnd(15),'x'+(r.label.startsWith('x8')?8:r.label.startsWith('h-')?1:'adv'),r.vals.join(' '));}
  }
  const r=per(files[0],m=>m.durationSeconds);console.log('  durations of 1x run (s):',r.vals.map(v=>v.toFixed(0)).join(' '));
}
