import {test,expect,type Page} from '@playwright/test';
import {data,validateData} from '../src/data';

async function start(page:Page,difficulty='normal'){
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch();let body=await response.text();
    body=body.replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');
    await route.fulfill({response,body});
  });
  await page.goto('/?debug=1&seed=101');
  await page.getByTestId('start').click();await page.getByTestId('play').click();
  await page.locator(`[data-difficulty="${difficulty}"]`).click();
  await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());
  await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
}

for(const difficulty of ['relaxed','normal','challenge'])test(`R5 first elite: ${difficulty} HP, view bounds, second elite and boss unchanged`,async({page})=>{
  await start(page,difficulty);
  const result=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),p=g.player;
    g.enemies.pool.clear();
    const elite=g.progression.data.enemies.find((e:any)=>e.role==='elite'),boss=g.progression.data.enemies.find((e:any)=>e.role==='boss');
    g.spawner.spawn(p,1280,720,undefined,'timer');
    const first=g.spawner.spawn(p,1280,720,elite.id,'event');
    const second=g.spawner.spawn(p,1280,720,elite.id,'event');
    const b=g.spawner.spawn(p,1280,720,boss.id,'boss');
    const d=g.difficulty;
    return {first:{hp:first.hp,max:first.maxHp,distance:Math.hypot(first.x-p.x,first.y-p.y),dx:Math.abs(first.x-p.x),dy:Math.abs(first.y-p.y)},catchUp:first.catchUpXp,secondCatchUp:second.catchUpXp,second:second.hp,secondDistance:Math.hypot(second.x-p.x,second.y-p.y),secondX:Math.abs(second.x-p.x),secondY:Math.abs(second.y-p.y),expected:elite.hp*d.enemyHpMultiplier,boss:b.hp,expectedBoss:boss.hp*(d.bossHpMultiplier??d.enemyHpMultiplier)};
  });
  expect(result.first.hp).toBeCloseTo(result.expected*.7);expect(result.first.max).toBeCloseTo(result.expected*.7);
  expect(result.first.distance).toBeGreaterThanOrEqual(360);expect(result.first.distance).toBeLessThanOrEqual(460);
  expect(result.first.dx).toBeLessThanOrEqual(592);expect(result.first.dy).toBeLessThanOrEqual(312);
  expect(result.second).toBe(result.expected);expect(result.secondX>640+36 || result.secondY>360+36).toBe(true);
  expect(result.boss).toBe(result.expectedBoss);expect(result.catchUp).toBe(difficulty==='normal'?250:0);expect(result.secondCatchUp).toBe(0);
});

test('R5 first elite: retry resets first-spawn state and portrait fits inside the view',async({page})=>{
  await start(page);
  const sample=()=>page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),p=g.player;
    const elite=g.progression.data.enemies.find((e:any)=>e.role==='elite');
    return [390,1280].map(width=>{
      const e=g.spawner.spawn(p,width,844,elite.id,'event');
      return {hp:e.hp,base:elite.hp*g.difficulty.enemyHpMultiplier,dx:Math.abs(e.x-p.x),dy:Math.abs(e.y-p.y)};
    });
  });
  const a=await sample();expect(a[0].hp).toBeCloseTo(a[0].base*.7);expect(a[0].dx).toBeLessThanOrEqual(147);expect(a[0].dy).toBeLessThanOrEqual(374);expect(a[1].hp).toBe(a[1].base);
  await page.evaluate(()=>(window as any).__GAME.scene.getScene('Game').finish(false));
  await page.getByTestId('retry').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
  const b=await sample();expect(b[0].hp).toBeCloseTo(b[0].base*.7);expect(b[1].hp).toBe(b[1].base);
});

test('R5 chest drift: six-second threshold, 60px/s, only chests, pooled and queued ages, boss clock',async({page})=>{
  await start(page);
  const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),p=g.player,pk=g.pickups;
    pk.pool.clear();pk.pending.length=0;pk.collect=()=>false;
    pk.drop('chest',p.x+1000,p.y);pk.drop('heal',p.x+1000,p.y);
    const chest=pk.pool.items.find((v:any)=>v.active&&v.kind==='chest'),heal=pk.pool.items.find((v:any)=>v.active&&v.kind==='heal');
    const x=chest.x;
    pk.update(p,5.9);const before=chest.x;pk.update(p,.2);const crossing=chest.x;pk.update(p,1);const after=chest.x;
    const marker=pk.directions(p,1280,720).some((v:any)=>v.kind==='chest');
    const sprite=chest.sprite.x,label=chest.label.x;
    pk.pool.release(chest);pk.drop('chest',p.x+1000,p.y);const reused=pk.pool.items.find((v:any)=>v.active&&v.kind==='chest');
    pk.update(p,1);const reuse=reused.x;
    while(pk.pool.count<pk.pool.capacity)pk.drop('heal',p.x+2000,p.y);
    pk.drop('chest',p.x+1000,p.y);pk.update(p,7);
    pk.pool.release(reused);pk.update(p,1);
    const queued=pk.pool.items.find((v:any)=>v.active&&v.kind==='chest');
    const queuedX=queued.x;
    // Stage time freezes for bosses, but pickup updates still receive active dt.
    g.spawner.stopped=true;g.weapons.update=()=>{};g.enemies.pool.clear();g.bossStarted=true;
    window.__ANI_DEBUG__.advance(1);const bossMove=queuedX-queued.x;
    return {x,before,crossing,after,heal:heal.x,marker,sprite,label,reuse,queuedX,bossMove};
  });
  expect(r.before).toBe(r.x);expect(r.x-r.crossing).toBeCloseTo(6,6);expect(r.crossing-r.after).toBeCloseTo(60,6);
  expect(r.heal).toBe(r.x);expect(r.marker).toBe(true);expect(r.sprite).toBe(r.after);expect(r.label).toBe(r.after);
  expect(r.reuse).toBe(r.x);expect(r.x-r.queuedX).toBeCloseTo(60,6);expect(r.bossMove).toBeCloseTo(60,6);
});

