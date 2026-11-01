import {test,expect,type Page} from '@playwright/test';
import {data,validateData} from '../src/data';
import {chestRoll} from '../src/systems/ChestRewards';
import {RunRandom} from '../src/systems/Random';
import {Progression} from '../src/systems/Progression';

async function start(page:Page,{swarm=false,lowSpec=false,reduced=false}={}){
  await page.route('**/assets/index-*.js',async route=>{const response=await route.fetch();const body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response,body});});
  await page.addInitScript(({lowSpec,reduced})=>{if(!localStorage.getItem('ani-survivor-v1'))localStorage.setItem('ani-survivor-v1',JSON.stringify({version:2,settings:{lowSpec,reducedMotion:reduced}}));},{lowSpec,reduced});
  await page.goto('/?debug=1&seed=601');await page.getByTestId('start').click();await page.getByTestId('play').click();
  if(swarm)await page.locator('[data-swarm-mode]').check();
  await page.locator('[data-difficulty="challenge"]').click();await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
}
async function fiveChest(page:Page){
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.stage=structuredClone(g.stage);g.stage.rules.chest.rewardCountWeights={one:0,three:0,five:1};g.progression.rules=g.stage.rules;g.storedChest=true;g.openChest();});
  await page.locator('[data-open]').click();
}

test('R6 hit flash: 70ms white, 120ms retrigger gate, weak tint, pooled spawn reset',async({page})=>{
  await start(page);const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;d.trainingTarget(1e9,'normal',100,0);
    const e=g.enemies.pool.items.find((e:any)=>e.active),p=g.player;
    g.combat.damage(e,1);g.enemies.render();const white={fill:e.sprite.tintFill,tint:e.sprite.tintTopLeft};
    g.enemies.update(.05,p,900);g.combat.damage(e,1);g.enemies.update(.03,p,900);g.enemies.render();const off=e.sprite.tintFill;
    g.enemies.update(.05,p,900);g.combat.damage(e,1);g.enemies.render();const again=e.sprite.tintFill;
    // Toggle via the actual saved setting.
    const raw=d.getSave();raw.settings.flashes=false;localStorage.setItem('ani-survivor-v1',JSON.stringify(raw));
    g.enemies.knockback(e,p.x,p.y,280);e.sprite.setData('flippedAt',999999);g.enemies.pool.release(e);
    const reused=g.enemies.spawn(e.data,100,0);return {white,off,again,same:reused===e,reset:{flash:e.flash,cooldown:e.flashCooldown,x:e.knockX,y:e.knockY,time:e.knockTime,knockCooldown:e.knockCooldown,fill:e.sprite.tintFill,flipped:e.sprite.getData('flippedAt')??null}};
  });
  expect(r.white).toEqual({fill:true,tint:0xffffff});expect(r.off).toBe(false);expect(r.again).toBe(true);expect(r.same).toBe(true);
  expect(r.reset).toEqual({flash:0,cooldown:0,x:0,y:0,time:0,knockCooldown:0,fill:false,flipped:null});
  // Reload the persisted weak-flash setting (the bootstrap keeps only initial lowSpec/reduced settings).
  await page.locator('[data-pause]').click();await page.locator('.pause [data-settings]').click();await page.getByLabel('피격 플래시',{exact:true}).uncheck();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();
  const weak=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game'),e=g.enemies.pool.items.find((e:any)=>e.active);g.combat.damage(e,1);g.enemies.render();return {fill:e.sprite.tintFill,tint:e.sprite.tintTopLeft};});expect(weak.fill).toBe(false);expect(weak.tint).toBe(0xffead5);
});

test('R6 weapon impacts push normals, half elites and 5% bosses; projectile has no push',async({page})=>{
  await start(page);const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__,out:any[]=[];
    for(const id of ['bamboo_clap','petal'])for(const role of ['normal','elite','boss']){
      d.resetBuild();d.trainingTarget(1e9,role,80,0);d.giveWeapon(id);g.movement.facing.set(1,0);
      const e=g.enemies.pool.items.find((e:any)=>e.active);let hit=false;
      for(let i=0;i<120;i++){g.enemies.update(1/60,g.player,900);g.weapons.update(1/60,g.player,g.progression.weapons,g.movement.facing,1280,720);if(e.hp<e.maxHp){hit=true;break;}}
      const before=e.x,v=Math.hypot(e.knockX,e.knockY);g.weapons.pool.clear();for(let i=0;i<30;i++)g.enemies.update(1/60,g.player,900);
      out.push({id,role,hit,dx:e.x-before,v,end:e.knockTime,size:g.progression.weapons[0].data.levels[0].radius});
    }
    return out;
  });
  for(const v of r){expect(v.hit).toBe(true);expect(v.end).toBe(0);if(v.id==='petal'){expect(v.dx).toBe(0);expect(v.v).toBe(0);}else{expect(v.dx).toBeGreaterThan(0);expect(v.dx).toBeLessThanOrEqual(28.01);}}
  expect(r[1].v).toBeCloseTo(r[0].v*.5);expect(r[2].v).toBeCloseTo(r[0].v*.05);
});

