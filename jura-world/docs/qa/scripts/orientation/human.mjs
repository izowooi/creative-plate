// usage: SEED=101 node human.mjs <mode:p|l|d> <difficulty> [maxSimSec=420]  real-time 1x keyboard bot (r5 logic), no debug mutations
import {launch,st,D,G,DATA,SHOTS} from './lib.mjs';
import fs from 'fs';
const VPS={p:{w:390,h:844,touch:true},l:{w:844,h:390,touch:true},d:{w:1280,h:720,touch:false}};
const [mode='d',diff='normal',maxArg='420']=process.argv.slice(2);const MAXSIM=Number(maxArg),seed=Number(process.env.SEED||101);const vp=VPS[mode];
const {browser,page,logs}=await launch({width:vp.w,height:vp.h,touch:vp.touch,seed});
await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.locator(`[data-difficulty="${diff}"]`).click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
const ctx={};const samples=[];let dir='',a=0,t0=Date.now(),lastSample=-10;
const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
const steer=()=>G(page,g=>{const p=g.player;let vx=0,vy=0,near=1e9;
  for(const e of g.enemies.pool.items){if(!e.active)continue;const dx=p.x-e.x,dy=p.y-e.y,d=Math.hypot(dx,dy)||1;near=Math.min(near,d);if(d<220){const w=(220-d)/220*((e.data.role??'normal')!=='normal'?2.5:1);vx+=dx/d*w;vy+=dy/d*w;}}
  let best=null,bd=300;for(const gm of g.gems.pool.items){if(!gm.active)continue;const d=Math.hypot(gm.x-p.x,gm.y-p.y);if(d<bd){bd=d;best=gm;}}
  for(const pk of g.pickups.pool.items){if(!pk.active||!['chest','heal'].includes(pk.kind))continue;const d=Math.hypot(pk.x-p.x,pk.y-p.y);if(d<bd+100&&(pk.kind==='chest'||p.hp<p.stats.maxHp*.7)){bd=d;best=pk;}}
  const fleeing=Math.hypot(vx,vy)>.05;if(best&&!fleeing){vx+=(best.x-p.x)/bd*0.9;vy+=(best.y-p.y)/bd*0.9;}else if(best){vx+=(best.x-p.x)/bd*0.3;vy+=(best.y-p.y)/bd*0.3;}
  return {vx,vy,hasTarget:!!best,near};});
const view=()=>G(page,g=>{const w=g.cameras.main.worldView;const act=g.enemies.pool.items.filter(e=>e.active);return {onScreen:act.filter(e=>e.x>=w.x&&e.x<=w.right&&e.y>=w.y&&e.y<=w.bottom).length,near250:act.filter(e=>Math.hypot(e.x-g.player.x,e.y-g.player.y)<250).length};});
async function modal(s){
  if(s.scene==='LevelUp'){const info=await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];return {i:cards.findIndex(c=>c.querySelector('.badge')),n:cards.length};});ctx.levelCards=(ctx.levelCards||0)+1;await page.waitForTimeout(250);await page.locator('[data-upgrade]').nth(Math.max(0,info.i)).click().catch(()=>{});await page.waitForTimeout(120);return true;}
  if(s.scene==='Chest'){ctx.chests=(ctx.chests||0)+1;await page.waitForTimeout(300);await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(300);for(let i=0;i<5;i++){const n=await page.locator('[data-upgrade]').count();if(!n){await page.locator('[data-claim]').click({timeout:600}).catch(()=>{});break;}await page.locator('[data-upgrade]').first().click().catch(()=>{});await page.waitForTimeout(300);if((await st(page)).scene!=='Chest')break;}return true;}
  if(s.scene==='Revive'){ctx.revives=(ctx.revives||0)+1;await page.waitForTimeout(400);await page.locator('[data-revive]').click({timeout:3000}).catch(()=>{});return true;}
  return false;}
while(true){
  const s=await st(page);
  if(s.scene==='Result'){await page.waitForTimeout(500);ctx.endScene='Result';break;}
  if(await modal(s)){await setDir('');continue;}
  if(await page.locator('[data-resume]:visible').count()){await page.locator('[data-resume]').first().click().catch(()=>{});continue;}
  if(s.scene!=='Game'||!s.player){ctx.idle=(ctx.idle||0)+1;if(ctx.idle>100)break;await page.waitForTimeout(100);continue;}
  if(s.time>MAXSIM&&!s.bossStarted){ctx.endScene='cap';break;}
  if(s.bossStarted&&s.bossElapsedSeconds>240){ctx.endScene='bosscap';break;}
  const v=await steer();a+=0.08;let vx=v?.vx??0,vy=v?.vy??0;if(!v?.hasTarget||Math.hypot(vx,vy)<.1){vx+=Math.cos(a)*.6;vy+=Math.sin(a)*.6;}
  const keys=[];if(vx>.25)keys.push('ArrowRight');if(vx<-.25)keys.push('ArrowLeft');if(vy>.25)keys.push('ArrowDown');if(vy<-.25)keys.push('ArrowUp');await setDir(keys.join(','));
  if(s.time-lastSample>=5){lastSample=s.time;const vw=await view();samples.push({t:+s.time.toFixed(1),lvl:s.level,hp:+s.player.hp.toFixed(1),enemies:s.enemies,onScreen:vw?.onScreen,near250:vw?.near250,kills:s.kills,fps:+s.fps.toFixed(0)});}
  await page.waitForTimeout(110);
}
await setDir('');
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());const final=await st(page);
fs.writeFileSync(`${DATA}/human-${mode}-${diff}-${seed}.json`,JSON.stringify({mode,diff,seed,ctx,wall:(Date.now()-t0)/1000,samples,tel:{assisted:tel?.assisted,activeSeconds:tel?.activeSeconds,debugActions:tel?.debugActions,minutes:tel?.minutes,result:tel?.result},final:{scene:final.scene,time:final.time,level:final.level,kills:final.kills},logs:logs.filter(l=>!/GPU stall/.test(l))},null,1));
console.log('DONE',mode,diff,seed,'wall',((Date.now()-t0)/1000).toFixed(0)+'s',JSON.stringify(ctx),'assisted',tel?.assisted,'dbg',JSON.stringify(tel?.debugActions)?.slice(0,80),'fps~',samples.length?Math.round(samples.reduce((x,y)=>x+y.fps,0)/samples.length):0);
await browser.close();
