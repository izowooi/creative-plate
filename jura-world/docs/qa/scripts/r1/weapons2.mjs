import {launch,shot,st,toGame} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
const evoPassive={petal:'sprout',hoop:'knot',bubble_ball:'pad',puddle:'picnic',cloud_nest:'pinwheel',glitter_string:'metronome',bamboo_clap:'pocket'};
const ids=['petal','hoop','bubble_ball','puddle','cloud_nest','glitter_string','bamboo_clap','blanket','paper_glider','popcorn','pudding','marshmallow','beach_ball','ribbon_wheel'];
async function run(setup,id,sec=12){
  await page.evaluate(setup);
  const t0=(await st(page)).time;const a=(await st(page)).statistics[id]?.damage||0;
  await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(10));
  while(true){await page.waitForTimeout(100);const s=await st(page);if(s.scene!=='Game')return 'scene '+s.scene;if(s.time-t0>=sec)break;}
  await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
  const s=await st(page);return +(((s.statistics[id]?.damage||0)-a)/sec).toFixed(1);
}
const res={};
for(const id of ids){
  res[id]={};const p=evoPassive[id];
  // boss solo at L6
  res[id].bossL6=await run(`(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemy('boss_capybara',160,0);for(let i=0;i<6;i++)d.giveWeapon('${id}');})()`,id);
  // swarm at L6
  res[id].swarmL6=await run(`(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemies(40,260,1e9);for(let i=0;i<6;i++)d.giveWeapon('${id}');})()`,id);
  if(p){
    res[id].bossEvo=await run(`(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemy('boss_capybara',160,0);for(let i=0;i<6;i++)d.giveWeapon('${id}');d.givePassive('${p}');d.setElapsed(300);d.evolve('${id}');})()`,id);
    res[id].swarmEvo=await run(`(()=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemies(40,260,1e9);for(let i=0;i<6;i++)d.giveWeapon('${id}');d.givePassive('${p}');d.setElapsed(300);d.evolve('${id}');})()`,id);
  }
  console.log(id,JSON.stringify(res[id]));
}
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