test('R6 bounded knockback, no perpetual impulse, sway centers and visual collision diameter agree',async({page})=>{
  await start(page);const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9,'normal',620,0);
    const e=g.enemies.pool.items.find((e:any)=>e.active);g.enemies.knockback(e,0,0,5000);for(let i=0;i<120;i++)g.enemies.update(1/60,g.player,900);const edge=e.x;
    d.trainingTarget(1e9,'normal',100,0);d.giveWeapon('hoop');g.enemies.update(0,g.player,900);g.weapons.update(1/60,g.player,g.progression.weapons,g.movement.facing,1280,720);
    const p=g.weapons.pool.items.find((p:any)=>p.active);return {edge,time:e.knockTime,x:e.knockX,diameter:p.radius*2,display:p.sprite.displayWidth};
  });expect(r.edge).toBeLessThanOrEqual(640);expect(r.time).toBe(0);expect(r.x).toBe(0);expect(r.display).toBeCloseTo(r.diameter);
});

test('R6 fixed-seed chest distribution, luck shifts both multi-reward tiers, validation',()=>{
  const weights=data.stages[0].rules.chest.rewardCountWeights!,sample=(luck:number)=>{const rng=new RunRandom(601),counts:Record<number,number>={1:0,3:0,5:0};for(let i=0;i<20000;i++)counts[chestRoll(weights,luck,rng.next).count]++;return counts;};
  const base=sample(1),lucky=sample(2);for(const [n,p]of [[1,.7],[3,.25],[5,.05]])expect(base[n]/20000).toBeCloseTo(p,1);
  expect(lucky[3]).toBeGreaterThan(base[3]);expect(lucky[5]).toBeGreaterThan(base[5]);
  for(const n of [-1,NaN,Infinity,501]){const copy=structuredClone(data);copy.weapons[0].levels[0].knockback=n;expect(()=>validateData(copy)).toThrow('knockback');}
  for(const n of [0,NaN,601,1.5]){const copy=structuredClone(data);copy.config.lowSpecMaxEnemies=n;expect(()=>validateData(copy)).toThrow();}
  const bad=structuredClone(data);(bad.stages[0].rules.chest.rewardCountWeights as any)={one:70,two:25,three:5};expect(()=>validateData(bad)).toThrow();
});

test('R6 chest resolution: evolution first, owned levels only, no over-levels, coins on exhaustion',()=>{
  const p=new Progression(data,data.characters[0],data.stages[0].rules,[],()=>0);
  for(let i=0;i<6;i++)p.giveWeapon('petal');p.passives.set('sprout',1);
  const early=p.chestRewards(0,5);expect(early.filter(o=>o.kind!=='coin').every(o=>o.kind==='passive'&&o.id==='sprout')).toBe(true);expect(early.filter(o=>o.kind==='passive')).toHaveLength(data.passives.find(x=>x.id==='sprout')!.levels.length-1);
  const rewards=p.chestRewards(300,5);expect(rewards[0].kind).toBe('evolution');expect(rewards.slice(1).every(o=>o.kind==='coin'||o.kind==='passive'&&o.id==='sprout')).toBe(true);expect(p.weapons[0].evolved).toBe(false);
  p.passives.set('sprout',data.passives.find(x=>x.id==='sprout')!.levels.length);p.evolve(300);
  expect(p.chestRewards(300,5).every(o=>o.kind==='coin')).toBe(true);
});

for(const size of [{width:1280,height:720},{width:390,height:844},{width:844,height:390},{width:740,height:360}])test(`R6 five gifts fit, tap skip, once-only claim ${size.width}x${size.height}`,async({page})=>{
  await page.setViewportSize(size);await start(page);await fiveChest(page);await expect(page.locator('.chest-reward')).toHaveCount(5);await expect(page.locator('[data-claim]')).toBeDisabled();
  await page.locator('[data-chest-stage]').click();await expect(page.locator('[data-claim]')).toBeEnabled();
  expect(await page.locator('.chest-reward,[data-claim],.chest-coins').evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect();return r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1;}))).toBe(true);
  expect(await page.locator('.gift-lid').evaluate(e=>{const lid=e.getBoundingClientRect(),stage=e.closest('.chest-performance')!.getBoundingClientRect();return {lid:lid.toJSON(),stage:stage.toJSON(),fits:lid.top>=stage.top-1&&lid.left>=stage.left-1&&lid.right<=stage.right+1&&lid.bottom<=stage.bottom+1};})).toMatchObject({fits:true});
  await page.screenshot({path:`test-results/feel-r6/chest-five-${size.width}x${size.height}.png`});
  await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.totals.chests.opened).toBe(1);expect(t.totals.chests.rewardCounts.five).toBe(1);expect(t.totals.coins.chest).toBe(40);
});

