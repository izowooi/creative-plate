import fs from 'node:fs';
import {launch,toGame,st,DATA} from './lib.mjs';
const rows=[];
for(const difficulty of ['relaxed','normal','challenge']){
 const {browser,page,logs}=await launch();await toGame(page,{difficulty});
 await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setManualStep();d.autopilot();});
 for(let i=0;i<700;i++){
  const s=await st(page);if(s.time>=300||s.scene==='Result')break;
  if(s.scene==='LevelUp'){await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];window.__ANI_DEBUG__.chooseUpgrade(Math.max(0,cards.findIndex(c=>c.querySelector('.badge'))));});await page.locator('.levelup').waitFor({state:'detached'});}
  else if(s.scene==='Chest'){await page.locator('.chest').waitFor();if(await page.locator('[data-open]').count())await page.locator('[data-open]').click();if(await page.locator('[data-skip-chest]').isVisible())await page.locator('[data-skip-chest]').click();if(await page.locator('[data-claim]').isVisible())await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});}
  else if(s.scene==='Revive')await page.locator('[data-revive]').click();
  else await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),Math.min(10,300-s.time));
 }
 const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()),state=await st(page);rows.push({difficulty,level:state.level,time:state.time,logs,tel});console.log(difficulty,state.level,state.time);
 await browser.close();
}
fs.writeFileSync(`${DATA}/probes.json`,JSON.stringify(rows,null,2));
