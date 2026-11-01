import { chromium } from '../../../../node_modules/playwright-core/index.mjs';
import {fileURLToPath} from 'url';
export const SHOTS=fileURLToPath(new globalThis.URL(`../../shots/${process.env.QA_OUTPUT || 'feel-r6'}`,import.meta.url));
export const DATA=fileURLToPath(new globalThis.URL(`../../data/${process.env.QA_OUTPUT || 'feel-r6'}`,import.meta.url));
export const URL=`http://127.0.0.1:${process.env.PORT||4173}/?debug=1${process.env.SEED?`&seed=${process.env.SEED}`:''}`;
export const VP={desktop:{width:1280,height:720},mobile:{width:390,height:844}};
export async function launch(vp={width:1280,height:720}){
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle',process.env.GPU_BACKEND==='native'?'--use-angle=metal':'--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:vp,hasTouch:vp.width<500});
  const page=await ctx.newPage();
  // QA-only instrumentation: expose the Phaser game object (no repo change) to read exact on-screen enemy counts.
  await page.route('**/assets/index-*.js',async route=>{const r=await route.fetch();let b=await r.text();
    b=b.replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response:r,body:b});});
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
  if(process.env.SWARM==='1')await page.locator('[data-swarm-mode]').check();
  if(process.env.MANUAL_STEP==='1')await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep?.(true));
  await page.getByTestId('depart').click();
  await page.locator('[data-scene="HUD"]').waitFor();
  if(!await page.evaluate(()=>!!window.__GAME?.scene.getScene('Game')?.player))throw new Error('QA game instrumentation missing');
}
// Handle one modal scene if present. Returns true if something was handled.
export async function handleModal(page,s,ctx){
  if(s.scene==='LevelUp'){
    const info=await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];const i=cards.findIndex(c=>c.querySelector('.badge'));return {i,n:cards.length};});
    ctx.levelCards=(ctx.levelCards||0)+1;if(info.i>=0)ctx.recPicked=(ctx.recPicked||0)+1;
    await page.evaluate(i=>window.__ANI_DEBUG__.chooseUpgrade(i<0?0:i),info.i);await page.waitForTimeout(30);return true;}
  if(s.scene==='Chest'){
    ctx.chests=(ctx.chests||0)+1;
    await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(80);
    for(let i=0;i<5;i++){const n=await page.locator('[data-upgrade]').count();if(!n){await page.locator('[data-claim]').click({timeout:400}).catch(()=>{});break;}
      await page.locator('[data-upgrade]').first().click().catch(()=>{});await page.waitForTimeout(80);if((await st(page)).scene!=='Chest')break;}
    return true;}
  if(s.scene==='Revive'){ctx.revives=(ctx.revives||0)+1;await page.locator('[data-revive]').click();return true;}
  return false;
}

export const view=(page)=>page.evaluate(()=>{const g=window.__GAME?.scene.getScene('Game');if(!g||!g.player)return null;const cam=g.cameras.main,w=cam.worldView;
  const act=g.enemies.pool.items.filter(e=>e.active);const on=act.filter(e=>e.x>=w.x&&e.x<=w.right&&e.y>=w.y&&e.y<=w.bottom);
  const gems=g.gems.pool.items.filter(e=>e.active);const gon=gems.filter(e=>e.x>=w.x&&e.x<=w.right&&e.y>=w.y&&e.y<=w.bottom);
  const byRole=r=>on.filter(e=>(e.data.role??'normal')===r).length;
  return {alive:act.length,onScreen:on.length,onScreenElite:byRole('elite'),onScreenBoss:byRole('boss'),gemsAlive:gems.length,gemsOnScreen:gon.length,dist:act.map(e=>Math.hypot(e.x-g.player.x,e.y-g.player.y)).sort((a,b)=>a-b).filter((_,i)=>i%Math.max(1,Math.floor(act.length/6))===0).map(Math.round),view:[Math.round(w.width),Math.round(w.height)]};});
