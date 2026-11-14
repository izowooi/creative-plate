import { test, expect, type Page } from '@playwright/test';
const shots='test-results/fix-orientation';
async function boot(page:Page){
  await page.route('**/assets/index-*.js',async route=>{const response=await route.fetch();const body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response,body});});
  await page.goto('/?debug=1&seed=101');await page.getByTestId('start').waitFor();
}
async function start(page:Page){await boot(page);await page.getByTestId('start').click();await page.getByTestId('play').click();await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());await page.getByTestId('depart').click();await page.locator('.hud').waitFor();}
async function shot(page:Page,name:string){await page.evaluate(()=>Promise.all(Array.from(document.images).map(i=>i.decode().catch(()=>{}))));await page.screenshot({path:`${shots}/${name}.png`});}
async function fourCards(page:Page){
  await page.evaluate(()=>{for(let i=0;i<9;i++)window.__ANI_DEBUG__.givePassive('bell');});
  for(let i=0;i<70;i++){
    await page.evaluate(()=>window.__ANI_DEBUG__.levelUp());await page.locator('.levelup').waitFor();
    if(await page.locator('[data-upgrade]').count()===4)return;
    await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.locator('.levelup').waitFor({state:'detached'});
  }
  throw new Error('Expected four choices from seeded luck');
}
async function cardsContainText(page:Page){
  const cards=page.locator('[data-upgrade]');
  for(let i=0;i<await cards.count();i++){
    const card=cards.nth(i);await card.scrollIntoViewIfNeeded();
    expect(await card.evaluate(button=>{
      const r=button.getBoundingClientRect(),copy=button.querySelector('.upgrade-copy')!.getBoundingClientRect();
      const texts=Array.from(button.querySelectorAll('.upgrade-copy>*')).map(e=>e.getBoundingClientRect());
      return copy.top>=r.top && copy.bottom<=r.bottom+1 && button.scrollHeight<=button.clientHeight+1 && texts.every((t,i)=>!i || t.top>=texts[i-1].bottom-1);
    })).toBe(true);
    await expect(card).toBeInViewport();
  }
}
for(const size of [{width:360,height:740},{width:740,height:360}])for(const count of [3,4])test(`O-1 content fits every ${count}-card choice at 200% ${size.width}`,async({page})=>{
  await page.setViewportSize(size);await start(page);await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  if(count===4)await fourCards(page);else await page.evaluate(()=>window.__ANI_DEBUG__.levelUp());
  await page.locator('.levelup').waitFor();await expect(page.locator('[data-upgrade]')).toHaveCount(count);await cardsContainText(page);
  await page.locator('.choice-content').evaluate(e=>e.scrollTop=0);await shot(page,`${size.width}x${size.height}-200-levelup${count}`);
  await page.locator('[data-upgrade]').last().click();await expect(page.locator('.levelup')).toHaveCount(0);
});
for(const size of [{width:390,height:844},{width:844,height:390},{width:1280,height:720}])test(`one pause button and second-finger HUD taps ${size.width}`,async({browser})=>{
  const context=await browser.newContext({hasTouch:true,viewport:size});const page=await context.newPage();await start(page);
  await expect(page.locator('.hud button[aria-label="일시정지"]')).toHaveCount(1);
  const pause=page.locator('[data-pause]'),r=(await pause.boundingBox())!;expect(r.x).toBeGreaterThan(size.width-100);if(size.width<size.height)expect(r.y).toBe(size.height-60);
  if(size.width>=size.height)expect(r.y).toBeLessThan(80);
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.storedChest=true;g.hudCalls={pause:0,chest:0};for(const [method,key] of [['pauseGame','pause'],['openChest','chest']]){const original=g[method].bind(g);g[method]=()=>{g.hudCalls[key]++;return original();};}g.scene.get('HUD').update(0,200);});
  await shot(page,`${size.width}x${size.height}-hud`);
  const cdp=await context.newCDPSession(page);
  const touch=(type:string,points:{x:number;y:number;id:number}[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(p=>({...p,radiusX:1,radiusY:1,force:1}))});
  const finger={x:100,y:size.height-100,id:1};
  for(const selector of ['[data-pause]','[data-chest]']){
    await touch('touchStart',[finger]);const held={...finger,x:134};await touch('touchMove',[held]);
    expect(await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.movement.update();return g.movement.direction.x;})).toBeGreaterThan(0);
    const b=(await page.locator(selector).boundingBox())!,second={x:b.x+b.width/2,y:b.y+b.height/2,id:2};
    await touch('touchStart',[held,second]);await touch('touchEnd',[second]);
    await expect(page.locator(selector==='[data-pause]'?'.pause':'.chest')).toBeVisible();
    expect(await page.evaluate(()=>(window as any).__GAME.scene.getScene('Game').movement.direction.length())).toBe(0);
    await touch('touchEnd',[]);
    if(selector==='[data-pause]'){await page.locator('[data-resume]').click();await expect(page.locator('.pause')).toHaveCount(0);}
    else await page.locator('[data-store]').click();
  }
  // A native mouse click must not run both release and compatibility-click paths.
  await pause.click();await expect(page.locator('.pause')).toBeVisible();await page.locator('[data-resume]').click();
  await pause.focus();await page.keyboard.press('Enter');await expect(page.locator('.pause')).toBeVisible();
  expect(await page.evaluate(()=>(window as any).__GAME.scene.getScene('Game').hudCalls)).toEqual({pause:3,chest:1});
  await context.close();
});
for(const size of [{width:360,height:740},{width:390,height:844},{width:430,height:932},{width:390,height:400},{width:740,height:360}])test(`O-4/O-9 sprite floors preserve collision and camera ${size.width}x${size.height}`,async({page},info)=>{
  await page.setViewportSize(size);await start(page);
  const measure=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');window.__ANI_DEBUG__.spawnEnemies(8);return {player:g.player.sprite.displayHeight*g.view.zoom,radius:g.player.radius,area:g.view.worldWidth*g.view.worldHeight,enemies:g.enemies.pool.items.filter((e:any)=>e.active).map((e:any)=>({px:e.sprite.displayHeight*g.view.zoom,radius:e.radius,baseRadius:e.data.radius}))};});
  expect(measure.player).toBeGreaterThanOrEqual(43.99);expect(measure.radius).toBe(16);expect(measure.area).toBeCloseTo(921600,4);expect(measure.enemies.length).toBeGreaterThan(0);for(const e of measure.enemies){expect(e.px).toBeGreaterThanOrEqual(33.99);expect(e.radius).toBe(e.baseRadius);}
  const hurt=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');window.__ANI_DEBUG__.damagePlayer(1);g.update(0,0);return g.player.sprite.displayHeight*g.view.zoom;});expect(hurt).toBeGreaterThanOrEqual(43.99);
  await info.attach('sprite-measurement',{body:JSON.stringify({viewport:size,...measure}),contentType:'application/json'});
});
test('O-3 portrait title centers seven larger friends over picnic props',async({page})=>{
  await page.setViewportSize({width:390,height:844});await boot(page);await expect(page.locator('.title-friend')).toHaveCount(7);
  const r=(await page.locator('.title-friends').boundingBox())!;expect(r.height).toBeGreaterThan(190);expect(r.y+r.height/2).toBeGreaterThan(300);expect(r.y+r.height/2).toBeLessThan(450);
  expect(await page.locator('.title-scene').evaluate(e=>getComputedStyle(e,'::before').backgroundImage)).toContain('deco_picnic');await shot(page,'390x844-title');
});
test('O-5/O-6/O-7 short landscape shows scroll guidance and useful panel heights',async({page})=>{
  await page.setViewportSize({width:740,height:360});await boot(page);
  for(const selector of ['[data-settings]','[data-codex]']){
    await page.locator(selector).click();await page.locator('.modal-card').waitFor();await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>undefined))));const pane=page.locator(selector==='[data-settings]'?'.settings-content':'.codex-list');expect((await pane.boundingBox())!.height).toBeGreaterThanOrEqual(235);
    if(selector==='[data-codex]')expect((await page.locator('.codex-detail').boundingBox())!.height).toBeGreaterThanOrEqual(235);
    await page.locator('.category-nav button').last().scrollIntoViewIfNeeded();await expect(page.locator('.category-nav button').last()).toBeInViewport();await page.locator('[data-close]').click();
  }
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.evaluate(()=>window.__ANI_DEBUG__.setManualStep());await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await fourCards(page);await expect(page.locator('.scroll-hint')).toBeVisible();await shot(page,'740x360-levelup4');await cardsContainText(page);await page.locator('[data-upgrade]').last().click();
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.storedChest=true;g.openChest();});await page.locator('[data-open]').click();
  await page.keyboard.press('Space');const reward=(await page.locator('.chest-rewards').boundingBox())!,body=(await page.locator('.chest-show').boundingBox())!;expect(reward.y).toBeGreaterThanOrEqual(body.y);expect(reward.y+reward.height).toBeLessThanOrEqual(body.y+body.height+1);await expect(page.locator('[data-claim]')).toBeInViewport();await shot(page,'740x360-chest-open');
});
test('O-8 200% stage heading keeps Korean words together',async({page})=>{
  await page.setViewportSize({width:360,height:740});await boot(page);await page.evaluate(()=>document.documentElement.style.fontSize='32px');await page.getByTestId('start').click();await page.getByTestId('play').click();
  const heading=page.locator('.stage-select h1');expect(await heading.evaluate(e=>{const text=e.firstChild!,value=text.textContent!,rects=[];for(let i=0;i<value.length;i++){const range=document.createRange();range.setStart(text,i);range.setEnd(text,i+1);rects.push(range.getBoundingClientRect().y);}return rects[0]===rects[1] && rects[3]===rects[4];})).toBe(true);expect(await page.locator('.stage-preview').evaluate(e=>{const r=e.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(e);const text=range.getBoundingClientRect();return text.top>=r.top && text.bottom<=r.bottom && text.left>=r.left && text.right<=r.right;})).toBe(true);await shot(page,'360x740-200-stage');
});
test('O-11 landscape boss bar clears equipment and sprite floors survive rotation',async({page})=>{
  await page.setViewportSize({width:390,height:844});await start(page);await page.evaluate(()=>window.__ANI_DEBUG__.spawnEnemies(5));
  await page.setViewportSize({width:740,height:360});await expect(page.locator('html')).toHaveAttribute('data-layout','phone-landscape');expect(await page.locator('canvas').evaluate(e=>[e.width,e.height])).toEqual([740,360]);await page.locator('[data-resume]').click();
  const sizes=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');return [g.player.sprite.displayHeight*g.view.zoom,...g.enemies.pool.items.filter((e:any)=>e.active).map((e:any)=>e.sprite.displayHeight*g.view.zoom)];});expect(sizes[0]).toBeGreaterThanOrEqual(43.99);expect(sizes.slice(1).every(s=>s>=33.99)).toBe(true);
  await page.evaluate(()=>{window.__ANI_DEBUG__.setElapsed(900);window.__ANI_DEBUG__.advance(1/60);(window as any).__GAME.scene.getScene('HUD').update(0,200);});await expect(page.locator('.boss-hud')).toBeVisible();
  const equipment=(await page.locator('[data-equipment]').boundingBox())!,boss=(await page.locator('.boss-hud').boundingBox())!;expect(boss.x).toBeGreaterThanOrEqual(equipment.x+equipment.width+8);await shot(page,'740x360-boss-hud');
});
