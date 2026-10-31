// usage: SHOT_DIR=final DATA_DIR=final node regress.mjs [pause|px|title|o1]...  (no arg = all)
// Independent regression checks for the orientation fix round: pause button count, character px, portrait title, 200% text level-up.
import {launch,st,D,G,DATA,SHOTS} from '../orientation/lib.mjs';
import fs from 'fs';
const which=process.argv.slice(2);const want=k=>!which.length||which.includes(k);
const out={};const rec=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v).slice(0,700));};
const toGame=async(page)=>{await page.getByTestId('start').click();await page.getByTestId('play').click();await D(page,'setManualStep');await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await page.waitForTimeout(300);};
const SIZES=[[360,740,1],[390,844,1],[430,932,1],[390,400,1],[740,360,1],[844,390,1],[932,430,1],[1024,768,1],[1280,720,0],[1920,1080,0]];

if(want('pause')){
  const rows=[];
  for(const [w,h,t] of SIZES){
    const {browser,page,logs}=await launch({width:w,height:h,touch:!!t});await toGame(page);
    const r=await page.evaluate(()=>{const vis=e=>{const b=e.getBoundingClientRect();if(b.width<1||b.height<1)return false;for(let p=e;p&&p!==document;p=p.parentElement){if(p.hidden)return false;const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden')return false;}return true;};
      const R=e=>{const b=e.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)];};
      const hudButtons=[...document.querySelectorAll('.hud button,[data-scene="HUD"] button')].filter(vis).map(e=>({label:(e.getAttribute('aria-label')||e.innerText||'').trim().slice(0,20),attrs:[...e.attributes].map(a=>a.name).filter(n=>n.startsWith('data-')).join(','),r:R(e)}));
      const pause=[...document.querySelectorAll('[data-pause],[data-aux-pause],[aria-label*="정지"],[aria-label*="일시"]')].filter(vis).map(e=>({attrs:[...e.attributes].map(a=>a.name).join(','),label:e.getAttribute('aria-label'),r:R(e)}));
      return {hudButtons,pause,layout:document.documentElement.dataset.layout};});
    rows.push({size:`${w}x${h}`,layout:r.layout,pauseVisible:r.pause.length,pause:r.pause,hudButtons:r.hudButtons.map(b=>`${b.label||b.attrs}@${b.r.join(',')}`),logs:logs.filter(l=>!/GPU stall/.test(l))});
    if([[390,844],[844,390],[1280,720]].some(([a,b])=>a===w&&b===h))await page.screenshot({path:`${SHOTS}/hud-${w}x${h}.png`});
    await browser.close();
  }
  rec('pause-buttons',rows);
}
if(want('px')){
  const rows=[];
  for(const [w,h,t] of SIZES){
    const {browser,page}=await launch({width:w,height:h,touch:!!t});await toGame(page);
    const r=await G(page,g=>{const cam=g.cameras.main;g.enemies.pool.clear();for(let i=0;i<30;i++)g.spawner.spawn(g.player,g.view.worldWidth,g.view.worldHeight);
      const act=g.enemies.pool.items.filter(e=>e.active);const px=e=>e.sprite.displayHeight*cam.zoom;const normals=act.filter(e=>(e.data.role??'normal')==='normal');
      const res={zoom:+cam.zoom.toFixed(3),player:+px(g.player).toFixed(1),n:normals.length,enemyMin:+Math.min(...normals.map(px)).toFixed(1),enemyMax:+Math.max(...normals.map(px)).toFixed(1)};g.enemies.pool.clear();return res;});
    rows.push({size:`${w}x${h}`,...r});await browser.close();
  }
  rec('character-px',rows);
}
if(want('title')){
  const rows=[];
  for(const [w,h] of [[360,740],[390,844],[430,932],[844,390],[1280,720]]){
    const {browser,page}=await launch({width:w,height:h,touch:w<500||h<500});await page.waitForTimeout(800);
    const r=await page.evaluate(()=>{const R=s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return null;const b=e.getBoundingClientRect();return {y:Math.round(b.y),b:Math.round(b.bottom),h:Math.round(b.height)};};
      const menu=R('.title-menu'),scene=R('.title-scene'),mark=R('.title-mark'),friends=R('.title-friends'),p=R('.title-scene p');
      const content=[mark,friends,p].filter(Boolean);const contentBottom=Math.max(...content.map(c=>c.b));
      return {scene,mark,friends,tagline:p,menu,gapSceneToMenu:menu&&scene?menu.y-contentBottom:null,innerH:innerHeight};});
    rows.push({size:`${w}x${h}`,...r});
    if([[390,844],[360,740],[430,932]].some(([a,b])=>a===w&&b===h))await page.screenshot({path:`${SHOTS}/title-${w}x${h}.png`});
    await browser.close();
  }
  rec('title',rows);
}
if(want('o1')){
  const AUD=`(()=>{const cards=[...document.querySelectorAll('[data-upgrade]')].filter(e=>e.getBoundingClientRect().width>1);
    const R=e=>{const b=e.getBoundingClientRect();return {x:b.x,y:b.y,r:b.right,b:b.bottom,w:b.width,h:b.height};};
    const rs=cards.map(R);const overlaps=[];
    for(let i=0;i<rs.length;i++)for(let j=i+1;j<rs.length;j++){const ix=Math.min(rs[i].r,rs[j].r)-Math.max(rs[i].x,rs[j].x),iy=Math.min(rs[i].b,rs[j].b)-Math.max(rs[i].y,rs[j].y);if(ix>1&&iy>1)overlaps.push([i,j,Math.round(ix),Math.round(iy)]);}
    // text escaping its own card
    const escapes=[];cards.forEach((c,i)=>{const cr=R(c);c.querySelectorAll('*').forEach(e=>{const b=e.getBoundingClientRect();if(b.width<1||b.height<1)return;if(!(e.textContent||'').trim()&&!e.querySelector('img'))return;if(b.bottom>cr.b+1.5||b.right>cr.r+1.5||b.top<cr.y-1.5||b.left<cr.x-1.5)escapes.push(i+':'+e.tagName.toLowerCase()+'.'+String(e.className).slice(0,16)+' by '+Math.round(Math.max(b.bottom-cr.b,b.right-cr.r,cr.y-b.top,cr.x-b.left)));});});
    // sibling text overlap: any card text element overlapping another card's rect
    const cross=[];cards.forEach((c,i)=>{c.querySelectorAll('*').forEach(e=>{const b=e.getBoundingClientRect();if(b.width<1||b.height<1||!(e.textContent||'').trim())return;rs.forEach((o,j)=>{if(j===i)return;const ix=Math.min(b.right,o.r)-Math.max(b.left,o.x),iy=Math.min(b.bottom,o.b)-Math.max(b.top,o.y);if(ix>1&&iy>1)cross.push(i+'->'+j+':'+e.tagName.toLowerCase());});});});
    const sc=document.querySelector('.upgrades');const fs=parseFloat(getComputedStyle(document.documentElement).fontSize);
    return {n:cards.length,fontPx:fs,cardRects:rs.map(r=>[Math.round(r.x),Math.round(r.y),Math.round(r.w),Math.round(r.h)]),overlaps,escapes:escapes.slice(0,8),cross:cross.slice(0,8),scroller:sc?{sh:sc.scrollHeight,ch:sc.clientHeight,scrollable:sc.scrollHeight>sc.clientHeight+1}:null,docX:document.documentElement.scrollWidth>innerWidth};})()`;
  const rows=[];
  for(const [w,h,font] of [[360,740,32],[360,740,0],[390,844,32],[740,360,32],[844,390,32],[1280,720,32],[740,360,0]]){
    for(const cards of [3,4]){
      const {browser,page,logs}=await launch({width:w,height:h,touch:w<500||h<500});if(font)await page.evaluate(f=>{document.documentElement.style.fontSize=f+'px';},font);
      await toGame(page);
      if(cards===4)for(let i=0;i<9;i++)await D(page,'givePassive','bell');
      let ok=false;for(let i=0;i<80;i++){await D(page,'levelUp');await page.locator('.levelup').waitFor();const n=await page.locator('[data-upgrade]').count();if(n>=cards||cards===3){ok=true;break;}await D(page,'chooseUpgrade',0);await page.locator('.levelup').waitFor({state:'detached'});await page.locator('[data-resume]').click({timeout:300}).catch(()=>{});}
      await page.waitForTimeout(500);
      const a=ok?await page.evaluate(AUD):{err:'no '+cards+' cards'};
      rows.push({size:`${w}x${h}`,font:font||16,asked:cards,...a,logs:logs.filter(l=>!/GPU stall/.test(l)).length});
      if(font===32&&((w===360&&h===740)||(w===740&&h===360)))await page.screenshot({path:`${SHOTS}/o1-${w}x${h}-f200-lv${cards}.png`});
      if(!font&&w===740&&cards===4)await page.screenshot({path:`${SHOTS}/lv4-740x360.png`});
      await browser.close();
    }
  }
  rec('o1-levelup',rows);
}
fs.writeFileSync(`${DATA}/regress-${which.join('_')||'all'}.json`,JSON.stringify(out,null,1));
