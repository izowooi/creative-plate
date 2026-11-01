import fs from 'node:fs';
import path from 'node:path';
const dir='docs/qa/data/feel-r6';
const rows=fs.readdirSync(dir).filter(f=>/^h-.*\.json$/.test(f)).map(file=>{
 const r=JSON.parse(fs.readFileSync(path.join(dir,file),'utf8')),minute=r.tel.minutes.find(m=>m.phase==='stage'&&m.minute===4&&m.complete);
 return {file,difficulty:r.diff,swarm:r.swarm,seed:r.seed,level5:minute?.endState.level??null,survived:!!minute&&r.final.scene==='Game'&&r.final.time>=300-1e-6,stageSeconds:r.final.time,activeSeconds:r.tel.activeSeconds,assisted:r.tel.assisted,debugActions:r.tel.debugActions.length,errors:r.logs.filter(s=>/^(PAGEERROR|ERROR|REQFAIL|HTTP)/.test(s)),warnings:r.logs.filter(s=>s.startsWith('WARNING')).length};
}).sort((a,b)=>Number(a.swarm)-Number(b.swarm)||a.difficulty.localeCompare(b.difficulty)||a.seed-b.seed);
const groups=['relaxed','normal','challenge'].map(difficulty=>{const selected=rows.filter(r=>r.swarm&&r.difficulty===difficulty),levels=selected.flatMap(r=>r.level5===null?[]:[r.level5]);return {difficulty,trials:selected.length,level5Range:levels.length?[Math.min(...levels),Math.max(...levels)]:null,survived:selected.filter(r=>r.survived).length};});
const normal=rows.filter(r=>!r.swarm),checks={normalSamples:normal.length,normalBand:normal.length===3&&normal.every(r=>r.level5>=15&&r.level5<=19&&r.survived),swarmSamples:groups.every(r=>r.trials===2),noDebugMutations:rows.every(r=>!r.assisted&&r.debugActions===0),noErrors:rows.every(r=>r.errors.length===0)};
fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify({rows,groups,checks},null,2));console.log(JSON.stringify({rows:rows.map(({file,...r})=>r),groups,checks},null,2));
