import {launch,toGame,shot,save,VP} from './lib.mjs';
const out=[];
async function run(page,weapon,role,dx=90,ms=4000,evolve=false){
 await page.evaluate(([w,role,dx,evolve])=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.giveWeapon(w);if(evolve)d.evolve(w);d.trainingTarget(1e9,role,dx,0);},[weapon,role,dx,evolve]);
 await page.waitForTimeout(100);
 return page.evaluate(async ms=>{const g=window.__GAME.scene.getScene('Game');const rows=[];const t0=performance.now();const e0=g.enemies.pool.items.find(e=>e.active);const sx=e0.x,sy=e0.y;const px=g.player.x,py=g.player.y;
  await new Promise(res=>{const f=()=>{const e=g.enemies.pool.items.find(e=>e.active);if(e)rows.push([performance.now()-t0,e.x,e.y,e.knockTime||0,e.hp]);if(performance.now()-t0<ms)requestAnimationFrame(f);else res();};requestAnimationFrame(f);});
  let maxJump=0,maxDisp=0,hits=0,lastHp=rows[0][4];for(let i=1;i<rows.length;i++){maxJump=Math.max(maxJump,Math.hypot(rows[i][1]-rows[i-1][1],rows[i][2]-rows[i-1][2]));maxDisp=Math.max(maxDisp,Math.hypot(rows[i][1]-sx,rows[i][2]-sy));if(rows[i][4]<lastHp){hits++;lastHp=rows[i][4];}}
  const dist=rows.map(r=>Math.hypot(r[1]-px,r[2]-py));
  return {frames:rows.length,startDistFromPlayer:Math.round(Math.hypot(sx-px,sy-py)),maxDisplacementFromStart:+maxDisp.toFixed(1),maxPerFrameJump:+maxJump.toFixed(1),hits,endDist:Math.round(dist.at(-1)),maxDist:Math.round(Math.max(...dist)),
    trace:rows.filter((_,i)=>i%6===0).slice(0,40).map(r=>[Math.round(r[0]),Math.round(r[1]),Math.round(r[2])])};},ms);
}
const {browser,page,logs}=await launch(VP.desktop);
try{
 await toGame(page);
 await page.evaluate(()=>window.__ANI_DEBUG__.setInvincible());
 // weapon cases: [weapon, role]
 const cases=[['beach_ball','normal'],['beach_ball','elite'],['beach_ball','boss'],['hoop','normal'],['bamboo_clap','normal'],['bamboo_clap','boss'],['pudding','normal'],['bubble_ball','normal'],['puddle','normal'],['ribbon_wheel','normal'],
   ['petal','normal'],['popcorn','normal'],['paper_glider','normal'],['blanket','normal'],['glitter_string','normal'],['cloud_nest','normal'],['marshmallow','normal']];
 for(const [w,role] of cases){const r=await run(page,w,role);const row={weapon:w,role,...r};delete row.trace;out.push(row);console.log(JSON.stringify(row));if(w==='beach_ball'&&role==='normal')out.push({traceBeachBall:r.trace});}
 // knock ON screen edge: spawn target far (beyond viewport) and check not pushed further
 for(const dx of [700,1500]){const r=await run(page,'beach_ball','normal',dx,2500);console.log('far',dx,JSON.stringify({s:r.startDistFromPlayer,max:r.maxDisplacementFromStart,jump:r.maxPerFrameJump}));out.push({case:'far',dx,...r,trace:undefined});}
 out.push({logs});
}finally{await browser.close();}
save('item3-knock',out);
