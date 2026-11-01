import { test, expect, type Page, type Locator } from '@playwright/test';
import { data, validateData } from '../src/data';
import { Progression } from '../src/systems/Progression';
import { RunRandom } from '../src/systems/Random';

async function start(page:Page) {
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');
    await route.fulfill({response,body});
  });
  await page.goto('/?debug=1&seed=101');
  await page.getByTestId('start').click();await page.getByTestId('play').click();
  await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());
  await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
}
async function reachable(locator:Locator) {
  expect(await locator.evaluate(e=>{
    const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,hit=document.elementFromPoint(x,y);
    return r.top>=0 && r.bottom<=innerHeight && !!hit && (hit===e || e.contains(hit));
  })).toBe(true);
}

test('R3 B26: new weapon guaranteed from L2 on initial offers and rerolls, with bans and slot limits',()=>{
  for(const seed of [101,102,103,104]){
    const p=new Progression(data,data.characters[0],data.stages[0].rules,[],new RunRandom(seed).next);
    for(let level=2;level<=14;level++){
      p.level=level;p.pending=1;
      for(let roll=0,previous:string[]=[];roll<5;roll++){
        const cards=p.candidates(previous),fresh=cards.filter(c=>c.kind==='weapon' && c.id!=='petal');
        expect(fresh.length).toBeGreaterThanOrEqual(1);expect(fresh.some(c=>c.recommended==='새 무기 추천')).toBe(true);
        if(!roll && data.stages[0].rules.selection.startingWeaponOfferLevels.includes(level))expect(cards[0].recommended).toBe('시작 무기 추천');
        previous=cards.map(c=>c.id);
      }
    }
    p.banished.add('popcorn');expect(p.candidates().some(c=>c.id==='popcorn')).toBe(false);
    for(const w of data.weapons)if(w.id!=='petal')p.banished.add(w.id);
    expect(p.candidates().some(c=>c.recommended==='새 무기 추천')).toBe(false);
    p.banished.clear();p.giveWeapon('popcorn');p.giveWeapon('cloud_nest');expect(p.candidates().some(c=>c.recommended==='새 무기 추천')).toBe(false);
    const limited=structuredClone(data);limited.config.maxWeapons=1;
    const single=new Progression(limited,limited.characters[0]);single.level=2;
    expect(single.candidates().filter(c=>c.kind==='weapon').every(c=>c.id==='petal')).toBe(true);
  }
});

test('R3 B26/B30: timed collection bonus, exact normal cap, event exemption, relaxed minAlive window',async({page})=>{
  await start(page);
  const result=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;
    d.resetBuild();g.spawner.stopped=true;
    const radii=[0,299.99,300].map(t=>{g.elapsed=t;return g.collectionRadius;});
    const magnet=g.progression.data.passives.find((p:any)=>p.levels.some((l:any)=>l.add?.magnet || l.multiply?.magnet));
    d.givePassive(magnet.id);g.elapsed=0;const boosted=g.collectionRadius,base=g.player.stats.magnet;
    // A block inside the bonus annulus must start moving only before the cutoff.
    g.gems.drop(g.player.x+base+20,g.player.y,1);g.elapsed=300;g.gems.update(1/60,g.player,1280,720,g.collectionRadius);
    const before=g.gems.pool.items.find((p:any)=>p.active).attracted;
    g.elapsed=299;g.gems.update(1/60,g.player,1280,720,g.collectionRadius);
    const after=g.gems.pool.items.find((p:any)=>p.active).attracted;
    g.enemies.pool.clear();g.spawner.stopped=false;
    const cap=g.progression.data.config.earlySoftCap.maxAlive.default;d.spawnEnemies(cap-1,600,1e9);g.spawner.update(1/60,179.9,g.player,1280,720);
    const count=()=>g.enemies.pool.items.filter((e:any)=>e.active && (e.data.role??'normal')==='normal').length;
    const capped=count();g.spawner.update(10,180,g.player,1280,720);const held=count();
    const elite=g.enemies.pool.items.filter((e:any)=>e.active && e.data.role==='elite').length;
    g.spawner.update(10,480,g.player,1280,720);const released=count();
    const difficulty=g.stage.rules.difficultyOptions.find((d:any)=>d.id==='relaxed');
    g.spawner.difficulty=difficulty;g.spawner.fired=new Set(g.progression.data.waves.flatMap((w:any)=>(w.events??[]).map((_:any,i:number)=>`${w.minute}:${i}`)));
    const minimum=[179.99,180,899.99,900].map(t=>{
      g.enemies.pool.clear();g.spawner.clock=0;const wave=g.progression.data.waves.findLast((w:any)=>w.minute*60<=t);
      const initial=Math.max(0,Math.round(wave.minAlive*difficulty.spawnMultiplier)-2);d.spawnEnemies(initial,600,1e9);
      g.spawner.update(1/60,t,g.player,1280,720);
      return {t,initial,actual:count(),wave:{minAlive:wave.minAlive,batch:wave.batch,stop:wave.stopNormalSpawns}};
    });
    return {cap,spawnMultiplier:difficulty.spawnMultiplier,radii,boosted,base,before,after,capped,held,elite,released,minimum};
  });
  expect(result.radii).toEqual([127.5,127.5,85]);expect(result.boosted-result.base).toBeCloseTo(42.5);
  expect(result.before).toBe(false);expect(result.after).toBe(true);
  expect(result.capped).toBe(result.cap);expect(result.held).toBe(result.cap);expect(result.elite).toBeGreaterThan(0);expect(result.released).toBeGreaterThan(result.cap);
  for(const r of result.minimum){const scale=r.t>=180 && r.t<900?1.25:1;expect(r.actual).toBe(r.initial+(r.wave.stop?0:Math.min(r.t>=300?(data.config.lateSpawnBatch ?? 24):24,Math.max(1,Math.round(r.wave.batch*result.spawnMultiplier),Math.round(r.wave.minAlive*result.spawnMultiplier*scale)-r.initial))));}
});

