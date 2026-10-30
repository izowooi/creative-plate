// usage: node sim.mjs <difficulty> <tag> [vp=desktop] [stepSec=5] [character=anni]
// Deterministic-step run: __ANI_DEBUG__.advance() steps fixed 1/60 sim ticks and re-steers autopilot every tick.
import {launch,shot,st,toGame,handleModal,view,DATA,VP} from './lib.mjs';
import fs from 'fs';
const [diff='relaxed',tag='sim',vpName='desktop',stepArg='5',character='anni']=process.argv.slice(2);const STEP=Number(stepArg);
const {browser,page,logs}=await launch(VP[vpName]);
await toGame(page,{difficulty:diff,character});
await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(true));
const ctx={idle:0},samples=[];const t0=Date.now();let done=false,lastShotMin=-1;
while(!done&&(Date.now()-t0)<25*60*1000){
  const s=await st(page);
  if(s.scene==='Result'){await page.waitForTimeout(400);await shot(page,`${tag}-result`);done=true;break;}
  if(await handleModal(page,s,ctx))continue;
  if(s.scene!=='Game'||!s.player){if(++ctx.idle>200)break;ctx.lastScene=s.scene;await page.waitForTimeout(100);continue;}
  const w=VP[vpName],hw=w.width/2,hh=w.height/2;
  const v=await view(page);
  samples.push({t:+s.time.toFixed(1),boss:s.bossStarted,lvl:s.level,hp:+s.player.hp.toFixed(1),enemies:s.enemies,onScreen:v?.onScreen,onScreenElite:v?.onScreenElite,gemsOnScreen:v?.gemsOnScreen,dist:v?.dist,gems:s.gems,kills:s.kills,fps:+s.fps.toFixed(0)});
  const m=Math.floor(s.time/60);if(m!==lastShotMin&&[3,5,8,12,14].includes(m)&&!s.bossStarted){lastShotMin=m;await shot(page,`${tag}-m${m}`);}
  await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),STEP);
}
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
const final=await st(page);
const save=await page.evaluate(()=>window.__ANI_DEBUG__.getSave());
fs.writeFileSync(`${DATA}/${tag}.json`,JSON.stringify({diff,vpName,stepSeconds:STEP,ctx,wall:(Date.now()-t0)/1000,samples,tel,final:{scene:final.scene,time:final.time,level:final.level,kills:final.kills,coins:final.coins},logs,saveCoins:save.coins},null,1));
console.log('DONE',tag,'wall',((Date.now()-t0)/1000).toFixed(0)+'s','scene',final.scene,'sim',final.time,'lvl',final.level,JSON.stringify(ctx),'logs',logs.length);
await browser.close();
