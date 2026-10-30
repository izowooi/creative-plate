import {launch,shot,st,toGame} from './lib.mjs';
const vpName=process.argv[2]||'d';const vp=vpName==='m'?{width:390,height:844}:{width:1280,height:720};
const {browser,page,logs}=await launch(vp);
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();});
await page.waitForTimeout(500);
// levelup
await page.evaluate(()=>window.__ANI_DEBUG__.levelUp(2));await page.waitForTimeout(700);await shot(page,`${vpName}-10-levelup`);
console.log('cards',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('.upgrade-card')].map(c=>c.innerText.replace(/\n+/g,' / ')))));
// check overflow of modal on mobile
console.log('modal scroll',JSON.stringify(await page.evaluate(()=>{const m=document.querySelector('.modal-card');return m?{sh:m.scrollHeight,ch:m.clientHeight,vh:innerHeight}:null;})));
await page.locator('[data-reroll]').click();await page.waitForTimeout(300);await shot(page,`${vpName}-11-levelup-reroll`);
await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.waitForTimeout(300);
await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.waitForTimeout(300);
// busy field with many weapons
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;for(const w of ['blanket','cloud_nest','marshmallow','paper_glider','pudding'])d.giveWeapon(w);d.spawnEnemies(60,320);d.setTimeScale(3);});
await page.waitForTimeout(3000);
await page.evaluate(()=>{window.__ANI_DEBUG__.setTimeScale(1);});
for(let i=0;i<5;i++){if((await st(page)).scene==='LevelUp')await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.waitForTimeout(200);}
await page.waitForTimeout(500);await shot(page,`${vpName}-12-busy`);
// pause
await page.keyboard.press('Escape');await page.waitForTimeout(500);await shot(page,`${vpName}-13-pause`);
console.log('pause',await page.locator('.modal-card').innerText().then(t=>t.replace(/\n+/g,' | ').slice(0,500)));
await page.keyboard.press('Escape');await page.waitForTimeout(300);
// chest
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();for(let i=0;i<6;i++)d.giveWeapon('petal');d.givePassive('sprout');d.setElapsed(310);d.spawnPickup('chest');});
await page.waitForTimeout(600);await shot(page,`${vpName}-14-chest-closed`);
await page.locator('[data-open]').click();await page.waitForTimeout(400);await shot(page,`${vpName}-15-chest-open`);
console.log('chest opts',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(c=>c.innerText.replace(/\n+/g,' / ')))));
await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(800);await shot(page,`${vpName}-16-after-evo`);
console.log('state',JSON.stringify((await st(page)).weapons));
// death -> result
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible(false);d.damagePlayer(5000);});await page.waitForTimeout(600);
let s=await st(page);console.log('scene after death',s.scene);if(s.scene==='Revive'){await shot(page,`${vpName}-17-revive`);}
await page.evaluate(()=>window.__ANI_DEBUG__.damagePlayer(5000));await page.waitForTimeout(800);
s=await st(page);console.log('scene',s.scene);
if(s.scene==='Revive'){await page.locator('[data-end]').click();await page.waitForTimeout(800);}
await shot(page,`${vpName}-18-result`);
console.log('result',(await page.locator('[data-scene="Result"]').innerText()).replace(/\n+/g,' | ').slice(0,600));
await page.getByRole('button',{name:'금화 상점'}).first().click().catch(()=>{});await page.waitForTimeout(500);await shot(page,`${vpName}-19-shop`);
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
