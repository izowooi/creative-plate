// 자동 플레이(오토파일럿, 무적) 7분 진행 후 실시간 30초: 까마귀·다람쥐의 프레임당 flip 변화 횟수와 "플레이어와 겹친 sway 적" 존재 비율
import {launch,startGame,st,VPS} from './lib.mjs';
const {browser,page}=await launch(VPS.desktop,{dsf:1});await startGame(page,'anni','normal');
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.autopilot(true);d.setInvincible(true);});
const pump=async()=>{const s=await st(page);if(['LevelUp','Chest','Revive'].includes(s.scene)){await page.evaluate(()=>{window.__ANI_DEBUG__.chooseUpgrade?.(0);});await page.locator('[data-open]').click({timeout:300}).catch(()=>{});await page.locator('[data-upgrade]').first().click({timeout:300}).catch(()=>{});await page.locator('[data-claim]').click({timeout:300}).catch(()=>{});await page.locator('[data-resume]:visible').first().click({timeout:300}).catch(()=>{});}return s;};
for(let t=0;t<420;t+=15){await page.evaluate(()=>window.__ANI_DEBUG__.advance(15));for(let i=0;i<25;i++){const s=await pump();if(!['LevelUp','Chest','Revive'].includes(s.scene))break;}}
await page.waitForTimeout(1500);await pump();
const r=await page.evaluate(()=>new Promise(res=>{const g=window.__GAME.scene.getScene('Game');const last=new Map();let flips=0,frames=0,near=0,swayFrames=0,flipSprites=new Set();const t0=performance.now();
  const tick=()=>{frames++;for(const e of g.enemies.pool.items){if(!e.active||!['crow','squirrel'].includes(e.data.id))continue;swayFrames++;const d=Math.hypot(e.x-g.player.x,e.y-g.player.y);if(d<40)near++;const k=e.id,f=e.sprite.flipX;if(last.has(k)&&last.get(k)!==f){flips++;flipSprites.add(k+':'+Math.round(d));}last.set(k,f);}
    if(performance.now()-t0<30000)requestAnimationFrame(tick);else res({frames,swayEnemyFrames:swayFrames,nearPlayerFrames:near,flips,flipSamples:[...flipSprites].slice(0,12),secs:30});};requestAnimationFrame(tick);}));
console.log(JSON.stringify(r));await browser.close();
