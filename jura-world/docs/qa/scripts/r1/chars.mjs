import {launch,shot,st,toGame} from './lib.mjs';
const {browser,page,logs}=await launch();
for(const c of ['anni','mongi','blue','mickey','ari','lucy','mao']){
  await page.goto('http://127.0.0.1:4173/?debug=1');await page.getByTestId('start').click();
  await page.evaluate(()=>window.__ANI_DEBUG__.unlockAll());
  await page.locator(`[data-character="${c}"]`).click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.spawnEnemies(20,200);});
  await page.waitForTimeout(3500);
  const s=await st(page);const w=s.weapons[0];
  console.log(c,'weapon',w.id,'dmg',JSON.stringify(s.statistics),'hp',s.playerStats.maxHp,'speed',s.playerStats.moveSpeed,'magnet',s.playerStats.magnet,'growth',s.playerStats.growth,'cd',s.playerStats.cooldown,'area',s.playerStats.area);
  await shot(page,`char-${c}`);
}
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
