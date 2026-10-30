import {launch,shot,URL} from './lib.mjs';
for(const h of [720,640]){
const {browser,page}=await launch({width:1280,height:h});await page.goto(URL);await page.waitForTimeout(1500);
await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);
const r=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('설정 닫기'));const m=b.closest('.modal-card')||b.parentElement;const rb=b.getBoundingClientRect(),rm=m.getBoundingClientRect();const hit=document.elementFromPoint(rb.left+rb.width/2,Math.min(rb.top+rb.height/2,innerHeight-1));
 return {vh:innerHeight,btnTop:Math.round(rb.top),btnBottom:Math.round(rb.bottom),modalTop:Math.round(rm.top),modalBottom:Math.round(rm.bottom),reachable:!!hit&&(hit===b||b.contains(hit))};});
console.log(h,JSON.stringify(r));await shot(page,`d-settings-h${h}`);
await page.keyboard.press('Escape');await page.waitForTimeout(300);console.log(h,'esc closes settings:',await page.getByRole('button',{name:'설정 닫기'}).count()===0);
await browser.close();}
