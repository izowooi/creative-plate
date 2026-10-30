import {launch,st,toGame} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
const evoPassive={petal:'sprout',puddle:'picnic',cloud_nest:'pinwheel',marshmallow:null,hoop:'knot'};
let dir='';const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
async function run(setup,id,mode,sec=15){
  await page.evaluate(setup);await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(3));
  let s=await st(page);const t0=s.time,a=s.statistics[id]?.damage||0;let ang=0;
  while(true){s=await st(page);if(s.scene!=='Game')break;if(s.time-t0>=sec)break;
    let vx,vy;const boss=s.enemyDetails.find(e=>e.role==='boss');
    if(mode==='boss'&&boss){const dx=boss.x-s.player.x,dy=boss.y-s.player.y,d=Math.hypot(dx,dy)||1;const inward=d>190?1:d<120?-1:0;vx=-dy/d*.8+dx/d*inward;vy=dx/d*.8+dy/d*inward;}
    else{ang+=.06;vx=Math.cos(ang);vy=Math.sin(ang);}
    const k=[];if(vx>.3)k.push('ArrowRight');if(vx<-.3)k.push('ArrowLeft');if(vy>.3)k.push('ArrowDown');if(vy<-.3)k.push('ArrowUp');await setDir(k.join(','));await page.waitForTimeout(60);}
  await setDir('');await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(1));
  s=await st(page);return +(((s.statistics[id]?.damage||0)-a)/(s.time-t0)).toFixed(1);
}
const out={};
for(const id of ['petal','puddle','cloud_nest','marshmallow']){
  out[id]={};const p=evoPassive[id];
  const base=`const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);`;
  const give=`for(let i=0;i<6;i++)d.giveWeapon('${id}');`;
  const evo=p?`d.givePassive('${p}');d.setElapsed(300);d.evolve('${id}');`:'';
  out[id].swarmL6=await run(`(()=>{${base}d.spawnEnemies(40,260,1e9);${give}})()`,id,'swarm');
  out[id].bossL6=await run(`(()=>{${base}d.spawnEnemy('boss_capybara',160,0);${give}})()`,id,'boss');
  if(p){out[id].swarmEvo=await run(`(()=>{${base}d.spawnEnemies(40,260,1e9);${give}${evo}})()`,id,'swarm');
        out[id].bossEvo=await run(`(()=>{${base}d.spawnEnemy('boss_capybara',160,0);${give}${evo}})()`,id,'boss');}
  console.log(id,JSON.stringify(out[id]));
}
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
