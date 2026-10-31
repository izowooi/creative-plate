import {launch,st,D,G} from './lib.mjs';
const {browser,ctx,page,logs}=await launch({width:390,height:844,touch:true});
const cdp=await ctx.newCDPSession(page);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:p[2],radiusX:1,radiusY:1,force:1}))});
await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await G(page,'g=>{g.storedChest=true;}');
await page.evaluate(()=>{window.__ev=[];for(const s of ['[data-pause]','[data-chest]']){const b=document.querySelector(s);for(const t of ['pointerdown','pointerup','click','touchstart'])b.addEventListener(t,e=>window.__ev.push(s+':'+t));}});
for(const sel of ['[data-pause]','[data-chest]']){
 const b=await page.locator(sel).boundingBox();const bx=b.x+b.width/2,by=b.y+b.height/2;
 await page.evaluate(()=>{window.__ev=[]});
 await T('touchStart',[[150,780,1]]);await page.waitForTimeout(60);await T('touchMove',[[184,780,1]]);await page.waitForTimeout(150);
 await T('touchStart',[[184,780,1],[bx,by,2]]);await page.waitForTimeout(80);await T('touchEnd',[[bx,by,2]]);await page.waitForTimeout(250);
 console.log(sel,'events',JSON.stringify(await page.evaluate(()=>window.__ev)),'paused',(await st(page)).paused,'scene',(await st(page)).scene);
 await T('touchEnd',[]);await page.waitForTimeout(200);
 if(sel==='[data-pause]'){await page.locator('[data-resume]').click();}else{await page.locator('[data-store]').click();}await page.waitForTimeout(300);
}
console.log(logs.filter(l=>!/GPU stall/.test(l)));await browser.close();
