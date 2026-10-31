// 이동 애니메이션 QA 공용: 기존 orientation lib 재사용 + 게임 시작/수치 기록 헬퍼
import {launch as baseLaunch,st,D,G} from '../orientation/lib.mjs';
export {st,D,G};
export const VPS={desktop:{width:1280,height:720},portrait:{width:390,height:844},landscape:{width:844,height:390}};
export async function launch(vp,{touch=false,dsf=2,seed=101}={}){
  // lib.launch는 deviceScaleFactor를 못 바꾸므로 같은 옵션으로 컨텍스트를 직접 만든다.
  const {chromium}=await import('../../../../node_modules/playwright-core/index.mjs');
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:vp,hasTouch:touch,deviceScaleFactor:dsf});
  const page=await ctx.newPage();
  await page.route('**/assets/index-*.js',async route=>{const r=await route.fetch();let b=await r.text();
    b=b.replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response:r,body:b});});
  const logs=[];
  page.on('pageerror',e=>logs.push('PAGEERROR '+e.message));
  page.on('console',m=>{if(m.type()==='error')logs.push('ERROR '+m.text());if(m.type()==='warning'&&!/GPU stall|ReadPixels/.test(m.text()))logs.push('WARN '+m.text());});
  page.on('requestfailed',r=>logs.push('REQFAIL '+r.url()));
  page.on('response',r=>{if(r.status()>=400)logs.push('HTTP'+r.status()+' '+r.url());});
  await page.goto(`http://127.0.0.1:${process.env.PORT||4174}/?debug=1&seed=${seed}`);await page.getByTestId('start').waitFor();
  return {browser,ctx,page,logs};
}
export async function startGame(page,character='anni',difficulty='normal'){
  await page.getByTestId('start').click();
  await page.evaluate(()=>window.__ANI_DEBUG__.unlockAll());
  await page.locator(`[data-character="${character}"]`).click();
  await page.getByTestId('play').click();
  await page.locator(`[data-difficulty="${difficulty}"]`).click().catch(()=>{});
  await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
}
export const quiet=page=>page.evaluate(()=>{const d=window.__ANI_DEBUG__,g=window.__GAME.scene.getScene('Game');d.setInvincible();d.resetBuild();g.spawner.stopped=true;g.enemies.pool.clear();});
// 화면 중앙(플레이어) 기준 clip과 스프라이트 수치
export const playerInfo=page=>page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game'),s=g.player.sprite;return {key:s.texture.key,frame:s.frame.name,playing:s.anims.isPlaying,h:+s.displayHeight.toFixed(2),w:+s.displayWidth.toFixed(2),offY:+(s.y-g.player.y).toFixed(2),flip:s.flipX,rot:s.rotation,zoom:g.cameras.main.zoom};});
export async function clipAround(page,wx,wy,half=110){
  const r=await page.evaluate(([wx,wy])=>{const g=window.__GAME.scene.getScene('Game'),c=g.cameras.main;const cv=document.querySelector('canvas').getBoundingClientRect();
    const sx=(wx-c.worldView.x)*c.zoom,sy=(wy-c.worldView.y)*c.zoom;return {x:cv.left+sx,y:cv.top+sy,vw:innerWidth,vh:innerHeight,zoom:c.zoom};},[wx,wy]);
  const x=Math.max(0,Math.min(r.vw-half*2,r.x-half)),y=Math.max(0,Math.min(r.vh-half*2,r.y-half));return {x,y,width:half*2,height:half*2};
}
