// usage: SEED=101 MANUAL_STEP=1 node sim.mjs <difficulty> <tag> [vp=desktop] [stepSec=15] [character=anni]
// Deterministic-step autopilot run (upper-bound skill). advance() steps fixed 1/60 ticks; modals handled between steps.
import {launch,shot,st,toGame,handleModal,view,DATA,VP} from './lib.mjs';
import fs from 'fs';
const [diff='relaxed',tag='sim',vpName='desktop',stepArg='15',character='anni']=process.argv.slice(2);const STEP=Number(stepArg);
const {browser,page,logs}=await launch(VP[vpName]);
await toGame(page,{difficulty:diff,character,unlock:process.env.UNLOCK==='1'});
await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(true));
const ctx={idle:0},samples=[];const t0=Date.now();let done=false,lastShotMin=-1,lastProgress=-1;
while(!done&&(Date.now()-t0)<40*60*1000){
  const s=await st(page);
  if(s.scene==='Result'){await page.waitForTimeout(400);await shot(page,`${tag}-result`);done=true;break;}
  if(await handleModal(page,s,ctx))continue;
  if(s.scene!=='Game'||!s.player){if(++ctx.idle>200)break;ctx.lastScene=s.scene;await page.waitForTimeout(100);continue;}
  if(process.env.MAX_STAGE_SECONDS && s.time>=Number(process.env.MAX_STAGE_SECONDS))break;
  const v=await view(page);
  samples.push({t:+s.time.toFixed(1),boss:s.bossStarted,lvl:s.level,hp:+s.player.hp.toFixed(1),enemies:s.enemies,onScreen:v?.onScreen,onScreenElite:v?.onScreenElite,gemsOnScreen:v?.gemsOnScreen,gems:s.gems,kills:s.kills,fps:+s.fps.toFixed(0)});
  const m=Math.floor(s.time/60);if(m!==lastProgress && m>0 && m%5===0 && !s.bossStarted){lastProgress=m;console.log('PROGRESS',tag,'minute',m,'level',s.level);}
  if(m!==lastShotMin&&[5,12].includes(m)&&!s.bossStarted&&process.env.SHOTS==='1'){lastShotMin=m;await shot(page,`${tag}-m${m}`);}
  await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),STEP);
}
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
const final=await st(page);
const save=await page.evaluate(()=>window.__ANI_DEBUG__.getSave());
fs.writeFileSync(`${DATA}/${tag}.json`,JSON.stringify({diff,vpName,seed:process.env.SEED,stepSeconds:STEP,ctx,wall:(Date.now()-t0)/1000,samples,tel,final:{scene:final.scene,time:final.time,level:final.level,kills:final.kills,coins:final.coins},logs,saveCoins:save.coins},null,1));
console.log('DONE',tag,'wall',((Date.now()-t0)/1000).toFixed(0)+'s','scene',final.scene,'sim',final.time,'lvl',final.level,'seed',tel?.seed,JSON.stringify(ctx),'logs',logs.filter(l=>!l.includes('GPU stall')).length);
await browser.close();
