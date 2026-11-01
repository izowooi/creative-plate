import { test, expect, type Page } from '@playwright/test';
import { data, validateData } from '../src/data';
import { Progression } from '../src/systems/Progression';
import { RunRandom } from '../src/systems/Random';

async function start(page:Page,difficulty='challenge') {
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch();
    const body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');
    await route.fulfill({response,body});
  });
  await page.goto('/?debug=1&seed=101');
  await page.getByTestId('start').click();await page.getByTestId('play').click();
  await page.locator(`[data-difficulty="${difficulty}"]`).click();
  await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());
  await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
}

test('R4 B26: third weapon offer survives rerolls and bans without duplicates',()=>{
  for(const seed of [101,102,103,104]){
    const p=new Progression(data,data.characters[0],data.stages[0].rules,[],new RunRandom(seed).next);
    p.giveWeapon('popcorn');p.level=5;p.pending=1;
    for(let roll=0,previous:string[]=[];roll<10;roll++){
      const cards=p.candidates(previous),fresh=cards.filter(c=>c.kind==='weapon' && !p.weapons.some(w=>w.data.id===c.id));
      expect(fresh.some(c=>c.recommended==='새 무기 추천')).toBe(true);
      expect(new Set(cards.map(c=>c.id)).size).toBe(cards.length);
      if(!roll)expect(cards[0].recommended).toBe('시작 무기 추천');
      previous=cards.map(c=>c.id);
      p.banished.add(fresh[0].id);
      if(p.banished.size>=data.weapons.length-3)p.banished.clear();
    }
    p.giveWeapon('cloud_nest');expect(p.candidates().some(c=>c.recommended==='새 무기 추천')).toBe(false);
  }
});

for(const difficulty of ['relaxed','normal','challenge'])test(`R4 B26/B37: ${difficulty} R6 cap at 300, 315, 330, 345, 360 seconds`,async({page})=>{
  await start(page,difficulty);
  const results=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__;
    g.spawner.fired=new Set(g.progression.data.waves.flatMap((w:any)=>(w.events??[]).map((_:any,i:number)=>`${w.minute}:${i}`)));
    return [299.99,300,315,330,345,359.99,360].map(time=>{
      g.enemies.pool.clear();d.spawnEnemies(g.enemies.pool.capacity,600,1e9);
      const initial=g.progression.data.config.earlySoftCap.maxAlive[g.difficulty.id] ?? g.progression.data.config.earlySoftCap.maxAlive.default;
      const limit=Math.floor(initial+(g.enemies.pool.capacity-initial)*Math.max(0,Math.min(1,(time-300)/60))+1e-8);
      for(const e of g.enemies.pool.items.filter((e:any)=>e.active).slice(limit-1))g.enemies.pool.release(e);
      g.spawner.clock=0;g.spawner.update(1/60,time,g.player,1280,720);
      const filled=g.enemies.pool.count;g.spawner.update(10,time,g.player,1280,720);
      return {time,filled,held:g.enemies.pool.count};
    });
  });
  const limits=data.config.earlySoftCap!.maxAlive as Record<string,number>,initial=limits[difficulty] ?? limits.default,capacity=data.config.maxEnemies;
  expect(results.map(r=>r.filled)).toEqual(results.map(r=>Math.floor(initial+(capacity-initial)*Math.max(0,Math.min(1,(r.time-300)/60))+1e-8)));
  expect(results.every(r=>r.filled===r.held)).toBe(true);
});

