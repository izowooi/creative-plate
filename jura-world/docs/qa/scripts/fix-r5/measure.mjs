// Project-root cwd. At most two Chromium runs; human steering/card logic is unchanged from QA r5.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const normalOnly=process.argv.includes('--normal'),challengeOnly=process.argv.includes('--challenge');
const human=process.argv.includes('--human')||normalOnly||challengeOnly;
fs.mkdirSync('docs/qa/data/fix-r5',{recursive:true});
fs.mkdirSync('docs/qa/shots/fix-r5',{recursive:true});
let jobs=human?[
  ...[101,105].map(seed=>({diff:'normal',seed})),
  ...[101,103,105,107,109].map(seed=>({diff:'challenge',seed})),
  ...[101,105].map(seed=>({diff:'challenge',seed,suffix:'b'})),
]:['relaxed','normal','challenge'].flatMap(diff=>[101,102,103,104].map(seed=>({diff,seed})));
if(normalOnly)jobs=jobs.filter(j=>j.diff==='normal');
if(challengeOnly)jobs=jobs.filter(j=>j.diff==='challenge');
async function lane(){
  while(jobs.length){
    const {diff,seed,suffix=''}=jobs.shift(),tag=`${human?'h':'s'}-${diff}-${seed}${suffix}`;
    console.log('START',tag,new Date().toISOString());
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,[`docs/qa/scripts/fix-r5/${human?'human':'sim'}.mjs`,diff,tag,'desktop',human?'420':'15'],{
        env:{...process.env,PORT:process.env.PORT||'4174',QA_OUTPUT:'fix-r5',SEED:String(seed),MANUAL_STEP:human?'0':'1'},stdio:'inherit'});
      child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error(`${tag}: exit ${code}`)));
    });
  }
}
await Promise.all([lane(),lane()]);
