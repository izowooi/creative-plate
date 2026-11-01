// Independent assisted presentation + 10-minute performance fixture; never overwrite older QA shots.
import fs from 'node:fs';
import {launch,toGame,st,shot,DATA,VP} from './lib.mjs';
const results=[],chests=[];
for(const [name,vp] of Object.entries(VP).filter(([name])=>!process.env.QA_VIEWPORT||process.env.QA_VIEWPORT===name)){
 const {browser,page,logs}=await launch(vp);
 try{
  await toGame(page,{difficulty:'challenge'});await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());
  await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.stage=structuredClone(g.stage);g.stage.rules.chest.rewardCountWeights={one:0,three:0,five:1};g.progression.rules=g.stage.rules;g.storedChest=true;g.openChest();});
  await page.locator('[data-open]').click();await page.waitForTimeout(2350);await shot(page,`${name}-chest-five-animation`);const chest=await page.evaluate(()=>{const c=window.__GAME.scene.getScene('Chest');return {animationMs:c.animationMs,active:c.scene.isActive(),remaining:c.target.chestRemaining,coins:c.target.chestCoins};});chests.push({name,...chest});console.log(name,'chest',chest);
  await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});
  if(process.env.QA_CHEST_ONLY==='1')continue;
  // A fresh game keeps the five-gift fixture out of the combat measurement build.
  await page.reload();await toGame(page,{difficulty:'challenge'});
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setManualStep();d.autopilot();d.setInvincible();});
  for(let i=0;i<1600;i++){
   const s=await st(page);if(i%100===0)console.log(name,'progress',i,s.scene,s.time,s.pauseReasons);if(s.time>=420-1e-6 && s.scene==='Game' && !results.some(r=>r.name===name)){await page.waitForTimeout(50);await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');if(Math.abs(g.elapsed-420)<1e-6)g.elapsed=420;g.update(0,0);});await page.waitForTimeout(100);await shot(page,`${name}-swarm-challenge-7min`);results.push({name,seven:await st(page)});}if(process.env.QA_PRESENTATION_ONLY==='1' && results.some(r=>r.name===name) || s.time>=600-1e-6 || s.scene==='Result')break;
   if(s.scene==='LevelUp'){await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];window.__ANI_DEBUG__.chooseUpgrade(Math.max(0,cards.findIndex(c=>c.querySelector('.badge'))));});await page.locator('.levelup').waitFor({state:'detached'});}
   else if(s.scene==='Chest'){await page.locator('.chest').waitFor();if(await page.locator('[data-open]').count())await page.locator('[data-open]').click();if(await page.locator('[data-skip-chest]').isVisible())await page.locator('[data-skip-chest]').click();if(await page.locator('[data-claim]').isVisible())await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});}
   else if(s.scene==='Pause'){await page.locator('[data-resume]').click();await page.locator('.pause-screen').waitFor({state:'detached'});}
   else if(s.scene==='Revive')await page.locator('[data-revive]').click();
   else {const target=s.time<420-1e-6?420:600;await page.evaluate(n=>window.__ANI_DEBUG__.advance(n),Math.min(10,target-s.time));}
  }
  if(process.env.QA_PRESENTATION_ONLY==='1')continue;
  if(process.env.QA_PERF_GATE)while(!fs.existsSync(process.env.QA_PERF_GATE))await page.waitForTimeout(500);
  const before=await st(page);if(before.time<599.99){fs.writeFileSync(`${DATA}/capture-failure.json`,JSON.stringify(before,null,2));throw new Error(`Performance fixture did not reach ten minutes: ${before.scene} ${before.time}`);}
  await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.progression.pending=0;g.openLevelUp=()=>{g.progression.pending=0;};g.autopilotEnabled=false;g.movement.direction.set(0,0);g.movement.update=()=>{};g.manualStep=false;});
  await page.waitForTimeout(5000);
  await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.qaCosts={};g.qaFrameIntervals=[];g.qaSampleAt=performance.now();g.qaSampleFrames=0;
    const record=(key,ms)=>{const c=g.qaCosts[key]??={ms:0,count:0,max:0};c.ms+=ms;c.count++;c.max=Math.max(c.max,ms);};
    for(const [key,owner,method]of [['game',g,'update'],['weapons',g.weapons,'update'],['enemies',g.enemies,'update'],['enemyRender',g.enemies,'render'],['gems',g.gems,'update'],['effects',g.effects,'update'],['numberRender',g.effects,'render'],['spawner',g.spawner,'update']]){const original=owner[method];owner[method]=function(...args){const t=performance.now();try{return original.apply(this,args);}finally{record(key,performance.now()-t);}};}
    let renderAt=0;g.game.events.on('prerender',()=>renderAt=performance.now());let lastFrame=0;g.game.events.on('postrender',()=>{const now=performance.now();record('draw',now-renderAt);if(lastFrame)g.qaFrameIntervals.push(now-lastFrame);lastFrame=now;});
  });
  const fps=[];for(let i=0;i<40;i++){await page.waitForTimeout(500);fps.push(await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const now=performance.now(),frames=g.qaCosts.draw?.count ?? 0,fps=(frames-g.qaSampleFrames)*1000/(now-g.qaSampleAt);g.qaSampleAt=now;g.qaSampleFrames=frames;return {fps,smoothedFps:g.game.loop.actualFps,enemies:g.enemies.pool.count,projectiles:g.weapons.pool.count,time:g.elapsed};}));}
  const frameIntervals=await page.evaluate(()=>window.__GAME.scene.getScene('Game').qaFrameIntervals);
  const costs=await page.evaluate(()=>window.__GAME.scene.getScene('Game').qaCosts);
  const hardware=await page.evaluate(()=>{const gl=document.querySelector('canvas').getContext('webgl');const info=gl?.getExtension('WEBGL_debug_renderer_info');return {renderer:info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):null,dpr:devicePixelRatio};});
  results.find(r=>r.name===name).perf={at:before.time,level:before.level,invincible:true,fps,hardware,costs,frameIntervals,frameMsP95:[...frameIntervals].sort((a,b)=>a-b)[Math.floor(frameIntervals.length*.95)],average:fps.reduce((s,r)=>s+r.fps,0)/fps.length,below55:fps.filter(r=>r.fps<55).length,logs,tel:await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry())};
  console.log(name,'perf',JSON.stringify({level:before.level,average:results.at(-1).perf.average,below55:results.at(-1).perf.below55,min:Math.min(...fps.map(x=>x.fps)),enemies:fps.at(-1).enemies,hardware,costs}));
 }finally{await browser.close();}
}
fs.writeFileSync(`${DATA}/${process.env.QA_CHEST_ONLY==='1'?'chest-presentation':process.env.QA_PRESENTATION_ONLY==='1'?'presentation':'capture-performance'}.json`,JSON.stringify(process.env.QA_CHEST_ONLY==='1'?chests:results,null,2));
