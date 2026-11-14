import {test,expect,type Page} from '@playwright/test';
import {readFileSync} from 'node:fs';
const sheets=JSON.parse(readFileSync(new URL('../public/assets/anim/anim.json',import.meta.url),'utf8'));

async function start(page:Page,character='anni'){
  await page.route('**/assets/index-*.js',async route=>{
    const response=await route.fetch(),body=(await response.text()).replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');
    await route.fulfill({response,body});
  });
  await page.goto('/?debug=1&seed=101');await page.getByTestId('start').click();
  await page.evaluate(()=>window.__ANI_DEBUG__.unlockAll());await page.locator(`[data-character="${character}"]`).click();
  await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__,g=(window as any).__GAME.scene.getScene('Game');d.setInvincible();d.resetBuild();g.spawner.stopped=true;g.enemies.pool.clear();});
}
async function player(page:Page){return page.evaluate(()=>{
  const g=(window as any).__GAME.scene.getScene('Game'),s=g.player.sprite;
  return {key:s.texture.key,frame:s.frame.name,playing:s.anims.isPlaying,height:s.displayHeight,rotation:s.rotation,flip:s.flipX,offset:s.y-g.player.y,radius:g.player.radius,rate:s.anims.timeScale};
});}

for(const size of [{width:1280,height:720},{width:390,height:844}])for(const id of ['anni','mongi','blue','mickey','lucy','mao','ari']){
  test(`move sheet / idle / size: ${id} ${size.width}x${size.height}`,async({page})=>{
    await page.setViewportSize(size);await start(page,id);
    const loaded=await page.evaluate(ids=>{
      const game=(window as any).__GAME;
      return ids.map(id=>({id,loaded:game.textures.exists(`move_${id}`),frames:game.anims.get(`move_${id}`)?.frames.length,rate:game.anims.get(`move_${id}`)?.frameRate}));
    },Object.keys(sheets));
    for(const sheet of loaded){expect(sheet.loaded,sheet.id).toBe(true);expect(sheet.frames).toBe(16);expect(sheet.rate).toBeCloseTo(16/1.1);}
    const idle=await player(page);expect(idle.radius).toBe(16);
    const idleKey=id==='ari'?'move_ari':['mongi','blue','mickey'].includes(id)?`character_${id}_side`:`character_${id}_base`;expect(idle.key).toBe(idleKey);
    await page.keyboard.down('ArrowRight');await expect.poll(async()=>(await player(page)).key).toBe(`move_${id}`);
    const moving=await player(page);await expect.poll(async()=>(await player(page)).frame).not.toBe(moving.frame);
    expect(moving.rotation).toBe(0);expect(moving.radius).toBe(idle.radius);
    expect(Math.abs(moving.height-idle.height)/idle.height).toBeLessThanOrEqual(.100001);
    expect(moving.height*await page.evaluate(()=>window.__ANI_DEBUG__.getState().layout.camera.zoom)).toBeGreaterThanOrEqual((size.width===1280?64:44)*(id==='ari'?.5:1));
    expect(moving.flip).toBe(['anni','mongi','blue','mickey','lucy','mao'].includes(id));
    if(id!=='ari')expect(moving.offset).toBe(0);else expect(moving.offset).toBeGreaterThanOrEqual(-11*.5);
    if(id==='anni'){
      await page.evaluate(()=>{for(const [id,x,y]of [['otter',-130,40],['lamb',120,70],['mole',-80,-110],['raccoon',130,-100]] as const)window.__ANI_DEBUG__.spawnEnemy(id,x,y);});
      await page.waitForTimeout(150);await page.screenshot({path:`test-results/move-anim/moving-${size.width}x${size.height}.png`});
    }
    await page.keyboard.up('ArrowRight');await expect.poll(async()=>(await player(page)).key).toBe(idleKey);
    const stopped=await player(page);expect(stopped.playing).toBe(id==='ari');
    if(id==='ari'){await expect.poll(async()=>(await player(page)).frame).not.toBe(stopped.frame);}
    else expect(Math.abs(moving.height-stopped.height)/stopped.height).toBeLessThanOrEqual(.100001);
    // Check opaque character height, not just the transparent frame box, for every pose.
    const heights=await page.evaluate(()=>{
      const g=(window as any).__GAME.scene.getScene('Game'),id=g.progression.character.id,t=g.textures;
      function opaque(frame:any){
        const canvas=document.createElement('canvas');canvas.width=frame.cutWidth;canvas.height=frame.cutHeight;
        const ctx=canvas.getContext('2d')!;ctx.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,0,0,canvas.width,canvas.height);
        const p=ctx.getImageData(0,0,canvas.width,canvas.height).data;let top=canvas.height,bottom=-1;
        for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(p[(y*canvas.width+x)*4+3]>16){top=Math.min(top,y);bottom=y;break;}
        return (bottom-top+1)/canvas.height;
      }
      const base=opaque(t.get(`character_${id}_base`).get()),sheet=t.get(`move_${id}`),a=g.anims.get(`move_${id}`);
      // The animated box height is captured while moving, including padding correction.
      return a.frames.map((f:any)=>opaque(sheet.get(f.textureFrame))/base);
    });
    // For hover, idle already uses the sheet; its nominal static height follows the same viewport rule.
    const nominal=id==='ari'?await page.evaluate(()=>{const v=window.__ANI_DEBUG__.getState().layout;return (v.mode==='desktop'?64:Math.max(64,44/v.camera.zoom))*.5;}):idle.height;
    for(const fraction of heights)expect(Math.abs(fraction*moving.height/nominal-1)).toBeLessThanOrEqual(.1);
  });
}

