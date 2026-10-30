// B-18 연결 확인: 생성 시점 일반 적 속도·HP가 3분 이후 시간에 따라 커지는지(난이도별), 엘리트·보스는 제외.
import {launch,toGame} from './lib.mjs';
const {browser,page}=await launch();
for(const diff of ['relaxed','normal','challenge']){
  await toGame(page,{difficulty:diff});
  const out=await page.evaluate(async()=>{const d=window.__ANI_DEBUG__,g=window.__GAME.scene.getScene('Game');d.setInvincible();
    const read=(id)=>{d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemy(id,500,0);const e=g.enemies.pool.items.find(e=>e.active&&e.data.id===id);return e?{speed:+e.speed.toFixed(2),hp:+e.maxHp.toFixed(1)}:null;};
    const r={};for(const t of [0,180,540,900]){d.setElapsed(t);r['t'+t]={raccoon:read('raccoon'),boar:read('boar'),elite:read('elite_raccoon')};}return r;});
  console.log(diff,JSON.stringify(out));
  await page.goto('about:blank');
}
await browser.close();
