import {launch,shot,st,toGame} from './lib.mjs';
import fs from 'fs';
const diff=process.argv[2]||'relaxed', cap=Number(process.argv[3]||420), tag=process.argv[4]||'bot', TS=Number(process.argv[5]||1), INV=process.argv[6]==='inv';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:diff});await page.evaluate(({TS,INV})=>{const d=window.__ANI_DEBUG__;d.setTimeScale(TS);if(INV)d.setInvincible();},{TS,INV});
const rows=[];let lastMin=-1,dir='',t0=Date.now(),a=0,events=[];
const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
let firstChest=null,firstEvo=null,levelsPicked=0,recAccepted=0;
while((Date.now()-t0)/1000<cap){
  const s=await st(page);
  if(s.scene==='Result'){events.push('RESULT at '+s.time+' boss '+s.bossElapsedSeconds);await page.waitForTimeout(500);await shot(page,tag+'-result');events.push('RESULT TEXT '+(await page.locator('[data-scene="Result"]').innerText()).replace(/\n+/g,' | '));break;}
  if(s.scene==='LevelUp'){const badge=await page.evaluate(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')];const i=cards.findIndex(c=>c.querySelector('.badge'));return {i,n:cards.length,txt:cards.map(c=>c.innerText.replace(/\n+/g,' / '))};});
    levelsPicked++;if(badge.i>=0)recAccepted++;if(levelsPicked<=3||badge.i>=0&&levelsPicked<8)events.push(`LV${s.level} t=${s.time.toFixed(0)} cards=${JSON.stringify(badge.txt)}`);
    await page.evaluate(i=>window.__ANI_DEBUG__.chooseUpgrade(i<0?0:i),badge.i);await page.waitForTimeout(100);continue;}
  if(s.scene==='Chest'){events.push(`CHEST modal t=${s.time.toFixed(1)}`);if(firstChest===null)firstChest=s.time;
    await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(150);
    for(let i=0;i<4;i++){const n=await page.locator('[data-upgrade]').count();if(!n){await page.locator('[data-claim]').click({timeout:500}).catch(()=>{});break;}
      const ev=await page.evaluate(()=>[...document.querySelectorAll('[data-upgrade]')].map(c=>c.innerText.replace(/\n+/g,' / ')));events.push('chest options '+JSON.stringify(ev));await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(200);if((await st(page)).scene!=='Chest')break;}
    const s2=await st(page);const ev=s2.weapons.filter(w=>w.evolved);if(ev.length&&firstEvo===null){firstEvo=s2.time;events.push('FIRST EVO t='+s2.time.toFixed(1)+' '+ev.map(w=>w.id));}
    continue;}
  if(s.scene==='Revive'){events.push('REVIVE t='+s.time.toFixed(1));await page.locator('[data-revive]').click();continue;}
  // steering
  let vx=0,vy=0;const px=s.player.x,py=s.player.y;
  for(const e of s.enemyDetails){const dx=px-e.x,dy=py-e.y,d=Math.hypot(dx,dy)||1;if(d<260){const w=(260-d)/260;vx+=dx/d*w*(e.role!=='normal'?2.5:1);vy+=dy/d*w*(e.role!=='normal'?2.5:1);}}
  a+=0.05;vx+=Math.cos(a)*0.5;vy+=Math.sin(a)*0.5;
  const keys=[];if(vx>.25)keys.push('ArrowRight');if(vx<-.25)keys.push('ArrowLeft');if(vy>.25)keys.push('ArrowDown');if(vy<-.25)keys.push('ArrowUp');
  await setDir(keys.join(','));
  const m=s.bossStarted?15+Math.floor(s.bossElapsedSeconds/20):Math.floor(s.time/60);
  if(m!==lastMin){lastMin=m;rows.push({elites:s.enemyDetails.filter(e=>e.role!=='normal').map(e=>e.id+':'+Math.round(e.hp)).join(','),boss:s.bossStarted,min:m,time:+s.time.toFixed(1),real:+((Date.now()-t0)/1000).toFixed(0),level:s.level,kills:s.kills,hp:+s.player.hp.toFixed(0),maxHp:s.playerStats.maxHp,enemies:s.enemies,fps:+s.fps.toFixed(0),weapons:s.weapons.map(w=>w.id+':L'+w.level+(w.evolved?'*':'')).join(' '),passives:JSON.stringify(s.passives),coins:s.coins,rawXp:s.rawXp,gems:s.gems,proj:s.projectiles,res:s.resources});console.log(JSON.stringify(rows.at(-1)));if(m===2||m===5)await shot(page,`${tag}-m${m}`);}
  await page.waitForTimeout(120);
}
const s=await st(page);
await shot(page,`${tag}-end`);
fs.writeFileSync(`./${tag}.json`,JSON.stringify({rows,events,logs,firstChest,firstEvo,levelsPicked,recAccepted,final:{scene:s.scene,time:s.time,level:s.level,kills:s.kills,save:await page.evaluate(()=>window.__ANI_DEBUG__.getSave())}},null,1));
console.log('DONE',s.scene,s.time,s.level,s.kills,'events',events.length);
await browser.close();
