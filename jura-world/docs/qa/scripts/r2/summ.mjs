import fs from 'fs';
const f=process.argv[2];const d=JSON.parse(fs.readFileSync(f));const t=d.tel;
console.log('diff',d.diff,'assisted',t.assisted,'active',t.activeSeconds.toFixed(0),'stage',t.stageSeconds.toFixed(0),'boss',t.bossActiveSeconds.toFixed(0),'result',JSON.stringify(t.result),'ctx',JSON.stringify(d.ctx),'logs',JSON.stringify(d.logs));
console.log('min ph  dur  Lv  kills  pops spawnAct alive/peak  rawGen rawAbs modAbs   hits dmgTaken minHp  coins  gnd  chestS/C/O  wp');
for(const m of t.minutes){const c=m.counters,e=m.endState;
 console.log(String(m.phase[0]+m.minute).padEnd(4),m.durationSeconds.toFixed(0).padStart(3),String(e.level).padStart(3),String(c.pops?.total??0).padStart(6),String(c.spawn?.actual??0).padStart(6),'  ',String(e.enemyAlive).padStart(3)+'/'+String(e.peakAlive).padEnd(3),
 (c.xp?.rawGenerated??0).toFixed(0).padStart(6),(c.xp?.rawAbsorbed??0).toFixed(0).padStart(6),(c.xp?.modifiedAbsorbed??0).toFixed(0).padStart(6),String(c.player?.hitsTaken??0).padStart(5),(c.player?.damageTaken??0).toFixed(0).padStart(6),e.minHpThisMinute.toFixed(0).padStart(5)+'/'+e.maxHp,(c.coins?.earned??0).toFixed(0).padStart(5),e.rawXpOnGround.toFixed(0).padStart(5),`${c.chests?.spawned??0}/${c.chests?.collected??0}/${c.chests?.opened??0}`,e.weapons.map(w=>w.id.slice(0,5)+w.level+(w.evolved?'*':'')).join(' '));}
const ev=t.events.filter(e=>['firstXp','firstLevelUp','eliteSpawn','elitePop','chestSpawn','chestCollect','chestOpen','evolution','bossSpawn','bossDefeat','revive','result'].includes(e.type));
console.log(ev.map(e=>`${e.type}@${e.activeSeconds.toFixed(0)}`).join(' '));
console.log('totals coins',JSON.stringify(t.totals.coins),'chests',JSON.stringify(t.totals.chests));
