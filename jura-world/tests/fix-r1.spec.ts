import { test, expect, type Page } from '@playwright/test';
import { data } from '../src/data';
import type { AniDebug } from '../src/systems/Debug';
declare global { interface Window { __ANI_DEBUG__:AniDebug } }
async function start(page:Page){
  await page.goto('/?debug=1');await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
}
async function idleArena(page:Page){await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);d.setInvincible();});}
async function until(page:Page,seconds:number){
  await expect.poll(()=>page.evaluate(seconds=>{const d=window.__ANI_DEBUG__,s=d.getState();if(s.scene==='LevelUp')d.chooseUpgrade(0);document.querySelector<HTMLButtonElement>('[data-store]')?.click();if(s.scene==='Game')d.advance(Math.min(10,Math.max(0,seconds-s.time)));return d.getState().time;},seconds),{timeout:60_000,intervals:[16]}).toBeGreaterThanOrEqual(seconds-1e-6);
}
for(const [label,size]of Object.entries({desktop:{width:1280,height:720},mobile:{width:390,height:844}}))test(`R1 P0/B06-B11: ${label} proportions, clear HUD, title, cards and result`,async({page})=>{
  test.setTimeout(120_000);await page.setViewportSize(size);const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/?debug=1');await expect(page.getByRole('heading',{name:'애니팡 서바이버',exact:true})).toBeVisible();await expect(page.locator('.title')).not.toContainText(data.stages[0].name);await expect(page.locator('.title-friend')).toHaveCount(7);
  await page.screenshot({path:`test-results/fix-r1/${label}-title.png`});await page.getByTestId('start').click();await page.locator('[data-character="mongi"]').click();await expect(page.locator('.character-description')).toContainText('2분');await page.locator('[data-character="anni"]').click();await page.screenshot({path:`test-results/fix-r1/${label}-characters.png`});
  await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.spawnEnemies(6,180);d.damageEnemies(1e9,'normal');d.spawnEnemy('bee',110,0);d.spawnPickup('coin');d.spawnPickup('heal');d.spawnPickup('chest');});
  // Leave the collected chest stored and keep the remaining drops for measurements.
  if(await page.locator('[data-store]').isVisible())await page.locator('[data-store]').click();
  await page.evaluate(()=>window.__ANI_DEBUG__.advance(.1));
  const display=await page.evaluate(()=>window.__ANI_DEBUG__.getState().display!);const zoom=await page.evaluate(()=>window.__ANI_DEBUG__.getState().camera!.zoom);expect(display.player).toBeCloseTo(label==='mobile'?Math.max(64,44/zoom):64,5);for(const gem of display.gems)expect(gem.size).toBeLessThan(44);for(const enemy of display.enemies)expect(enemy.size).toBeGreaterThanOrEqual(44);
  const equipment=await page.locator('[data-equipment]').boundingBox();expect(equipment!.x).toBeLessThan(label==='mobile'?25:300);expect(equipment!.y+equipment!.height).toBeLessThan(size.height*.45);await expect(page.locator('.hud-bottom')).toHaveCount(1);expect(equipment!.y+equipment!.height).toBeLessThan(150);await expect(page.locator('.hud')).not.toContainText('보관 상자 없음');
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.giveWeapon('petal');d.autopilot(true);});await until(page,300);await page.evaluate(()=>window.__ANI_DEBUG__.autopilot(false));
  await expect(page.locator('.control-hint')).toBeHidden();await expect(page.locator('[data-time]')).toHaveText(/^05:0/);await page.screenshot({path:`test-results/fix-r1/${label}-game-5min.png`});
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.movePlayer(12000,12000);d.advance(.1);});const decorations=await page.evaluate(()=>window.__ANI_DEBUG__.getState().display!.decorations);expect(decorations.some(e=>Math.abs(e.x-12000)<size.width/2 && Math.abs(e.y-12000)<size.height/2)).toBe(true);
  await page.evaluate(()=>window.__ANI_DEBUG__.levelUp());await page.locator('[data-scene="LevelUp"]').waitFor();await page.screenshot({path:`test-results/fix-r1/${label}-levelup.png`});await page.locator('[data-upgrade="0"]').click();await page.locator('[data-scene="LevelUp"]').waitFor({state:'detached'});
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;for(const id of ['petal','puddle','blanket','cloud_nest','bamboo_clap','marshmallow'])d.giveWeapon(id);});
  await page.locator('[data-pause]').click();await expect(page.locator('.build-list > p').last()).not.toContainText('최대 HP +');await page.locator('[data-title]').click();await page.locator('[data-end-run]').click();await page.getByTestId('retry').waitFor();
  const bounds=await page.getByTestId('retry').boundingBox();expect(bounds!.y+bounds!.height).toBeLessThanOrEqual(size.height);expect(await page.locator('.table-scroll').evaluate(e=>e.scrollWidth<=e.clientWidth)).toBe(true);await page.screenshot({path:`test-results/fix-r1/${label}-result.png`});expect(errors).toEqual([]);
});