for(const viewport of [{width:1280,height:650},{width:1280,height:720},{width:390,height:844}]){
  test(`R3 B27: four cards and all controls reachable ${viewport.width}x${viewport.height}`,async({page})=>{
    await page.setViewportSize(viewport);await start(page);
    await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();for(let i=0;i<8;i++)d.givePassive('bell');});
    for(let i=0;i<60;i++){
      await page.evaluate(()=>window.__ANI_DEBUG__.levelUp());
      await page.locator('[data-scene="LevelUp"]').waitFor();
      if(await page.locator('[data-upgrade]').count()===4)break;
      await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));
      await page.locator('[data-scene="LevelUp"]').waitFor({state:'detached'});
    }
    await expect(page.locator('[data-upgrade]')).toHaveCount(4);
    for(const control of await page.locator('[data-upgrade]').all()){await control.scrollIntoViewIfNeeded();await reachable(control);}for(const control of await page.locator('[data-reroll],[data-skip],[data-seal]').all())await reachable(control);
    if(viewport.height===650)await page.screenshot({path:'test-results/fix-r3/four-cards-1280x650.png'});
    await page.locator('[data-reroll]').click();await expect(page.locator('[data-reroll]')).toContainText('(1)');
    await page.locator('[data-skip]').click();await expect(page.locator('[data-scene="LevelUp"]')).toHaveCount(0);
  });
  test(`R3 B28: sticky close and Esc in settings/codex ${viewport.width}x${viewport.height}`,async({page})=>{
    await page.setViewportSize(viewport);await page.goto('/?debug=1');
    await page.getByTestId('start').waitFor();
    for(const menu of ['settings','codex'])for(const method of ['click','escape']){
      await page.locator(`[data-${menu}]`).click();const close=page.locator('[data-close]');await reachable(close);
      const panel=page.locator(`.${menu} .modal-card`);await panel.evaluate(e=>e.scrollTop=e.scrollHeight);await reachable(close);
      if(menu==='settings' && method==='click' && viewport.height===650)await page.screenshot({path:'test-results/fix-r3/settings-1280x650.png'});
      if(method==='click')await close.click();else await page.keyboard.press('Escape');
      await expect(page.locator('[data-close]')).toHaveCount(0);await expect(page.getByTestId('start')).toBeVisible();
    }
    // Escape must return from settings to Pause without also resuming the game.
    await page.getByTestId('start').click();await page.getByTestId('play').click();
    await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());await page.getByTestId('depart').click();
    await page.locator('[data-pause]').click();await page.locator('.pause [data-settings]').click();await page.locator('.settings').waitFor();
    await page.keyboard.press('Escape');await expect(page.locator('[data-resume]')).toBeVisible();
    await page.keyboard.press('Escape');await expect(page.locator('[data-resume]')).toHaveCount(0);
  });
}

test('R3 B27: smaller window scrolls inside the levelup panel',async({page})=>{
  await page.setViewportSize({width:390,height:400});await start(page);
  await page.evaluate(()=>window.__ANI_DEBUG__.levelUp());
  const panel=page.locator('.levelup .choice-content');await panel.waitFor();
  expect(await panel.evaluate(e=>e.scrollHeight>e.clientHeight && getComputedStyle(e).overflowY==='auto')).toBe(true);
  await page.locator('[data-skip]').scrollIntoViewIfNeeded();await reachable(page.locator('[data-skip]'));await page.locator('[data-skip]').click();
});

test('R3 S4: minimum HP fraction survives maxHP upgrades; mobile boss notice clears badge',async({page})=>{
  await page.setViewportSize({width:390,height:844});await start(page);
  const hp=await page.evaluate(()=>{
    const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();d.trainingTarget(1e9);d.advance(1);
    d.givePassive('cushion');d.advance(1);return d.getTelemetry()!.minutes.at(-1)!.endState;
  });
  expect(hp.minHpFractionThisMinute).toBe(1);expect(hp.minHpThisMinute/hp.maxHp).toBeLessThan(1);
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.unlockAll();d.setElapsed(900);d.advance(1/60);d.movePlayer(3000,3000);});
  await expect(page.locator('.boss-direction')).toBeVisible();await expect(page.locator('.toast')).toContainText('낮잠왕 등장');
  const a=await page.locator('.boss-direction').boundingBox(),b=await page.locator('.toast').boundingBox();
  expect(a && b && a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y).toBe(false);
});

test('R3: loader rejects invalid optional early-game settings and relaxed population bounds',()=>{
  for(const [key,value] of [['earlySoftCap',{untilSeconds:360,maxAlive:0}],['earlySoftCap',{untilSeconds:360,maxAlive:data.config.maxEnemies+1}],['earlyCollectionBonus',{untilSeconds:300,baseRadiusFraction:-1}]]){
    const copy=structuredClone(data);Object.assign(copy.config,{[key as string]:value});expect(()=>validateData(copy)).toThrow();
  }
  const copy=structuredClone(data);copy.stages[0].rules.difficultyOptions[0].minAliveBoost={fromSeconds:180,untilSeconds:100,multiplier:1.25};expect(()=>validateData(copy)).toThrow();
});
