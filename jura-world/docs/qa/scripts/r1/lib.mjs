import { chromium } from '../../../../node_modules/playwright-core/index.mjs';
import {fileURLToPath} from 'url';export const SHOTS=fileURLToPath(new globalThis.URL('../../shots/r1',import.meta.url));
export const URL='http://127.0.0.1:4173/?debug=1';
export async function launch(vp={width:1280,height:720}){
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:vp,hasTouch:vp.width<500});
  const page=await ctx.newPage();
  const logs=[];
  page.on('pageerror',e=>logs.push('PAGEERROR '+e.message));
  page.on('console',m=>{if(['error','warning'].includes(m.type()))logs.push(m.type().toUpperCase()+' '+m.text());});
  page.on('requestfailed',r=>logs.push('REQFAIL '+r.url()));
  page.on('response',r=>{if(r.status()>=400)logs.push('HTTP'+r.status()+' '+r.url());});
  return {browser,ctx,page,logs};
}
export const st=(page)=>page.evaluate(()=>window.__ANI_DEBUG__.getState());
export const shot=(page,name)=>page.screenshot({path:`${SHOTS}/${name}.png`});
export async function toGame(page,{character='anni',difficulty,unlock=false}={}){
  await page.goto(URL);await page.getByTestId('start').click();
  if(unlock)await page.evaluate(()=>window.__ANI_DEBUG__.unlockAll());
  await page.locator(`[data-character="${character}"]`).click();
  await page.getByTestId('play').click();
  if(difficulty)await page.locator(`[data-difficulty="${difficulty}"]`).click();
  await page.getByTestId('depart').click();
  await page.locator('[data-scene="HUD"]').waitFor();
}
