// R4: shop purchase/refund + settings persistence across reload (desktop+mobile).
import {launch,shot,URL,VP} from './lib.mjs';
for(const [n,vp] of [['d',VP.desktop],['m',VP.mobile]]){
  const {browser,page,logs}=await launch(vp);const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const out={};
  await page.goto(URL);await page.waitForTimeout(1200);await D('setCoins',1000);
  await page.getByRole('button',{name:'금화 상점'}).first().click();await page.waitForTimeout(500);await shot(page,`${n}-20-shop`);
  const b0=(await D('getSave')).coins;
  await page.locator('[data-purchase="wellness"]').click();await page.waitForTimeout(300);await page.locator('[data-purchase="wellness"]').click();await page.waitForTimeout(300);
  const s1=await D('getSave');out.afterBuy={coins:s1.coins,up:s1.upgrades};await shot(page,`${n}-21-shop-bought`);
  await page.reload();await page.waitForTimeout(1200);const s2=await D('getSave');out.afterReload={coins:s2.coins,up:s2.upgrades};
  await page.getByRole('button',{name:'금화 상점'}).first().click();await page.waitForTimeout(400);
  await page.locator('[data-refund="wellness"]').click();await page.waitForTimeout(300);const s3=await D('getSave');out.afterRefund={coins:s3.coins,up:s3.upgrades,refundBackTo:b0};
  out.shopBalanceText=await page.locator('[data-balance]').innerText();
  // settings persistence
  await page.getByRole('button',{name:/타이틀|돌아/}).first().click().catch(()=>{});await page.waitForTimeout(400);
  await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);
  const before=await page.evaluate(()=>[...document.querySelectorAll('[data-volume]')].map(e=>[e.dataset.volume,e.value]));
  await page.locator('[data-volume="master"]').fill('0.3').catch(()=>{});await page.locator('[data-setting="muted"]').check().catch(()=>{});await page.locator('[data-setting="reducedMotion"]').check().catch(()=>{});await page.waitForTimeout(200);
  const keys=await page.evaluate(()=>[...document.querySelectorAll('[data-setting]')].map(e=>e.dataset.setting));out.settingKeys=keys;
  await page.reload();await page.waitForTimeout(1200);
  await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);
  out.settingsAfterReload={vols:await page.evaluate(()=>[...document.querySelectorAll('[data-volume]')].map(e=>[e.dataset.volume,e.value])),checks:await page.evaluate(()=>[...document.querySelectorAll('[data-setting]')].map(e=>[e.dataset.setting,e.checked]))};out.volBefore=before;
  console.log(n,JSON.stringify(out));console.log(' LOGS',JSON.stringify(logs.filter(l=>!l.includes('GPU stall'))));await browser.close();}
