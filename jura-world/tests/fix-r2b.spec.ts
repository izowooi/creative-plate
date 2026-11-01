import { test, expect, type Page } from '@playwright/test';
import { data, validateData } from '../src/data';
import { enemySpawnStats } from '../src/systems/Stats';

async function start(page: Page, difficulty='normal') {
  await page.goto('/?debug=1&seed=281');
  await page.getByTestId('start').click();
  await page.getByTestId('play').click();
  await page.locator(`[data-difficulty="${difficulty}"]`).click();
  await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());
  await page.getByTestId('depart').click();
  await page.locator('[data-scene="HUD"]').waitFor();
  await page.evaluate(()=>{window.__ANI_DEBUG__.setInvincible();window.__ANI_DEBUG__.resetBuild();});
}

for (const [id, hp, speedRate] of [['relaxed',8100,0],['normal',20250,.005],['challenge',64800,.0075]] as const) {
  const difficulty=data.stages[0].rules.difficultyOptions.find(d=>d.id===id)!;

  test(`R2b B20 e2e: ${id} boss hp/maxHp replace the normal multiplier`, async({page})=>{
    await start(page,id);
    await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(900);d.advance(1/60);});
    const state=await page.evaluate(()=>window.__ANI_DEBUG__.getState());
    expect(state.bossStarted).toBe(true);
    const bosses=state.enemyDetails.filter(e=>e.role==='boss');
    expect(bosses).toHaveLength(1);
    expect(bosses[0]).toMatchObject({id:'boss_capybara',hp,maxHp:hp});
  });

  test(`R2b B18 e2e: ${id} first three minutes stay unchanged, growth is linear at spawn only`, async({page})=>{
    await start(page,id);
    const samples=await page.evaluate(()=>{
      const d=window.__ANI_DEBUG__;
      return [0,60,179.99,180,240,540,900].map(seconds=>{
        d.setElapsed(seconds);d.trainingTarget(1e9);
        for(const enemy of ['crow','bee','elite_raccoon'])d.spawnEnemy(enemy,400,0);
        const spawned=d.getState().enemyDetails.filter(e=>['crow','bee','elite_raccoon'].includes(e.id));
        d.damageEnemies(3,'normal');d.setElapsed(899);
        return {seconds,spawned,later:d.getState().enemyDetails.filter(e=>['crow','bee'].includes(e.id))};
      });
    });
    for(const sample of samples)for(const enemy of sample.spawned){
      const base=data.enemies.find(e=>e.id===enemy.id)!;
      const growth=enemy.role==='normal'?1+Math.max(0,sample.seconds-180)/60*speedRate:1;
      expect(enemy.hp).toBeCloseTo(base.hp*difficulty.enemyHpMultiplier);
      expect(enemy.maxHp).toBeCloseTo(enemy.hp);
      expect(enemy.speed).toBeCloseTo(base.speed*difficulty.enemySpeedMultiplier*growth);
      const later=sample.later.find(e=>e.id===enemy.id);
      if(later){expect(later.hp).toBeCloseTo(enemy.hp-3);expect(later.maxHp).toBe(enemy.maxHp);expect(later.speed).toBe(enemy.speed);}
    }
  });

  test(`R2b B18 e2e: ${id} timer spawns consume stage time and dash movement scales once`, async({page})=>{
    await start(page,id);
    await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(600);d.advance(1/60);});
    const normalSpawns=(await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails)).filter(e=>e.role==='normal');
    expect(normalSpawns.length).toBeGreaterThan(0);
    for(const enemy of normalSpawns){
      const base=data.enemies.find(e=>e.id===enemy.id)!;
      expect(enemy.hp).toBeCloseTo(base.hp*difficulty.enemyHpMultiplier);
      expect(enemy.speed).toBeCloseTo(base.speed*difficulty.enemySpeedMultiplier*(1+(600+1/60-180)/60*speedRate));
    }
    for(const enemyId of ['bee','boar']){
      const movement=await page.evaluate(enemyId=>{
        const d=window.__ANI_DEBUG__;
        d.trainingTarget(1e9);d.setElapsed(720);d.spawnEnemy(enemyId,400,0);d.setElapsed(0);
        for(let i=0;i<600 && d.getState().enemyDetails.find(e=>e.id===enemyId)?.state!=='dash';i++)d.advance(1/60);
        const before=d.getState().enemyDetails.find(e=>e.id===enemyId)!;
        d.advance(.1);
        return {before,after:d.getState().enemyDetails.find(e=>e.id===enemyId)!};
      },enemyId);
      expect(movement.before.state).toBe('dash');expect(movement.after.state).toBe('dash');
      const base=data.enemies.find(e=>e.id===enemyId)!;
      const distance=Math.hypot(movement.after.x-movement.before.x,movement.after.y-movement.before.y);
      expect(distance).toBeCloseTo(base.behaviorParams!.dashSpeed!*difficulty.enemySpeedMultiplier*(1+9*speedRate)*.1);
    }
  });
}

