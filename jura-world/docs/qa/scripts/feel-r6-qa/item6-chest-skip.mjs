import {launch,toGame,st,shot,save,VP} from './lib.mjs';
const out=[];
const W={one:0,three:0,five:1};
async function setup(page,{reduced=false}={}){
 await toGame(page,{difficulty:'challenge'});
 await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.autopilot(false);});
 if(reduced){await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();await page.locator('[data-settings]').click();await page.locator('.settings-content').waitFor();await page.locator('[data-setting="reducedMotion"]').check();await page.locator('[data-done]').click();await page.locator('[data-resume]').click();await page.locator('.pause-screen').waitFor({state:'detached'});}
 await page.evaluate(w=>{const g=window.__GAME.scene.getScene('Game');g.stage=structuredClone(g.stage);g.stage.rules.chest.rewardCountWeights=w;g.progression.rules=g.stage.rules;g.storedChest=true;g.openChest();},W);
 await page.locator('.chest').waitFor();
}
const state=page=>page.evaluate(()=>({reveal:!!document.querySelector('.chest.reveal-done,.reveal-done'),animating:!!document.querySelector('.is-animating'),claimDisabled:document.querySelector('[data-claim]')?.disabled,skipHidden:document.querySelector('[data-skip-chest]')?.hidden,cards:document.querySelectorAll('.chest-reward').length,coin:document.querySelector('[data-chest-coins]')?.textContent,cls:document.querySelector('.chest')?.className}));
const cases=[['skip-tap-stage',vp=>vp.desktop,async p=>{await p.locator('.chest-show').click({position:{x:20,y:20}});}],
 ['skip-button',vp=>vp.desktop,async p=>{await p.locator('[data-skip-chest]').click();}],
 ['skip-space',vp=>vp.desktop,async p=>{await p.keyboard.press('Space');}],
 ['skip-tap-touch-mobile',vp=>vp.mobile,async p=>{await p.locator('.chest-show').tap({position:{x:20,y:20}});}],
 ['skip-tap-touch-landscape',vp=>vp.mlandscape,async p=>{await p.locator('.chest-show').tap({position:{x:20,y:20}});}]];
for(const [name,pick,act] of cases){
 const vpn=name.includes('mobile')?VP.mobile:name.includes('landscape')?VP.mlandscape:VP.desktop;
 const {browser,page,logs}=await launch(vpn,{touch:vpn!==VP.desktop});
 try{await setup(page);await page.locator('[data-open]').click();await page.waitForTimeout(350);const before=await state(page);await act(page);await page.waitForTimeout(150);const after=await state(page);await shot(page,`chest-${name}-after`);
  await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});
  out.push({name,before,after,logs:logs.filter(l=>l.t==='pageerror')});console.log(name,JSON.stringify({b:before.claimDisabled,a:after.claimDisabled,coin:after.coin,reveal:after.reveal}));}finally{await browser.close();}
}
// reduced motion via in-game setting, and via OS media emulation
for(const [name,reduced,media] of [['reduced-setting',true,undefined],['reduced-os-media',false,'reduce'],['normal-motion',false,undefined]]){
 for(const [vn,vpn] of [['desktop',VP.desktop],['mobile',VP.mobile]]){
  const {browser,page,logs}=await launch(vpn,{touch:vn==='mobile',reducedMotion:media});
  try{await setup(page,{reduced});await page.locator('[data-open]').click();await page.waitForTimeout(120);const s=await state(page);
   const anim=await page.evaluate(()=>{const lid=document.querySelector('.gift-lid'),box=document.querySelector('.gift-box');const cs=el=>el?getComputedStyle(el).animationName+'|'+getComputedStyle(el).animationDuration:null;return {lid:cs(lid),box:cs(box),confettiDisplay:getComputedStyle(document.querySelector('.gift-confetti')||document.body).display,confettiAnim:cs(document.querySelector('.gift-confetti i'))};});
   await shot(page,`chest-${name}-${vn}-120ms`);out.push({name,vn,state120:s,anim});console.log(name,vn,JSON.stringify(s),JSON.stringify(anim));
   await page.locator('[data-claim]').click({timeout:6000});await page.locator('.chest').waitFor({state:'detached'});}
  catch(e){out.push({name,vn,error:String(e).slice(0,200)});console.log(name,vn,'ERR',String(e).slice(0,160));}finally{await browser.close();}
 }
}
save('item6-chest-skip',out);
