// usage: node rotate.mjs — rotation (P<->L via viewport resize), state preservation across screens/modals
import {launch,st,D,G,DATA,SHOTS} from './lib.mjs';
import fs from 'fs';
const P={width:390,height:844},L={width:844,height:390};
const out={};const rec=(k,v)=>{out[k]=v;console.log(k,JSON.stringify(v).slice(0,600));};
const snap=(page)=>G(page,g=>{const act=g.enemies.pool.items.filter(e=>e.active);return {elapsed:+g.elapsed.toFixed(3),sim:+g.simulationTime.toFixed(3),level:g.progression.level,xp:+g.progression.xp.toFixed(2),pending:g.progression.pending,hp:+g.player.hp.toFixed(2),px:+g.player.x.toFixed(1),py:+g.player.y.toFixed(1),enemies:act.length,eHash:Math.round(act.reduce((s,e)=>s+e.x*3+e.y*7,0)),kills:g.combat.kills,rng:g.random.state,coins:g.coins(),chestRemaining:g.chestRemaining,storedChest:g.storedChest,openedChests:g.openedChests,rerolls:g.rerolls,skips:g.skips,banishes:g.banishes,weapons:g.progression.weapons.length,revivals:g.player.revivalsUsed||0,gems:g.gems.pool.items.filter(e=>e.active).length};});
const diff=(a,b)=>Object.fromEntries(Object.entries(b).filter(([k,v])=>a[k]!==v).map(([k,v])=>[k,[a[k],v]]));
const settle=async(page,size)=>{await page.setViewportSize(size);await page.waitForTimeout(700);};
const rot=async(page)=>{const s=await page.viewportSize();await settle(page,s.width>s.height?P:L);};
const start=async(opts={})=>{const r=await launch({...P,touch:true});const {page}=r;await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setInvincible',true);await page.waitForTimeout(opts.warm??2500);return r;};
const resumeVisible=(page)=>page.locator('[data-resume]:visible').count();
const wait=ms=>new Promise(r=>setTimeout(r,ms));

// 1. combat rotation ×  P→L→P→L→P with 600ms between: stop+state+resume
{const {browser,ctx,page,logs}=await start();
 const s0=await snap(page);await settle(page,L);const s1=await snap(page);const st1=await st(page);
 const reasons1=st1.pauseReasons,mode1=st1.layout.mode,paused1=st1.paused;
 await page.waitForTimeout(1500);const s2=await snap(page);
 await page.screenshot({path:`${SHOTS}/rotate-combat-L-paused.png`});
 const overlay=await page.locator('[data-resume]').first().isVisible().catch(()=>false);const enabled=await page.locator('[data-resume]').first().isEnabled().catch(()=>null);
 rec('1.combat P→L',{reasons:reasons1,mode:mode1,paused:paused1,diffBeforeAfterRotate:diff(s0,s1),driftWhilePaused1_5s:diff(s1,s2),resumeVisible:overlay,resumeEnabled:enabled,cameraL:st1.layout.camera});
 await page.locator('[data-resume]').first().click();await page.waitForTimeout(1000);const s3=await snap(page);const st3=await st(page);
 rec('1b.resume',{paused:st3.paused,reasons:st3.pauseReasons,elapsedAdvance:+(s3.elapsed-s2.elapsed).toFixed(2),hp:[s2.hp,s3.hp],enemiesBeforeAfter:[s2.enemies,s3.enemies]});
 // rapid multi rotations
 const sr0=await snap(page);for(let i=0;i<5;i++){await page.setViewportSize(i%2?L:P);await page.waitForTimeout(90);}await page.setViewportSize(P);await page.waitForTimeout(800);
 const sr1=await snap(page);const str=await st(page);
 rec('2.rapid×6 final P',{mode:str.layout.mode,paused:str.paused,reasons:str.pauseReasons,diff:diff(sr0,sr1),resume:await resumeVisible(page)});
 await page.locator('[data-resume]').first().click();await page.waitForTimeout(500);const sr2=await st(page);rec('2b.after resume',{paused:sr2.paused,reasons:sr2.pauseReasons});
 // small same-orientation address-bar change
 const sa0=await snap(page);await page.setViewportSize({width:390,height:790});await page.waitForTimeout(700);const sa=await st(page);rec('3.small resize 844→790',{paused:sa.paused,reasons:sa.pauseReasons,mode:sa.layout.mode});await page.setViewportSize(P);await page.waitForTimeout(500);
 // big resize same orientation (>=20% area)
 await page.setViewportSize({width:300,height:560});await page.waitForTimeout(700);const sb=await st(page);rec('3b.big resize 390x844→300x560',{paused:sb.paused,reasons:sb.pauseReasons,mode:sb.layout.mode});
 await page.locator('[data-resume]').first().click().catch(()=>{});await page.waitForTimeout(300);await page.setViewportSize(P);await page.waitForTimeout(700);await page.locator('[data-resume]').first().click({timeout:1500}).catch(()=>{});
 // 180° emulation: orientation change event with same size
 await page.evaluate(()=>screen.orientation.dispatchEvent(new Event('change')));await page.waitForTimeout(700);const s180=await st(page);rec('4.180° (emulated orientationchange, same size)',{paused:s180.paused,reasons:s180.pauseReasons});
 rec('console',logs.filter(l=>!/GPU stall/.test(l)));await browser.close();}

// 5. finger held through rotation
{const {browser,ctx,page,logs}=await start({warm:500});const cdp=await ctx.newCDPSession(page);
 const T=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(p=>({x:p[0],y:p[1],id:p[2]??1,radiusX:1,radiusY:1,force:1}))});
 await T('touchStart',[[195,760]]);await page.waitForTimeout(40);await T('touchMove',[[229,760]]);await page.waitForTimeout(600);
 const moving=await snap(page);await settle(page,L);const sA=await snap(page);await page.waitForTimeout(800);const sB=await snap(page);
 await page.locator('[data-resume]').first().click().catch(()=>{});await page.waitForTimeout(600);const sC=await snap(page);
 rec('5.finger held through P→L (finger still down, no new touch)',{displacedWhileHeldBefore:moving.px,pausedMotion:Math.abs(sB.px-sA.px)<1,afterResumeMoved:Math.round(Math.hypot(sC.px-sB.px,sC.py-sB.py)),note:'moved>0 after resume means old finger still drives'});
 await T('touchEnd',[]);await browser.close();}