test('enemy facing follows velocity on either side of camera, holds vertically, random phases and pooled reset',async({page})=>{
  await start(page);
  const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game');g.manualStep=true;
    const species=['otter','mole','boss_capybara'];
    const directions=species.map(id=>{
      window.__ANI_DEBUG__.spawnEnemy(id,180,80);const e=g.enemies.pool.items.find((e:any)=>e.active&&e.data.id===id);
      const radius=e.radius,initial=e.sprite.displayHeight;e.vx=40;e.vy=0;g.enemies.render();
      const right=e.sprite.flipX,height=e.sprite.displayHeight;e.vx=0;g.enemies.render();const heldRight=e.sprite.flipX;
      const flickerHeld=(e.sprite.setData('flippedAt',e.sprite.scene.time.now),e.vx=-40,g.enemies.render(),e.sprite.flipX===right);e.sprite.setData('flippedAt',-1e9);e.x=g.player.x-180;e.vx=-40;g.enemies.render();const left=e.sprite.flipX;e.vx=.01;g.enemies.render();
      return {id,right,heldRight,flickerHeld,left,heldLeft:e.sprite.flipX,radius,afterRadius:e.radius,initial,height};
    });
    g.enemies.pool.clear();for(let i=0;i<24;i++)window.__ANI_DEBUG__.spawnEnemy('otter',80+i*5,50);
    const enemies=g.enemies.pool.items.filter((e:any)=>e.active);for(const e of enemies){e.vx=40;e.vy=0;}g.enemies.render();
    const frames=enemies.map((e:any)=>e.sprite.frame.name),e=enemies[0];
    e.vx=0;g.enemies.render();const idle={key:e.sprite.texture.key,frame:e.sprite.frame.name,playing:e.sprite.anims.isPlaying};
    g.enemies.pool.release(e);const pooled=g.enemies.spawn(g.progression.data.enemies.find((d:any)=>d.id==='mole'),100,30);g.enemies.render();
    return {directions,frames,idle,pooled:{same:e===pooled,playing:pooled.sprite.anims.isPlaying,asset:pooled.sprite.getData('assetKey')}};
  });
  for(const d of r.directions){expect(d.right).toBe(d.id!=='mole');expect(d.left).toBe(d.id==='mole');expect(d.heldRight).toBe(d.right);expect(d.flickerHeld).toBe(true);expect(d.heldLeft).toBe(d.left);expect(d.radius).toBe(d.afterRadius);expect(Math.abs(d.height/d.initial-1)).toBeLessThanOrEqual(.100001);}
  expect(new Set(r.frames).size).toBeGreaterThan(1);expect(r.idle).toEqual({key:'play-atlas',frame:'otter',playing:false});expect(r.pooled).toEqual({same:true,playing:false,asset:'mole'});
  // Exercise the actual simulation velocity as well as renderer direction, including a held dash heading.
  const simulated=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game');g.enemies.pool.clear();window.__ANI_DEBUG__.spawnEnemy('bee',150,0);
    const e=g.enemies.pool.items.find((e:any)=>e.active);e.state='dash';e.stateClock=.6;e.heading=0;
    g.enemies.update(1/60,g.player,1000);g.enemies.render();const right=e.sprite.flipX,vx=e.vx;
    e.sprite.setData('flippedAt',-1e9);e.heading=Math.PI;g.enemies.update(1/60,g.player,1000);g.enemies.render();return {right,vx,left:e.sprite.flipX,leftVx:e.vx};
  });
  expect(simulated.vx).toBeGreaterThan(0);expect(simulated.right).toBe(true);expect(simulated.leftVx).toBeLessThan(0);expect(simulated.left).toBe(false);
});

