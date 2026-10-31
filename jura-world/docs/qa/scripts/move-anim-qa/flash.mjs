// 피격 플래시(setTintFill)·엘리트 테두리가 이동 애니메이션 중에도 실제로 적용되는지 rAF 모니터로 확인
import {launch,startGame,quiet,VPS} from './lib.mjs';
const {browser,page}=await launch(VPS.desktop,{dsf:2});await startGame(page,'anni');await quiet(page);
await page.evaluate(()=>{for(const [id,x,y] of [['otter',-110,0],['elite_otter',110,0]])window.__ANI_DEBUG__.spawnEnemy(id,x,y);});
await page.waitForTimeout(500);
const r=await page.evaluate(()=>new Promise(res=>{const g=window.__GAME.scene.getScene('Game');const log=[];let n=0;
  for(const e of g.enemies.pool.items)if(e.active)g.combat.damage(e,1,'debug');
  const tick=()=>{log.push(g.enemies.pool.items.filter(e=>e.active).map(e=>`${e.data.id}:fl${e.flash.toFixed(2)}:fill${e.sprite.tintFill}:tint${e.sprite.tintTopLeft.toString(16)}:${e.sprite.frame.name}`));if(++n<14)requestAnimationFrame(tick);else res(log);};requestAnimationFrame(tick);}));
console.log(r.map(x=>x.join(' | ')).join('\n'));
const settings=await page.evaluate(()=>window.__ANI_DEBUG__.getSave().settings);console.log('flashes setting',settings.flashes,'reduced',settings.reducedMotion);
await browser.close();
