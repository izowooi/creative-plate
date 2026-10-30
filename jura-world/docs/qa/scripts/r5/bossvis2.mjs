// R1 B-04/B-13 regression: 90s-before banner, offscreen boss arrow, 90s-into-boss hint, telegraph. usage: node bossvis2.mjs d|m
import {launch,shot,st,toGame,handleModal,VP} from './lib.mjs';
const v=process.argv[2]==='m'?'m':'d';const {browser,page,logs}=await launch(v==='m'?VP.mobile:VP.desktop);
await toGame(page,{difficulty:'normal'});
const ctx={};const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);
await D('setInvincible',true);
await D('setElapsed',815);await D('advance',2);await page.waitForTimeout(400);
const toast=()=>page.locator('.toast').innerText().catch(()=>'');
console.log('toast@817', JSON.stringify(await toast()));await shot(page,`${v}-boss-banner`);
await D('setElapsed',899.5);await D('advance',1);await handleModal(page,await st(page),ctx);
let s=await st(page);console.log('boss started',s.bossStarted,'scene',s.scene);
await D('movePlayer',900,900);await D('advance',0.3);await page.waitForTimeout(300);await shot(page,`${v}-boss-arrow`);
console.log('arrow',await page.locator('.boss-direction').count(),'toast',JSON.stringify(await toast()));
// let boss come, take telegraph shots
for(let i=0;i<60;i++){await D('advance',1);const s2=await st(page);if(s2.scene!=='Game')await handleModal(page,s2,ctx);const b=s2.enemyDetails?.find(e=>e.role==='boss');if(b&&['telegraph','windup','warn'].some(k=>String(b.state).includes(k))){await page.waitForTimeout(150);await shot(page,`${v}-boss-telegraph`);console.log('boss state',b.state);break;}if(i===30)console.log('boss states',b?.state);}
// hint after 90s of boss time
await D('setInvincible',true);
for(let i=0;i<95;i++){await D('advance',1);const s3=await st(page);if(s3.scene!=='Game'){await handleModal(page,s3,ctx);}if(s3.bossElapsedSeconds>=91)break;}
await D('damageEnemies',0);await page.waitForTimeout(300);const s4=await st(page);console.log('bossElapsed',s4.bossElapsedSeconds,'toast',JSON.stringify(await toast()));await shot(page,`${v}-boss-hint`);
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
