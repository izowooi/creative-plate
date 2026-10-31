// sway_chase 적(까마귀·다람쥐)의 좌우 반전 빈도: (a) 수직 접근, (b) 플레이어에 겹친 상태, (c) 플레이어가 이동 중일 때를 프레임 단위(rAF)로 측정
import {launch,startGame,quiet,VPS} from './lib.mjs';
const {browser,page}=await launch(VPS.desktop,{dsf:1});await startGame(page,'anni');await quiet(page);
const run=(label,setup,ms)=>page.evaluate(([setup,ms])=>new Promise(res=>{const g=window.__GAME.scene.getScene('Game');if(!setup.startsWith('0;'))g.enemies.pool.clear();eval(setup);
  const e=g.enemies.pool.items.find(e=>e.active);let last=null,flips=0,frames=0,maxStep=0,px=null;const t0=performance.now();
  const tick=()=>{const f=e.sprite.flipX;if(last!==null&&f!==last)flips++;last=f;frames++;if(px!==null)maxStep=Math.max(maxStep,Math.hypot(e.x-px[0],e.y-px[1]));px=[e.x,e.y];
    if(performance.now()-t0<ms)requestAnimationFrame(tick);else res({frames,flips,perSec:+(flips/((performance.now()-t0)/1000)).toFixed(1),maxStepPx:+maxStep.toFixed(1)});};requestAnimationFrame(tick);}),[setup,ms]).then(r=>console.log(label,JSON.stringify(r)));
for(const id of ['crow','squirrel']){
  await run(`${id} 수직 접근 0~2.5s`,`window.__ANI_DEBUG__.spawnEnemy('${id}',0,-200)`,2500);
  await run(`${id} 플레이어에 겹친 상태 3s`,`window.__ANI_DEBUG__.spawnEnemy('${id}',0,0)`,3000);
}
// 플레이어 이동 중(오른쪽): 뒤따르는 까마귀
// 도착 후(정지한 플레이어 위에서) 2초
for(const id of ['crow','squirrel']){
  await page.evaluate(id=>{const g=window.__GAME.scene.getScene('Game');g.enemies.pool.clear();window.__ANI_DEBUG__.spawnEnemy(id,0,-150);},id);await page.waitForTimeout(3800);
  await run(`${id} 도착 후 2s`,`0;g.enemies.pool.items.find(e=>e.active)`,2000);
}
await page.keyboard.down('ArrowRight');
await run('crow 뒤쫓기(플레이어 이동 중) 4s',`window.__ANI_DEBUG__.spawnEnemy('crow',-80,0)`,4000);
await page.keyboard.up('ArrowRight');
await browser.close();
