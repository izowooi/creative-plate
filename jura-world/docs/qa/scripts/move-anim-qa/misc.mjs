// usage: node misc.mjs   피격/플래시/모달·일시정지/배속/동작 줄이기/회전/보스 상태 관찰
import fs from 'fs';
import {launch,startGame,quiet,playerInfo,clipAround,st,VPS} from './lib.mjs';
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname,SH=new URL('../../shots/move-anim-qa/',import.meta.url).pathname;
const out={};const log=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v).slice(0,600));};
const enemies=page=>page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return g.enemies.pool.items.filter(e=>e.active).map(e=>({id:e.data.id,key:e.sprite.texture.key,frame:e.sprite.frame.name,playing:e.sprite.anims.isPlaying,paused:e.sprite.anims.isPaused,flip:e.sprite.flipX,h:+e.sprite.displayHeight.toFixed(1),tintFill:e.sprite.tintFill,tint:e.sprite.tintTopLeft,flash:+e.flash.toFixed(2),state:e.state,vx:+e.vx.toFixed(1),vy:+e.vy.toFixed(1),rot:e.sprite.rotation,offY:+(e.sprite.y-e.y).toFixed(2),x:+(e.x-g.player.x).toFixed(0),y:+(e.y-g.player.y).toFixed(0)}));});
// ---------- A/B 피격·플래시 (데스크톱)
{const {browser,page,logs}=await launch(VPS.desktop,{dsf:2});await startGame(page,'anni');await quiet(page);
 await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible(false);});
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(400);
 const seq=[];
 await page.evaluate(()=>{window.__ANI_DEBUG__.damagePlayer(1);});
 for(let i=0;i<14;i++){const p=await playerInfo(page);seq.push({t:i*40,key:p.key,frame:p.frame,h:p.h,w:p.w,flip:p.flip,offY:p.offY,playing:p.playing});
   if(i===1){const g=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return [g.player.x,g.player.y];});await page.screenshot({path:`${SH}hurt-anni-desktop.png`,clip:await clipAround(page,g[0],g[1],90)});}
   await page.waitForTimeout(20);}
 await page.keyboard.up('ArrowRight');
 log('hurt',{seq:seq.map(s=>`${s.key.replace('character_anni_','')}:${s.frame}:${s.h}x${s.w}:${s.flip?'F':'-'}`)});
 // 적 플래시: otter(일반), elite_otter, boss
 await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.enemies.pool.clear();for(const [id,x,y] of [['otter',-110,0],['elite_otter',110,0],['hedgehog',0,-110]])window.__ANI_DEBUG__.spawnEnemy(id,x,y);window.__ANI_DEBUG__.setInvincible(true);});
 await page.waitForTimeout(500);
 const before=await enemies(page);
 await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');for(const e of g.enemies.pool.items)if(e.active)g.combat.damage(e,1,'debug');});
 const fl=[];for(let i=0;i<6;i++){fl.push((await enemies(page)).map(e=>`${e.id}:fill${e.tintFill}:fl${e.flash}:${e.key.slice(0,9)}:f${e.frame}`));if(i===0){const g=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return [g.player.x,g.player.y];});await page.screenshot({path:`${SH}flash-desktop.png`,clip:await clipAround(page,g[0],g[1],170)});}await page.waitForTimeout(40);}
 await page.waitForTimeout(300);const after=await enemies(page);
 log('flash',{before:before.map(e=>`${e.id}:fill${e.tintFill}:${e.key}`),during:fl,after:after.map(e=>`${e.id}:fill${e.tintFill}:tint${e.tint.toString(16)}:${e.key}:playing${e.playing}`)});
 // ---------- C/D 모달·일시정지 중 애니메이션
 await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');g.enemies.pool.clear();window.__ANI_DEBUG__.spawnEnemy('otter',-120,0);});
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(300);
 const sample=async()=>{const r=[];for(let i=0;i<6;i++){const p=await playerInfo(page);const e=(await enemies(page))[0];r.push(`P${p.key.slice(-6)}:${p.frame}:${p.playing?'play':'stop'} E:${e?.frame}:${e?.playing?'play':'stop'}`);await page.waitForTimeout(100);}return r;};
 await page.evaluate(()=>window.__ANI_DEBUG__.levelUp(1));await page.waitForTimeout(300);
 const sc=await st(page);log('modal',{scene:sc.scene,pauseReasons:sc.pauseReasons,samples:await sample()});
 await page.keyboard.up('ArrowRight');
 await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.waitForTimeout(500);await page.locator('[data-resume]:visible').first().click({timeout:800}).catch(()=>{});
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(300);
 await page.keyboard.press('Escape');await page.waitForTimeout(400);const sp=await st(page);log('pause',{scene:sp.scene,paused:sp.paused,samples:await sample()});
 await page.locator('[data-resume]:visible').first().click({timeout:800}).catch(()=>{});await page.keyboard.up('ArrowRight');
 // ---------- E 배속
 await page.evaluate(()=>{window.__ANI_DEBUG__.setTimeScale(4);});await page.keyboard.down('ArrowRight');await page.waitForTimeout(600);
 log('timescale4',await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return {animTimeScale:g.player.sprite.anims.timeScale,gameTimeScale:g.timeScale,moveSpeed:g.player.stats.moveSpeed,anims:g.anims.globalTimeScale};}));
 await page.keyboard.up('ArrowRight');await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
 log('logs',logs);await browser.close();}