// 6. levelup / chest / revive / pause+settings / codex rotation
{const {browser,page,logs}=await start({warm:300});
 await D(page,'levelUp');await page.locator('.levelup').waitFor();const cards=await page.locator('.upgrades').innerText();const a=await snap(page);
 await settle(page,L);const b=await snap(page);const cards2=await page.locator('.upgrades').innerText();const stl=await st(page);
 await page.screenshot({path:`${SHOTS}/rotate-levelup-L.png`});
 rec('6.levelup P→L',{sameCards:cards===cards2,stateDiff:diff(a,b),resumeShown:await resumeVisible(page),reasons:stl.pauseReasons,scene:stl.scene});
 await rot(page);const cards3=await page.locator('.upgrades').innerText();rec('6b.levelup L→P back',{sameCards:cards===cards3});
 await settle(page,L);await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(400);const stp=await st(page);rec('6c.pick in L',{scene:stp.scene,reasons:stp.pauseReasons,resumeShown:await resumeVisible(page)});
 await page.locator('[data-resume]').first().click();await page.waitForTimeout(300);rec('6d.resumed',{paused:(await st(page)).paused,reasons:(await st(page)).pauseReasons});
 // chest closed
 await settle(page,P);await page.locator('[data-resume]').first().click({timeout:800}).catch(()=>{});
 await G(page,g=>{g.storedChest=true;g.openChest();});await page.locator('.chest').waitFor();const c0=await snap(page);const ct0=await page.locator('.chest').innerText();await settle(page,L);const c1=await snap(page);const ct1=await page.locator('.chest').innerText();
 rec('7.chest(closed) P→L',{same:ct0===ct1,diff:diff(c0,c1),open:await page.locator('[data-open]').count()});
 await page.locator('[data-open]').click();await page.waitForTimeout(300);const o0=await snap(page);const ot0=await page.locator('.chest').innerText();await rot(page);const o1=await snap(page);const ot1=await page.locator('.chest').innerText();
 rec('7b.chest(opened) L→P',{same:ot0===ot1,diff:diff(o0,o1),textSample:ot1.replace(/\n+/g,' | ').slice(0,160)});
 for(let i=0;i<5;i++){if(await page.locator('[data-upgrade]').count())await page.locator('[data-upgrade]').first().click().catch(()=>{});else{await page.locator('[data-claim]').click({timeout:400}).catch(()=>{});break;}await page.waitForTimeout(200);if((await st(page)).scene!=='Chest')break;}
 await page.waitForTimeout(300);const cs=await st(page);rec('7c.chest done',{scene:cs.scene,reasons:cs.pauseReasons,chestRemaining:(await snap(page)).chestRemaining});
 for(let i=0;i<3;i++)await page.locator('[data-resume]').first().click({timeout:600}).catch(()=>{});
 // revive
 await G(page,g=>{g.player.stats.revival=2;g.player.hp=0;g.openModal('Revive');});await page.locator('[data-revive]').waitFor();const r0=await snap(page);const rt0=await page.locator('.revive').innerText();await rot(page);const r1=await snap(page);const rt1=await page.locator('.revive').innerText();
 rec('8.revive rotate',{sameText:rt0===rt1,diff:diff(r0,r1)});
 await page.locator('[data-revive]').click();await page.waitForTimeout(300);const r2=await snap(page);rec('8b.revive click once',{revivals:r2.revivals,hp:r2.hp});
 for(let i=0;i<3;i++)await page.locator('[data-resume]').first().click({timeout:600}).catch(()=>{});await page.waitForTimeout(300);
 // pause → settings → rotate; pause→codex → rotate
 await page.locator('[data-pause]').first().click();await page.locator('[data-resume]').waitFor();await page.locator('.pause [data-settings]').click();await page.waitForTimeout(300);
 const set0=await page.evaluate(()=>!!document.querySelector('.settings'));await rot(page);const set1=await page.evaluate(()=>!!document.querySelector('.settings'));
 rec('9.pause→settings rotate',{before:set0,after:set1,scene:(await st(page)).scene});await page.screenshot({path:`${SHOTS}/rotate-settings-in-pause.png`});
 await page.locator('[data-close]').first().click();await page.waitForTimeout(300);
 await page.locator('.pause [data-codex]').click().catch(()=>{});await page.waitForTimeout(300);await page.locator('[data-tab="enemies"]').click().catch(()=>{});await page.locator('[data-entry="9"]').click().catch(()=>{});await page.waitForTimeout(200);
 const cdx0=await page.evaluate(()=>document.querySelector('.codex-detail')?.innerText||document.querySelector('.codex')?.innerText||'');await rot(page);const cdx1=await page.evaluate(()=>document.querySelector('.codex-detail')?.innerText||document.querySelector('.codex')?.innerText||'');rec('9b.pause→codex detail rotate',{same:cdx0===cdx1,len:cdx0.length});
 await page.locator('[data-close]').first().click().catch(()=>{});await page.waitForTimeout(300);await page.locator('[data-resume]').first().click().catch(()=>{});await page.waitForTimeout(300);
 rec('console',logs.filter(l=>!/GPU stall/.test(l)));await browser.close();}