test('R2b B21 e2e: pop milestone boundaries and the final coin ledger match actual payment',async({page})=>{
  await start(page);
  const milestones=await page.evaluate(()=>{
    const d=window.__ANI_DEBUG__,samples=[];
    d.trainingTarget(1e9);
    for(let kills=1;kills<=91;kills++){
      d.spawnEnemy('crow',400,0);d.damageEnemies(30,'normal');
      if([24,25,44,45,46,89,90,91].includes(kills)){
        d.checkpoint();const t=d.getTelemetry()!;
        samples.push({kills:d.getState().kills,coins:d.getState().coins,ledger:t.totals.coins});
      }
    }
    return samples;
  });
  for(const s of milestones){
    expect(s.ledger.popMilestones).toBe(Math.floor(s.kills/45));
    expect(s.ledger.earned).toBe(s.coins);expect(s.ledger.persistedDelta).toBe(s.coins);
  }
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.spawnPickup('coin');d.advance(1/60);d.checkpoint();d.setElapsed(900);d.advance(1/60);d.damageEnemies(1e9,'boss');d.advance(1/60);});
  await page.getByTestId('retry').waitFor();
  const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
  const coins=t.totals.coins;
  expect(coins.popMilestones).toBe(Math.floor(t.totals.pops.total/45));
  expect(coins.earned).toBe(coins.pickupBase+coins.pickupGreedBonus+coins.activeMinutes+coins.popMilestones+coins.chest+coins.levelChoice+coins.clear+coins.pickupRounding);
  expect(coins.earned).toBe(t.result.awardedThisRun);expect(coins.persistedDelta).toBe(t.result.awardedThisRun);
  expect(await page.evaluate(()=>window.__ANI_DEBUG__.getSave().coins)).toBe(t.result.awardedThisRun);
});

test('R2b B23 e2e: the glitter string card shows the standard solo-repeat sentence exactly once',async({page})=>{
  await start(page);
  // R6 chests resolve automatically; descriptions still belong to level-up choices.
  await page.evaluate(definitions=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);
    for(const w of definitions.weapons.filter(w=>w.id!=='glitter_string').slice(0,5))for(let i=0;i<w.levels.length;i++)d.giveWeapon(w.id);
    d.giveWeapon('glitter_string');for(const p of definitions.passives.slice(0,6))for(let i=0;i<p.levels.length;i++)d.givePassive(p.id);
    d.levelUp();
  },{weapons:data.weapons,passives:data.passives});
  const card=page.locator('.upgrade-card').filter({hasText:'반짝 실뜨기'});
  await expect(card).toHaveCount(1);
  const text=await card.innerText();
  expect(text.split('대상이 하나뿐이면 남은 연쇄를 50% 세기로 반복')).toHaveLength(2);
  expect(text.match(/남은 연쇄/g)).toHaveLength(1);
});

