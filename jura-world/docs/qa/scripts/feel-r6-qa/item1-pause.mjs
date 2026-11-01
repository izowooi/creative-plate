import {launch,toGame,st,holdMouse,holdTouch,shot,save,VP} from './lib.mjs';
const out=[];
for(const [name,vp,touch] of [['desktop-mouse',VP.desktop,false],['mobile-touch',VP.mobile,true],['mlandscape-touch',VP.mlandscape,true]]){
 for(const holdMs of [30,150,200,600,1500]){
  const {browser,page,logs}=await launch(vp,{touch});
  try{
   await toGame(page);
   await page.waitForTimeout(500);
   // open pause: both via HUD button hold and plain click
   const pauseBtn=page.locator('[data-pause]');
   if(touch)await holdTouch(page,pauseBtn,60);else await pauseBtn.click();
   await page.locator('.pause-screen').waitFor({timeout:3000});
   const paused=await st(page);
   const t0=paused.time;
   const resume=page.locator('[data-resume]');
   await page.waitForTimeout(700); // let any settle/guard delay pass
   if(touch)await holdTouch(page,resume,holdMs);else await holdMouse(page,resume,holdMs);
   await page.waitForTimeout(700);
   const after=await st(page);
   const resumed=await page.locator('.pause-screen').count()===0 && after.time>t0+0.1;
   out.push({name,holdMs,resumed,sceneAfter:after.scene,reasons:after.pauseReasons,tBefore:t0,tAfter:after.time,errors:logs.filter(l=>l.t==='pageerror')});
   console.log(name,holdMs,resumed,after.scene,after.pauseReasons);
   if(holdMs===600)await shot(page,`pause-${name}-after-hold600`);
  }finally{await browser.close();}
 }
}
save('item1-pause',out);