test('R4 B26: 45px/s drift radius, exact cutoff, old-first after pool reuse, XP conserved on merge',async({page})=>{
  await start(page,'normal');
  const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game'),d=window.__ANI_DEBUG__,p=g.player;
    g.spawner.stopped=true;g.weapons.update=()=>{};g.gems.pool.clear();
    g.gems.drop(p.x+300,p.y,1);g.gems.drop(p.x+421,p.y,3);g.gems.drop(p.x+420,p.y,1);
    const [inside,outside,edge]=g.gems.pool.items.filter((b:any)=>b.active);
    g.elapsed=358;d.advance(1);const drift=p.x+300-inside.x,outer=p.x+421-outside.x,boundary=p.x+420-edge.x;
    g.elapsed=360;const x=inside.x;d.advance(1);const after=inside.x-x;
    g.gems.pool.clear();g.gems.drop(p.x,p.y,1);g.gems.drop(p.x,p.y,3);

    g.gems.pool.release(g.gems.pool.items.find((b:any)=>b.active && b.value===1));g.gems.drop(p.x,p.y,10);
    const order:number[]=[];g.gems.onCollect=(xp:number)=>order.push(xp);
    for(const b of g.gems.pool.items)if(b.active){b.attracted=true;b.batch=b.order;}
    g.gems.update(1/60,p,1280,720,85,g.progression.data.config.earlyGemDrift);
    g.gems.pool.clear();g.gems.drop(p.x+1000,p.y,1);g.gems.drop(p.x+1001,p.y,3);
    const oldest=Math.min(...g.gems.pool.items.filter((b:any)=>b.active).map((b:any)=>b.order));
    g.gems.update(1,p,1280,720,85);const merged=g.gems.pool.items.filter((b:any)=>b.active);
    return {drift,outer,boundary,after,order,oldest,merged:merged.map((b:any)=>({value:b.value,order:b.order}))};
  });
  expect(r.drift).toBeCloseTo(45,5);expect(r.outer).toBe(0);expect(r.boundary).toBeCloseTo(45,5);expect(r.after).toBe(0);expect(r.order).toEqual([3,10].map(x=>x*(data.stages[0].rules.difficultyOptions.find(d=>d.id==='normal')!.xpMultiplier ?? 1)));
  expect(r.merged).toHaveLength(1);expect(r.merged[0].value).toBe(4);expect(r.merged[0].order).toBe(r.oldest);
});

test('R4 loader: rejects invalid difficulty caps, release times and drift settings',()=>{
  for(const cap of [{maxAlive:{default:160,challenge:0}},{maxAlive:{challenge:130}},{maxAlive:{default:160,typo:130}},{releaseUntilSeconds:300},{releaseUntilSeconds:299}]){
    const copy=structuredClone(data);Object.assign(copy.config.earlySoftCap!,cap);expect(()=>validateData(copy)).toThrow();
  }
  for(const patch of [{radius:0},{speed:-1},{untilSeconds:NaN}]){
    const copy=structuredClone(data);Object.assign(copy.config.earlyGemDrift!,patch);expect(()=>validateData(copy)).toThrow();
  }
  const legacy=structuredClone(data);legacy.config.earlySoftCap={untilSeconds:360,maxAlive:160};expect(()=>validateData(legacy)).not.toThrow();
});

test('R4 S4: mobile lock labels, opaque title and debug clears boss badge',async({page})=>{
  await page.setViewportSize({width:390,height:844});await start(page);
  expect(await page.locator('.hp').evaluate(e=>getComputedStyle(e).backgroundColor)).toBe('rgb(22, 50, 55)');
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setElapsed(900);d.advance(1/60);d.movePlayer(3000,3000);});
  await expect(page.locator('.boss-direction')).toBeVisible();
  const a=await page.locator('.boss-direction').boundingBox(),b=await page.locator('.debug').boundingBox();
  expect(a && b && a.x<b.x+b.width && a.x+a.width>b.x && a.y<b.y+b.height && a.y+a.height>b.y).toBe(false);
  await page.screenshot({path:'test-results/fix-r4/mobile-boss.png'});
  await page.goto('/?debug=1');await page.getByTestId('start').click();
  expect(await page.locator('.character strong').first().evaluate(e=>({wordBreak:getComputedStyle(e).wordBreak,wrap:getComputedStyle(e).overflowWrap}))).toEqual({wordBreak:'keep-all',wrap:'normal'});
  await page.screenshot({path:'test-results/fix-r4/mobile-character-select.png'});
});
