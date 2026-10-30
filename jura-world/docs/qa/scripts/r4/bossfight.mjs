import {launch,shot,st,handleModal,VP,URL} from './lib.mjs';
const {browser,page}=await launch(VP.desktop);await page.goto(URL);await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
await D('setInvincible',true);for(const w of ['hoop','bubble_ball','puddle','blanket','pudding'])await D('giveWeapon',w);
await D('setElapsed',899.5);await D('advance',1);await handleModal(page,await st(page),ctx);
await D('autopilot',true);
for(let i=0;i<8;i++){await D('advance',2.5);const s=await st(page);if(s.scene!=='Game')await handleModal(page,s,ctx);await page.waitForTimeout(120);await shot(page,`d-boss-fight-${i}`);}
await browser.close();