// ---------- F 동작 줄이기 (데스크톱)
{const {browser,page}=await launch(VPS.desktop,{dsf:2});await startGame(page,'ari');await quiet(page);
 await page.evaluate(()=>{for(const [id,x,y] of [['bee',-120,40],['crow',120,-40],['otter',-100,-90],['boss_capybara',250,100]])window.__ANI_DEBUG__.spawnEnemy(id,x,y);});
 await page.keyboard.press('Escape');await page.locator('[data-settings]').click();await page.getByLabel('동작 줄이기',{exact:true}).check();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);
 const p1=await playerInfo(page),e1=await enemies(page);await page.waitForTimeout(300);const p2=await playerInfo(page);
 log('reducedMotion',{ari:{key:p1.key,playing:p1.playing,offY:p1.offY,rot:p1.rot,frame:[p1.frame,p2.frame],h:p1.h},enemies:e1.map(e=>`${e.id}:${e.key}:play${e.playing}:offY${e.offY}:rot${e.rot}`)});
 const g=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return [g.player.x,g.player.y];});await page.screenshot({path:`${SH}reduced-motion-desktop.png`,clip:await clipAround(page,g[0],g[1],200)});
 await page.keyboard.up('ArrowRight');
 // 되돌리기 후 애니메이션 복귀
 await page.keyboard.press('Escape');await page.locator('[data-settings]').click();await page.getByLabel('동작 줄이기',{exact:true}).uncheck();await page.locator('[data-close]').click();await page.locator('[data-resume]').click();await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);
 const p3=await playerInfo(page),e3=await enemies(page);log('reducedMotionOff',{ari:{key:p3.key,playing:p3.playing},enemies:e3.map(e=>`${e.id}:${e.key}:play${e.playing}`)});await browser.close();}
// ---------- G 회전 (세로→가로→세로), 이동 중
{const {browser,page,logs}=await launch(VPS.portrait,{dsf:2,touch:true});await startGame(page,'mao');await quiet(page);
 await page.evaluate(()=>{for(const [id,x,y] of [['otter',-80,-150],['crow',70,-120],['boar',-60,150],['elite_raccoon',90,160]])window.__ANI_DEBUG__.spawnEnemy(id,x,y);});
 const snapState=async label=>{const p=await playerInfo(page),e=await enemies(page),s=await st(page);return {label,layout:s.layout.mode,p:{key:p.key,playing:p.playing,h:p.h,zoom:+p.zoom.toFixed(2),flip:p.flip},enemies:e.map(x=>`${x.id}:${x.key.slice(0,8)}:play${x.playing}:h${x.h}`)};};
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(500);const a=await snapState('portrait moving');
 const gp=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return [g.player.x,g.player.y];});await page.screenshot({path:`${SH}rotate-1-portrait.png`});
 await page.setViewportSize(VPS.landscape);await page.waitForTimeout(800);const b=await snapState('landscape after resize (held key)');
 await page.screenshot({path:`${SH}rotate-2-landscape-paused.png`});
 await page.keyboard.up('ArrowRight');
 await page.locator('[data-resume]:visible').first().click({timeout:3000}).catch(()=>{});await page.waitForTimeout(500);
 await page.keyboard.down('ArrowLeft');await page.waitForTimeout(600);const c=await snapState('landscape resumed moving left');await page.screenshot({path:`${SH}rotate-3-landscape-moving.png`});
 await page.keyboard.up('ArrowLeft');
 await page.setViewportSize(VPS.portrait);await page.waitForTimeout(800);await page.locator('[data-resume]:visible').first().click({timeout:3000}).catch(()=>{});await page.waitForTimeout(400);
 await page.keyboard.down('ArrowRight');await page.waitForTimeout(600);const d=await snapState('portrait again moving');await page.screenshot({path:`${SH}rotate-4-portrait-again.png`});await page.keyboard.up('ArrowRight');
 log('rotate',[a,b,c,d]);log('rotateLogs',logs);await browser.close();}
// ---------- H 보스 상태 관찰 (데스크톱)
{const {browser,page,logs}=await launch(VPS.desktop,{dsf:1});await startGame(page,'anni');await quiet(page);
 await page.evaluate(()=>{window.__ANI_DEBUG__.spawnEnemy('boss_capybara',260,0);});
 const seq=[];let shot={tel:false,dash:false,rest:false};
 for(let i=0;i<110;i++){const e=(await enemies(page))[0];if(e){seq.push(`${(i*0.2).toFixed(1)}s ${e.state} vx${e.vx} ${e.key.slice(0,12)} play${e.playing} flip${e.flip}`);
   for(const st of ['telegraph','dash','rest']){const k=st.slice(0,3);if(e.state===st&&!shot[k]){shot[k]=true;await page.screenshot({path:`${SH}boss-${st}.png`});}}}
   await page.waitForTimeout(180);}
 // 상태별 요약
 const summ={};for(const s of seq){const [,st,vx,key,play]=s.split(' ');summ[st]=summ[st]||{n:0,movingAnim:0,stillAnim:0,static:0};summ[st].n++;const moving=Math.abs(parseFloat(vx.slice(2)))>.5;if(play==='playtrue')(moving?summ[st].movingAnim++:summ[st].stillAnim++);else summ[st].static++;}
 log('boss',{summ,sample:seq.filter((_,i)=>i%6===0)});log('bossLogs',logs);await browser.close();}
fs.writeFileSync(`${DATA}misc.json`,JSON.stringify(out,null,1));