test('B03 telemetry: minute increments, pause, XP/coin conservation, boss boundary and result retention',async({page})=>{
  await start(page);await idleArena(page);
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.spawnEnemies(20,200);d.damageEnemies(1e9,'normal');d.spawnPickup('magnet');d.advance(1);});
  // XP may have opened a modal. Drain it before advancing the clock.
  await until(page,60);await page.locator('[data-pause]').click();const before=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()!);await page.waitForTimeout(150);expect(await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()!.totals)).toEqual(before.totals);expect(await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()!.activeSeconds)).toBe(before.activeSeconds);await page.locator('[data-resume]').click();
  const caps=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetryCapabilities());expect(Object.values(caps).every(Boolean)).toBe(true);
  const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.minutes[0].complete).toBe(true);expect(t.minutes[0].durationSeconds).toBe(60);expect(t.totals.xp.rawGenerated).toBeCloseTo(t.totals.xp.rawAbsorbed+t.minutes.at(-1).endState.rawXpOnGround);expect(t.totals.coins.activeMinutes).toBe(16);
  expect(t.assisted).toBe(true);expect(t.debugActions.some((a:any)=>a.action==='advance')).toBe(true);expect(await page.evaluate(()=>window.__ANI_DEBUG__.telemetry())).toHaveLength(t.minutes.length);
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(899.9);d.advance(.1);});const at900:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(at900.minutes.filter((m:any)=>m.phase==='stage').at(-1).endState.enemyAlive).toBeGreaterThan(0);expect(at900.events.some((e:any)=>e.type==='bossSpawn')).toBe(true);
  await page.evaluate(()=>window.__ANI_DEBUG__.advance(.1));const boss:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(boss.phase).toBe('boss');expect(boss.stageSeconds).toBeCloseTo(900);expect(boss.minutes.at(-1).phase).toBe('boss');
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.damageEnemies(1e9,'boss');d.advance(.1);});await page.getByTestId('retry').waitFor();const result:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(result.phase).toBe('result');expect(result.result.awardedThisRun).toBe(result.totals.coins.persistedDelta);const c=result.totals.coins;expect(c.earned).toBeCloseTo(c.pickupBase+c.pickupGreedBonus+c.activeMinutes+c.popMilestones+c.chest+c.levelChoice+c.clear+c.pickupRounding);expect(c.persistedDelta).toBe(c.earned);expect(result.events.filter((e:any)=>e.type==='bossDefeat')).toHaveLength(1);
});

test('B04: boss warning 90 seconds before, offscreen arrow and 90-second guidance',async({page})=>{
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');
    await route.fulfill({response,body});
  });
  await start(page);await idleArena(page);
  // Clock jumps must not leave transition chests that interrupt the 90-second boss hint.
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.spawner.fired=new Set(g.progression.data.waves.flatMap((w:any)=>(w.events??[]).map((_:any,i:number)=>`${w.minute}:${i}`)));});await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(810);});await expect(page.locator('.toast')).toContainText('90초');await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(900);d.advance(.1);d.movePlayer(-2000,0);});await expect(page.locator('[aria-label="보스 방향"]')).toBeVisible();await expect(page.locator('.danger-arrow')).toBeVisible();await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.advance(60);d.advance(31);});await expect(page.locator('.toast')).toContainText('보스 옆을 둥글게 걸어 보세요');
});

test('2b chest: lucky five-slot evolution, automatic owned upgrades and one coin/heal settlement',async({page})=>{
  await start(page);await idleArena(page);await page.evaluate(()=>{const d=window.__ANI_DEBUG__;for(let i=0;i<6;i++)d.giveWeapon('petal');d.givePassive('sprout');d.giveWeapon('blanket');d.givePassive('bell');d.setElapsed(300);d.spawnPickup('chest');});await page.locator('[data-open]').waitFor();
  await page.evaluate(()=>{Math.random=()=>.999999;});await page.locator('[data-open]').click();await expect(page.locator('.chest-reward')).toHaveCount(5);expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().weapons[0].evolved)).toBe(false);await page.keyboard.press('Space');await page.locator('[data-claim]').click();await page.locator('[data-scene="Chest"]').waitFor({state:'detached'});expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().weapons[0].evolved)).toBe(true);const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.totals.chests.opened).toBe(1);expect(t.totals.chests.evolutions).toBe(1);expect(t.totals.coins.chest).toBe(data.stages[0].rules.chest.coinReward);expect(t.totals.healing.chest).toBe(0);expect(t.totals.chests.rewardCounts.five).toBe(1);expect(t.events.find((e:any)=>e.type==='chestRewardRoll').probabilities[2]).toBeGreaterThan(.02);
});

