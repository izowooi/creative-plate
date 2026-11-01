import { test, expect, type Page } from '@playwright/test';
import { data } from '../src/data';
import { Progression } from '../src/systems/Progression';
import { RunRandom } from '../src/systems/Random';

async function start(page:Page, seed=4217, setter=false) {
  await page.goto(`/?debug=1${setter?'':`&seed=${seed}`}`);
  await page.getByTestId('start').click();await page.getByTestId('play').click();
  await page.evaluate(({seed,setter})=>{window.__ANI_DEBUG__.setManualStep();if(setter)window.__ANI_DEBUG__.setSeed(seed);},{seed,setter});
  await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
  await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
}
async function drain(page:Page) {
  for(let i=0;i<3;i++) {
    if(!await page.evaluate(()=>window.__ANI_DEBUG__.getState().pendingChoices))break;
    await page.evaluate(()=>window.__ANI_DEBUG__.advance(0));
    await page.locator('[data-upgrade="0"]').click();
    await page.locator('[data-scene="LevelUp"]').waitFor({state:'detached'});
  }
}

test('B14: collection burst retains XP, grants at most two levels and releases one per two active seconds',()=>{
  const p=new Progression(data,data.characters[0]);
  const total=10000;p.gain(total,1);expect(p.level).toBe(3);expect(p.pending).toBe(2);expect(p.deferredXp).toBeGreaterThan(0);
  p.choose(p.candidates()[0]);p.choose(p.candidates()[0]);
  // Staggered arrivals from the same magnet remain part of the burst.
  p.gain(7,1);expect(p.level).toBe(3);p.update(1.99);expect(p.level).toBe(3);p.update(.01);expect(p.level).toBe(4);
  const before=p.level;p.update(1.99);expect(p.level).toBe(before);p.update(.01);expect(p.level).toBe(before+1);
  while(p.deferredXp>0){const before=p.level;p.update(2);expect(p.level-before).toBeLessThanOrEqual(1);}
  const spent=Array.from({length:p.level-1},(_,i)=>data.config.baseXp+i*data.config.xpStep).reduce((a,b)=>a+b,0);
  expect(spent+p.xp+p.deferredXp).toBeCloseTo(total+7);
});

test('B14 e2e: staggered magnet arrivals preserve raw and deferred modified XP across pause',async({page})=>{
  await start(page);await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);for(let i=0;i<200;i++)d.spawnEnemy('hedgehog',300+i*2,0);d.damageEnemies(1e9,'normal');d.spawnPickup('magnet');});
  for(let i=0;i<17;i++){await drain(page);await page.evaluate(()=>window.__ANI_DEBUG__.advance(.1));}
  const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry()),s=await page.evaluate(()=>window.__ANI_DEBUG__.getState());
  expect(s.level).toBe(3);expect(s.deferredXp).toBeGreaterThan(0);
  const xp=t.totals.xp,end=t.minutes.at(-1).endState;
  expect(xp.rawGenerated-xp.rawAbsorbed-end.rawXpOnGround).toBeCloseTo(0);
  expect(xp.modifiedAbsorbed).toBeCloseTo(data.config.baseXp*2+data.config.xpStep+end.xpInLevel+end.deferredXp);
  await drain(page);await page.locator('[data-pause]').click();
  const before=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());await page.waitForTimeout(120);
  expect(await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry())).toEqual(before);
  await page.locator('[data-resume]').click();await page.locator('[data-scene="Pause"]').waitFor({state:'detached'});await page.evaluate(()=>window.__ANI_DEBUG__.advance(2));
  expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().level)).toBe(4);
});

test('B25 e2e: query and setter seeds reproduce minute spawn/drop/choice counters with autopilot',async({page})=>{
  test.setTimeout(120000);
  const runs:any[]=[];
  for(const setter of [false,true]){
    await start(page,319, setter);await page.evaluate(()=>window.__ANI_DEBUG__.autopilot());
    for(let i=0;i<3000;i++){
      const done=await page.evaluate(chunk=>{
        const d=window.__ANI_DEBUG__,s=d.getState();if(s.time>=180-1e-7)return true;
        if(s.scene==='LevelUp')d.chooseUpgrade(0);
        else if(s.scene==='Chest')document.querySelector<HTMLButtonElement>('[data-store]')?.click();
        else d.advance(Math.min(chunk,180-s.time));return false;
      },setter?1:5);if(done)break;
    }
    const t:any=await page.evaluate(()=>window.__ANI_DEBUG__.getTelemetry());expect(t.seed).toBe(319);expect(t.stageSeconds).toBeCloseTo(180);
    runs.push(t.minutes.filter((m:any)=>m.complete).map((m:any)=>({spawn:m.counters.spawn,xp:m.counters.xp,choices:m.counters.choices,level:m.endState.level})));
  }
  expect(runs[0]).toHaveLength(3);expect(runs[1]).toEqual(runs[0]);
  const a=new RunRandom(319),b=new RunRandom(320);expect(Array.from({length:8},a.next)).not.toEqual(Array.from({length:8},b.next));
});

