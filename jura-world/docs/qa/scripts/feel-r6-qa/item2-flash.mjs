import {launch,toGame,st,shot,save,VP} from './lib.mjs';
const out={};
async function sample(page,ms){
 return page.evaluate(async ms=>{const g=window.__GAME.scene.getScene('Game');const rows=[];const t0=performance.now();
  await new Promise(res=>{const f=()=>{const e=g.enemies.pool.items.find(e=>e.active);if(e)rows.push([performance.now()-t0,e.sprite.tintFill?1:0,e.sprite.tintTopLeft,+e.flash.toFixed(3),e.hp]);if(performance.now()-t0<ms)requestAnimationFrame(f);else res();};requestAnimationFrame(f);});return rows;},ms);
}
function analyze(rows){
 // white runs
 let runs=[],start=null;for(const [t,w] of rows){if(w&&start===null)start=t;if(!w&&start!==null){runs.push(t-start);start=null;}}
 if(start!==null)runs.push(rows.at(-1)[0]-start);
 const white=rows.filter(r=>r[1]).length;
 // sliding 120ms window max white duration
 let maxWin=0;for(let i=0;i<rows.length;i++){let w=0;for(let j=i;j<rows.length&&rows[j][0]-rows[i][0]<120;j++){if(rows[j][1]&&j+1<rows.length)w+=rows[j+1][0]-rows[j][0];}maxWin=Math.max(maxWin,w);}
 const tints=[...new Set(rows.map(r=>r[2]))];const hpDrop=rows[0][4]-rows.at(-1)[4];
 return {frames:rows.length,whiteFrames:white,whitePct:+(white/rows.length*100).toFixed(1),runs:runs.length,maxRunMs:Math.round(Math.max(0,...runs)),meanRunMs:Math.round(runs.reduce((a,b)=>a+b,0)/Math.max(1,runs.length)),maxWhiteIn120ms:Math.round(maxWin),tints,hpDrop};
}
const cases=[['blanket','aura'],['puddle','area_drop'],['pudding','area_drop'],['petal','projectile'],['bamboo_clap','melee_arc']];
{
 const {browser,page,logs}=await launch(VP.desktop);
 try{
  await toGame(page);
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();});
  for(const [w,p] of cases){
   await page.evaluate(w=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.giveWeapon(w);d.trainingTarget(1e9,'normal',55,0);},w);
   await page.waitForTimeout(300);
   const rows=await sample(page,4000);out[w]={flashOn:analyze(rows)};console.log(w,'ON',JSON.stringify(out[w].flashOn));
   if(w==='blanket'){ // dump first 60 frames for report
    out.blanketTrace=rows.slice(0,90).map(r=>[Math.round(r[0]),r[1],r[3]]);
    // screenshot while white: poll until white
    for(let i=0;i<200;i++){const wht=await page.evaluate(()=>{const e=window.__GAME.scene.getScene('Game').enemies.pool.items.find(e=>e.active);return e&&e.sprite.tintFill;});if(wht){await shot(page,'flash-white-frame');break;}await page.waitForTimeout(8);}
    await shot(page,'flash-aura-steady');
   }
  }
  // Now turn flashes OFF through real settings UI (pause -> settings)
  await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();
  await page.locator('[data-settings]').click();await page.locator('.settings-content').waitFor();
  const cb=page.locator('[data-setting="flashes"]');out.flashCheckboxBefore=await cb.isChecked();await cb.uncheck();
  out.flashCheckboxAfter=await cb.isChecked();out.saveFlashes=await page.evaluate(()=>window.__ANI_DEBUG__.getSave().settings.flashes);
  await page.locator('[data-done]').click();await page.locator('[data-resume]').click();await page.locator('.pause-screen').waitFor({state:'detached'});
  for(const [w] of cases.slice(0,2)){
   await page.evaluate(w=>{const d=window.__ANI_DEBUG__;d.resetBuild();d.giveWeapon(w);d.trainingTarget(1e9,'normal',55,0);},w);
   await page.waitForTimeout(300);
   const rows=await sample(page,3000);out[w].flashOff=analyze(rows);console.log(w,'OFF',JSON.stringify(out[w].flashOff));
   if(w==='blanket'){for(let i=0;i<200;i++){const wht=await page.evaluate(()=>{const e=window.__GAME.scene.getScene('Game').enemies.pool.items.find(e=>e.active);return e&&e.sprite.tintTopLeft!==0xffffff&&e.flash>0;});if(wht){await shot(page,'flash-off-soft-tint');break;}await page.waitForTimeout(8);}}
  }
  out.logs=logs;
 }finally{await browser.close();}
}
save('item2-flash',out);
