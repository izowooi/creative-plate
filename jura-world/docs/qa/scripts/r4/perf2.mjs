// usage: node perf2.mjs d|m [difficulty]. Fast-forward (advance + autopilot) to 10:00, then 120s of REAL-TIME play (1x, no timeScale) and read telemetry frame stats.
import {launch,shot,st,toGame,handleModal,VP,DATA} from './lib.mjs';
import fs from 'fs';
const v=process.argv[2]==='m'?'m':'d';const diff=process.argv[3]||'normal';
const {browser,page,logs}=await launch(v==='m'?VP.mobile:VP.desktop);await toGame(page,{difficulty:diff});
const ctx={};await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(true));
while(true){const s=await st(page);if(await handleModal(page,s,ctx))continue;if(s.scene!=='Game'||!s.player)break;if(s.time>=600)break;await page.evaluate(()=>window.__ANI_DEBUG__.advance(5));}
const samples=[];const t0=Date.now();let lastShot=false;
while(Date.now()-t0<125000){const s=await st(page);if(await handleModal(page,s,ctx))continue;if(s.scene!=='Game'||!s.player)break;
  samples.push({t:+s.time.toFixed(1),fps:+s.fps.toFixed(1),enemies:s.enemies,proj:s.projectiles,gems:s.gems,low:s.lowSpec});
  if(!lastShot&&Date.now()-t0>60000){lastShot=true;await shot(page,`${v}-perf-${diff}-m11`);}
  await page.waitForTimeout(1000);}
const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
const rows=tel.minutes.filter(m=>m.phase==='stage'&&m.endState.fpsAverage!=null).slice(-3).map(m=>({min:m.minute+1,dur:+m.durationSeconds.toFixed(0),fpsAvg:+m.endState.fpsAverage.toFixed(1),p95ms:+m.endState.frameMsP95.toFixed(1),peakAlive:m.endState.peakAlive,peakProj:m.endState.peakProjectilesAlive}));
const f=samples.map(s=>s.fps).sort((a,b)=>a-b);
const out={v,diff,sampleCount:samples.length,fpsMin:f[0],fpsMed:f[Math.floor(f.length/2)],fpsMax:f.at(-1),lowSpecEver:samples.some(s=>s.low),peakEnemies:Math.max(...samples.map(s=>s.enemies)),peakProj:Math.max(...samples.map(s=>s.proj)),rows,logs:logs.filter(l=>!l.includes('GPU stall'))};
fs.writeFileSync(`${DATA}/perf-${v}-${diff}.json`,JSON.stringify({out,samples},null,1));console.log(JSON.stringify(out));
await browser.close();
