import {launch,shot,st,handleModal,VP,URL} from './lib.mjs';
const {browser,page}=await launch(VP.desktop);await page.goto(URL);await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
for(const [label,weapons] of [['petal only',[]],['6 weapons',['hoop','bubble_ball','puddle','blanket','pudding']]]){
  await D('resetBuild');await D('trainingTarget',1);await D('damageEnemies',1e9);await D('setInvincible',true);await D('giveWeapon','petal');for(const w of weapons)await D('giveWeapon',w);
  await D('spawnEnemy','boss_capybara',140,0);
  const r=await page.evaluate(async()=>{const g=window.__GAME.scene.getScene('Game');const out=[];
    for(let i=0;i<120;i++){window.__ANI_DEBUG__.advance(0.05);await new Promise(r=>setTimeout(r,40));const b=g.enemies.pool.items.find(e=>e.active&&e.data.role==='boss');if(!b)continue;
      out.push({tinted:!!b.sprite.isTinted,fill:!!b.sprite.tintFill,alpha:b.sprite.alpha});}
    return out;});
  const n=r.length,t=r.filter(x=>x.tinted).length,f=r.filter(x=>x.fill).length;console.log(label,'frames',n,'tinted',t,'tintFill(white flash)',f,'ratio',(f/n).toFixed(2));
  await page.waitForTimeout(100);await shot(page,`d-boss-flash-${label.replace(' ','-')}`);
  await D('damageEnemies',1e9);
}
await browser.close();
