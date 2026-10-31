// measures header/body/footer heights of modal screens vs spec (header P56/L40/D64, footer 56)
import {launch,D,G,st,DATA} from './lib.mjs';
import fs from 'fs';
const out={};
for(const [w,h,t] of [[390,844,1],[740,360,1],[844,390,1],[1280,720,0]]){
  const {browser,page}=await launch({width:w,height:h,touch:!!t});
  const M=async(name)=>{await page.waitForTimeout(250);out[`${w}x${h}-${name}`]=await page.evaluate(()=>{const R=s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return [Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)];};
    const body=document.querySelector('.screen-body,.settings-layout,.codex-layout,.chest-body');let sc=null;if(body){sc=[body.scrollHeight,body.clientHeight];}
    return {frame:R('.screen-frame'),header:R('.screen-header'),body:R('.screen-body')||R('.settings-layout')||R('.codex-layout'),footer:R('.screen-footer'),upgrades:R('.upgrades'),content:R('.chest-content'),art:R('.chest-art'),scrollBody:sc};});};
  await D(page,'unlockAll');
  await page.locator('[data-settings]').first().click();await M('settings');await page.locator('[data-close]').first().click();
  await page.locator('[data-codex]').first().click();await M('codex');await page.locator('[data-close]').first().click();
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setManualStep');await D(page,'setInvincible',true);
  await D(page,'levelUp');await page.locator('.levelup').waitFor();await M('levelup3');await D(page,'chooseUpgrade',0);await page.waitForTimeout(100);await page.locator('[data-resume]').click({timeout:600}).catch(()=>{});
  // chest with 3 rewards (evolution-ready like state): give weapons & evolve conditions
  await G(page,g=>{g.storedChest=true;g.openChest();});await page.locator('.chest').waitFor();await M('chest-closed');await page.locator('[data-open]').click();await M('chest-open');
  out[`${w}x${h}-chest-cards`]=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.y),Math.round(r.height)];}));
  console.log(`${w}x${h}`,JSON.stringify(Object.fromEntries(Object.entries(out).filter(([k])=>k.startsWith(`${w}x${h}-`)).map(([k,v])=>[k.split('-').slice(1).join('-'),v.header?{hdr:v.header[3],body:v.body?.[3],ftr:v.footer?.[3],ups:v.upgrades?.[3],content:v.content?.[3]}:v])) ));
  await browser.close();
}
fs.writeFileSync(`${DATA}/chrome.json`,JSON.stringify(out,null,1));
