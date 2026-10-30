// B-14 (자석 레벨 분산) + 해금 저장 + 결과→재도전. 디버그 변경(spawn/damage/advance)을 쓰므로 밸런스 근거로는 쓰지 않는다.
import {launch,shot,st,toGame,handleModal,URL} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:'normal'});
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
await D('setInvincible',true);
// 5분까지 자동 조종(배속)으로 가서 바닥에 블록을 쌓은 뒤 자석으로 한꺼번에 흡수
await D('autopilot',true);
for(let i=0;i<400;i++){const s=await st(page);if(await handleModal(page,s,ctx))continue;if(s.time>=200)break;await D('advance',2);}
await D('autopilot',false);await D('trainingTarget',1);await D('damageEnemies',1e9);
for(let i=0;i<30;i++)await D('spawnEnemy','elite_otter',Math.cos(i)*180,Math.sin(i)*180);await D('damageEnemies',1e9);   // 엘리트 30마리(XP 60) → 큰 블록 다수
const before=await st(page);console.log('before magnet level',before.level,'xp',before.xp.toFixed(0),'gems',before.gems,'rawOnGround',before.rawXp?.onGround);
await D('spawnPickup','magnet');
const trace=[];let maxPending=0,maxCards=0;
for(let i=0;i<120;i++){await D('advance',0.25);const s=await st(page);
  const cards=await page.locator('[data-upgrade]').count();
  trace.push({t:+s.time.toFixed(2),lvl:s.level,pending:s.pendingChoices,deferred:Math.round(s.deferredXp),scene:s.scene,cards});
  maxPending=Math.max(maxPending,s.pendingChoices);
  if(s.scene==='LevelUp'){await shot(page,'d-b14-levelup-queue');await D('chooseUpgrade',0);await page.waitForTimeout(40);}
  else await handleModal(page,s,ctx);}
const after=await st(page);
const first=trace.filter((x,i)=>i===0||x.lvl!==trace[i-1].lvl).slice(0,14);
console.log('level changes (t,lvl,pending,deferred):',JSON.stringify(first.map(x=>[x.t,x.lvl,x.pending,x.deferred])));
console.log('B-14 maxPending',maxPending,'final level',after.level,'deferred left',Math.round(after.deferredXp),'level gained',after.level-before.level);
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
