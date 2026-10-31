// usage: SHOT_DIR=final DATA_DIR=final node rotate-final.mjs
// In-play rotation P→L→P→L→P (real-time autopilot so the state is non-trivial): pause, state preservation, canvas size, resume.
import {launch,st,D,G,DATA,SHOTS} from '../orientation/lib.mjs';
import fs from 'fs';
const P={width:390,height:844},L={width:844,height:390};
const snap=(page)=>G(page,g=>{const act=g.enemies.pool.items.filter(e=>e.active);return {elapsed:+g.elapsed.toFixed(3),level:g.progression.level,xp:+g.progression.xp.toFixed(2),hp:+g.player.hp.toFixed(2),px:+g.player.x.toFixed(1),py:+g.player.y.toFixed(1),enemies:act.length,eHash:Math.round(act.reduce((s,e)=>s+e.x*3+e.y*7,0)),kills:g.combat.kills,rng:g.random.state,weapons:g.progression.weapons.map(w=>w.data.id+':'+w.level).join(','),passives:[...g.progression.passives].map(p=>p.join(':')).join(','),coins:g.coins(),chest:g.storedChest};});
const canvas=(page)=>page.evaluate(()=>{const c=document.querySelector('canvas');const b=c.getBoundingClientRect();return {css:[Math.round(b.width),Math.round(b.height)],attr:[c.width,c.height],vw:[innerWidth,innerHeight],cssMatchesViewport:Math.abs(b.width-innerWidth)<=1&&Math.abs(b.height-innerHeight)<=1};});
const diff=(a,b)=>Object.fromEntries(Object.entries(b).filter(([k,v])=>a[k]!==v).map(([k,v])=>[k,[a[k],v]]));
const {browser,ctx,page,logs}=await launch({...P,touch:true,seed:115});
const out=[];const rec=(k,v)=>{out.push({k,...v});console.log(k,JSON.stringify(v).slice(0,500));};
await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();
await D(page,'setInvincible',true);await D(page,'autopilot',true);
// real time: let the autopilot play + resolve level-ups by clicks
async function play(ms){const t0=Date.now();while(Date.now()-t0<ms){const s=await st(page);if(s.scene==='LevelUp'){await D(page,'chooseUpgrade',0);await page.waitForTimeout(200);await page.locator('[data-resume]:visible').first().click({timeout:300}).catch(()=>{});}else await page.waitForTimeout(150);}}
await play(9000);
let before=await snap(page);
rec('start P',{state:before,canvas:await canvas(page),mode:(await st(page)).layout.mode});
const seq=[['L',L],['P',P],['L',L],['P',P]];
for(const [name,size] of seq){
  const pre=await snap(page);
  await page.setViewportSize(size);await page.waitForTimeout(900);
  const s=await st(page);const post=await snap(page);const cv=await canvas(page);
  await page.waitForTimeout(1500);const post2=await snap(page);
  const resumeBtn=await page.locator('[data-resume]:visible').count();
  if(name==='L'&&!fs.existsSync(`${SHOTS}/rotate-play-L-paused.png`))await page.screenshot({path:`${SHOTS}/rotate-play-L-paused.png`});
  if(name==='P'&&!fs.existsSync(`${SHOTS}/rotate-play-P-paused.png`))await page.screenshot({path:`${SHOTS}/rotate-play-P-paused.png`});
  rec('rotate→'+name,{mode:s.layout.mode,paused:s.paused,reasons:s.pauseReasons,resumeVisible:resumeBtn,diffAtRotate:diff(pre,post),driftWhilePaused:diff(post,post2),canvas:cv});
  await page.locator('[data-resume]:visible').first().click({timeout:2000}).catch(e=>rec('resume-click-fail',{e:String(e).slice(0,120)}));
  await page.waitForTimeout(300);
  const s2=await st(page);await play(2500);const after=await snap(page);const cv2=await canvas(page);
  rec('resumed '+name,{paused:s2.paused,reasons:s2.pauseReasons,elapsedAdvance:+(after.elapsed-post2.elapsed).toFixed(2),levelMonotonic:after.level>=post2.level,killsMonotonic:after.kills>=post2.kills,weaponsSame:after.weapons===post2.weapons||after.weapons.startsWith(post2.weapons.split(',')[0]),weapons:[post2.weapons,after.weapons],canvas:cv2});
}
rec('console',{logs:logs.filter(l=>!/GPU stall/.test(l))});
fs.writeFileSync(`${DATA}/rotate-final.json`,JSON.stringify(out,null,1));await browser.close();
