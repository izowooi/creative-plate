import {launch,shot,URL} from './lib.mjs';
const {browser,page}=await launch({width:1280,height:720});await page.goto(URL);await page.waitForTimeout(1200);
await page.getByRole('button',{name:'도감',exact:true}).click();await page.waitForTimeout(300);
for(const t of ['weapons','passives','recipes','enemies','characters']){const loc=page.locator(`[data-tab="${t}"]`);if(!(await loc.count()))continue;await loc.click();await page.waitForTimeout(200);
 const r=await page.evaluate(()=>{const c=document.querySelector('[data-close]');const rb=c.getBoundingClientRect();const m=c.closest('.modal-card')||c.parentElement;return {closeTop:Math.round(rb.top),closeBottom:Math.round(rb.bottom),modalBottom:Math.round(m.getBoundingClientRect().bottom),sh:m.scrollHeight,ch:m.clientHeight,ov:getComputedStyle(m).overflowY,scrollParent:(()=>{let e=c.parentElement;while(e&&e!==document.body){if(e.scrollHeight>e.clientHeight+2)return e.className+':'+e.scrollHeight+'/'+e.clientHeight;e=e.parentElement}return 'none'})()};});
 console.log(t,JSON.stringify(r));}
await page.mouse.move(640,300);await page.mouse.wheel(0,5000);await page.waitForTimeout(300);await shot(page,'d-codex-scrolled-end');
console.log('close after scroll top',await page.evaluate(()=>Math.round(document.querySelector('[data-close]').getBoundingClientRect().top)));
await page.keyboard.press('Escape');await page.waitForTimeout(300);console.log('Esc closes codex:',(await page.locator('[data-close]').count())===0);
await browser.close();