test('B01/B02: evolving petal and puddle increases moving boss and swarm DPS by at least 30%',async({page})=>{
  test.setTimeout(120_000);await start(page);await idleArena(page);const measurements=await page.evaluate(()=>{
    const d=window.__ANI_DEBUG__,result:Record<string,Record<string,number>>={};let random=4281;Math.random=()=>((random=(Math.imul(random,1664525)+1013904223)>>>0)/4294967296);
    for(const id of ['petal','puddle']){
      result[id]={};for(const mode of ['boss','swarm60','swarm150'])for(const evolved of [false,true]){
        random=4281;d.setElapsed(0);d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.movePlayer(0,0);
        if(mode==='boss')d.trainingTarget(1e9,'boss',160,0);else d.spawnEnemies(mode==='swarm60'?60:150,260,1e9);
        for(let i=0;i<6;i++)d.giveWeapon(id);d.givePassive(id==='petal'?'sprout':'picnic');if(evolved){d.setElapsed(300);d.evolve(id);d.setElapsed(0);}
        const before=d.getState().statistics[id]?.damage ?? 0;
        for(let i=0;i<600;i++){const a=i*.1;d.movePlayer(Math.cos(a)*120,Math.sin(a)*120);d.advance(.1);}
        result[id][`${mode}${evolved?'Evo':'L6'}`]=((d.getState().statistics[id]?.damage ?? 0)-before)/60;
      }
    }return result;
  });console.log('R1 moving 60-second DPS',JSON.stringify(measurements));
  for(const r of Object.values(measurements)){expect(r.bossEvo).toBeGreaterThanOrEqual(r.bossL6*1.3);for(const mode of ['swarm60','swarm150'])expect(r[`${mode}Evo`]).toBeGreaterThanOrEqual(r[`${mode}L6`]*1.3);}
});

 test('B15: production play works without installing debug APIs',async({page})=>{await page.goto('/');await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();expect(await page.evaluate(()=>typeof window.__ANI_DEBUG__)).toBe('undefined');await expect(page.getByTestId('debug-overlay')).toHaveCount(0);});

test('2b XP: raw 4 stays conserved and growth applies the configured difficulty exactly once',async({page})=>{
  await start(page);await idleArena(page);await page.evaluate(()=>{const d=window.__ANI_DEBUG__;for(let i=0;i<4;i++)d.givePassive('sprout');d.spawnEnemy('hedgehog',0,0);d.damageEnemies(1e9,'normal');d.advance(.1);});
  const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.totals.xp.rawGenerated).toBe(4);expect(t.totals.xp.rawAbsorbed).toBe(4);const expected=4*1.32*(data.stages[0].rules.difficultyOptions.find(v=>v.id===data.stages[0].rules.defaultDifficultyId)!.xpMultiplier??1);expect(t.totals.xp.modifiedAbsorbed).toBeCloseTo(expected);expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().xp)).toBeCloseTo(expected-data.config.baseXp);
});

test('B05/B01: normal and boss solo chains repeat once per emission and evolution damage is classified',async({page})=>{
  await start(page);await idleArena(page);const measurements=await page.evaluate(()=>{
    const d=window.__ANI_DEBUG__,out=[];for(const role of ['normal','boss'] as const){d.resetBuild();d.trainingTarget(1e9,role,100,0);for(let i=0;i<6;i++)d.giveWeapon('petal');d.givePassive('sprout');d.setElapsed(300);d.evolve('petal');d.setElapsed(0);const before=d.getState().statistics.petal?.evolved ?? 0;d.advance(1/60);out.push((d.getState().statistics.petal?.evolved ?? 0)-before);}return out;
  });const evo=data.weapons[0].evolution!;for(const damage of measurements)expect(damage).toBeCloseTo(evo.stats.damage*(1+5*.6));const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.totals.weapons.petal.evolved.soloRepeatHits).toBe(10);
});

test('B03 autopilot collects blocks and respects pause without adding invincibility',async({page})=>{
  await start(page);await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);d.setInvincible(false);d.spawnEnemy('hedgehog',250,0);d.damageEnemies(1e9,'normal');d.autopilot(true);});
  await expect.poll(()=>page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.advance(.1);return d.getState().rawXp?.collected;})).toBe(4);expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().invincible)).toBe(false);
});

test('PD P1-5: overlapping same-frame damage numbers merge and use 13px type',async({page})=>{
  await start(page);await idleArena(page);const numbers=await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.damageEnemies(12);d.damageEnemies(15);return d.getState().damageNumbers;});expect(numbers.filter(n=>n.text==='27')).toHaveLength(1);for(const n of numbers)expect(n.fontSize).toBe('13px');
});
