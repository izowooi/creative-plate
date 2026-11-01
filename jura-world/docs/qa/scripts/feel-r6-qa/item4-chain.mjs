import {launch,toGame,save,VP} from './lib.mjs';
import fs from 'node:fs';
const W=JSON.parse(fs.readFileSync('src/data/weapons.json','utf8'));const list=W.weapons||W;
const {browser,page,logs}=await launch(VP.desktop);const out=[];
try{
 await toGame(page);
 await page.evaluate(wd=>{window.__WD=wd;const d=window.__ANI_DEBUG__;d.setInvincible();d.setManualStep();},list);
 for(const [id,stage] of [['glitter_string','lv1'],['glitter_string','lvmax'],['petal','evolved']]){
  await page.evaluate(([id,stage])=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.giveWeapon(id);if(stage!=='lv1')for(let i=0;i<5;i++)d.giveWeapon(id);
   if(stage==='evolved'){const wd=window.__WD.find(x=>x.id===id);d.givePassive(wd.evolution.passiveId);d.setElapsed(wd.evolution.minSeconds+1);d.evolve(id);}
   d.trainingTarget(1e9,'normal',130,0);d.spawnEnemy('mochi'||'x',200,60);
   const g=window.__GAME.scene.getScene('Game');g.spawner.stopped=true;
   // 3 extra static enemies to chain across
   for(const [x,y] of [[200,-70],[260,30],[90,-90]]){const e=g.enemies.spawn(g.progression.data.enemies[0],g.player.x+x,g.player.y+y);if(e){e.hp=e.maxHp=1e9;e.speed=0;}}
   if(!window.__gl){window.__gl=g.add.graphics().setDepth(98);g.events.on('postupdate',()=>{window.__gl.clear();window.__gl.lineStyle(2,0xff0000,.9);for(const l of g.weapons.links){window.__gl.lineBetween(l.x,l.y,l.tx,l.ty);window.__gl.strokeCircle(l.tx,l.ty,l.width);}});}
  },[id,stage]);
  let found=false;
  for(let i=0;i<400&&!found;i++){await page.evaluate(()=>window.__ANI_DEBUG__.advance(0.04));found=await page.evaluate(()=>window.__GAME.scene.getScene('Game').weapons.links.length>0);}
  const links=await page.evaluate(()=>window.__GAME.scene.getScene('Game').weapons.links.map(l=>({w:+l.width.toFixed(1),life:+l.life.toFixed(2)})));
  await page.screenshot({path:`docs/qa/shots/feel-r6-qa/weapon-${id}-${stage}-chain.png`,clip:{x:340,y:140,width:600,height:440}});
  out.push({id,stage,found,links});console.log(id,stage,found,JSON.stringify(links));
 }
 out.push({logs});
}finally{await browser.close();}
save('item4-chain',out);
