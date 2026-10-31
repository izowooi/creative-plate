// usage: node sim.mjs <mode:p|l|d> <difficulty> <seed> [character=anni]   deterministic fixed-step autopilot (upper-bound skill), full run to Result
import {launch,st,D,G,DATA,SHOTS} from './lib.mjs';
import fs from 'fs';
const VPS={p:{w:390,h:844,touch:true},l:{w:844,h:390,touch:true},d:{w:1280,h:720,touch:false},p2:{w:360,h:740,touch:true},l2:{w:740,h:360,touch:true}};
const [mode='d',diff='normal',seed='101',character='anni']=process.argv.slice(2);const vp=VPS[mode];
const {browser,page,logs}=await launch({width:vp.w,height:vp.h,touch:vp.touch,seed:Number(seed)});
await page.getByTestId('start').click();await page.locator(`[data-character="${character}"]`).click();await page.getByTestId('play').click();
await page.locator(`[data-difficulty="${diff}"]`).click();await D(page,'setManualStep');await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
await D(page,'autopilot',true);
const view=()=>G(page,g=>{const cam=g.cameras.main,w=cam.worldView;const act=g.enemies.pool.items.filter(e=>e.active);
  const on=act.filter(e=>e.x>=w.x&&e.x<=w.right&&e.y>=w.y&&e.y<=w.bottom);
  const near=act.filter(e=>Math.hypot(e.x-g.player.x,e.y-g.player.y)<250).length;
  return {alive:act.length,onScreen:on.length,near,view:[Math.round(w.width),Math.round(w.height)],ph:g.player.sprite.displayHeight*cam.zoom,eh:act[0]?act[0].sprite.displayHeight*cam.zoom:0};});
const ctx={levelups:0,chests:0,revives:0};const samples=[];const t0=Date.now();let lastS=-100,idle=0;
while(Date.now()-t0<50*60*1000){
  const s=await st(page);
  if(s.scene==='Result'){await page.waitForTimeout(300);break;}
  if(s.scene==='LevelUp'){ctx.levelups++;const i=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].findIndex(c=>c.querySelector('.badge')));await D(page,'chooseUpgrade',Math.max(0,i));await page.waitForTimeout(30);continue;}
  if(s.scene==='Chest'){ctx.chests++;await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(60);for(let i=0;i<5;i++){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click().catch(()=>{});else{await page.locator('[data-claim]').click({timeout:400}).catch(()=>{});break;}await page.waitForTimeout(60);if((await st(page)).scene!=='Chest')break;}continue;}
  if(s.scene==='Revive'){ctx.revives++;await page.locator('[data-revive]').click();continue;}
  if(s.scene!=='Game'||!s.player){if(++idle>300)break;await page.waitForTimeout(100);continue;}
  // a resume button can appear after modal dismissals (pause reasons); click it if present
  if(await page.locator('[data-resume]:visible').count()){await page.locator('[data-resume]').first().click().catch(()=>{});continue;}
  if(s.time-lastS>=15){lastS=s.time;const v=await view();samples.push({t:+s.time.toFixed(0),boss:s.bossStarted,lvl:s.level,hp:Math.round(s.player.hp),max:Math.round(s.player.stats.maxHp),...v,kills:s.kills});}
  await D(page,'advance',5);
}
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());const final=await st(page);
const result=await page.locator('.result').innerText().catch(()=>'');
fs.writeFileSync(`${DATA}/sim-${mode}-${diff}-${seed}.json`,JSON.stringify({mode,diff,seed,vp,ctx,wall:(Date.now()-t0)/1000,samples,tel,result:tel?.result,final:{scene:final.scene,time:final.time,level:final.level,kills:final.kills,bossElapsed:final.bossElapsedSeconds},logs:logs.filter(l=>!/GPU stall/.test(l)),resultText:result.replace(/\n+/g,' | ').slice(0,300)},null,1));
console.log('DONE',mode,diff,seed,'wall',((Date.now()-t0)/1000).toFixed(0)+'s',final.scene,'t',final.time.toFixed(0),'lvl',final.level,'boss',final.bossElapsedSeconds?.toFixed?.(1),JSON.stringify(tel?.counters?.player||tel?.stats?.player||Object.keys(tel||{}).join(',')),JSON.stringify(ctx),'logs',logs.filter(l=>!/GPU stall/.test(l)).length);
await browser.close();
