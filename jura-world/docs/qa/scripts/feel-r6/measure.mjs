// Two isolated fresh-save human-approximation runs at most; same steering and choice rules as QA R5.
import {spawn} from 'node:child_process';
const jobs=['relaxed','normal','challenge'].flatMap(diff=>[101,105].map(seed=>({diff,seed})));
async function lane(){while(jobs.length){const {diff,seed}=jobs.shift(),tag=`h-swarm-${diff}-${seed}`;
 console.log('START',tag,new Date().toISOString());
 await new Promise((resolve,reject)=>{const child=spawn(process.execPath,['docs/qa/scripts/feel-r6/human.mjs',diff,tag,'desktop','300'],{env:{...process.env,PORT:process.env.PORT||'4174',SEED:String(seed),SWARM:'1',MANUAL_STEP:'0'},stdio:'inherit'});child.once('error',reject);child.once('exit',code=>code===0?resolve():reject(new Error(`${tag}: ${code}`)));});
}}
await Promise.all([lane(),lane()]);