test('R6 Space skip and reducedMotion has no shake/confetti; resize preserves rewards and RNG',async({page})=>{
  await start(page,{reduced:true});await fiveChest(page);await expect(page.locator('[data-claim]')).toBeEnabled();await expect(page.locator('.gift-confetti')).toBeHidden();await expect(page.locator('.chest')).toHaveClass(/reduced-reveal/);
  const before=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');return [g.chestResults,g.random.state];});await page.setViewportSize({width:390,height:844});await expect(page.locator('html')).toHaveAttribute('data-layout','phone-portrait');
  expect(await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');return [g.chestResults,g.random.state];})).toEqual(before);
  await page.locator('[data-claim]').click();await page.locator('[data-resume]').click();
  await page.locator('[data-pause]').click();await page.locator('.pause [data-settings]').click();await page.getByLabel('동작 줄이기',{exact:true}).uncheck();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();
  await fiveChest(page);await page.keyboard.press('Space');await expect(page.locator('[data-claim]')).toBeEnabled();await expect(page.locator('.chest')).toHaveClass(/reveal-done/);
});

test('R6 natural reveal finishes and storage defers roll until opening',async({page})=>{
  await start(page);await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.storedChest=true;g.openChest();});
  await page.locator('[data-store]').click();expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().storedChest)).toBe(true);expect((await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()))!.events.some(e=>e.type==='chestRewardRoll')).toBe(false);
  await page.locator('[data-chest]').click();await page.locator('[data-open]').click();await expect(page.locator('[data-claim]')).toBeEnabled({timeout:5000});await expect(page.locator('.chest')).toHaveClass(/reveal-done/);await page.locator('[data-claim]').click();
});

test('R6 swarm persists, accelerates all clocks/movement, density and coins, summary and low-spec cap',async({page})=>{
  await start(page,{swarm:true,lowSpec:true});expect(await page.evaluate(()=>window.__ANI_DEBUG__.getSave().settings.swarmMode)).toBe(true);
  const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game');g.spawner.stopped=true;g.progression.weapons.length=0;g.enemies.pool.clear();g.skipFrame=false;g.manualStep=false;g.movement.update=()=>{};g.movement.direction.set(1,0);
    const p=g.player,x=p.x,t=g.elapsed,real=g.telemetry.activeSeconds;g.update(0,80);g.manualStep=true;
    g.collectPickup('coin',10);g.stageActivitySeconds=0;
    const result={dx:p.x-x,speed:p.stats.moveSpeed,dt:g.elapsed-t,real:g.telemetry.activeSeconds-real,cap:g.enemies.pool.capacity,density:g.spawner.densityMultiplier,coins:g.coins(),mult:g.coinMultiplier};g.finish(false);return result;
  });
  expect(r.dx).toBeCloseTo(r.speed*.1);expect(r.dt).toBeCloseTo(.1,6);expect(r.real).toBeCloseTo(r.dt/1.25);expect(r.cap).toBe(data.config.lowSpecMaxEnemies);expect(r.density).toBe(1.5);expect(r.coins).toBe(10*data.stages[0].rules.economy.coinValue*1.5);expect(r.mult).toBe(1.5);
  await expect(page.locator('.result')).toContainText('와글와글 모드');const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.result.awardedThisRun).toBe(t.totals.coins.earned);
  await page.reload();expect(await page.evaluate(()=>window.__ANI_DEBUG__.getSave().settings.swarmMode)).toBe(true);
  await page.getByTestId('start').click();await page.getByTestId('play').click();await expect(page.locator('[data-swarm-mode]')).toBeChecked();await page.getByTestId('depart').click();await page.locator('[data-pause]').click();await expect(page.locator('.pause-summary')).toContainText('와글와글 모드');
});

