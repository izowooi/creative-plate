// Derived from QA R2 weapons.mjs: isolate fixtures, match materials, disable unrelated spawns, require 15 active seconds.
// Deterministic regression of R1 B-01/B-02: L6 vs evolved DPS for all 14 weapons, moving player (circle), 15s sim, via advance().
import {launch,st,toGame,handleModal,DATA} from './lib.mjs';
import fs from 'fs';
const {browser,page,logs}=await launch();
await page.addInitScript(()=>localStorage.clear());
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
const evoPassive={petal:'sprout',hoop:'knot',bubble_ball:'pad',puddle:'picnic',cloud_nest:'pinwheel',glitter_string:'metronome',bamboo_clap:'pocket'};
const ids=['petal','hoop','bubble_ball','puddle','cloud_nest','glitter_string','bamboo_clap','blanket','paper_glider','popcorn','pudding','marshmallow','beach_ball','ribbon_wheel'];
const ctx={};
const clear=async()=>{for(let i=0;i<8;i++){const s=await st(page);if(!(await handleModal(page,s,ctx)))break;}};
async function run(setup,id,mode,sec=15){
  await toGame(page,{difficulty:'normal'});await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());await page.evaluate(()=>{window.__GAME.scene.getScene('Game').spawner.update=()=>{};});await clear();await page.evaluate(setup);await clear();
  const s00=await st(page);const a=s00.statistics[id]?.damage||0,t0=s00.time;let acc=0;
  const cx=s00.player.x,cy=s00.player.y;let ang=0;
  for(let chunk=0;chunk<sec;chunk++){
    await page.evaluate(({mode,cx,cy,ang0})=>{const d=window.__ANI_DEBUG__;let ang=ang0;for(let i=0;i<10;i++){const s=d.getState();let px=cx,py=cy;
      if(mode==='boss'){const b=s.enemyDetails.find(e=>e.role==='boss');if(b){const dx=s.player.x-b.x,dy=s.player.y-b.y;ang=Math.atan2(dy,dx)+0.125;px=b.x+Math.cos(ang)*150;py=b.y+Math.sin(ang)*150;}}
      else if(mode==='move'){ang+=0.0633;px=cx+Math.cos(ang)*300;py=cy+Math.sin(ang)*300;}else{ang+=0.1;px=cx+Math.cos(ang)*60;py=cy+Math.sin(ang)*60;}
      d.movePlayer(px,py);d.advance(0.1);}},{mode,cx,cy,ang0:ang});ang+=1;
    await clear();}
  const s1=await st(page);if(s1.time-t0<sec-0.1)throw new Error('invalid sample '+id+' '+mode+' '+s1.scene+' elapsed '+(s1.time-t0));return +(((s1.statistics[id]?.damage||0)-a)/(s1.time-t0)).toFixed(1);
}
const ONLY=process.env.MOVE==='1';const res={};
for(const id of ids.filter(i=>(process.env.IDS??'petal,bubble_ball,puddle,glitter_string').split(',').includes(i))){
  res[id]={};const p=evoPassive[id];
  const base=`const d=window.__ANI_DEBUG__;d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);`;
  const give=`for(let i=0;i<6;i++)d.giveWeapon('${id}');${p?`d.givePassive('${p}');`:''}`;
  const evo=p?`d.setElapsed(300);d.evolve('${id}');`:'';
  if(!ONLY){res[id].bossL6=await run(`(()=>{${base}d.spawnEnemy('boss_capybara',160,0);${give}})()`,id,'boss');
  res[id].swarmL6=await run(`(()=>{${base}d.spawnEnemies(40,260,1e9);${give}})()`,id,'swarm');
  if(p){res[id].bossEvo=await run(`(()=>{${base}d.spawnEnemy('boss_capybara',160,0);${give}${evo}})()`,id,'boss');
        res[id].swarmEvo=await run(`(()=>{${base}d.spawnEnemies(40,260,1e9);${give}${evo}})()`,id,'swarm');
        const r=res[id];r.bossRatio=+(r.bossEvo/r.bossL6).toFixed(2);r.swarmRatio=+(r.swarmEvo/r.swarmL6).toFixed(2);}}
  else{res[id].moveL6=await run(`(()=>{${base}d.movePlayer(300,0);d.spawnEnemies(40,260,1e9);${give}})()`,id,'move');
       res[id].moveEvo=await run(`(()=>{${base}d.movePlayer(300,0);d.spawnEnemies(40,260,1e9);${give}${evo}})()`,id,'move');res[id].moveRatio=+(res[id].moveEvo/res[id].moveL6).toFixed(2);}
  console.log(id,JSON.stringify(res[id]));
}
fs.writeFileSync(`${DATA}/${process.env.PREFIX??''}${ONLY?'weapons-fresh-move':'weapons-fresh'}${process.env.IDS?'-'+process.env.IDS:''}.json`,JSON.stringify({res,logs:logs.filter(l=>!l.includes('GPU stall'))},null,1));
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
