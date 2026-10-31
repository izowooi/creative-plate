// usage: SHOT_DIR=final DATA_DIR=final node o1-swipe.mjs — 200% text, 360x740: real touch swipe scrolls the level-up list; cards 2/3 reachable and selectable by tap
import {launch,st,D,SHOTS} from '../orientation/lib.mjs';
const {browser,ctx,page,logs}=await launch({width:360,height:740,touch:true});
await page.evaluate(()=>{document.documentElement.style.fontSize='32px';});
const cdp=await ctx.newCDPSession(page);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:1,radiusX:1,radiusY:1,force:1}))});
await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await page.waitForTimeout(300);
await D(page,'levelUp');await page.locator('.levelup').waitFor();await page.waitForTimeout(600);
const scroller=await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];let p=cards[0].parentElement;const res=[];for(;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowY))res.push({cls:String(p.className).slice(0,30),sh:p.scrollHeight,ch:p.clientHeight,top:p.scrollTop});}return {cards:cards.length,scrollers:res};});
console.log('scrollers',JSON.stringify(scroller));
const vis=()=>page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(c=>{const r=c.getBoundingClientRect();return Math.round(r.top)+'..'+Math.round(r.bottom);}));
console.log('card rects before',JSON.stringify(await vis()));
// swipe up inside the list, starting on a card
const before=await st(page);
for(let k=0;k<3;k++){await T('touchStart',[[180,560]]);for(let i=1;i<=8;i++){await T('touchMove',[[180,560-i*30]]);await page.waitForTimeout(16);}await T('touchEnd',[]);await page.waitForTimeout(400);}
const sc2=await page.evaluate(()=>{let p=document.querySelector('[data-upgrade]').parentElement;for(;p&&p!==document.body;p=p.parentElement){if(/(auto|scroll)/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight+1)return {cls:String(p.className).slice(0,30),top:p.scrollTop,max:p.scrollHeight-p.clientHeight};}return null;});
console.log('scroll after swipes',JSON.stringify(sc2),'card rects',JSON.stringify(await vis()),'scene still LevelUp:',(await st(page)).scene==='LevelUp');
await page.screenshot({path:`${SHOTS}/o1-swipe-scrolled.png`});
// tap third card (last) at its visible position
const n=await page.locator('[data-upgrade]').count();const last=page.locator('[data-upgrade]').nth(n-1);const bb=await last.boundingBox();
await T('touchStart',[[bb.x+bb.width/2,Math.min(bb.y+bb.height/2,640)]]);await page.waitForTimeout(60);await T('touchEnd',[]);await page.waitForTimeout(500);
const after=await st(page);console.log('after tapping last card: scene',after.scene,'weapons',JSON.stringify(after.weapons.map(w=>w.id+':'+w.level)),'passives',JSON.stringify(after.passives),'level',after.level);
console.log('logs',logs.filter(l=>!/GPU stall/.test(l)));
await browser.close();