test('R6 swarm applies 1.25 to player/enemy/projectile/cooldown, 1.5 spawns and keeps real seconds',async({page})=>{
  await start(page);const samples=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),out:any[]=[];g.spawner.stopped=true;g.movement.update=()=>{};
    for(const mode of [false,true]){
      g.swarmMode=mode;g.player.x=g.player.y=0;g.accumulator=0;g.skipFrame=false;g.enemies.pool.clear();g.weapons.pool.clear();g.progression.weapons[0].clock=0;
      const e=g.enemies.spawn({...g.progression.data.enemies[0],speed:100,damage:0,hp:1e9},500,0);
      g.movement.direction.set(1,0);g.movement.facing.set(1,0);const time=g.elapsed,real=g.telemetry.activeSeconds;
      g.manualStep=false;for(let i=0;i<5;i++)g.update(0,80);g.manualStep=true;
      const projectile=g.weapons.pool.items.find((p:any)=>p.active);
      const r={mode,player:g.player.x,enemy:500-e.x,projectile:projectile.x-g.player.stats.moveSpeed/60,cooldownElapsed:g.progression.weapons[0].data.levels[0].cooldown*g.player.stats.cooldown-g.progression.weapons[0].clock+1/60,dt:g.elapsed-time,real:g.telemetry.activeSeconds-real,spawns:0};
      g.enemies.pool.clear();g.spawner.stopped=false;g.spawner.clock=0;g.spawner.densityMultiplier=mode?1.5:1;g.spawner.update(0,0,g.player,1280,720);r.spawns=g.enemies.pool.count;g.spawner.stopped=true;out.push(r);
    }
    return out;
  });const [normal,swarm]=samples;
  for(const key of ['player','enemy','projectile','cooldownElapsed','dt'])expect(swarm[key]).toBeCloseTo(normal[key]*1.25,5);
  expect(swarm.real).toBeCloseTo(normal.real,5);expect(swarm.spawns).toBe(Math.round(normal.spawns*1.5));
});

test('R6 ground impulse is entry-only and repeated icons all remain decoded',async({page})=>{
  await start(page);const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9,'normal',100,0);d.giveWeapon('puddle');
    const e=g.enemies.pool.items.find((e:any)=>e.active),update=()=>{g.enemies.update(1/60,g.player,900);g.weapons.update(1/60,g.player,g.progression.weapons,g.movement.facing,1280,720);};
    update();const first=e.knockTime;for(let i=0;i<40;i++)update();return {first,last:e.knockTime,hits:g.telemetry.snapshot().totals.weapons.puddle.hits};
  });expect(r.first).toBe(.2);expect(r.last).toBe(0);expect(r.hits).toBeGreaterThan(1);
  await fiveChest(page);await page.locator('[data-skip-chest]').click();await expect(page.locator('.chest-reward img')).toHaveCount(5);
  expect(await page.locator('.chest-reward img').evaluateAll(es=>es.every(e=>(e as HTMLImageElement).complete&&(e as HTMLImageElement).naturalWidth>0))).toBe(true);
});

test('R6 five-gift coin counter follows CSS wall time before the final claim',async({page})=>{
  await start(page);await fiveChest(page);await page.waitForTimeout(1350);
  const coins=Number(await page.locator('[data-chest-coins]').textContent());expect(coins).toBeGreaterThan(0);expect(coins).toBeLessThan(40);
  await expect(page.locator('[data-claim]')).toBeDisabled();await page.keyboard.press('Space');await expect(page.locator('[data-chest-coins]')).toHaveText('40');
});

test('R6 consecutive evolution previews reset and exhausted slots count as chest coins',async({page})=>{
  await start(page);await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;g.stage=structuredClone(g.stage);g.stage.rules.chest.rewardCountWeights={one:1,three:0,five:0};g.progression.rules=g.stage.rules;
    for(const [id,passive]of [['petal','sprout'],['hoop','knot']]){for(let i=0;i<6;i++)d.giveWeapon(id);d.givePassive(passive);}d.setElapsed(300);g.storedChest=true;g.openChest();});
  for(let i=0;i<2;i++){
    await expect(page.locator('.recipe-summary')).toContainText('진화 준비 완료');await page.locator('[data-open]').click();await page.locator('[data-skip-chest]').click();await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});
    if(i===0)await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.storedChest=true;g.openChest();});
  }
  const before:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');for(const [id]of g.progression.passives)g.progression.passives.set(id,g.progression.data.passives.find((p:any)=>p.id===id).levels.length);});
  await fiveChest(page);await page.locator('[data-skip-chest]').click();await expect(page.locator('.chest-reward')).toHaveCount(5);await expect(page.locator('[data-chest-coins]')).toHaveText('65');await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});
  const after:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(after.totals.coins.chest-before.totals.coins.chest).toBe(65);expect(after.totals.coins.levelChoice-before.totals.coins.levelChoice).toBe(0);expect(after.totals.chests.opened-before.totals.chests.opened).toBe(1);
});
