// Project-root cwd. Exact minute-end raw XP is the block remainder metric;
// enemy peaks include elites. Human runs only observe 360..420, not 420..480.
import fs from 'node:fs';
const dir='docs/qa/data/fix-r5';
const rows=fs.readdirSync(dir).filter(f=>/^[hs]-.*\.json$/.test(f)).sort().map(file=>{
  const d=JSON.parse(fs.readFileSync(`${dir}/${file}`)),t=d.tel,stage=t.minutes.filter(m=>m.phase==='stage');
  const end=minute=>stage.find(m=>m.minute===minute && m.complete)?.endState;
  const event=type=>t.events.find(e=>e.type===type);
  const boss=event('bossDefeat'),spawn=event('bossSpawn');
  const peaks=(start,finish)=>Math.max(0,...stage.filter(m=>m.minute>=start && m.minute<finish).map(m=>m.endState.peakAlive));
  const errors=d.logs.filter(l=>!l.includes('GPU stall'));
  return {file,kind:file[0]==='h'?'human':'auto',difficulty:t.difficultyId,seed:t.seed,
    activeSeconds:+t.activeSeconds.toFixed(2),assisted:t.assisted,debugActions:t.debugActions.length,
    enemy5:end(4)?.enemyAlive,fpsMin:Math.min(...d.samples.map(s=>s.fps).filter(n=>n>0)),
    onScreenAfter3:d.samples.filter(s=>s.t>=180&&!s.boss).reduce((sum,s)=>sum+s.onScreen,0)/Math.max(1,d.samples.filter(s=>s.t>=180&&!s.boss).length),
    lv5:end(4)?.level,lv7:end(6)?.level,lv10:end(9)?.level,lv15:end(14)?.level,
    peak360to420:peaks(6,7),peak420to480:file[0]==='s'?peaks(7,8):null,
    peak360to480:file[0]==='s'?peaks(6,8):null,
    rawXp5:end(4)?.rawXpOnGround,rawXp6:end(5)?.rawXpOnGround,rawXp7:end(6)?.rawXpOnGround,rawXp8:end(7)?.rawXpOnGround,
    maxBlocksSampled:Math.max(0,...d.samples.map(s=>s.gems)),
    blockSampleNear5:d.samples.filter(s=>!s.boss).sort((a,b)=>Math.abs(a.t-300)-Math.abs(b.t-300)).slice(0,1).map(s=>({seconds:s.t,blocks:s.gems}))[0]??null,
    firstChest:event('chestCollect')?.activeSeconds??null,firstElite:event('elitePop')?.activeSeconds??null,
    hits:t.totals.player.hitsTaken,minHp:Math.min(...stage.map(m=>m.endState.minHpFractionThisMinute)),
    levelsPerMinute:stage.filter(m=>m.complete).map(m=>m.endState.level),
    bossSeconds:boss&&spawn?+(boss.activeSeconds-spawn.activeSeconds).toFixed(1):null,
    bossSecondsExact:boss&&spawn?boss.activeSeconds-spawn.activeSeconds:null,
    won:t.result?.won??null,coins:t.result?.awardedThisRun??null,errors:errors.length,logs:errors,
    ledgerMatches:!t.result || t.result.awardedThisRun===t.totals.coins.earned && t.result.awardedThisRun===t.totals.coins.persistedDelta};
});
const median=values=>{const a=values.sort((x,y)=>x-y);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.ceil((a.length-1)/2)])/2:null;};
const medians=Object.fromEntries(['relaxed','normal','challenge'].map(diff=>[diff,median(rows.filter(r=>r.kind==='auto' && r.difficulty===diff && r.bossSeconds!==null).map(r=>r.bossSecondsExact))]));
const out={rows,medians};fs.writeFileSync(`${dir}/summary.json`,JSON.stringify(out,null,2)+'\n');
console.log(JSON.stringify(out,null,2));