// 10. menus: characters selected, shop selection/refund, result coins
{const {browser,page,logs}=await launch({...P,touch:true});
 await D(page,'unlockAll');await D(page,'setCoins',1000);
 await page.getByTestId('start').click();await page.locator('[data-character="lucy"]').click();const sel0=await page.evaluate(()=>document.querySelector('[data-character][aria-pressed="true"],[data-character].selected,[data-character][aria-selected="true"]')?.dataset.character);
 await settle(page,L);const sel1=await page.evaluate(()=>document.querySelector('[data-character][aria-pressed="true"],[data-character].selected,[data-character][aria-selected="true"]')?.dataset.character);
 rec('10.characters selection survives rotation',{before:sel0,after:sel1,text:(await page.locator('.character-detail').innerText()).slice(0,40)});
 await page.locator('[data-back]').click();await page.locator('[data-shop]').click();await page.locator('[data-product]').nth(2).click();await page.locator('[data-purchase]').click();const bal0=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;await page.locator('[data-refund-menu]').click().catch(()=>{});await page.waitForTimeout(200);
 const conf0=await page.evaluate(()=>!document.querySelector('[data-refund-confirm]')?.hidden);await rot(page);const conf1=await page.evaluate(()=>!document.querySelector('[data-refund-confirm]')?.hidden);const bal1=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;
 rec('10b.shop refund-confirm rotation',{confirmBefore:conf0,confirmAfter:conf1,coins:[bal0,bal1],selected:await page.evaluate(()=>document.querySelector('[data-product][aria-pressed="true"]')?.dataset.product)});
 await page.locator('[data-title]').click();await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await page.waitForTimeout(300);
 const coinsBefore=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;
 await G(page,g=>g.finish(true));await page.getByTestId('retry').waitFor();await page.waitForTimeout(400);const coinsR=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;
 const rtext0=await page.locator('.result').innerText();await settle(page,L);await rot(page);await settle(page,L);const coinsR2=(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins;const rtext1=await page.locator('.result').innerText();
 rec('10c.result rotation ×3 (settle once)',{coinsBefore,afterResult:coinsR,afterRotations:coinsR2,sameValues:rtext0.replace(/\s+/g,' ')===rtext1.replace(/\s+/g,' ')});
 // hidden tab + rotation reasons independent (back in a game)
 rec('console',logs.filter(l=>!/GPU stall/.test(l)));await browser.close();}
fs.writeFileSync(`${DATA}/rotate.json`,JSON.stringify(out,null,1));
