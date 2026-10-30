import {launch,shot,st,toGame,URL} from './lib.mjs';
// Part A: relaxed revive + persistence
let {browser,page,logs}=await launch();
await toGame(page,{difficulty:'relaxed'});
await page.evaluate(()=>window.__ANI_DEBUG__.damagePlayer(5000));await page.waitForTimeout(500);
let s=await st(page);console.log('relaxed death1 scene',s.scene);
await shot(page,'revive-modal');
const t0=s.time;await page.waitForTimeout(500);console.log('time frozen during revive modal',(await st(page)).time===t0);
await page.locator('[data-revive]').click();await page.waitForTimeout(300);s=await st(page);console.log('after revive hp',s.player.hp.toFixed(0),'/',s.playerStats.maxHp,'scene',s.scene);
await page.evaluate(()=>window.__ANI_DEBUG__.damagePlayer(5000));await page.waitForTimeout(700);s=await st(page);console.log('death2 scene',s.scene);
console.log('save after relaxed run',JSON.stringify(await page.evaluate(()=>{const v=window.__ANI_DEBUG__.getSave();return {coins:v.coins,unl:v.unlocked,diff:v.difficulty,ledger:Object.keys(v.ledger).length};})));
// shop purchase + reload persistence
await page.evaluate(()=>window.__ANI_DEBUG__.setCoins(500));
await page.getByRole('button',{name:'금화 상점'}).click();await page.waitForTimeout(400);
await page.locator('[data-purchase="wellness"]').click();await page.locator('[data-purchase="footwork"]').click();await page.waitForTimeout(200);
await shot(page,'shop-after-purchase');
console.log('balance',await page.locator('[data-balance]').innerText());
await page.reload();await page.waitForTimeout(1500);
console.log('after reload',JSON.stringify(await page.evaluate(()=>{const v=window.__ANI_DEBUG__.getSave();return {coins:v.coins,up:v.upgrades,diff:v.difficulty,disc:v.discovered.length,unl:v.unlocked};})));
// effect of upgrades in-game
await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
s=await st(page);console.log('in-game stats with wellness1+footwork1: hp',s.playerStats.maxHp,'speed',s.playerStats.moveSpeed,'recovery',s.playerStats.recovery,'difficulty remembered',s.difficulty);
// settings persistence
await page.keyboard.press('Escape');await page.locator('[data-settings]').click();await page.getByLabel('효과음',{exact:true}).fill('0.1');await page.getByLabel('음소거',{exact:true}).check();await page.locator('[data-close]').click();
await page.reload();console.log('settings after reload',JSON.stringify(await page.evaluate(()=>{const v=window.__ANI_DEBUG__.getSave().settings;return {sfx:v.sfx,muted:v.muted};})));
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
// Part B: result screen scroll / mobile overflow
for(const [name,vp] of [['d',{width:1280,height:720}],['m',{width:390,height:844}]]){
  ({browser,page,logs}=await launch(vp));
  await toGame(page,{difficulty:'normal'});
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();for(const w of ['petal','hoop','puddle','blanket','pudding','marshmallow'])d.giveWeapon(w);d.setElapsed(899.9);d.setTimeScale(8);});
  for(let i=0;i<150;i++){await page.waitForTimeout(100);const s=await st(page);if(s.scene==='LevelUp')await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));if(s.scene==='Chest'){await page.locator('[data-store]').click().catch(()=>{});}if(s.scene==='Game'&&s.bossStarted){await page.evaluate(()=>{window.__ANI_DEBUG__.damageEnemies(1e9,'boss');});}if(s.scene==='Result')break;}
  await page.waitForTimeout(600);
  const m=await page.evaluate(()=>{const r=document.querySelector('[data-scene="Result"]');const t=r.querySelector('table');const wrap=t?.parentElement;const rr=t?.getBoundingClientRect();const retry=document.querySelector('[data-testid="retry"]').getBoundingClientRect();return {vw:innerWidth,vh:innerHeight,tableRight:rr&&Math.round(rr.right),tableW:rr&&Math.round(rr.width),wrapScrollW:wrap&&wrap.scrollWidth,wrapClientW:wrap&&wrap.clientWidth,rScrollH:r.scrollHeight,rClientH:r.clientHeight,retryTop:Math.round(retry.top),overflowY:getComputedStyle(r).overflowY,bodyScroll:document.documentElement.scrollHeight};});
  console.log('RESULT layout',name,JSON.stringify(m));await shot(page,`${name}-20-result-boss`);
  await browser.close();
}
