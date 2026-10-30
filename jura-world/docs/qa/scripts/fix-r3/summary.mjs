import fs from 'node:fs';
const dir='docs/qa/data/fix-r3';
const earlyDir=`${dir}/five-minute-check`;
const early=fs.readdirSync(earlyDir).filter(f=>f.endsWith('.json')).sort().map(f=>{const d=JSON.parse(fs.readFileSync(`${earlyDir}/${f}`));return {difficulty:d.difficulty,seed:d.seed,level5:d.level5,firstChest:d.tel.events.find(e=>e.type==='chestCollect')?.activeSeconds ?? null,errors:d.logs.filter(l=>!l.includes('GPU stall'))};});
fs.writeFileSync(`${dir}/early-summary.json`,JSON.stringify(early,null,2)+'\n');
console.log('| 난이도 | 시드 | 5분 Lv | 목표 Lv≥12 |');
console.log('| --- | --- | --- | --- |');
for(const r of early)console.log(`| ${r.difficulty==='normal'?'보통':'도전'} | ${r.seed} | ${r.level5} | ${r.level5>=12?'통과':'미달'} |`);
console.log('');
const rows=fs.readdirSync(dir).filter(f=>/^(normal|challenge|relaxed)-\d+\.json$/.test(f)).sort().map(f=>{
  const d=JSON.parse(fs.readFileSync(`${dir}/${f}`)),t=d.tel,stage=t.minutes.filter(m=>m.phase==='stage');
  const event=type=>t.events.find(e=>e.type===type)?.activeSeconds;
  const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
  return {difficulty:d.diff,seed:t.seed,level5:stage[4]?.endState.level,level10:stage[9]?.endState.level,level15:stage[14]?.endState.level,
    firstChest:event('chestCollect'),firstEvolution:event('evolution'),bossSeconds:event('bossDefeat')-event('bossSpawn'),coins:t.result?.awardedThisRun,won:t.result?.won,
    screenEnemies3to15:mean(d.samples.filter(s=>!s.boss && s.t>=180 && s.t<900).map(s=>s.onScreen)),
    hitsTaken:t.totals.player.hitsTaken,minimumHpFraction:Math.min(...t.minutes.map(m=>m.endState.minHpFractionThisMinute)),
    coinLedgerMatches:t.totals.coins.earned===t.result?.awardedThisRun && t.totals.coins.persistedDelta===t.result?.awardedThisRun,
    errors:d.logs.filter(l=>!l.includes('GPU stall')),assisted:t.assisted};
});
fs.writeFileSync(`${dir}/summary.json`,JSON.stringify(rows,null,2)+'\n');
console.log('| 난이도 | 시드 | 5분 Lv | 10분 Lv | 15분 Lv | 첫 상자(s) | 첫 진화(s) | 보스(s) | 금화 | 완주 |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for(const r of rows)console.log(`| ${{normal:'보통',challenge:'도전',relaxed:'느긋'}[r.difficulty]} | ${r.seed} | ${r.level5} | ${r.level10} | ${r.level15} | ${r.firstChest?.toFixed(1)} | ${r.firstEvolution?.toFixed(1)} | ${r.bossSeconds.toFixed(1)} | ${r.coins} | ${r.won?'성공':'실패'} |`);
