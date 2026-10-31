// usage: SHOT_DIR=final DATA_DIR=final node flow.mjs <p|l>
// Full flow on a fresh browser profile with touch taps: title → settings → codex → characters → stage → play (real touch joystick,
// pause, level-up tap) → autopilot to the 15-min boss clear (assisted, fixed step) → result → shop purchase → reload → persistence → codex/settings.
import {launch,st,D,G,DATA,SHOTS} from '../orientation/lib.mjs';
import fs from 'fs';
const mode=process.argv[2]||'p';const vp=mode==='p'?{w:390,h:844,stick:[150,770],drag:[[190,770],[150,730],[110,770],[150,810]]}:{w:844,h:390,stick:[130,310],drag:[[170,310],[130,270],[90,310],[130,350]]};
const seed=Number(process.env.SEED||115);
const {browser,ctx,page,logs}=await launch({width:vp.w,height:vp.h,touch:true,seed});
const cdp=await ctx.newCDPSession(page);
const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:p[2]??1,radiusX:1,radiusY:1,force:1}))});
const out={mode,steps:[]};const step=(k,v={})=>{out.steps.push({k,...v});console.log(mode,k,JSON.stringify(v).slice(0,400));};
const shot=(n)=>page.screenshot({path:`${SHOTS}/flow-${mode}-${n}.png`});
const tap=async(sel,opts={})=>{await page.locator(sel).first().scrollIntoViewIfNeeded().catch(()=>{});await page.locator(sel).first().tap({timeout:4000,...opts});await page.waitForTimeout(250);};
const save=()=>page.evaluate(()=>window.__ANI_DEBUG__.getSave());
try{
  const s0=await save();step('fresh profile',{coins:s0.coins,unlocked:s0.unlocked,upgrades:s0.upgrades});
  await shot('title');
  await tap('[data-settings]');await page.waitForTimeout(300);
  await page.locator('[data-volume="bgm"]').first().fill('0.3');await page.locator('[data-category="3"]').first().tap().catch(()=>{});
  const chk=page.locator('[data-setting="damageNumbers"]').first();const hadChk=await chk.count();let dn;if(hadChk){dn=await chk.isChecked();await page.locator('label:has([data-setting="damageNumbers"])').first().scrollIntoViewIfNeeded().catch(()=>{});await page.locator('label:has([data-setting="damageNumbers"])').first().tap({timeout:3000}).catch(async()=>{await chk.setChecked(!dn,{force:true});});}
  await page.waitForTimeout(200);const s1=await save();step('settings changed',{bgm:s1.settings.bgm,damageNumbers:[dn,s1.settings.damageNumbers],toggled:dn!==s1.settings.damageNumbers});await shot('settings');
  await tap('[data-close]');
  await tap('[data-codex]');await page.waitForTimeout(300);if(await page.locator('[data-entry]').count())await tap('[data-entry]');await shot('codex');step('codex opened',{entries:await page.locator('[data-entry]').count()});await tap('[data-close]');
  await page.getByTestId('start').tap();await page.waitForTimeout(300);
  const chars=await page.evaluate(()=>[...document.querySelectorAll('[data-character]')].map(e=>e.dataset.character+(e.disabled||e.getAttribute('aria-disabled')==='true'?'(locked?)':'')));step('characters',{chars});
  const second=await page.evaluate(()=>[...document.querySelectorAll('[data-character]')].map(e=>e.dataset.character)[1]);
  await tap(`[data-character="${second}"]`);const lockedText=(await page.locator('.character-detail').innerText()).replace(/\s+/g,' ').slice(0,120);step('locked character tapped',{second,lockedText,playEnabled:await page.getByTestId('play').isEnabled().catch(()=>null)});
  await tap('[data-character="anni"]');await shot('characters');
  await page.getByTestId('play').tap();await page.waitForTimeout(300);await tap('[data-difficulty="normal"]');await shot('stage');
  await D(page,'setManualStep',false);
  await page.getByTestId('depart').tap();await page.locator('.hud').waitFor();await page.waitForTimeout(800);
  // real touch play 25s: drag stick in a square, with level-ups tapped
  const [sx,sy]=vp.stick;let lv=0,paused=false,t0=Date.now(),i=0;const pos0=await G(page,'g=>({x:g.player.x,y:g.player.y})');
  await T('touchStart',[[sx,sy]]);
  while(Date.now()-t0<25000){
    const s=await st(page);
    if(s.scene==='LevelUp'){await T('touchEnd',[]);lv++;if(lv===1)await shot('levelup');const cards=await page.locator('[data-upgrade]').count();await page.waitForTimeout(400);
      const rec=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].findIndex(c=>c.querySelector('.badge')));await page.locator('[data-upgrade]').nth(Math.max(0,rec)).tap();await page.waitForTimeout(500);
      await page.locator('[data-resume]:visible').first().tap({timeout:500}).catch(()=>{});await T('touchStart',[[sx,sy]]);step('level-up tapped',{cards,rec});continue;}
    if(!paused&&Date.now()-t0>12000){paused=true;await T('touchEnd',[]);await tap('[data-pause]');const sp=await st(page);await shot('pause');step('pause tapped',{paused:sp.paused,scene:sp.scene});await tap('[data-resume]');await page.waitForTimeout(300);step('resumed',{paused:(await st(page)).paused});await T('touchStart',[[sx,sy]]);}
    const d=vp.drag[i++%vp.drag.length];await T('touchMove',[[d[0],d[1]]]);await page.waitForTimeout(700);
  }
  await T('touchEnd',[]);const pos1=await G(page,'g=>({x:g.player.x,y:g.player.y})');
  await shot('hud');step('real touch play done',{moved:Math.round(Math.hypot(pos1.x-pos0.x,pos1.y-pos0.y)),levelUps:lv,state:await st(page).then(s=>({time:+s.time.toFixed(1),level:s.level,hp:Math.round(s.player.hp),kills:s.kills,fps:Math.round(s.fps)}))});
  // finish: autopilot at fixed step to 15:00 + boss clear
  await D(page,'setManualStep');await D(page,'autopilot',true);const t1=Date.now();let idle=0,ctx2={levelups:0,chests:0,revives:0};
  while(Date.now()-t1<40*60*1000){
    const s=await st(page);
    if(s.scene==='Result'){await page.waitForTimeout(500);break;}
    if(s.scene==='LevelUp'){ctx2.levelups++;const i2=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].findIndex(c=>c.querySelector('.badge')));await D(page,'chooseUpgrade',Math.max(0,i2));await page.waitForTimeout(30);continue;}
    if(s.scene==='Chest'){ctx2.chests++;await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(60);for(let k=0;k<5;k++){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click().catch(()=>{});else{await page.locator('[data-claim]').click({timeout:400}).catch(()=>{});break;}await page.waitForTimeout(60);if((await st(page)).scene!=='Chest')break;}continue;}
    if(s.scene==='Revive'){ctx2.revives++;await page.locator('[data-revive]').click();continue;}
    if(s.scene!=='Game'||!s.player){if(++idle>300)break;await page.waitForTimeout(100);continue;}
    if(await page.locator('[data-resume]:visible').count()){await page.locator('[data-resume]').first().click().catch(()=>{});continue;}
    await D(page,'advance',5);
  }
  const fin=await st(page);const tel=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
  const resultText=(await page.locator('.result').innerText().catch(()=>'')).replace(/\s+/g,' ').slice(0,260);await shot('result');
  const s2=await save();step('result',{scene:fin.scene,resultText,coins:s2.coins,ctx:ctx2,telResult:tel?.result,wallSec:Math.round((Date.now()-t1)/1000),unlocked:s2.unlocked});
  // shop
  await tap('[data-shop]');await page.waitForTimeout(400);const bal0=await page.locator('[data-balance]').innerText();const prods=await page.locator('[data-product]').count();
  const bought=[];for(const idx of [0,1,2]){const b=page.locator('[data-product]').nth(idx);await b.scrollIntoViewIfNeeded();await b.tap();await page.waitForTimeout(250);const en=await page.locator('[data-purchase]').first().isEnabled().catch(()=>false);if(en){await page.locator('[data-purchase]').first().scrollIntoViewIfNeeded();await page.locator('[data-purchase]').first().tap();await page.waitForTimeout(300);bought.push(await b.getAttribute('data-product'));}}
  const bal1=await page.locator('[data-balance]').innerText();const s3=await save();await shot('shop');
  step('shop purchase',{products:prods,balance:[bal0,bal1],bought,upgrades:s3.upgrades,coinsSave:s3.coins});
  // reload → persistence
  await page.reload();await page.getByTestId('start').waitFor();await page.waitForTimeout(500);
  const s4=await save();
  step('after reload',{coins:s4.coins,upgrades:s4.upgrades,unlocked:s4.unlocked,bgm:s4.settings.bgm,damageNumbers:s4.settings.damageNumbers,coinsMatch:s4.coins===s3.coins,upgradesMatch:JSON.stringify(s4.upgrades)===JSON.stringify(s3.upgrades),settingsMatch:s4.settings.bgm===s1.settings.bgm&&s4.settings.damageNumbers===s1.settings.damageNumbers});
  await tap('[data-shop]');await page.waitForTimeout(300);const bal2=await page.locator('[data-balance]').innerText();const firstProd=await page.locator('[data-product]').first().innerText();step('shop after reload',{balance:bal2,firstProduct:firstProd.replace(/\s+/g,' ').slice(0,80)});await shot('shop-reload');await tap('[data-title]');
  await tap('[data-settings]');await page.waitForTimeout(300);const bgmUi=await page.locator('[data-volume="bgm"]').first().inputValue();step('settings after reload',{bgmSlider:bgmUi});await tap('[data-close]');
  await tap('[data-codex]');await page.waitForTimeout(300);step('codex after reload',{entries:await page.locator('[data-entry]').count()});await tap('[data-close]');
  await page.getByTestId('start').tap();await page.waitForTimeout(300);step('characters after clear',{chars:await page.evaluate(()=>[...document.querySelectorAll('[data-character]')].map(e=>e.dataset.character))});
}catch(e){step('FATAL',{error:String(e).slice(0,500)});await shot('fatal').catch(()=>{});}
out.logs=logs.filter(l=>!/GPU stall/.test(l));console.log(mode,'console/log issues',out.logs.length,out.logs.slice(0,5));
fs.writeFileSync(`${DATA}/flow-${mode}.json`,JSON.stringify(out,null,1));await browser.close();