for(const [label,size] of Object.entries({desktop:{width:1280,height:720},mobile:{width:390,height:844}}))test(`B19 e2e: ${label} boss and pickup arrows avoid HUD in every direction`,async({page})=>{
  await page.setViewportSize(size);await start(page);
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);d.setElapsed(900);d.advance(.02);d.spawnPickup('heal');d.spawnPickup('magnet');});
  for(const [x,y] of [[2400,2400],[-2400,2400],[2400,-2400],[-2400,-2400],[0,2400],[2400,0]]){
    await page.evaluate(({x,y})=>{window.__ANI_DEBUG__.movePlayer(x,y);window.__ANI_DEBUG__.advance(0);},{x,y});
    const arrow=page.locator('.boss-direction');await expect(arrow).toBeVisible();
    await expect.poll(()=>page.evaluate(()=>{const a=document.querySelector('.boss-direction')!.getBoundingClientRect();return Array.from(document.querySelectorAll<HTMLElement>('.hud .hp,.hud .xp-row,.hud [data-equipment],.hud [data-pause],.hud .run-row,.hud .boss-hud,.hud .hud-bottom')).filter(e=>e.getClientRects().length).every(e=>{const b=e.getBoundingClientRect();return a.right<=b.left||a.left>=b.right||a.bottom<=b.top||a.top>=b.bottom;});})).toBe(true);
    for(const box of await page.locator('.pickup-directions > span').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom};}))){expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.right).toBeLessThanOrEqual(size.width);expect(box.bottom).toBeLessThanOrEqual(size.height);}
    await expect.poll(async()=>(await page.locator('.danger-arrow').boundingBox())?.width ?? 0).toBeGreaterThanOrEqual(28);await expect(arrow).toContainText('보스');
    await expect.poll(()=>page.evaluate(()=>{const boss=document.querySelector('.boss-direction'),pickup=document.querySelector('.pickup-direction');return !!boss && !!pickup && Number(getComputedStyle(boss).zIndex)>Number(getComputedStyle(pickup).zIndex);})).toBe(true);
    if(x===2400 && y===2400)await page.screenshot({path:`test-results/fix-r2/${label}-boss-direction.png`});
  }
});

test('B22 e2e: bosses and elites use the R6 short white tint, flashes can be disabled',async({page})=>{
  await start(page);
  for(const role of ['boss','elite'] as const){
    await page.evaluate(role=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9,role,150,0);d.damageEnemies(1);d.advance(0);},role);
    const e=await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails[0]);expect(e.flash).toBe(.07);expect(e.tintFill).toBe(true);expect(e.tint).toBe(0xffffff);
    if(role==='boss')await page.screenshot({path:'test-results/fix-r2/desktop-boss-hit.png'});
    await page.evaluate(()=>window.__ANI_DEBUG__.advance(.0834));expect((await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails[0])).flash).toBe(0);
  }
  await page.locator('[data-pause]').click();await page.locator('[data-settings]').click();await page.getByLabel('피격 플래시',{exact:true}).uncheck();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.advance(.12);d.damageEnemies(1);d.advance(0);});expect((await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails[0])).tintFill).toBe(false);expect((await page.evaluate(()=>window.__ANI_DEBUG__.getState().enemyDetails[0])).tint).toBe(0xffc9a0);
});

