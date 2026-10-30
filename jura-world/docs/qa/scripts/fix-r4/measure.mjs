// Project-root cwd. --human: three real-time seven-minute challenge runs.
// Default: all twelve deterministic fifteen-minute runs through boss clear.
// --finish-suite: after h-101/102 outputs exist, share two slots between h-103 and auto runs.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const human=process.argv.includes('--human'),finish=process.argv.includes('--finish-suite');
fs.mkdirSync('docs/qa/data/fix-r4',{recursive:true});
fs.mkdirSync('docs/qa/shots/fix-r4',{recursive:true});
const jobs=human?[101,102,103].map(seed=>({diff:'challenge',seed})):
  ['relaxed','normal','challenge'].flatMap(diff=>[101,102,103,104].map(seed=>({diff,seed})));
async function run(diff,seed,isHuman){
  const tag=`${isHuman?'h':'s'}-${diff}-${seed}`;console.log('START',tag);
  await new Promise((resolve,reject)=>{
    const child=spawn(process.execPath,[`docs/qa/scripts/fix-r4/${isHuman?'human':'sim'}.mjs`,diff,tag,'desktop',isHuman?'420':'15'],{
      env:{...process.env,QA_OUTPUT:'fix-r4',SEED:String(seed),MANUAL_STEP:isHuman?'0':'1'},stdio:'inherit'});
    child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error(`${tag}: exit ${code}`)));
  });
}
async function lane(){while(jobs.length){const {diff,seed}=jobs.shift();await run(diff,seed,human);}}
if(finish){
  const pids=(process.env.QA_WAIT_PIDS??'').split(',').filter(Boolean).map(Number);
  const alive=pid=>{try{process.kill(pid,0);return true;}catch{return false;}};
  while(pids.some(alive))await new Promise(r=>setTimeout(r,1000));
  while(![101,102].every(s=>fs.existsSync(`docs/qa/data/fix-r4/h-challenge-${s}.json`)))await new Promise(r=>setTimeout(r,1000));
  const third=run('challenge',103,true);
  await Promise.all([lane(),third.then(lane)]);
}else await Promise.all([lane(),lane()]);