test('R2b approved data e2e: petal L4 pops a full-health challenge crow with one hit',async({page})=>{
  expect(data.weapons.find(w=>w.id==='petal')!.levels[3].damage).toBe(30.5);
  await start(page,'challenge');
  await page.evaluate(()=>{
    const d=window.__ANI_DEBUG__;
    d.trainingTarget(1e9,'normal',-1000,0);d.spawnEnemy('crow',80,0);
    for(let i=0;i<4;i++)d.giveWeapon('petal');
  });
  expect((await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails)).find(e=>e.id==='crow')).toMatchObject({hp:30,maxHp:30});
  await page.evaluate(()=>window.__ANI_DEBUG__.advance(.3));
  const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
  expect(t.totals.weapons.petal.hits).toBe(1);expect(t.totals.weapons.petal.pops).toBe(1);
  expect(t.totals.weapons.petal.effectiveDamage).toBe(30);
});

test('R2b loader rejects invalid boss/growth fields and preserves optional legacy contracts',()=>{
  for(const [key,values] of Object.entries({bossHpMultiplier:[0,-1,Infinity,NaN,'1'],threatGrowthStartSeconds:[-1,Infinity,NaN,'180'],normalHpGrowthPerMinute:[-1,Infinity,NaN,'.01'],normalSpeedGrowthPerMinute:[-1,Infinity,NaN,'.005']})){
    for(const value of values){
      const copy=structuredClone(data);
      Object.assign(copy.stages[0].rules.difficultyOptions[0],{[key]:value});
      expect(()=>validateData(copy)).toThrow();
    }
  }
  const copy=structuredClone(data);
  for(const d of copy.stages[0].rules.difficultyOptions)for(const key of ['bossHpMultiplier','threatGrowthStartSeconds','normalHpGrowthPerMinute','normalSpeedGrowthPerMinute'])delete (d as unknown as Record<string,unknown>)[key];
  expect(()=>validateData(copy)).not.toThrow();
  for(const d of copy.stages[0].rules.difficultyOptions){
    expect(d.bossHpMultiplier).toBeUndefined();
    expect(d.threatGrowthStartSeconds).toBe(180);expect(d.normalHpGrowthPerMinute).toBe(0);expect(d.normalSpeedGrowthPerMinute).toBe(0);
    const boss=data.enemies.find(e=>e.role==='boss')!;
    expect(enemySpawnStats(boss,d,900).hp).toBe(boss.hp*d.enemyHpMultiplier);
  }
});

test('R2b B18: nonzero HP/speed growth is linear, capped at 900s and excludes event roles',()=>{
  const difficulty={...data.stages[0].rules.difficultyOptions[2],normalHpGrowthPerMinute:.02,normalSpeedGrowthPerMinute:.01};
  for(const enemy of data.enemies)for(const seconds of [0,60,179.99,180,240,600,900,1200]){
    const actual=enemySpawnStats(enemy,difficulty,seconds),minutes=enemy.role==='normal'?Math.max(0,Math.min(seconds,900)-180)/60:0;
    const hp=enemy.hp*(enemy.role==='boss'?4.8:1.2)*(1+minutes*.02);
    expect(actual.hp).toBeCloseTo(hp);expect(actual.maxHp).toBeCloseTo(hp);
    expect(actual.speed).toBeCloseTo(enemy.speed*difficulty.enemySpeedMultiplier*(1+minutes*.01));
  }
  const legacy={...difficulty};delete legacy.bossHpMultiplier;delete legacy.threatGrowthStartSeconds;delete legacy.normalHpGrowthPerMinute;delete legacy.normalSpeedGrowthPerMinute;
  const normal={...data.enemies[0]};delete normal.role;
  expect(enemySpawnStats(normal,legacy,1200)).toMatchObject({hp:normal.hp*legacy.enemyHpMultiplier,speed:normal.speed*legacy.enemySpeedMultiplier});
  expect(enemySpawnStats(normal,difficulty,240).hp).toBeCloseTo(normal.hp*1.2*1.02);
});
