// R4: boss HP (relaxed 8100), badge vs toast overlap on desktop+mobile, boss visual (no blood), 13:30 banner.
import {launch,toGame,handleModal,st,shot,VP} from './lib.mjs';
for(const [n,vp] of [['d',VP.desktop],['m',VP.mobile]]){
 for(const diff of (n==='m'?['normal','relaxed']:['relaxed'])){
  const {browser,page,logs}=await launch(vp);await toGame(page,{difficulty:diff});
  const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
  await D('setInvincible',true);await D('setElapsed',809.5);await D('advance',1);await page.waitForTimeout(500);await shot(page,`${n}-${diff}-boss-banner-1330`);
  const banner=await page.evaluate(()=>document.querySelector('.toast')?.innerText);
  await D('setElapsed',899.5);await D('advance',1);await handleModal(page,await st(page),ctx);
  await D('movePlayer',900,900);await D('advance',0.3);await page.waitForTimeout(400);
  const rects=await page.evaluate(()=>{const R=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.left),y:Math.round(r.top),r:Math.round(r.right),b:Math.round(r.bottom),txt:e.innerText?.replace(/\n+/g,' ').slice(0,40)};};return {badge:R(document.querySelector('.boss-direction')),toast:R(document.querySelector('.toast')),hudtop:R(document.querySelector('.hud-top')),bossHud:R(document.querySelector('.boss-hud'))};});
  const o=(a,b)=>a&&b&&a.x<b.r&&b.x<a.r&&a.y<b.b&&b.y<a.b;
  const s=await st(page);
  console.log(n,diff,'banner:',JSON.stringify(banner),'rects',JSON.stringify(rects),'overlap badge/toast',o(rects.badge,rects.toast),'badge/hudtop',o(rects.badge,rects.hudtop),'boss',JSON.stringify(s.boss??s.bossHp??null).slice(0,160));
  await shot(page,`${n}-${diff}-boss-telegraph`);
  const ev=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry().events.filter(e=>e.type==='bossSpawn').map(e=>JSON.stringify(e).slice(0,300)));console.log('  bossSpawn ev',ev);
  const bossHud=await page.evaluate(()=>document.querySelector('.boss-hud')?.innerText?.replace(/\n+/g,' '));console.log('  boss hud',bossHud);
  console.log('  LOGS',logs.filter(l=>!l.includes('GPU stall')));
  await browser.close();}}