test('speed clamps, hurt override, player facing hold and offscreen pause/resume',async({page})=>{
  await start(page,'lucy');await page.keyboard.down('ArrowRight');await expect.poll(async()=>(await player(page)).key).toBe('move_lucy');
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.player.stats.moveSpeed=1;});
  await expect.poll(async()=>(await player(page)).rate).toBe(.7);
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.player.stats.moveSpeed=1000;});
  await expect.poll(async()=>(await player(page)).rate).toBe(1.4);
  await page.keyboard.up('ArrowRight');expect((await player(page)).flip).toBe(true);
  await page.keyboard.down('ArrowUp');await expect.poll(async()=>(await player(page)).key).toBe('move_lucy');expect((await player(page)).flip).toBe(true);
  await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');g.manualStep=true;window.__ANI_DEBUG__.damagePlayer(1);g.update(0,0);});
  expect((await player(page)).key).toBe('character_lucy_hurt');expect((await player(page)).playing).toBe(false);
  await page.keyboard.up('ArrowUp');
  const r=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game');window.__ANI_DEBUG__.spawnEnemy('otter',80,0);const e=g.enemies.pool.items.find((e:any)=>e.active);e.vx=30;
    g.enemies.render();const started=e.sprite.anims.isPlaying;e.x=1e5;g.enemies.render();const paused=e.sprite.anims.isPaused,frame=e.sprite.frame.name;
    e.sprite.preUpdate(0,500);const held=e.sprite.frame.name;e.x=g.player.x+80;g.enemies.render();const resumed=e.sprite.anims.isPlaying;
    e.x=1e5;g.enemies.render();g.enemies.pool.release(e);const released=e.sprite.anims.isPlaying;
    const reused=g.enemies.spawn(e.data,g.player.x+80,g.player.y);reused.vx=30;g.enemies.render();
    return {started,paused,frame,held,resumed,released,reused:reused.sprite.anims.isPlaying,reusedKey:reused.sprite.texture.key};
  });
  expect(r.started).toBe(true);expect(r.paused).toBe(true);expect(r.held).toBe(r.frame);expect(r.resumed).toBe(true);expect(r.released).toBe(false);expect(r.reused).toBe(true);expect(r.reusedKey).toBe('move_otter');
});

