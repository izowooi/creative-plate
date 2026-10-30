import fs from 'fs';
const DIR='../../data/r2/';const files=process.argv.slice(2);
const TARGET={relaxed:[4,6,9,12,15,19,22,25,30,33,37,39,44,48,52],normal:[3,6,9,11,14,17,21,24,28,31,35,38,43,46,51],challenge:null};
const rows=[];
for(const f of files){const d=JSON.parse(fs.readFileSync(DIR+f+'.json'));const t=d.tel;const st=t.minutes.filter(m=>m.phase==='stage');
 const lv=st.map(m=>m.endState.level);const ev=(ty)=>t.events.find(e=>e.type===ty);const evs=(ty)=>t.events.filter(e=>e.type===ty).map(e=>+e.activeSeconds.toFixed(0));
 const hits=t.totals.player.hitsTaken,dmg=t.totals.player.damageTaken;const minHp=Math.min(...t.minutes.map(m=>m.endState.minHpThisMinute/m.endState.maxHp));
 const bossStart=t.events.find(e=>e.type==='bossSpawn'),boss=t.events.find(e=>e.type==='bossDefeat');
 const sm=d.samples.filter(x=>!x.boss);const avg=(a,b,k)=>{const r=sm.filter(x=>x.t>=a&&x.t<b);return r.length?r.reduce((s,x)=>s+(x[k]??0),0)/r.length:NaN;};
 rows.push({f,diff:d.diff,assisted:t.assisted,won:t.result?.won,end:+t.stageSeconds.toFixed(0),bossSec:+t.bossActiveSeconds.toFixed(0),lv,firstLevelUp:+(ev('firstLevelUp')?.activeSeconds??NaN).toFixed(0),firstChestCollect:+(ev('chestCollect')?.activeSeconds??NaN).toFixed(0),firstChestOpen:+(ev('chestOpen')?.activeSeconds??NaN).toFixed(0),evo:evs('evolution'),coins:t.result?.awardedThisRun,hits,dmg:+dmg.toFixed(0),minHpFrac:+minHp.toFixed(2),pops:t.totals.pops.total,chests:t.totals.chests,
  onScr:[1,3,5,7,10,13,15].map(m=>+avg((m-1)*60,m*60,'onScreen').toFixed(1)),alive:[1,3,5,7,10,13,15].map(m=>+avg((m-1)*60,m*60,'enemies').toFixed(0)),fps:+(sm.reduce((s,x)=>s+x.fps,0)/sm.length).toFixed(0),
  hitsByMin:st.map(m=>m.counters.player?.hitsTaken??0).join(','),rawGen:st.map(m=>Math.round(m.counters.xp.rawGenerated)),rawAbs:st.map(m=>Math.round(m.counters.xp.rawAbsorbed)),modAbs:st.map(m=>Math.round(m.counters.xp.modifiedAbsorbed)),growth:st.map(m=>+(m.endState.stats.growth).toFixed(2))});}
if(process.env.JSON)console.log(JSON.stringify(rows));else for(const r of rows){console.log(`${r.f} [${r.diff}] assisted=${r.assisted} won=${r.won} stage=${r.end}s boss=${r.bossSec}s coins=${r.coins} hits=${r.hits} dmg=${r.dmg} minHp=${r.minHpFrac} pops=${r.pops}`);
 console.log('  Lv@min',r.lv.join(' '));console.log('  firstLvUp',r.firstLevelUp,'chestCollect',r.firstChestCollect,'open',r.firstChestOpen,'evo',JSON.stringify(r.evo),'chests',JSON.stringify(r.chests));
 console.log('  onScreen@1,3,5,7,10,13,15',r.onScr.join(' '),'| alive',r.alive.join(' '),'| fps',r.fps,'| hits/min',r.hitsByMin);}
