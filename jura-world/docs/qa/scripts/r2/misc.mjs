import {launch,shot,st,toGame,URL} from './lib.mjs';
const vp=process.argv[2]==='m'?{width:390,height:844}:{width:1280,height:720};
const {browser,page,logs}=await launch(vp);
const audioReq=[];page.on('response',r=>{if(/\.(mp3|ogg|wav|m4a)(\?|$)/.test(r.url()))audioReq.push(r.status()+' '+r.url().split('/').pop());});
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
// 1. all 7 evolutions through chest
const evo=[['petal','sprout'],['hoop','knot'],['bubble_ball','pad'],['puddle','picnic'],['cloud_nest','pinwheel'],['glitter_string','metronome'],['bamboo_clap','pocket']];
for(const [w,p] of evo){
  await page.evaluate(({w,p})=>{const d=window.__ANI_DEBUG__;d.resetBuild();for(let i=0;i<6;i++)d.giveWeapon(w);d.givePassive(p);d.setElapsed(305);d.spawnPickup('chest');},{w,p});
  await page.waitForTimeout(400);
  let s=await st(page);if(s.scene!=='Chest'){console.log('EVO',w,'no chest modal, scene',s.scene);continue;}
  await page.locator('[data-open]').click();await page.waitForTimeout(150);
  const n=await page.locator('[data-upgrade]').count();await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(300);
  for(let i=0;i<3;i++){s=await st(page);if(s.scene==='Chest'){const n2=await page.locator('[data-upgrade]').count();if(n2)await page.locator('[data-upgrade]').first().click();else await page.locator('[data-claim]').click().catch(()=>{});await page.waitForTimeout(200);}}
  s=await st(page);const ww=s.weapons.find(x=>x.id===w);
  console.log('EVO',w,'options',n,'evolved',ww?.evolved,'pattern',ww?.pattern,'passive kept',s.passives[p],'stored',s.storedChest,'scene',s.scene);
}
// 2. chest before 300s is storable, then opens after
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();for(let i=0;i<6;i++)d.giveWeapon('petal');d.givePassive('sprout');d.setElapsed(200);d.spawnPickup('chest');});await page.waitForTimeout(400);
await page.locator('[data-open]').waitFor({timeout:2000});
await page.locator('[data-open]').click();await page.waitForTimeout(200);
console.log('chest@200s options',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(c=>c.innerText.replace(/\n+/g,' / ').slice(0,60)))));
await shot(page,'chest-early-open');
await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(300);
for(let i=0;i<3;i++){const s=await st(page);if(s.scene==='Chest'){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click();else await page.locator('[data-claim]').click().catch(()=>{});await page.waitForTimeout(200);}}
console.log('after early chest',JSON.stringify((await st(page)).weapons.map(w=>w.id+w.level+(w.evolved?'*':''))),'stored',(await st(page)).storedChest,'scene',(await st(page)).scene);
// 3. elite TTK
for(const [lv,extra] of [[3,[]],[6,[]],[6,['popcorn']]]){
  await page.evaluate(({lv,extra})=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);for(let i=0;i<lv;i++)d.giveWeapon('petal');for(const e of extra)for(let i=0;i<3;i++)d.giveWeapon(e);d.setElapsed(180);d.spawnEnemy('elite_raccoon',150,0);d.setTimeScale(5);},{lv,extra});
  const t0=(await st(page)).time;let ttk=null;
  for(let i=0;i<400;i++){await page.waitForTimeout(50);const s=await st(page);if(s.scene!=='Game')break;if(!s.enemyDetails.some(e=>e.id==='elite_raccoon')){ttk=s.time-t0;break;}}
  await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
  console.log('ELITE_TTK petalL'+lv,extra.join('+'),ttk&&ttk.toFixed(1)+'s (normal, elite_raccoon 500HP, target 15-25s)');
  // clear chest if opened
  for(let i=0;i<3;i++){const s=await st(page);if(s.scene==='Chest'){await page.locator('[data-store]').click().catch(()=>{});}}
}
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(10);});
// 4. boss visuals / hazards
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemy('boss_capybara',260,0);d.damageEnemies(8200,'boss');d.setTimeScale(5);});
let shotHaz=false;for(let i=0;i<300;i++){await page.waitForTimeout(60);const s=await st(page);if(s.scene!=='Game')break;if(s.hazards>0&&!shotHaz){await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(.2));await page.waitForTimeout(250);await shot(page,'boss-hazard-ring');shotHaz=true;break;}}
console.log('boss ring seen',shotHaz);await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
await shot(page,'boss-field');
// settings persistence
await page.evaluate(()=>window.__ANI_DEBUG__.setCoins(1000));
console.log('audio requests',audioReq.length,[...new Set(audioReq)].slice(0,40).join(','));
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
