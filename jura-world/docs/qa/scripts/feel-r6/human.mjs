// usage: node human.mjs <difficulty> <tag> [vp] [maxSimSec=1000] [seed-ish run label]
// Real-time 1x bot with NO debug mutations (no autopilot/setTimeScale/chooseUpgrade): keyboard steering at ~8Hz,
// flee enemies within 220px, otherwise walk toward the nearest block within 300px (what a novice sees), else orbit.
import {launch,shot,st,toGame,view,DATA,VP} from './lib.mjs';
import fs from 'fs';
const [diff='relaxed',tag='human',vpName='desktop',maxSimArg='1000',tsArg='1']=process.argv.slice(2);const MAXSIM=Number(maxSimArg),TS=Number(tsArg);
const {browser,page,logs}=await launch(VP[vpName]);
await toGame(page,{difficulty:diff});
if(TS!==1)await page.evaluate(n=>window.__ANI_DEBUG__.setTimeScale(n),TS);
const ctx={};const samples=[];let dir='',a=0,lastShot=-1,t0=Date.now(),lastSample=-10,lastProgress=-1;
const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
const steer=()=>page.evaluate(()=>{const g=window.__GAME?.scene.getScene('Game');if(!g||!g.player)return null;const p=g.player;let vx=0,vy=0,near=1e9;
  for(const e of g.enemies.pool.items){if(!e.active)continue;const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1;near=Math.min(near,d);if(d<220){const w=(220-d)/220*((e.data.role??'normal')!=='normal'?2.5:1);vx+=dx/d*w;vy+=dy/d*w;}}
  let best=null,bd=300;for(const gm of g.gems.pool.items){if(!gm.active)continue;const d=Math.hypot(gm.x-p.x,gm.y-p.y);if(d<bd){bd=d;best=gm;}}
  for(const pk of g.pickups.pool.items){if(!pk.active||!['chest','heal'].includes(pk.kind))continue;const d=Math.hypot(pk.x-p.x,pk.y-p.y);if(d<bd+100&&(pk.kind==='chest'||p.hp<p.stats.maxHp*.7)){bd=d;best=pk;}}
  const fleeing=Math.hypot(vx,vy)>.05;if(best&&!fleeing){vx+=(best.x-p.x)/bd*0.9;vy+=(best.y-p.y)/bd*0.9;}else if(best){vx+=(best.x-p.x)/bd*0.3;vy+=(best.y-p.y)/bd*0.3;}
  return {vx,vy,hasTarget:!!best,near};});
async function modal(s){
  if(s.scene==='LevelUp'){const info=await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];return {i:cards.findIndex(c=>c.querySelector('.badge')),n:cards.length};});
    ctx.levelCards=(ctx.levelCards||0)+1;if(info.i>=0)ctx.recPicked=(ctx.recPicked||0)+1;await page.waitForTimeout(250);await page.locator('[data-upgrade]').nth(Math.max(0,info.i)).click().catch(()=>{});await page.waitForTimeout(120);return true;}
  if(s.scene==='Chest'){
    if(!(await st(page)).storedChest){await page.locator('.chest').waitFor({state:'detached'});return true;}
    ctx.chests=(ctx.chests||0)+1;await page.waitForTimeout(300);
    if(await page.locator('[data-open]').count())await page.locator('[data-open]').click();
    if((await st(page)).storedChest)await page.locator('[data-claim]').click({timeout:6000});
    await page.locator('.chest').waitFor({state:'detached'});await page.waitForTimeout(120);return true;}
  if(s.scene==='Revive'){ctx.revives=(ctx.revives||0)+1;await page.waitForTimeout(400);const ok=await page.locator('[data-revive]').click({timeout:3000}).then(()=>true).catch(()=>false);if(!ok){ctx.reviveFail=(ctx.reviveFail||0)+1;ctx.reviveHtml=(await page.locator('[data-scene="Revive"]').innerText().catch(()=>'?')).slice(0,200);await page.locator('[data-end]').click({timeout:3000}).catch(()=>{});}return true;}
  return false;}
while(true){
  const s=await st(page);
  if(s.scene==='Result'){await page.waitForTimeout(500);await shot(page,`${tag}-result`);ctx.endScene='Result';break;}
  if(await modal(s)){await setDir('');continue;}
  if(s.scene!=='Game'||!s.player){ctx.idle=(ctx.idle||0)+1;if(ctx.idle>100)break;await page.waitForTimeout(100);continue;}
  if(Date.now()-t0>1200000){ctx.endScene='wallcap';break;}
  if(s.time>MAXSIM&&!s.bossStarted){ctx.endScene='cap';break;}
  if(s.bossStarted&&s.bossElapsedSeconds>240){ctx.endScene='bosscap';break;}
  const v=await steer();a+=0.08;let vx=v?.vx??0,vy=v?.vy??0;if(!v?.hasTarget||Math.hypot(vx,vy)<.1){vx+=Math.cos(a)*.6;vy+=Math.sin(a)*.6;}
  const keys=[];if(vx>.25)keys.push('ArrowRight');if(vx<-.25)keys.push('ArrowLeft');if(vy>.25)keys.push('ArrowDown');if(vy<-.25)keys.push('ArrowUp');await setDir(keys.join(','));
  if(s.time-lastSample>=5){lastSample=s.time;const vw=await view(page);samples.push({t:+s.time.toFixed(1),boss:s.bossStarted,lvl:s.level,hp:+s.player.hp.toFixed(1),enemies:s.enemies,onScreen:vw?.onScreen,onScreenElite:vw?.onScreenElite,gemsOnScreen:vw?.gemsOnScreen,gems:s.gems,kills:s.kills,fps:+s.fps.toFixed(0)});}
  const m=Math.floor(s.time/60);if(m!==lastProgress){lastProgress=m;console.log('PROGRESS',tag,'minute',m,'level',s.level,'enemies',s.enemies,'fps',s.fps.toFixed(0));}
  if(m!==lastShot&&[5,7].includes(m)&&!s.bossStarted){lastShot=m;await shot(page,`${tag}-m${m}`);}
  await page.waitForTimeout(110);
}
await setDir('');
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());const final=await st(page);
fs.writeFileSync(`${DATA}/${tag}.json`,JSON.stringify({diff,swarm:process.env.SWARM==='1',seed:Number(process.env.SEED),vpName,ctx,wall:(Date.now()-t0)/1000,samples,tel,final:{scene:final.scene,time:final.time,level:final.level,kills:final.kills},logs},null,1));
console.log('DONE',tag,'wall',((Date.now()-t0)/1000).toFixed(0)+'s','end',ctx.endScene,'assisted',tel?.assisted,'active',tel?.activeSeconds?.toFixed(0),JSON.stringify(ctx));
await browser.close();
