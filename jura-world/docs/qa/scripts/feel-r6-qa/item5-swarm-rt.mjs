// Real-time (no manualStep/advance) swarm/challenge session. Usage: node item5-swarm-rt.mjs <vp> <difficulty> <swarm 0|1> <targetGameSec> [inv 0|1]
import {launch,toGame,st,shot,save,VP} from './lib.mjs';
const [vpName='desktop',difficulty='challenge',swarmArg='1',target='420',inv='0']=process.argv.slice(2);
const native=process.env.GPU_BACKEND==='native';const tag=`${vpName}-${difficulty}-${swarmArg==='1'?'swarm':'noswarm'}-${native?'metal':'swiftshader'}${inv==='1'?'-inv':''}`;
const {browser,page,logs}=await launch(VP[vpName],{native});
const samples=[],events=[];let died=null;const shots=new Set();
try{
 await toGame(page,{difficulty,swarm:swarmArg==='1'});
 await page.evaluate(inv=>{const d=window.__ANI_DEBUG__;d.autopilot();if(inv==='1')d.setInvincible();window.__frames=0;const f=()=>{window.__frames++;requestAnimationFrame(f);};requestAnimationFrame(f);},inv);
 const t0=Date.now();let last={t:Date.now(),f:0},pauseChecked=false;
 for(;;){
  const s=await st(page);
  if(s.scene==='LevelUp'){await page.evaluate(()=>{const c=[...document.querySelectorAll('[data-upgrade]')];window.__ANI_DEBUG__.chooseUpgrade(Math.max(0,c.findIndex(x=>x.querySelector('.badge'))));});await page.waitForTimeout(150);last={t:Date.now(),f:await page.evaluate(()=>window.__frames)};continue;}
  if(s.scene==='Chest'){events.push({chest:s.time});await page.locator('.chest').waitFor();if(await page.locator('[data-open]').count())await page.locator('[data-open]').click();await page.waitForTimeout(300);for(const sel of ['[data-skip-chest]','[data-claim]']){const l=page.locator(sel);if(await l.isVisible().catch(()=>false)){await l.click().catch(()=>{});await page.waitForTimeout(150);}}
    await page.locator('.chest').waitFor({state:'detached',timeout:20000}).catch(()=>{});last={t:Date.now(),f:await page.evaluate(()=>window.__frames)};continue;}
  if(s.scene==='Revive'||s.scene==='Result'){died={time:s.time,scene:s.scene,level:s.level};break;}
  if(s.scene==='Pause'){await page.locator('[data-resume]').click();continue;}
  if(s.scene!=='Game'){await page.waitForTimeout(200);continue;}
  const now=Date.now(),fr=await page.evaluate(()=>window.__frames);
  if(now-last.t>=2000){const fps=(fr-last.f)*1000/(now-last.t);last={t:now,f:fr};
   const v=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const w=g.cameras.main.worldView;return {alive:g.enemies.pool.count,onScreen:g.enemies.pool.items.filter(e=>e.active&&e.x>=w.x&&e.x<=w.right&&e.y>=w.y&&e.y<=w.bottom).length,proj:g.weapons.pool.count,smoothed:g.game.loop.actualFps};});
   samples.push({real:Math.round((now-t0)/1000),t:+s.time.toFixed(1),fps:+fps.toFixed(1),level:s.level,hp:Math.round(s.player.hp),...v});
   if(samples.length%5===0)console.log(tag,JSON.stringify(samples.at(-1)));}
  for(const m of [60,180,300,420]){if(s.time>=m&&!shots.has(m)){shots.add(m);await shot(page,`swarm-${tag}-${m}s`);}}
  if(s.time>=45&&!pauseChecked){pauseChecked=true;await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();events.push({pauseSummary:await page.locator('.pause-summary').textContent()});await shot(page,`pause-summary-${tag}`);await page.locator('[data-resume]').click();await page.locator('.pause-screen').waitFor({state:'detached'});last={t:Date.now(),f:await page.evaluate(()=>window.__frames)};}
  if(s.time>=+target)break;
  await page.waitForTimeout(250);
 }
 const fin=await st(page);const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
 // finish run through pause screen to see result screen
 let result=null;
 if(!died){await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();await page.locator('[data-title]').click();await page.locator('[data-end-run]').click();await page.locator('.result').waitFor();await page.waitForTimeout(300);result=await page.locator('.result').innerText();await shot(page,`result-${tag}`);}
 const fpsAll=samples.map(x=>x.fps),late=samples.filter(x=>x.t>=360);
 const avg=a=>a.length?+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(1):null;
 const summary={tag,renderer:native?'ANGLE Metal (native GPU)':'SwiftShader (software)',viewport:VP[vpName],difficulty,swarm:swarmArg==='1',invincible:inv==='1',died,finalTime:fin.time,finalLevel:fin.level,avgFps:avg(fpsAll),minFps:Math.min(...fpsAll),below55:fpsAll.filter(x=>x<55).length,samplesN:fpsAll.length,lateAvgFps:avg(late.map(x=>x.fps)),lateMinFps:late.length?Math.min(...late.map(x=>x.fps)):null,lateBelow55:late.filter(x=>x.fps<55).length,peakAlive:Math.max(...samples.map(x=>x.alive)),peakOnScreen:Math.max(...samples.map(x=>x.onScreen)),events,result,logs};
 console.log(JSON.stringify({...summary,result:undefined,logs:undefined,events:undefined}));
 save(`item5-${tag}`,{summary,samples,tel:{coins:tel?.coins,kills:tel?.kills}});
}finally{await browser.close();}
