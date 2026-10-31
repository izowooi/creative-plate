// usage: node touch.mjs  — CDP real touch: stick zones, deadzone, diagonal speed, 2nd finger, cancel, UI-button touches, stick visual shots
import {launch,st,D,G,DATA,SHOTS} from './lib.mjs';
import fs from 'fs';
const MODES=[{n:'P390x844',w:390,h:844},{n:'P360x740',w:360,h:740},{n:'L844x390',w:844,h:390},{n:'L740x360',w:740,h:360},{n:'D1024x768',w:1024,h:768}];
const out={};
for(const m of MODES){
  const {browser,ctx,page,logs}=await launch({width:m.w,height:m.h,touch:true});
  const cdp=await ctx.newCDPSession(page);
  const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:p[2]??1,radiusX:1,radiusY:1,force:1}))});
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
  await D(page,'setInvincible',true);
  const mode=await page.evaluate(()=>document.documentElement.dataset.layout);
  const res={mode};
  const pos=async()=>{const s=await st(page);return [s.player.x,s.player.y];};
  const quiet=async()=>{await G(page,g=>{g.enemies.pool.clear();});};
  const drag=async(sx,sy,dx,dy,ms=700,hold=false)=>{await quiet();const p0=await pos();await T('touchStart',[[sx,sy]]);await page.waitForTimeout(60);const steps=6;for(let i=1;i<=steps;i++){await T('touchMove',[[sx+dx*i/steps,sy+dy*i/steps]]);await page.waitForTimeout(25);}
    await page.waitForTimeout(ms);const p1=await pos();if(!hold){await T('touchEnd',[]);await page.waitForTimeout(80);}return [Math.round(p1[0]-p0[0]),Math.round(p1[1]-p0[1]),ms];};
  const W=m.w,H=m.h,P=12;
  const resp=async()=>{await page.waitForTimeout(150);const p0=await pos();await page.waitForTimeout(300);const p1=await pos();return Math.hypot(p1[0]-p0[0],p1[1]-p0[1]);};
  if(mode==='phone-portrait'){
    res.inZone=await drag(W/2,H-80,50,0);res.afterRelease=await resp();
    res.outZoneMiddle=await drag(W/2,H*0.5,50,0);
    res.outZoneTop=await drag(W/2,H*0.25,50,0);
    res.zoneEdgeJustAbove=await drag(W/2,H*(2/3)-30,50,0); // top boundary: should NOT start (b-(b-t)/3 ≈ 2/3H)
    res.zoneEdgeJustBelow=await drag(W/2,H*(2/3)+30,50,0);
    res.leftHand=await drag(30,H-80,50,0);res.rightHand=await drag(W-30,H-80,-50,0);
  }else{
    res.leftBottom=await drag(W*0.15,H*0.85,50,0);
    res.rightBottom=await drag(W*0.8,H*0.85,50,0);
    res.leftTop=await drag(W*0.15,H*0.25,50,0);
    res.zoneRightEdge=await drag(W*0.46,H*0.85,50,0);
  }
  const sx=mode==='phone-portrait'?W/2:W*0.15,sy=mode==='phone-portrait'?H-100:H*0.8;
  res.deadzone3px=await drag(sx,sy,3,0);
  res.px8=await drag(sx,sy,8,0);
  res.px34=await drag(sx,sy,34,0);
  res.px120=await drag(sx,sy,120,0);
  res.diag34=await drag(sx,sy,24,24);res.diag120=await drag(sx,sy,85,85);
  res.straightSpeed=Math.hypot(res.px120[0],res.px120[1])/res.px120[2];res.diagSpeed=Math.hypot(res.diag120[0],res.diag120[1])/res.diag120[2];
  // finger held, stick visual screenshot
  await quiet();await T('touchStart',[[sx,sy]]);await page.waitForTimeout(60);await T('touchMove',[[sx+28,sy-10]]);await page.waitForTimeout(250);
  res.joystick=await page.evaluate(()=>{const j=document.querySelector('.joystick'),k=document.querySelector('.joystick-knob');const q=j.getBoundingClientRect(),c=getComputedStyle(j);return {display:c.display,rect:[q.x,q.y,q.width,q.height].map(Math.round),opacity:c.opacity,knob:k.getBoundingClientRect().width};});
  await page.screenshot({path:`${SHOTS}/touch-${m.n}-stick-held.png`});
  // second finger on aux pause while first moves (id 2)
  const aux=await page.locator('[data-aux-pause]').first().boundingBox().catch(()=>null);
  const chest=await page.locator('[data-chest]').first().boundingBox().catch(()=>null);
  const pBefore=await pos();
  if(aux){await T('touchStart',[[sx+28,sy-10,1],[aux.x+aux.width/2,aux.y+aux.height/2,2]]);await page.waitForTimeout(60);await T('touchEnd',[[sx+28,sy-10,1]]);await page.waitForTimeout(250);}
  res.secondFingerAuxPause={pausedAfter:(await st(page)).paused,reasons:(await st(page)).pauseReasons};
  await T('touchEnd',[]);await page.waitForTimeout(120);
  if((await st(page)).paused){await page.locator('[data-resume]').click().catch(()=>{});await page.waitForTimeout(200);}
  // second finger moving opposite direction must not steal
  await quiet();const q0=await pos();await T('touchStart',[[sx,sy,1]]);await page.waitForTimeout(40);await T('touchMove',[[sx+34,sy,1]]);await page.waitForTimeout(100);
  await T('touchStart',[[sx+34,sy,1],[sx+60,sy,2]]);await page.waitForTimeout(40);await T('touchMove',[[sx+34,sy,1],[sx-20,sy,2]]);await page.waitForTimeout(500);
  const q1=await pos();res.secondFingerSteal={dx:Math.round(q1[0]-q0[0])};
  await T('touchEnd',[]);await page.waitForTimeout(120);
  // cancel
  await quiet();await T('touchStart',[[sx,sy]]);await page.waitForTimeout(50);await T('touchMove',[[sx+34,sy]]);await page.waitForTimeout(150);await T('touchCancel',[]);await page.waitForTimeout(150);
  const c0=await pos();await page.waitForTimeout(350);const c1=await pos();res.afterCancelDrift=Math.round(Math.hypot(c1[0]-c0[0],c1[1]-c0[1]));
  // chest/aux button taps do not start a stick
  const pb=await pos();if(aux){await T('touchStart',[[aux.x+aux.width/2,aux.y+aux.height/2]]);await page.waitForTimeout(60);await T('touchEnd',[]);await page.waitForTimeout(250);res.auxTapPaused=(await st(page)).paused;if((await st(page)).paused){await page.locator('[data-resume]').click().catch(()=>{});await page.waitForTimeout(200);}}
  // rect sizes of HUD controls
  res.hudButtons=await page.evaluate(()=>[...document.querySelectorAll('.hud button')].map(b=>{const r=b.getBoundingClientRect();return {n:b.getAttribute('aria-label')||b.dataset.chest!==undefined&&'chest'||'?',vis:!b.hidden&&r.width>0,x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)};}));
  // stick region vs bottom-HUD: any HUD button inside the allowed stick zone?
  res.logs=logs.filter(l=>!/GPU stall/.test(l));
  out[m.n]=res;console.log(m.n,JSON.stringify(res).slice(0,1500));
  await browser.close();
}
fs.writeFileSync(`${DATA}/touch.json`,JSON.stringify(out,null,1));
