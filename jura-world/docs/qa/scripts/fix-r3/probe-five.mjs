// Fast early-growth check; same simulation stepping/modal policy as r3/sim.mjs.
import fs from 'node:fs';
import {launch,toGame,st,handleModal,DATA} from '../r3/lib.mjs';
const [difficulty='challenge']=process.argv.slice(2),seed=Number(process.env.SEED);
const {browser,page,logs}=await launch();
try {
  await toGame(page,{difficulty});await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(true));
  const ctx={idle:0};let state;
  for(let i=0;i<2000;i++){
    state=await st(page);if(state.time>=300)break;
    if(await handleModal(page,state,ctx))continue;
    if(state.scene!=='Game')throw new Error(`Unexpected ${state.scene}`);
    await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),15);
  }
  const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()),level5=tel.minutes.filter(m=>m.phase==='stage')[4]?.endState.level;
  fs.mkdirSync(`${DATA}/five-minute-check`,{recursive:true});
  fs.writeFileSync(`${DATA}/five-minute-check/${difficulty}-${seed}.json`,JSON.stringify({difficulty,seed,level5,tel,logs},null,1));
  console.log(difficulty,seed,'5min',level5);
}finally{await browser.close();}
