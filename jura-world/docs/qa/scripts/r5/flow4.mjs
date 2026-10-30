// R4 full flow: title -> codex -> settings -> 7 characters -> difficulty -> game -> levelup -> pause -> result -> shop -> retry. usage: node flow4.mjs d|m
import {launch,shot,st,SHOTS,URL,VP} from './lib.mjs';
const n=process.argv[2]||'d';const vp=n==='m'?VP.mobile:VP.desktop;
const {browser,page,logs}=await launch(vp);
const out={};const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);
await page.goto(URL);await page.waitForTimeout(2500);await shot(page,`${n}-01-title`);
await page.getByRole('button',{name:'도감',exact:true}).click();await page.waitForTimeout(400);await shot(page,`${n}-02-codex-weapons`);
for(const t of ['passives','recipes','enemies']){await page.locator(`[data-tab="${t}"]`).click();await page.waitForTimeout(250);await shot(page,`${n}-02-codex-${t}`);}
// close via Esc (B-28)
await page.keyboard.press('Escape');await page.waitForTimeout(250);out.codexEscClosed=(await page.locator('.modal.codex, [data-scene="Codex"]').count())===0;
if(!out.codexEscClosed){await page.locator('[data-close]').click();}
await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);await shot(page,`${n}-03-settings`);
await page.keyboard.press('Escape');await page.waitForTimeout(250);out.settingsEscClosed=(await page.locator('[data-setting]').count())===0;
if(!out.settingsEscClosed){await page.locator('[data-close]').click();}
await page.getByTestId('start').click();await page.waitForTimeout(800);await shot(page,`${n}-04-charselect`);
out.chars={};
for(const c of ['anni','mongi','blue','mickey','ari','lucy','mao']){await page.locator(`[data-character="${c}"]`).click();await page.waitForTimeout(150);if(c!=='anni')await shot(page,`${n}-04-char-${c}`);
  out.chars[c]={locked:await page.locator(`[data-character="${c}"]`).evaluate(e=>e.classList.contains('locked')),desc:(await page.locator('.character-description').innerText()).replace(/\n+/g,' | ')};}
await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.waitForTimeout(600);await shot(page,`${n}-05-stage`);
await page.locator('[data-difficulty="relaxed"]').click();
await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();await page.waitForTimeout(1500);await shot(page,`${n}-06-game-start`);
await D('levelUp',1);await page.waitForTimeout(600);await shot(page,`${n}-07-levelup`);
out.cardText=await page.evaluate(()=>[...document.querySelectorAll('.upgrade-card')].map(c=>c.innerText.replace(/\n+/g,' / ')));
out.levelupBtns=await page.evaluate(()=>[...document.querySelectorAll('.modal-card button')].map(b=>b.innerText.replace(/\n+/g,' ').slice(0,40)));
await D('chooseUpgrade',0);await page.waitForTimeout(300);
await page.keyboard.press('Escape');await page.waitForTimeout(500);await shot(page,`${n}-08-pause`);
out.pauseText=(await page.locator('.modal-card').innerText()).replace(/\n+/g,' | ').slice(0,400);
// settings from pause then Esc must not resume game
const sb=page.getByRole('button',{name:'설정',exact:true});
if(await sb.count()){await sb.first().click();await page.waitForTimeout(300);await shot(page,`${n}-08b-pause-settings`);await page.keyboard.press('Escape');await page.waitForTimeout(300);out.afterSettingsEscScene=(await st(page)).scene;out.paused=await page.evaluate(()=>window.__GAME.scene.getScene('Game').scene.isPaused());}
await page.keyboard.press('Escape');await page.waitForTimeout(300);
out.afterResumeScene=(await st(page)).scene;
// play a bit with autopilot then force a result by death
await D('autopilot',true);await D('advance',40);await page.waitForTimeout(300);
let s=await st(page);if(s.scene==='LevelUp'){await D('chooseUpgrade',0);}
await D('damagePlayer',99999);await page.waitForTimeout(700);s=await st(page);out.sceneAfterDeath=s.scene;
if(s.scene==='Revive'){await shot(page,`${n}-09-revive`);await page.locator('[data-revive]').click();await page.waitForTimeout(500);await D('damagePlayer',99999);await page.waitForTimeout(700);s=await st(page);}
if(s.scene==='Revive'){await page.locator('[data-end]').click();await page.waitForTimeout(800);}
await page.waitForTimeout(600);await shot(page,`${n}-10-result`);
out.result=(await page.locator('[data-scene="Result"]').innerText()).replace(/\n+/g,' | ').slice(0,700);
out.resultTableWidth=await page.evaluate(()=>{const t=document.querySelector('.table-scroll');return t?[t.clientWidth,t.scrollWidth]:null;});
await page.locator('[data-shop]').click();await page.waitForTimeout(600);await shot(page,`${n}-11-shop`);
const before=await D('getSave');
const buy=page.locator('[data-purchase]:not([disabled])').first();out.canBuy=await buy.count();
if(out.canBuy){await buy.click();await page.waitForTimeout(400);const after=await D('getSave');out.coins=[before.coins,after.coins];out.purchased=JSON.stringify(after.upgrades);await shot(page,`${n}-12-shop-bought`);}
// back to title and retry
const back=page.getByRole('button',{name:/타이틀|돌아/}).first();if(await back.count())await back.click();await page.waitForTimeout(600);
await page.getByTestId('start').click();await page.waitForTimeout(600);await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.locator('[data-difficulty="normal"]').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();await page.waitForTimeout(800);
out.retryScene=(await st(page)).scene;await shot(page,`${n}-13-retry`);
// reload persistence
const sv1=await D('getSave');await page.reload();await page.waitForTimeout(1500);const sv2=await D('getSave');
out.persist={coins:[sv1.coins,sv2.coins],same:JSON.stringify(sv1.upgrades)===JSON.stringify(sv2.upgrades),unlocked:sv2.unlocked};
console.log(JSON.stringify(out,null,1));console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
