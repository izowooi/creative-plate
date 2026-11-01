import {launch,toGame,shot,save,VP} from './lib.mjs';
import fs from 'node:fs';
const W=JSON.parse(fs.readFileSync('src/data/weapons.json','utf8'));const list=W.weapons||W;
const out=[];
const {browser,page,logs}=await launch(VP.desktop);
try{
 await toGame(page);
 await page.evaluate(wd=>{window.__WD=wd;const d=window.__ANI_DEBUG__;d.setInvincible();d.setManualStep();
  const g=window.__GAME.scene.getScene('Game');const gr=g.add.graphics().setDepth(99);window.__dbg=gr;
  g.events.on('postupdate',()=>{gr.clear();gr.lineStyle(2,0xff0000,.95);for(const p of g.weapons.pool.items){if(!p.active)continue;gr.strokeCircle(p.x,p.y,p.radius);}
   gr.lineStyle(2,0x0066ff,.9);for(const e of g.enemies.pool.items){if(e.active)gr.strokeCircle(e.x,e.y,e.radius);}
   gr.lineStyle(2,0x00aa00,.9);gr.strokeCircle(g.player.x,g.player.y,g.player.radius);});},list);
 for(const w of list){
  for(const stage of ['lv1','lvmax','evolved']){
   if(stage==='evolved'&&!w.evolution)continue;
   await page.evaluate(([id,stage])=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.giveWeapon(id);if(stage!=='lv1'){for(let i=0;i<5;i++)d.giveWeapon(id);}if(stage==='evolved'){const wd=window.__WD.find(x=>x.id===id);d.givePassive(wd.evolution.passiveId);d.setElapsed(wd.evolution.minSeconds+1);d.evolve(id);}d.trainingTarget(1e9,'normal',140,0);
     const g=window.__GAME.scene.getScene('Game');g.spawner.stopped=true;},[w.id,stage]);
   // advance until a weapon object is alive (up to ~6s game time), then step a bit more
   let info=null;
   for(let i=0;i<260;i++){await page.evaluate(()=>window.__ANI_DEBUG__.advance(0.04));
     const seen=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return g.weapons.pool.items.some(p=>p.active)||g.weapons.links.length>0;});
     if(seen&&i>=3)break;}
   // for projectiles, give ~0.2s so they are in view near the player
   await page.evaluate(()=>window.__ANI_DEBUG__.advance(0.06));
   info=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const act=g.weapons.pool.items.filter(p=>p.active);return {links:g.weapons.links.length,n:act.length,items:act.slice(0,4).map(p=>({pattern:p.pattern,r:+p.radius.toFixed(1),disp:+p.sprite.displayWidth.toFixed(1),dispH:+p.sprite.displayHeight.toFixed(1),tex:p.sprite.texture.key,dist:Math.round(Math.hypot(p.x-g.player.x,p.y-g.player.y))})),weapons:g.progression.weapons.map(x=>({id:x.data.id,level:x.level,evolved:x.evolved,pattern:x.evolved?x.data.evolution.pattern:x.data.pattern}))};});
   await page.screenshot({path:`docs/qa/shots/feel-r6-qa/weapon-${w.id}-${stage}.png`,clip:{x:340,y:140,width:600,height:440}});
   out.push({weapon:w.id,stage,...info});
   console.log(w.id,stage,JSON.stringify(info.weapons[0]),info.n,JSON.stringify(info.items[0]));
  }
 }
 out.push({logs});
}finally{await browser.close();}
save('item4-size',out);
