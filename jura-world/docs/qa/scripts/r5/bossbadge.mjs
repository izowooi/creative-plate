import {launch,toGame,handleModal,st,VP} from './lib.mjs';
for(const [n,vp] of [['d',VP.desktop],['m',VP.mobile]]){
  const {browser,page}=await launch(vp);await toGame(page,{difficulty:'normal'});
  const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
  await D('setInvincible',true);await D('setElapsed',899.5);await D('advance',1);await handleModal(page,await st(page),ctx);
  await D('movePlayer',900,900);await D('advance',0.3);await page.waitForTimeout(300);
  console.log(n,JSON.stringify(await page.evaluate(()=>{const e=document.querySelector('.boss-direction');if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top),w:Math.round(r.width),h:Math.round(r.height)};})));
  await browser.close();}
