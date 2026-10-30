// R4: B-27/B-28 reachability at heights 650/720 (desktop) and mobile 390x844. Selectors updated for the B-28 header close button (aria-label, data-close).
import {launch,shot,st,toGame,URL} from './lib.mjs';
const sizes=(process.env.SIZES||'1280x720,1366x650,1280x650,390x844').split(',').map(x=>x.split('x').map(Number));
const reachSel=(page,sel)=>page.evaluate(sel=>{const e=document.querySelector(sel);if(!e)return 'missing';const r=e.getBoundingClientRect();if(r.bottom<=0||r.top>=innerHeight)return `offscreen top=${Math.round(r.top)}`;const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return (hit===e||e.contains(hit))?`ok top=${Math.round(r.top)} bottom=${Math.round(r.bottom)}`:'covered';},sel);
for(const [w,h] of sizes){
  const tag=`${w}x${h}`;const {browser,page,logs}=await launch({width:w,height:h});const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);
  const out={};
  // settings from title: at top, after bottom scroll, Esc
  await page.goto(URL);await page.waitForTimeout(1200);
  await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);
  out.settingsTop=await reachSel(page,'[data-close]');
  await page.evaluate(()=>{const m=document.querySelector('.modal-card');m.scrollTop=m.scrollHeight;});await page.waitForTimeout(150);
  out.settingsBottom=await reachSel(page,'[data-close]');await shot(page,`${tag}-settings-bottom`);
  await page.locator('[data-close]').click();await page.waitForTimeout(200);out.settingsCloseClick=(await page.locator('[data-setting]').count())===0;
  await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(200);await page.keyboard.press('Escape');await page.waitForTimeout(200);out.settingsEsc=(await page.locator('[data-setting]').count())===0;
  // codex: top, bottom, Esc
  await page.getByRole('button',{name:'도감',exact:true}).click();await page.waitForTimeout(300);
  out.codexTop=await reachSel(page,'[data-close]');
  await page.evaluate(()=>{const m=document.querySelector('.modal-card');m.scrollTop=m.scrollHeight;});await page.waitForTimeout(150);
  out.codexBottom=await reachSel(page,'[data-close]');await shot(page,`${tag}-codex-bottom`);
  await page.keyboard.press('Escape');await page.waitForTimeout(250);out.codexEsc=(await page.locator('[data-close]').count())===0;
  // in game: 3-card, 4-card, pause, settings-from-pause Esc
  await toGame(page,{difficulty:'normal',character:'lucy',unlock:true});await D('setInvincible',true);
  await D('levelUp',1);await page.waitForTimeout(400);out.card3={reroll:await reachSel(page,'[data-reroll]'),skip:await reachSel(page,'[data-skip]'),banish:await reachSel(page,'[data-banish="0"]')};await shot(page,`${tag}-levelup3`);
  await D('chooseUpgrade',0);await page.waitForTimeout(250);
  for(let i=0;i<8;i++)await D('givePassive','bell');
  let four=false;
  for(let i=0;i<400&&!four;i++){await D('levelUp',1);await page.waitForTimeout(100);
    if(await page.locator('[data-upgrade]').count()>=4){four=true;break;}
    for(let k=0;k<8;k++){if((await st(page)).scene==='LevelUp'){await D('chooseUpgrade',0);await page.waitForTimeout(60);}}}
  out.fourSeen=four;
  if(four){out.card4={card0:await reachSel(page,'[data-upgrade="0"]'),card3:await reachSel(page,'[data-upgrade="3"]'),banish:await reachSel(page,'[data-banish="3"]'),reroll:await reachSel(page,'[data-reroll]'),skip:await reachSel(page,'[data-skip]')};
    out.modal=await page.evaluate(()=>{const m=document.querySelector('.modal-card');const r=m.getBoundingClientRect();return {top:Math.round(r.top),bottom:Math.round(r.bottom),vh:innerHeight,sh:m.scrollHeight,ch:m.clientHeight,ov:getComputedStyle(m).overflowY};});
    await shot(page,`${tag}-levelup4`);
    // click reroll and skip through
    await page.locator('[data-reroll]').click({timeout:2000}).then(()=>out.rerollClick='ok').catch(e=>out.rerollClick='FAIL '+e.message.slice(0,60));await page.waitForTimeout(250);
    await page.locator('[data-skip]').click({timeout:2000}).then(()=>out.skipClick='ok').catch(e=>out.skipClick='FAIL '+e.message.slice(0,60));await page.waitForTimeout(250);}
  for(let k=0;k<60;k++){const sc=(await st(page)).scene;if(sc==='LevelUp'){await D('chooseUpgrade',0);await page.waitForTimeout(120);}else if(sc==='Game'&&k>3)break;else await page.waitForTimeout(120);}
  await page.keyboard.press('Escape');await page.waitForTimeout(400);out.pauseScene=(await st(page)).scene;if(out.pauseScene!=='Pause'){console.log(tag,'pause not open, scene',out.pauseScene);await browser.close();continue;}
  await page.getByRole('button',{name:'설정',exact:true}).first().click();await page.waitForTimeout(300);await page.keyboard.press('Escape');await page.waitForTimeout(300);
  out.afterSettingsEsc={scene:(await st(page)).scene,pausedGame:await page.evaluate(()=>window.__GAME.scene.getScene('Game').scene.isPaused())};
  await page.keyboard.press('Escape');await page.waitForTimeout(300);out.afterPauseEsc=(await st(page)).scene;
  console.log(tag,JSON.stringify(out));console.log(' LOGS',JSON.stringify(logs.filter(l=>!l.includes('GPU stall'))));
  await browser.close();
}
