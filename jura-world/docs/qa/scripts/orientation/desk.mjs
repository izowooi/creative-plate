// desktop keyboard/mouse regression + focus trap + Esc semantics (also run on a phone-sized viewport with keyboard)
import {launch,st,D,G,DATA} from './lib.mjs';
import fs from 'fs';
const out={};const rec=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v).slice(0,400));};
for(const [w,h,t,tag] of [[1280,720,0,'D1280x720'],[390,844,1,'P390x844+keyboard']]){
  const {browser,page,logs}=await launch({width:w,height:h,touch:!!t});
  await page.getByTestId('start').focus();await page.keyboard.press('Enter');await page.waitForTimeout(300);
  rec(tag+' title→start via keyboard Enter',{scene:(await st(page)).scene});
  await page.getByTestId('play').focus().catch(()=>{});await page.keyboard.press('Enter');await page.waitForTimeout(300);
  await page.getByTestId('depart').focus();await page.keyboard.press('Enter');await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await page.waitForTimeout(400);
  const p0=(await st(page)).player;await page.keyboard.down('ArrowRight');await page.waitForTimeout(600);await page.keyboard.up('ArrowRight');const p1=(await st(page)).player;
  await page.keyboard.down('KeyS');await page.waitForTimeout(400);await page.keyboard.up('KeyS');const p2=(await st(page)).player;
  rec(tag+' keyboard move',{arrowRightDx:Math.round(p1.x-p0.x),sDownDy:Math.round(p2.y-p1.y)});
  // diagonal
  const q0=(await st(page)).player;await page.keyboard.down('ArrowRight');await page.keyboard.down('ArrowDown');await page.waitForTimeout(600);await page.keyboard.up('ArrowRight');await page.keyboard.up('ArrowDown');const q1=(await st(page)).player;
  rec(tag+' diagonal speed ratio vs straight',{ratio:+(Math.hypot(q1.x-q0.x,q1.y-q0.y)/Math.abs(p1.x-p0.x)).toFixed(2)});
  await page.keyboard.press('Escape');await page.waitForTimeout(900);rec(tag+' Esc pauses',{scene:(await st(page)).scene,paused:(await st(page)).paused});
  await page.keyboard.press('Escape');await page.waitForTimeout(900);rec(tag+' Esc again resumes',{scene:(await st(page)).scene,paused:(await st(page)).paused});
  if((await st(page)).paused)await page.locator('[data-resume]').click({timeout:3000});await page.waitForTimeout(400);
  await page.keyboard.press('KeyP');await page.waitForTimeout(900);rec(tag+' P pauses',{paused:(await st(page)).paused});
  // pause → settings → Esc closes only settings
  await page.locator('.pause [data-settings]').click();await page.waitForTimeout(250);await page.keyboard.press('Escape');await page.waitForTimeout(300);
  rec(tag+' settings Esc → back to pause only',{scene:(await st(page)).scene,pauseVisible:await page.locator('[data-resume]').isVisible()});
  // focus trap in pause modal: Tab 12 times, focus must stay inside
  await page.locator('[data-resume]').focus();const inside=[];for(let i=0;i<12;i++){await page.keyboard.press('Tab');inside.push(await page.evaluate(()=>!!document.activeElement.closest('.pause,.modal,.settings')));}
  rec(tag+' pause Tab focus stays inside (12 tabs)',{allInside:inside.every(Boolean),inside:inside.join('')});
  await page.locator('[data-resume]').click();await page.waitForTimeout(200);
  // levelup: Esc must not choose; Tab trap; keyboard choose with Enter
  await D(page,'levelUp');await page.locator('.levelup').waitFor();const before=await page.locator('.upgrades').innerText();await page.keyboard.press('Escape');await page.waitForTimeout(300);
  rec(tag+' levelup Esc does not decide',{scene:(await st(page)).scene,same:before===await page.locator('.upgrades').innerText().catch(()=>''),pending:(await st(page)).pendingChoices});
  const ins2=[];for(let i=0;i<12;i++){await page.keyboard.press('Tab');ins2.push(await page.evaluate(()=>!!document.activeElement.closest('.levelup')));}
  rec(tag+' levelup Tab trap',{allInside:ins2.every(Boolean)});
  await page.locator('[data-upgrade]').first().focus();await page.waitForTimeout(300);await page.keyboard.press('Enter');await page.waitForTimeout(400);rec(tag+' levelup Enter picks',{scene:(await st(page)).scene});
  for(let i=0;i<3;i++)await page.locator('[data-resume]').first().click({timeout:500}).catch(()=>{});
  // mouse clicks on desktop HUD pause
  await page.locator('[data-pause]').first().click();await page.waitForTimeout(250);rec(tag+' mouse click pause button',{paused:(await st(page)).paused});await page.locator('[data-resume]').click();
  // hover states exist? (visual only) — console
  rec(tag+' console',logs.filter(l=>!/GPU stall/.test(l)));
  await browser.close();
}
fs.writeFileSync(`${DATA}/desk.json`,JSON.stringify(out,null,1));