for(const difficulty of ['relaxed','normal','challenge'])test(`R5 drift radius: ${difficulty} exact boundary and 360s cutoff`,async({page})=>{
  await start(page,difficulty);
  const radius=difficulty==='challenge'?600:420;
  const r=await page.evaluate(radius=>{
    const g=(window as any).__GAME.scene.getScene('Game'),p=g.player,d=window.__ANI_DEBUG__;
    g.spawner.stopped=true;g.weapons.update=()=>{};g.gems.pool.clear();
    g.gems.drop(p.x+radius,p.y,1);g.gems.drop(p.x+radius+1,p.y,1);
    const [edge,outside]=g.gems.pool.items.filter((v:any)=>v.active);
    g.elapsed=358;d.advance(1);const moved=p.x+radius-edge.x,outer=p.x+radius+1-outside.x;
    g.elapsed=360;const x=edge.x;d.advance(1);
    return {moved,outer,after:edge.x-x};
  },radius);
  expect(r.moved).toBeCloseTo(45,5);expect(r.outer).toBe(0);expect(r.after).toBe(0);
});

test('R5 loader: first-elite contract, radius difficulty overrides and legacy scalar',()=>{
  for(const patch of [{hpMultiplier:0},{hpMultiplier:NaN},{spawnDistance:[460,360]},{spawnDistance:[360]},{spawnDistance:[0,460]},{spawnDistance:[360,Infinity]}]){
    const copy=structuredClone(data);Object.assign(copy.config.firstElite!,patch);expect(()=>validateData(copy)).toThrow();
  }
  for(const radius of [{challenge:600},{default:420,typo:600},{default:420,challenge:0},{default:NaN}]){
    const copy=structuredClone(data);copy.config.earlyGemDrift!.radius=radius;expect(()=>validateData(copy)).toThrow();
  }
  for(const patch of [{difficultyId:'typo'},{belowLevel:1},{belowLevel:2.5},{bonus:0}]){const copy=structuredClone(data);Object.assign(copy.config.firstElite!.catchUpXp!,patch);expect(()=>validateData(copy)).toThrow();}
  const legacy=structuredClone(data);delete legacy.config.firstElite;legacy.config.earlyGemDrift!.radius=420;expect(()=>validateData(legacy)).not.toThrow();
});

for(const level of [7,9])test(`R5 normal low-growth first elite: level ${level}, one-time raw XP and collection through gems`,async({page})=>{
  await start(page,'normal');
  const r=await page.evaluate(level=>{
    const g=(window as any).__GAME.scene.getScene('Game'),p=g.player;
    g.enemies.pool.clear();g.gems.pool.clear();g.spawner.stopped=true;g.weapons.update=()=>{};g.progression.level=level;
    const elite=g.progression.data.enemies.find((e:any)=>e.role==='elite');
    const first=g.spawner.spawn(p,1280,720,elite.id,'event'),bonus=first.catchUpXp;
    const second=g.spawner.spawn(p,1280,720,elite.id,'event').catchUpXp;
    g.combat.damage(first,first.hp,'debug');
    window.__ANI_DEBUG__.advance(1/60);
    const t=window.__ANI_DEBUG__.getTelemetry() as any;
    return {bonus,second,generated:t.totals.xp.rawGenerated,absorbed:t.totals.xp.rawAbsorbed,ground:g.gems.rawDropped-g.gems.rawCollected,events:t.events.filter((e:any)=>e.type==='firstEliteCatchUp').length};
  },level);
  const bonus=level<9?250:0;
  expect(r.bonus).toBe(bonus);expect(r.second).toBe(0);expect(r.generated).toBe(30+bonus);expect(r.absorbed).toBe(bonus);expect(r.ground).toBe(30);expect(r.events).toBe(bonus?1:0);
});
