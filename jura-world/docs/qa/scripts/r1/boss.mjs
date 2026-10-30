import {launch,shot,st,toGame} from './lib.mjs';
import fs from 'fs';
const builds={
 A:{w:[['petal','sprout'],['cloud_nest','pinwheel'],['popcorn'],['blanket'],['pudding'],['marshmallow']],p:{sprout:1,pocket:2,metronome:2,pinwheel:1,picnic:1,tea:4},evo:['petal','cloud_nest']},
 B:{w:[['hoop','knot'],['puddle','picnic'],['cloud_nest','pinwheel'],['blanket'],['pudding'],['marshmallow']],p:{knot:4,picnic:4,pad:1,pinwheel:1,tea:4,basket:1},evo:['hoop','puddle','cloud_nest']},
 C:{w:[['bubble_ball','pad'],['bamboo_clap','pocket'],['blanket'],['pudding'],['marshmallow'],['cloud_nest']],p:{pad:1,pocket:2,metronome:2,picnic:1,knot:1,tea:4},evo:['bubble_ball','bamboo_clap']},
};
const which=process.argv[2]||'A', diff=process.argv[3]||'normal';
const b=builds[which];
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:diff});
await page.evaluate(({b})=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.resetBuild();
 for(const [w] of b.w)for(let i=0;i<6;i++)d.giveWeapon(w);
 for(const [p,n] of Object.entries(b.p))for(let i=0;i<n;i++)d.givePassive(p);
 d.setElapsed(320);for(const e of b.evo)d.evolve(e);
 d.setElapsed(899.8);d.setTimeScale(3);},{b});
let dir='',t0=Date.now(),a=0,bossStart=null,log=[];
const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
let res=null;
while((Date.now()-t0)/1000<240){
  const s=await st(page);
  if(s.scene==='Result'){res={bossSeconds:s.bossElapsedSeconds};break;}
  if(s.scene==='LevelUp'){await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));continue;}
  if(s.scene==='Chest'){await page.locator('[data-open]').click().catch(()=>{});await page.waitForTimeout(100);for(let i=0;i<4;i++){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click().catch(()=>{});else{await page.locator('[data-claim]').click({timeout:300}).catch(()=>{});break;}await page.waitForTimeout(100);if((await st(page)).scene!=='Chest')break;}continue;}
  if(s.scene==='Revive'){await page.locator('[data-revive]').click();continue;}
  const boss=s.enemyDetails.find(e=>e.role==='boss');
  if(boss&&bossStart===null){bossStart=s.time;log.push('boss spawned, weapons '+JSON.stringify(s.weapons.map(w=>w.id+(w.evolved?'*':''))));}
  let vx=0,vy=0;
  if(boss){const dx=boss.x-s.player.x,dy=boss.y-s.player.y,d=Math.hypot(dx,dy)||1;const tx=-dy/d,ty=dx/d;const inward=d>190?1:d<120?-1:0;vx=tx*.8+dx/d*inward;vy=ty*.8+dy/d*inward;}
  else{a+=.05;vx=Math.cos(a);vy=Math.sin(a);}
  const keys=[];if(vx>.3)keys.push('ArrowRight');if(vx<-.3)keys.push('ArrowLeft');if(vy>.3)keys.push('ArrowDown');if(vy<-.3)keys.push('ArrowUp');
  await setDir(keys.join(','));
  if(boss&&Math.round(s.bossElapsedSeconds)%15===0)log.push(`boss t=${s.bossElapsedSeconds.toFixed(0)} hp=${Math.round(boss.hp)} state=${boss.state} dist=${Math.hypot(boss.x-s.player.x,boss.y-s.player.y).toFixed(0)}`);
  await page.waitForTimeout(80);
}
await setDir('');
let text='';
if(res){await page.waitForTimeout(600);await shot(page,`boss-${which}-${diff}-result`);text=(await page.locator('[data-scene="Result"]').innerText()).replace(/\n+/g,' | ');}
console.log(which,diff,JSON.stringify(res),'real',((Date.now()-t0)/1000).toFixed(0),'sim-ttk(3x)');
console.log([...new Set(log)].slice(0,12).join('\n'));console.log(text.slice(0,700));
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
