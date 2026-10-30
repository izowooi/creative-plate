// Run against the same preview as r3/sim.mjs; isolate evidence with QA_OUTPUT=fix-r3.
import fs from 'node:fs';
import {launch,toGame,st,handleModal,shot,DATA} from '../r3/lib.mjs';
const {browser,page,logs}=await launch();
try {
  await toGame(page,{difficulty:'challenge'});
  await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(true));
  const ctx={idle:0};
  for(let step=0;step<2000;step++){
    const state=await st(page);
    if(await handleModal(page,state,ctx))continue;
    if(state.scene!=='Game')throw new Error(`Unexpected scene: ${state.scene}`);
    if(state.time>=300.05-1e-7)break;
    await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),Math.min(15,300.05-state.time));
  }
  await page.waitForTimeout(250); // Render the current manual-step HUD before capturing.
  const state=await st(page);
  if(Math.abs(state.time-300.05)>.01)throw new Error('Five-minute capture missed its time boundary');
  await shot(page,'challenge-101-five-minutes');
  fs.writeFileSync(`${DATA}/capture-five.json`,JSON.stringify({time:state.time,level:state.level,seed:101,logs},null,2));
  console.log('Five-minute capture',state.time,state.level);
}finally{await browser.close();}
