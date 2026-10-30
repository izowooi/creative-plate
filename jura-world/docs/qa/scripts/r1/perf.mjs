import {launch,shot,st,toGame} from './lib.mjs';
for(const [name,vp] of [['d',{width:1280,height:720}],['m',{width:390,height:844}]]){
const {browser,page,logs}=await launch(vp);
await toGame(page,{difficulty:'normal'});
console.log(name,'telemetry api:',await page.evaluate(()=>({getTelemetry:typeof window.__ANI_DEBUG__.getTelemetry,caps:typeof window.__ANI_DEBUG__.getTelemetryCapabilities})));
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();for(const w of ['petal','hoop','puddle','blanket','cloud_nest','marshmallow'])for(let i=0;i<6;i++)d.giveWeapon(w);d.setElapsed(700);d.spawnEnemies(240,300);});
await page.waitForTimeout(3000);
const f=[];for(let i=0;i<10;i++){await page.waitForTimeout(500);const s=await st(page);if(s.scene==='LevelUp')await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));f.push([s.fps,s.enemies,s.projectiles,s.gems]);}
console.log(name,'dense fps/enemies/proj/gems',JSON.stringify(f.map(x=>[+x[0].toFixed(0),x[1],x[2],x[3]])));
await shot(page,`${name}-30-dense`);
if(name==='d'){
 // hidden tab auto-pause
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});await page.waitForTimeout(500);
 const s=await st(page);console.log('hidden tab -> scene',s.scene,'modal',s.modal);
 const t=s.time;await page.waitForTimeout(600);console.log('time advanced while hidden',(await st(page)).time-t);
 await page.evaluate(()=>{Object.defineProperty(document,'hidden',{value:false,configurable:true});document.dispatchEvent(new Event('visibilitychange'));});await page.waitForTimeout(500);console.log('after visible, scene',(await st(page)).scene,'(auto-resume would be a bug)');
 // resize rotation
}
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();}
