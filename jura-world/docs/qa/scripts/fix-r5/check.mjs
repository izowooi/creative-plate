import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
const dir='docs/qa/data/fix-r5';
const {rows,medians}=JSON.parse(fs.readFileSync(`${dir}/summary.json`));
const human=rows.filter(r=>r.kind==='human'),challenge=human.filter(r=>r.difficulty==='challenge'),normal=human.filter(r=>r.difficulty==='normal'),auto=rows.filter(r=>r.kind==='auto');
assert.deepEqual(challenge.map(r=>r.file).sort(),[101,103,105,107,109,'101b','105b'].map(s=>`h-challenge-${s}.json`).sort());
assert.equal(normal.length,2);assert.equal(auto.length,12);
for(const r of human){assert.equal(r.assisted,false);assert.equal(r.debugActions,0);assert.ok(r.activeSeconds>=420);assert.equal(r.errors,0);}
for(const r of challenge)assert.ok(r.lv5>=11,`${r.file}: 5m Lv ${r.lv5}`);
// Record the brief's historical 14..17 band separately; do not hide a low human sample.
const normalBandMisses=normal.filter(r=>r.lv5<14||r.lv5>17).map(r=>({file:r.file,lv5:r.lv5}));
for(const r of rows){const t=JSON.parse(fs.readFileSync(`${dir}/${r.file}`)).tel;assert.ok(Object.values(t.metaUpgradeLevels).every(v=>v===0));}
for(const r of auto){assert.equal(r.assisted,true);assert.equal(r.won,true);assert.equal(r.errors,0);assert.equal(r.ledgerMatches,true);assert.ok(r.coins>=750&&r.coins<=1100,`${r.file}: coins ${r.coins}`);}
assert.ok(medians.normal>=45&&medians.normal<=120,`normal boss median ${medians.normal}`);
for(const diff of ['relaxed','normal','challenge'])assert.equal(auto.filter(r=>r.difficulty===diff).length,4);
assert.equal(normalBandMisses.length,0,JSON.stringify(normalBandMisses));
const autoBandMisses=auto.filter(r=>r.difficulty!=='challenge' && (r.lv5<14||r.lv5>17)).map(r=>({file:r.file,lv5:r.lv5}));
assert.equal(autoBandMisses.length,0,JSON.stringify(autoBandMisses));
const initialShots=JSON.parse(fs.readFileSync(`${dir}/initial/captures.json`));
for(const [file,hash] of Object.entries(initialShots))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
const before=JSON.parse(fs.readFileSync(`${dir}/existing-shots-before.json`));
for(const [file,hash] of Object.entries(before))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex'),hash,file);
const build=JSON.parse(fs.readFileSync(`${dir}/build.json`));
assert.equal(crypto.createHash('sha256').update(fs.readFileSync(`dist/assets/${build.file}`)).digest('hex'),build.sha256);
const result={b26Passed:true,normalHistoricalBandPreserved:normalBandMisses.length===0,normalBandMisses,autoHistoricalBandPreserved:autoBandMisses.length===0,autoBandMisses,allRequestedLevelBandsPreserved:normalBandMisses.length===0&&autoBandMisses.length===0,humanChallenge:challenge.length,humanNormal:normal.length,autopilot:auto.length,existingShotsUnchanged:Object.keys(before).length,initialShotsUnchanged:Object.keys(initialShots).length,buildUnchanged:true,normalBossMedian:medians.normal};
fs.writeFileSync(`${dir}/checks.json`,JSON.stringify(result,null,2)+'\n');console.log(result);
