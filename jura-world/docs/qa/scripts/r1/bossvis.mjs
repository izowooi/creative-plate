import {launch,shot,st,toGame} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:'normal'});
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();d.trainingTarget(1);d.damageEnemies(1e9);d.spawnEnemy('boss_capybara',220,0);});
// phase 1: capture telegraph arrow
let states=new Set(),shotTel=false;
await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(4));
for(let i=0;i<200;i++){await page.waitForTimeout(40);const s=await st(page);const b=s.enemyDetails.find(e=>e.role==='boss');if(!b)break;states.add(b.state);if(b.state==='telegraph'&&!shotTel){await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(.05));await page.waitForTimeout(300);await shot(page,'boss-telegraph');shotTel=true;await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(4));}}
console.log('boss states phase1',[...states],'telegraph shot',shotTel);
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.damageEnemies(8200,'boss');d.setTimeScale(10);});
let seen=false,states2=new Set();
for(let i=0;i<400;i++){await page.waitForTimeout(40);const s=await st(page);const b=s.enemyDetails.find(e=>e.role==='boss');if(b)states2.add(b.state+':'+Math.round(b.hp));if(s.hazards>0){await page.evaluate(()=>window.__ANI_DEBUG__.setTimeScale(.05));await page.waitForTimeout(300);await shot(page,'boss-hazard-ring');seen=true;console.log('hazards',s.hazards);break;}}
console.log('ring seen',seen,[...states2].slice(0,6));
await shot(page,'boss-field2');
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
