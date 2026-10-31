import {launch,st,D,G,DATA} from './lib.mjs';
const P={width:390,height:844},L={width:844,height:390};
const settle=async(page,size)=>{await page.setViewportSize(size);await page.waitForTimeout(700);};
{const {browser,page}=await launch({...P,touch:true});
 await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await page.waitForTimeout(300);
 await G(page,g=>{g.player.stats.revival=2;g.player.hp=0;g.openModal('Revive');});await page.locator('[data-revive]').waitFor();
 const a=await page.locator('.revive').innerText();await settle(page,L);const b=await page.locator('.revive').innerText();console.log('REVIVE A:',JSON.stringify(a));console.log('REVIVE B:',JSON.stringify(b));
 await page.locator('[data-revive]').click();await page.waitForTimeout(200);for(let i=0;i<3;i++)await page.locator('[data-resume]').first().click({timeout:500}).catch(()=>{});
 await page.locator('[data-pause]').first().click();await page.locator('.pause [data-codex]').click();await page.locator('[data-tab="enemies"]').click();await page.locator('[data-entry="9"]').click();await page.waitForTimeout(300);
 const c0=await page.evaluate(()=>document.querySelector('.codex-detail')?.innerText);await settle(page,P);const c1=await page.evaluate(()=>document.querySelector('.codex-detail')?.innerText);console.log('CODEX A:',JSON.stringify(c0));console.log('CODEX B:',JSON.stringify(c1));
 const cl=await page.evaluate(()=>({cls:document.querySelector('.codex')?.className,detailVisible:!!document.querySelector('.codex-detail')&&getComputedStyle(document.querySelector('.codex-detail')).display}));console.log(cl);
 await page.screenshot({path:'../../shots/orientation/rotate-codex-detail-P.png'});await browser.close();}
{const {browser,page}=await launch({...P,touch:true});
 await D(page,'setCoins',1000);await page.locator('[data-shop]').click();await page.locator('[data-product]').nth(2).click();await page.locator('[data-purchase]').click();
 await page.locator('[data-refund-menu]').click({timeout:3000}).then(()=>console.log('refund menu clicked')).catch(e=>console.log('refund menu click fail',String(e).slice(0,160)));await page.waitForTimeout(300);
 console.log(await page.evaluate(()=>({confHidden:document.querySelector('[data-refund-confirm]')?.hidden,opts:!document.querySelector('[data-refund-options]')?.hidden,txt:document.querySelector('[data-refund-text]')?.innerText})));
 await page.screenshot({path:'../../shots/orientation/rotate-shop-refund-P.png'});
 const bal0=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;await settle(page,L);console.log(await page.evaluate(()=>({confHidden:document.querySelector('[data-refund-confirm]')?.hidden,opts:!document.querySelector('[data-refund-options]')?.hidden,txt:document.querySelector('[data-refund-text]')?.innerText})),'coins',bal0,(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins);
 await page.screenshot({path:'../../shots/orientation/rotate-shop-refund-L.png'});await browser.close();}
