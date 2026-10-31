// Deterministic upper-bound calibration to exact five-minute telemetry, at most two browsers.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const jobs=['relaxed','normal'].flatMap(diff=>[101,102,103,104].map(seed=>({diff,seed})));
fs.mkdirSync('docs/qa/data/fix-r5/probes',{recursive:true});fs.mkdirSync('docs/qa/shots/fix-r5/probes',{recursive:true});
async function lane(){while(jobs.length){const {diff,seed}=jobs.shift();await new Promise((resolve,reject)=>{
 const child=spawn(process.execPath,['docs/qa/scripts/fix-r5/sim.mjs',diff,`p-${diff}-${seed}`,'desktop','15'],{env:{...process.env,PORT:'4174',QA_OUTPUT:'fix-r5/probes',SEED:String(seed),MANUAL_STEP:'1',MAX_STAGE_SECONDS:'300'},stdio:'inherit'});
 child.once('error',reject);child.once('exit',n=>n===0?resolve():reject(new Error(`probe exit ${n}`)));
});}}
await Promise.all([lane(),lane()]);
for(const file of fs.readdirSync('docs/qa/data/fix-r5/probes').filter(f=>f.startsWith('p-')&&f.endsWith('.json'))){const d=JSON.parse(fs.readFileSync(`docs/qa/data/fix-r5/probes/${file}`));console.log(file,d.tel.minutes.find(m=>m.phase==='stage'&&m.minute===4&&m.complete)?.endState.level);}