test('B24 / luck e2e: four mobile cards fit 390x844 and all icons are decoded at insertion',async({page})=>{
  await page.setViewportSize({width:390,height:844});await start(page);
  // Maximum luck plus a fixed successful roll exercises the real fourth-card path.
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1e9);for(let i=0;i<4;i++)d.givePassive('bell');});
  // Find a seed whose first roll is below the configured fourth-card probability.
  const seed=Array.from({length:100},(_,i)=>i).find(i=>new RunRandom(i).next()<.1)!;
  await page.evaluate(seed=>{const d=window.__ANI_DEBUG__;d.setSeed(seed);
    (window as any).__iconInsertions=[];
    const observer=new MutationObserver(()=>{const cards=document.querySelectorAll<HTMLImageElement>('.levelup .upgrade-icon');if(cards.length){(window as any).__iconInsertions.push(Array.from(cards).every(i=>i.complete && i.naturalWidth>0));observer.disconnect();}});
    observer.observe(document.querySelector('#ui')!,{subtree:true,childList:true});d.levelUp();
  },seed);
  await expect(page.locator('.upgrade-card')).toHaveCount(4);expect(await page.evaluate(()=>(window as any).__iconInsertions)).toEqual([true]);
  const card=await page.locator('.levelup .modal-card').boundingBox();expect(card!.y).toBeGreaterThanOrEqual(0);expect(card!.y+card!.height).toBeLessThanOrEqual(844);
  for(const box of await page.locator('[data-upgrade], [data-reroll], [data-skip]').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom};}))){expect(box.x).toBeGreaterThanOrEqual(0);expect(box.right).toBeLessThanOrEqual(390);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.bottom).toBeLessThanOrEqual(844);}
  await page.screenshot({path:'test-results/fix-r2/mobile-four-cards.png'});await page.locator('[data-upgrade="3"]').click();
});

test('B02 e2e: evolved aura/orbit/boomerang consume radius, shared hit interval and damage bonuses correctly',async({page})=>{
  await start(page);
  const results=await page.evaluate(definitions=>{
    const d=window.__ANI_DEBUG__,out=[];
    for(const id of ['puddle','bubble_ball','glitter_string']){
      const w=definitions.find(w=>w.id===id)!,evo=w.evolution!;
      d.setElapsed(0);d.resetBuild();d.trainingTarget(1e9,'normal',id==='bubble_ball'?125:105,0);
      for(let i=0;i<6;i++)d.giveWeapon(id);d.givePassive(evo.passiveId);
      // Exercise the configured conversion with nonzero amount, duration and speed bonuses.
      for(const p of ['pocket','picnic','pad'])for(let i=0;i<4;i++)d.givePassive(p);
      d.setElapsed(300);d.evolve(id);d.setElapsed(0);
      const stats=d.getState().playerStats!,b=evo.bonusDamageScaling ?? {};
      const expected=evo.stats.damage*(1+(b.amount ?? 0)*stats.amount+(b.duration ?? 0)*(stats.duration-1)+(b.projectileSpeed ?? 0)*(stats.projectileSpeed-1));
      // R6 widened orbit: put the target on the configured orbit, outside the new inner gap.
      if(id==='puddle')d.trainingTarget(1e9,'normal',evo.stats.range*Math.sqrt(stats.area),0);
      const before:any=d.getTelemetry()!.totals.weapons[id];const beforeDamage=before?.evolved?.effectiveDamage ?? 0,beforeHits=before?.evolved?.hits ?? 0;
      d.advance(1/60);const first:any=d.getTelemetry()!.totals.weapons[id];const damage=(first?.evolved?.effectiveDamage ?? 0)-beforeDamage;
      d.advance(.35);const next:any=d.getTelemetry()!.totals.weapons[id];
      const hits=(next?.evolved?.hits ?? 0)-beforeHits;
      if(id==='bubble_ball'){d.advance(.1);}
      if(id==='glitter_string')d.advance(.5);
      const final:any=d.getTelemetry()!.totals.weapons[id];
      out.push({id,expected,damage,hits,finalHits:(final?.evolved?.hits ?? 0)-beforeHits,finalDamage:(final?.evolved?.effectiveDamage ?? 0)-beforeDamage,solo:final?.evolved?.soloRepeatHits ?? 0});
    }
    return out;
  },data.weapons);
  for(const r of results){expect(r.finalDamage).toBeGreaterThan(0);expect(r.finalDamage/r.expected).toBeCloseTo(r.finalHits);expect(r.solo).toBe(0);if(r.id!=='glitter_string'){expect(r.damage).toBeCloseTo(r.expected);expect(r.hits).toBe(1);}if(r.id==='bubble_ball')expect(r.finalHits).toBe(2);}
});