for(const id of ['anni','ari'])test(`reducedMotion stops sheets and procedural motion: ${id}`,async({page})=>{
  await start(page,id);await page.keyboard.press('Escape');await page.locator('[data-settings]').click();
  await page.getByLabel('동작 줄이기',{exact:true}).check();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();
  await page.keyboard.down('ArrowRight');await expect.poll(async()=>(await player(page)).key).toBe(`character_${id}_base`);
  expect(await player(page)).toMatchObject({playing:false,rotation:0,offset:0});
  const r=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');window.__ANI_DEBUG__.spawnEnemy('bee',100,0);const e=g.enemies.pool.items.find((e:any)=>e.active);e.vx=40;g.enemies.render();return {playing:e.sprite.anims.isPlaying,key:e.sprite.texture.key,offset:e.sprite.y-e.y,rotation:e.sprite.rotation};});
  expect(r).toMatchObject({playing:false,key:'play-atlas',offset:0,rotation:0});await page.keyboard.up('ArrowRight');
});

for(const failure of ['network','invalid-sheet'])test(`optional movement assets fall back after ${failure}`,async({page})=>{
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/anim/{anni,otter}_move.webp*',async route=>{
    if(failure==='network')await route.abort();
    else await route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABpfZFQAAAAABJRU5ErkJggg==','base64')});
  });
  await start(page);await page.keyboard.down('ArrowRight');await page.waitForTimeout(200);
  const p=await player(page);expect(p.key).toBe('character_anni_base');expect(p.playing).toBe(false);
  const enemy=await page.evaluate(()=>{const g=(window as any).__GAME.scene.getScene('Game');window.__ANI_DEBUG__.spawnEnemy('otter',150,0);const e=g.enemies.pool.items.find((e:any)=>e.active);e.vx=40;g.enemies.render();return {key:e.sprite.texture.key,playing:e.sprite.anims.isPlaying};});
  expect(enemy).toEqual({key:'play-atlas',playing:false});expect(errors).toEqual([]);await page.keyboard.up('ArrowRight');
});

for(const width of [1280,390])test(`all enemy species preserve display floors and hitboxes: ${width}`,async({page})=>{
  await page.setViewportSize({width,height:width===1280?720:844});await start(page);
  const results=await page.evaluate(()=>{
    const g=(window as any).__GAME.scene.getScene('Game');g.manualStep=true;
    return g.progression.data.enemies.map((data:any)=>{
      g.enemies.pool.clear();const e=g.enemies.spawn(data,g.player.x+60,g.player.y+40),before=e.sprite.displayHeight,radius=e.radius;
      e.vx=30;g.enemies.render();return {id:data.id,role:data.role,before,after:e.sprite.displayHeight,radius,afterRadius:e.radius,key:e.sprite.texture.key};
    });
  });
  const zoom=await page.evaluate(()=>window.__ANI_DEBUG__.getState().layout.camera.zoom);
  for(const r of results){expect(r.key).toBe(`move_${r.id}`);expect(Math.abs(r.after/r.before-1)).toBeLessThanOrEqual(.100001);expect(r.afterRadius).toBe(r.radius);expect(r.after*zoom).toBeGreaterThanOrEqual(width===390 && r.role!=='boss'?34:1);}
});

test('moving portrait player reflows and resumes in landscape',async({page})=>{
  await page.setViewportSize({width:390,height:844});await start(page);
  await page.mouse.move(100,760);await page.mouse.down();await page.mouse.move(185,760);
  await expect.poll(async()=>(await player(page)).key).toBe('move_anni');
  await page.setViewportSize({width:844,height:390});await page.mouse.up();
  await expect(page.locator('[data-resume]')).toBeEnabled();await page.locator('[data-resume]').click();
  await expect.poll(async()=>(await player(page)).key).toBe('character_anni_base');
  await page.keyboard.down('ArrowLeft');await expect.poll(async()=>(await player(page)).key).toBe('move_anni');
  expect((await player(page)).flip).toBe(false);expect((await player(page)).height*await page.evaluate(()=>window.__ANI_DEBUG__.getState().layout.camera.zoom)).toBeGreaterThanOrEqual(44);
  await page.screenshot({path:'test-results/move-anim/moving-844x390.png'});await page.keyboard.up('ArrowLeft');
});
