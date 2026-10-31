// usage: node survey.mjs [filter] — 12 screens × viewport matrix; metrics → data/orientation/survey-<name>.json, key shots → shots/orientation/
import {launch,audit,st,D,G,SHOTS,DATA} from './lib.mjs';
import fs from 'fs';
const KEY=new Set(['p360x740','p390x844','p430x932','p360x932','l740x360','l844x390','l932x360','d1280x720','d1024x768','p768x1024','l932x430','d1366x650']);
const M=[];const add=(w,h,touch)=>M.push({name:`${w>=h?(Math.min(w,h)<=600&&w/h>=1.08?'l':'d'):'p'}${w}x${h}`,w,h,touch});
// P
for(const [w,h] of [[360,740],[360,800],[390,844],[430,932],[360,932],[768,1024],[820,1180],[390,400]])add(w,h,true);
// L
for(const [w,h] of [[740,360],[800,360],[844,390],[932,430],[932,360],[650,540],[800,600]])add(w,h,true);
// D
for(const [w,h] of [[1280,720],[1366,650],[1920,1080],[2560,1080]])add(w,h,false);
for(const [w,h] of [[1024,768],[1180,820]])add(w,h,true);
const SAFES={ 'p390x844':[{top:44,right:0,bottom:34,left:0,tag:'safeP'}],'l844x390':[{top:0,right:0,bottom:21,left:44,tag:'safeLL'},{top:0,right:44,bottom:21,left:0,tag:'safeLR'}]};
const filter=process.argv[2];
const results={};
async function shot(page,name,key){if(!key)return;await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));await page.screenshot({path:`${SHOTS}/${name}.png`});}
async function runOne(vp,safe){
  const tag=(safe?safe.tag:'safe0')+(process.env.FONT?'-f200':'');const name=`${vp.name}-${tag}`;const key=KEY.has(vp.name)||!!safe;
  const {browser,page,logs}=await launch({width:vp.w,height:vp.h,touch:vp.touch,safe});
  if(process.env.FONT)await page.evaluate(f=>{document.documentElement.style.fontSize=f+'px';},process.env.FONT);
  const out={};const rec=async(screen,extra={})=>{try{await page.waitForTimeout(250);out[screen]={...(await audit(page,screen!=='hud')),...extra};await shot(page,`${name}-${screen}`,key);}catch(e){out[screen]={error:String(e).slice(0,200)};}};
  const T=async(screen,fn)=>{try{await fn();}catch(e){out[screen]={error:'nav: '+String(e).slice(0,200)};}};
  try{
    await D(page,'unlockAll');await D(page,'setCoins',3000);
    await rec('title');
    await T('settings',async()=>{await page.locator('[data-settings]').first().click();await page.locator('[data-close]').first().waitFor();await rec('settings');
      // scroll content to end and capture
      await page.evaluate(()=>{document.querySelectorAll('.settings-content,[data-scene] *').forEach(e=>{if(e.scrollHeight>e.clientHeight+2&&/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollTop=e.scrollHeight;});});
      if(key)await page.screenshot({path:`${SHOTS}/${name}-settings-end.png`});
      await page.locator('[data-close]').first().click();});
    await T('codex',async()=>{await page.locator('[data-codex]').first().click();await page.waitForTimeout(300);await rec('codex');
      const e=page.locator('[data-entry]').first();if(await e.count()){await e.click();await page.waitForTimeout(250);out['codex-detail']={...(await audit(page,true))};await shot(page,`${name}-codex-detail`,key);}
      await page.locator('[data-close]').first().click();});
    await T('shop',async()=>{await page.locator('[data-shop]').first().click();await page.waitForTimeout(300);await rec('shop');
      const p=page.locator('[data-product]').nth(3);if(await p.count()){await p.click();await page.waitForTimeout(250);out['shop-selected']={...(await audit(page,true))};await shot(page,`${name}-shop-selected`,key);}
      await page.locator('[data-title]').first().click();});
    await page.getByTestId('start').click();await rec('characters');
    await page.locator('[data-character="ari"]').first().click().catch(()=>{});await page.waitForTimeout(250);if(key)await page.screenshot({path:`${SHOTS}/${name}-characters-ari.png`});
    await page.locator('[data-character="anni"]').first().click();
    await page.getByTestId('play').click();await rec('stage');
    await D(page,'setManualStep');await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await page.waitForTimeout(500);
    await D(page,'setInvincible',true);
    await D(page,'advance',5);if((await st(page)).scene!=='Game')throw new Error('modal open at hud');await rec('hud',{state:await st(page).then(s=>({display:s.display,camera:s.camera,layout:{mode:s.layout.mode,camera:s.layout.camera}}))});
    // levelup 3
    await T('levelup3',async()=>{await D(page,'levelUp');await page.locator('.levelup').waitFor();await rec('levelup3');});
    // pick to get out, build 4-card luck state
    await D(page,'chooseUpgrade',0);await page.locator('.levelup').waitFor({state:'detached'});
    await page.locator('[data-resume]').click({timeout:1500}).catch(()=>{});
    await T('levelup4',async()=>{for(let i=0;i<9;i++)await D(page,'givePassive','bell');let ok=false;
      for(let i=0;i<70&&!ok;i++){await D(page,'levelUp');await page.locator('.levelup').waitFor();const n=await page.locator('[data-upgrade]').count();if(n>=4){ok=true;break;}if((await st(page)).scene==='LevelUp'){await D(page,'chooseUpgrade',0);await page.locator('.levelup').waitFor({state:'detached'});await page.locator('[data-resume]').click({timeout:300}).catch(()=>{});}}
      if(!ok)throw new Error('no 4 cards');await rec('levelup4');
      // seal mode on 4
      const seal=page.locator('[data-seal]').first();if(await seal.count()){await seal.click().catch(()=>{});await page.waitForTimeout(200);out['levelup4-seal']={...(await audit(page,true))};await shot(page,`${name}-levelup4-seal`,key);}
      await page.evaluate(()=>window.__ANI_DEBUG__.chooseUpgrade(0));await page.waitForTimeout(200);});
    for(let i=0;i<4;i++){await page.locator('[data-resume]').click({timeout:500}).catch(()=>{});if((await st(page)).scene==='Game')break;if((await st(page)).scene==='LevelUp'){await D(page,'chooseUpgrade',0);await page.waitForTimeout(100);}}
    await T('chest',async()=>{await G(page,'g=>{g.storedChest=true;g.openChest();}');await page.locator('.chest').waitFor();await rec('chest-closed');
      await page.locator('[data-open]').click();await page.waitForTimeout(300);await rec('chest-open');
      for(let i=0;i<4;i++){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click().catch(()=>{});else{await page.locator('[data-claim]').click({timeout:400}).catch(()=>{});break;}await page.waitForTimeout(150);if((await st(page)).scene!=='Chest')break;}
      await page.waitForTimeout(200);for(let i=0;i<3;i++){await page.locator('[data-resume]').click({timeout:400}).catch(()=>{});}});
    await T('pause',async()=>{await page.locator('[data-pause]').first().click();await page.locator('[data-resume]').waitFor();await rec('pause');
      await page.locator('[data-end]').first().click({timeout:800}).then(async()=>{await page.waitForTimeout(200);out['pause-end-confirm']={...(await audit(page,true))};await shot(page,`${name}-pause-endconfirm`,key);await page.locator('[data-cancel]').first().click({timeout:800}).catch(()=>{});}).catch(()=>{});
      await page.locator('.pause [data-settings]').first().click({timeout:800}).then(async()=>{await page.waitForTimeout(250);await page.locator('[data-close]').first().click();}).catch(()=>{});
      await page.locator('[data-resume]').click();await page.waitForTimeout(200);});
    await T('revive',async()=>{await G(page,'g=>{g.player.stats.revival=1;g.player.hp=0;g.openModal("Revive");}');await page.locator('[data-revive]').waitFor();await rec('revive');await page.locator('[data-revive]').click();await page.waitForTimeout(250);await page.locator('[data-resume]').click({timeout:600}).catch(()=>{});});
    // result: give a few weapons first so the performance list has several rows
    await T('result',async()=>{await D(page,'giveWeapon','petal').catch(()=>{});await D(page,'advance',20);await G(page,'g=>g.finish(true)');await page.getByTestId('retry').waitFor();await rec('result');
      await page.evaluate(()=>{document.querySelectorAll('*').forEach(e=>{if(e.scrollHeight>e.clientHeight+2&&/auto|scroll/.test(getComputedStyle(e).overflowY))e.scrollTop=e.scrollHeight;});});if(key)await page.screenshot({path:`${SHOTS}/${name}-result-end.png`});});
  }catch(e){out._fatal=String(e).slice(0,300);}
  out._logs=logs.filter(l=>!/GPU stall/.test(l));
  fs.writeFileSync(`${DATA}/survey-${name}.json`,JSON.stringify(out,null,1));
  const bad=Object.entries(out).filter(([k,v])=>v&&typeof v==='object'&&!Array.isArray(v)).map(([k,v])=>v.error?k+':ERR':[v.small?.length&&'small'+v.small.length,v.docOverflowX&&'ovfX',v.covered?.length&&'cov'+v.covered.length,v.outsideSafe?.length&&'oob'+v.outsideSafe.length,v.over?.length&&'ovl'+v.over.length,v.clipped?.length&&'clip'+v.clipped.length,v.frameOut?.length&&'frame'+v.frameOut.length].filter(Boolean).length?k+':'+[v.small?.length&&'small'+v.small.length,v.docOverflowX&&'ovfX',v.covered?.length&&'cov'+v.covered.length,v.outsideSafe?.length&&'oob'+v.outsideSafe.length,v.over?.length&&'ovl'+v.over.length,v.clipped?.length&&'clip'+v.clipped.length,v.frameOut?.length&&'frame'+v.frameOut.length].filter(Boolean).join('/'):null).filter(Boolean);
  console.log(name,'logs',out._logs.length,'fatal',out._fatal||'-','|',bad.join(' '));
  await browser.close();
}
for(const vp of M){if(filter&&!vp.name.startsWith(filter))continue;await runOne(vp,null);for(const s of SAFES[vp.name]||[])await runOne(vp,s);}
