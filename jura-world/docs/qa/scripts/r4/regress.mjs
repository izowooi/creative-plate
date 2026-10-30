// R3 regression: B-23 (실뜨기 문구 1회), B-24 (카드 아이콘 120ms), 4장 카드 모바일 레이아웃(행운), 도감 문구.
import {launch,shot,st,toGame,VP} from './lib.mjs';
const vpName=process.argv[2]||'d';const {browser,page,logs}=await launch(vpName==='m'?VP.mobile:VP.desktop);
await toGame(page,{difficulty:'normal',character:'lucy',unlock:true});
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);
await D('setInvincible',true);
// B-24: icon decode at 120ms after modal opens, 10 trials
const iconStats=[];
for(let i=0;i<6;i++){
  await D('levelUp',1);await page.waitForTimeout(120);
  const r=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(c=>{const im=c.querySelector('img');const bg=c.querySelector('[style*="background"]');return {img:!!im,loaded:im?im.complete&&im.naturalWidth>0:null,txt:c.innerText.replace(/\n+/g,' / ').slice(0,200)};}));
  iconStats.push(r.map(x=>x.loaded));
  if(i===0){await shot(page,`${vpName}-b24-120ms`);console.log('cards',JSON.stringify(r.map(x=>x.txt)));}
  const cardTxt=r.map(x=>x.txt).join(' ');
  if(/반짝 실뜨기/.test(cardTxt))console.log('B-23 glitter card text',JSON.stringify(r.find(x=>/반짝 실뜨기/.test(x.txt)).txt));
  await D('chooseUpgrade',0);await page.waitForTimeout(150);
}
console.log('B-24 icon loaded @120ms (per trial)',JSON.stringify(iconStats));
// glitter text: count occurrences on the pause screen
await page.keyboard.press('Escape');await page.waitForTimeout(300);
const pause=await page.locator('.modal-card').innerText();console.log('pause glitter line',JSON.stringify(pause.split('\n').filter(l=>/실뜨기/.test(l))));
await page.keyboard.press('Escape');await page.waitForTimeout(200);
// 4-card layout: stack luck
for(let i=0;i<5;i++)await D('givePassive','bell');
let four=false;
for(let i=0;i<60&&!four;i++){await D('levelUp',1);await page.waitForTimeout(150);
  const n=await page.locator('[data-upgrade]').count();
  if(n>=4){four=true;await shot(page,`${vpName}-4cards`);
    console.log('4 cards at trial',i,'layout',JSON.stringify(await page.evaluate(()=>{const m=document.querySelector('.modal-card');const cs=[...document.querySelectorAll('[data-upgrade]')].map(c=>{const r=c.getBoundingClientRect();return [Math.round(r.left),Math.round(r.top),Math.round(r.width),Math.round(r.height)]});return {vw:innerWidth,vh:innerHeight,modal:m&&{sh:m.scrollHeight,ch:m.clientHeight,top:Math.round(m.getBoundingClientRect().top),bottom:Math.round(m.getBoundingClientRect().bottom)},cs};})));}
  await D('chooseUpgrade',0);await page.waitForTimeout(150);
  // clear extra queued levels
  for(let k=0;k<4;k++){if((await st(page)).scene==='LevelUp'&&!four){await D('chooseUpgrade',0);await page.waitForTimeout(100);}}
}
console.log('four-card seen',four);
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
