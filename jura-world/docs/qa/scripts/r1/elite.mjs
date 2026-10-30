import {launch,st,toGame} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:process.argv[2]||'normal'});
await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
for(const [lv,extra,id] of [[3,[],'elite_raccoon'],[6,[],'elite_raccoon'],[6,['popcorn'],'elite_hedgehog'],[6,['bamboo_clap','popcorn'],'elite_hedgehog']]){
  const ok=await page.evaluate(({lv,extra,id})=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);for(let i=0;i<lv;i++)d.giveWeapon('petal');for(const e of extra)for(let i=0;i<4;i++)d.giveWeapon(e);d.setElapsed(180);const r=d.spawnEnemy(id,150,0);d.setTimeScale(5);return r;},{lv,extra,id});
  const t0=(await st(page)).time;let ttk=null,last='';
  for(let i=0;i<600;i++){await page.waitForTimeout(50);const s=await st(page);last=s.scene;if(s.scene!=='Game'){if(s.scene==='LevelUp')await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));else if(s.scene==='Chest'){await page.locator('[data-store]').click().catch(()=>{});}continue;}
    if(!s.enemyDetails.some(e=>e.id===id)){ttk=s.time-t0;break;}}
  await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
  console.log('ELITE',id,'petalL'+lv,extra.join('+'),'spawned',ok,'ttk',ttk&&ttk.toFixed(1),'last scene',last);
}
await browser.close();
