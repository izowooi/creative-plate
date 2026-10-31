import {launch,audit,D,SHOTS} from './lib.mjs';
const {browser,page,logs}=await launch({width:2560,height:1080,touch:false});
await page.locator('[data-codex]').first().click();
for(const ms of [100,300,800,1500]){await page.waitForTimeout(ms);console.log(ms,'codex visible',await page.locator('.codex').count(),'entries',await page.locator('[data-entry]').count());}
await page.locator('[data-entry]').first().click().catch(()=>{});await page.waitForTimeout(300);
await page.screenshot({path:`${SHOTS}/d2560x1080-safe0-codex-detail.png`});
const a=await audit(page,true);console.log(a.nInteractive,a.small,a.covered,a.over,a.clipped,a.frameOut,a.grid);
await page.locator('[data-settings]').first().click().catch(()=>{});
console.log(logs.filter(l=>!/GPU stall/.test(l)));await browser.close();
