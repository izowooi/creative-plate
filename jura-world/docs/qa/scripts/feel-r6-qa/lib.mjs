// QA-only helpers for R6 QA round. Output goes to shots/feel-r6-qa and data/feel-r6-qa.
import { chromium } from '../../../../node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import {fileURLToPath} from 'url';
export const SHOTS=fileURLToPath(new globalThis.URL('../../shots/feel-r6-qa',import.meta.url));
export const DATA=fileURLToPath(new globalThis.URL('../../data/feel-r6-qa',import.meta.url));
export const PORT=process.env.PORT||4180;
export const VP={desktop:{width:1280,height:720},mobile:{width:390,height:844},mlandscape:{width:844,height:390}};
export const url=(q='')=>`http://127.0.0.1:${PORT}/${q}`;
// patch=true rewrites the bundle to expose window.__GAME (QA-only). patch=false = untouched production bundle.
export async function launch(vp=VP.desktop,{patch=true,native=false,touch,reducedMotion}={}){
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle',native?'--use-angle=metal':'--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:vp,hasTouch:touch??(vp.width<500),reducedMotion});
  const page=await ctx.newPage();
  if(patch)await page.route('**/assets/index-*.js',async route=>{const r=await route.fetch();let b=await r.text();
    b=b.replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response:r,body:b});});
  const logs=[];
  page.on('pageerror',e=>logs.push({t:'pageerror',m:e.message}));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))logs.push({t:m.type(),m:m.text()});});
  page.on('requestfailed',r=>logs.push({t:'reqfail',m:r.url()}));
  page.on('response',r=>{if(r.status()>=400)logs.push({t:'http'+r.status(),m:r.url()});});
  return {browser,ctx,page,logs};
}
export const st=(page)=>page.evaluate(()=>window.__ANI_DEBUG__.getState());
export const shot=(page,name)=>page.screenshot({path:`${SHOTS}/${name}.png`});
export const save=(name,obj)=>fs.writeFileSync(`${DATA}/${name}.json`,JSON.stringify(obj,null,2));
export async function toGame(page,{character='anni',difficulty,swarm,seed=101,debug=true}={}){
  await page.goto(url(debug?`?debug=1&seed=${seed}`:''));await page.getByTestId('start').click();
  await page.locator(`[data-character="${character}"]`).click();
  await page.getByTestId('play').click();
  if(difficulty)await page.locator(`[data-difficulty="${difficulty}"]`).click();
  if(swarm!==undefined){const box=page.locator('[data-swarm-mode]');if(swarm)await box.check();else await box.uncheck();}
  await page.getByTestId('depart').click();
  await page.locator('[data-scene="HUD"]').waitFor();
}
export const G=(page,fn,...a)=>page.evaluate(fn,...a);
export const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
// press & hold on locator center with real mouse
export async function holdMouse(page,loc,ms=250){const b=await loc.boundingBox();const x=b.x+b.width/2,y=b.y+b.height/2;await page.mouse.move(x,y);await page.mouse.down();await page.waitForTimeout(ms);await page.mouse.up();}
export async function holdTouch(page,loc,ms=250){const b=await loc.boundingBox();const x=b.x+b.width/2,y=b.y+b.height/2;const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y,id:1}]});await page.waitForTimeout(ms);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
