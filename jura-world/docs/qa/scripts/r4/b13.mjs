import {launch,shot,st,toGame,handleModal,VP,URL} from './lib.mjs';
const {browser,page,logs}=await launch(VP.desktop);
// B-15: API must be absent without ?debug=1
await page.goto(URL.replace('?debug=1',''));await page.waitForTimeout(1500);
console.log('B-15 no-debug API:',await page.evaluate(()=>typeof window.__ANI_DEBUG__));
await page.goto(URL);await page.waitForTimeout(500);
await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
await D('setInvincible',true);await D('setElapsed',899.5);await D('advance',1);
for(let i=0;i<40;i++){await D('advance',0.5);const s=await st(page);if(s.scene!=='Game')await handleModal(page,s,ctx);const b=s.enemyDetails?.find(e=>e.role==='boss');
  if(b&&String(b.state).includes('telegraph')){await page.waitForTimeout(200);await shot(page,'d-boss-telegraph-near');console.log('boss',b.state,Math.round(b.x-s.player.x),Math.round(b.y-s.player.y));break;}}
await browser.close();
