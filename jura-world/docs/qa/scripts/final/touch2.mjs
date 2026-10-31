// usage: SHOT_DIR=final DATA_DIR=final node touch2.mjs
// O-2 regression: stick finger held (and dragged continuously) + second finger taps pause / chest, in P and L.
import {launch,st,D,G,DATA} from '../orientation/lib.mjs';
import fs from 'fs';
const out=[];
for(const [w,h,stick,label] of [[390,844,[150,780],'P390x844'],[360,740,[130,690],'P360x740'],[844,390,[110,320],'L844x390'],[740,360,[100,300],'L740x360']]){
  const {browser,ctx,page,logs}=await launch({width:w,height:h,touch:true});
  const cdp=await ctx.newCDPSession(page);
  const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:p[2],radiusX:1,radiusY:1,force:1}))});
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await G(page,'g=>{g.storedChest=true;}');
  await page.evaluate(()=>{window.__ev=[];for(const s of ['[data-pause]','[data-chest]']){const b=document.querySelector(s);if(!b)continue;for(const t of ['pointerdown','pointerup','click'])b.addEventListener(t,e=>window.__ev.push(s+':'+t));}});
  const row={label,tests:[]};
  for(const sel of ['[data-pause]','[data-chest]','[data-pause]']){
    const b=await page.locator(sel).boundingBox();const bx=b.x+b.width/2,by=b.y+b.height/2;
    await page.evaluate(()=>{window.__ev=[]});
    const [sx,sy]=stick;
    const p0=await G(page,'g=>({x:g.player.x,y:g.player.y})');
    await T('touchStart',[[sx,sy,1]]);await page.waitForTimeout(60);
    // drag the stick finger continuously while the second finger taps
    for(let i=1;i<=6;i++){await T('touchMove',[[sx+8*i,sy,1]]);await page.waitForTimeout(25);}
    await T('touchStart',[[sx+48,sy,1],[bx,by,2]]);await page.waitForTimeout(70);
    await T('touchMove',[[sx+52,sy-6,1],[bx,by,2]]);await page.waitForTimeout(30);
    await T('touchEnd',[[bx,by,2]]);await page.waitForTimeout(300);
    const s=await st(page);const ev=await page.evaluate(()=>window.__ev);
    const p1=await G(page,'g=>({x:g.player.x,y:g.player.y})');
    const opened=s.scene;
    await T('touchEnd',[]);await page.waitForTimeout(200);
    row.tests.push({sel,events:ev.map(e=>e.split(':').pop()).join(','),scene:opened,paused:s.paused,reasons:s.pauseReasons,movedPx:Math.round(Math.hypot(p1.x-p0.x,p1.y-p0.y)),modal:s.modal||null});
    if(sel==='[data-pause]'&&await page.locator('[data-resume]').count())await page.locator('[data-resume]').first().tap();
    else if(sel==='[data-chest]'&&await page.locator('[data-store]').count())await page.locator('[data-store]').first().tap();
    await page.waitForTimeout(350);
    // chest consumed? re-arm
    await G(page,'g=>{g.storedChest=true;}');
    const s2=await st(page);row.tests[row.tests.length-1].afterClose={scene:s2.scene,paused:s2.paused};
  }
  row.logs=logs.filter(l=>!/GPU stall/.test(l));out.push(row);console.log(JSON.stringify(row));await browser.close();
}
fs.writeFileSync(`${DATA}/touch2.json`,JSON.stringify(out,null,1));
