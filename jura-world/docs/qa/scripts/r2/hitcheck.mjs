import {launch,st,toGame} from './lib.mjs';
const {browser,page}=await launch();await toGame(page,{difficulty:'normal'});
// no autopilot: stand still, let enemies reach the player
for(let i=0;i<12;i++){await page.evaluate(()=>window.__ANI_DEBUG__.advance(10));const s=await st(page);if(s.scene!=='Game')break;
 const t=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry().totals.player);console.log('t',s.time.toFixed(0),'hp',s.player.hp.toFixed(1),JSON.stringify(t));}
await browser.close();
