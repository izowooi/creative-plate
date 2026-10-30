// Start preview on 4173 first. At most two browsers; use the unmodified r3 simulation steps.
import {spawn} from 'node:child_process';
import fs from 'node:fs';
const allRuns=['normal','challenge'].flatMap(d=>[101,102,103,104].map(s=>[d,s])).concat([['relaxed',101],['relaxed',102]]);
const lanes=process.argv.includes('--release-samples')?[['challenge',101],['relaxed',101],['relaxed',102]]:allRuns;
let cursor=0;
async function lane(){
  while(cursor<lanes.length){
    const [difficulty,seed]=lanes[cursor++];
    if(process.env.SKIP_EXISTING==='1' && fs.existsSync(`docs/qa/data/fix-r3/${difficulty}-${seed}.json`))continue;
    await new Promise((resolve,reject)=>{
      const child=spawn(process.execPath,['docs/qa/scripts/r3/sim.mjs',difficulty,`${difficulty}-${seed}`,'desktop','15'],{stdio:'inherit',env:{...process.env,SEED:String(seed),MANUAL_STEP:'1',QA_OUTPUT:'fix-r3'}});
      child.on('error',reject);child.on('exit',code=>code===0?resolve():reject(new Error(`Simulation exited ${code}`)));
    });
  }
}
await Promise.all([lane(),lane()]);
