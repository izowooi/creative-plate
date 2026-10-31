// 실기 GPU FPS 측정: 헤드 있는 Chromium(하드웨어 가속)으로 10분 밀집 구간까지 진행 후 실시간 60초 FPS 표본.
import { chromium } from '../../../../node_modules/playwright-core/index.mjs';
import fs from 'fs';
const [mode='desktop']=process.argv.slice(2);
const VP={desktop:{width:1280,height:720},portrait:{width:390,height:844},landscape:{width:844,height:390}}[mode];
const URL=`http://127.0.0.1:${process.env.PORT||4173}/?debug=1&seed=101`;
const browser=await chromium.launch({headless:false,args:['--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
const ctx=await browser.newContext({viewport:VP,hasTouch:mode!=='desktop',deviceScaleFactor:mode==='desktop'?1:3});
const page=await ctx.newPage();const errors=[];
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
await page.goto(URL);
const gpu=await page.evaluate(()=>{const c=document.createElement('canvas').getContext('webgl');const d=c&&c.getExtension('WEBGL_debug_renderer_info');return d?c.getParameter(d.UNMASKED_RENDERER_WEBGL):'unknown';});
await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();
await page.locator('[data-difficulty="challenge"]').click().catch(()=>{});await page.getByTestId('depart').click();
await page.locator('[data-scene="HUD"]').waitFor();
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.autopilot(true);d.setInvincible?.(true);});
const pump=async()=>{const s=await page.evaluate(()=>window.__ANI_DEBUG__.getState());if(['LevelUp','Chest','Revive'].includes(s.scene)){await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.chooseUpgrade?.(0);});await page.locator('[data-open]').click({timeout:300}).catch(()=>{});await page.locator('[data-upgrade]').first().click({timeout:300}).catch(()=>{});await page.locator('[data-claim]').click({timeout:300}).catch(()=>{});await page.locator('[data-revive]').click({timeout:300}).catch(()=>{});}return s;};
for(let t=0;t<600;t+=15){await page.evaluate(()=>window.__ANI_DEBUG__.advance(15));for(let i=0;i<20;i++){const s=await pump();if(!['LevelUp','Chest','Revive'].includes(s.scene))break;}}
const samples=[];
for(let i=0;i<60;i++){await page.waitForTimeout(1000);const s=await pump();samples.push({fps:s.fps,enemies:s.enemies,projectiles:s.projectiles});}
const f=samples.map(s=>s.fps).sort((a,b)=>a-b);
const out={mode,viewport:VP,gpu,median:f[Math.floor(f.length/2)],min:f[0],p10:f[Math.floor(f.length*.1)],maxEnemies:Math.max(...samples.map(s=>s.enemies)),errors,samples};
fs.writeFileSync(`docs/qa/data/gpu/fps-${mode}.json`,JSON.stringify(out,null,1));
console.log(mode,gpu,'median',out.median,'p10',out.p10,'min',out.min,'enemies',out.maxEnemies,'errors',errors.length);
await browser.close();
