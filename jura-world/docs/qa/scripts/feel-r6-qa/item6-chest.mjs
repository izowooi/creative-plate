import {launch,toGame,st,shot,save,VP} from './lib.mjs';
const out=[];
const W={1:{one:1,three:0,five:0},3:{one:0,three:1,five:0},5:{one:0,three:0,five:1}};
async function setup(page,count,{reduced=false}={}){
 await toGame(page,{difficulty:'challenge'});
 await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.autopilot(false);});
 if(reduced){await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();await page.locator('[data-settings]').click();await page.locator('.settings-content').waitFor();await page.locator('[data-setting="reducedMotion"]').check();await page.locator('[data-done]').click();await page.locator('[data-resume]').click();await page.locator('.pause-screen').waitFor({state:'detached'});}
 await page.evaluate(w=>{const g=window.__GAME.scene.getScene('Game');g.stage=structuredClone(g.stage);g.stage.rules.chest.rewardCountWeights=w;g.progression.rules=g.stage.rules;g.storedChest=true;g.openChest();},W[count]);
 await page.locator('.chest').waitFor();
}
async function layout(page){return page.evaluate(()=>{const vw=innerWidth,vh=innerHeight;const q=s=>document.querySelector(s);const r=el=>{if(!el)return null;const b=el.getBoundingClientRect();return {x:Math.round(b.x),y:Math.round(b.y),w:Math.round(b.width),h:Math.round(b.height),r:Math.round(b.right),b:Math.round(b.bottom)};};
 const inside=b=>!b||(b.x>=-1&&b.y>=-1&&b.r<=vw+1&&b.b<=vh+1);
 const items={frame:q('.chest .screen-frame'),stage:q('[data-chest-stage]'),rewards:q('.chest-rewards'),claim:q('[data-claim]'),skip:q('[data-skip-chest]'),coins:q('.chest-coins'),lid:q('.gift-lid'),box:q('.gift-box')};
 const cards=[...document.querySelectorAll('.chest-reward')].map(r2=>r(r2));
 const res={};for(const [k,v] of Object.entries(items)){const b=r(v);res[k]={...b,inside:inside(b)};}
 res.cards={n:cards.length,allInside:cards.every(inside),cards};
 const body=q('.chest .screen-body');res.bodyScroll=body?{sh:body.scrollHeight,ch:body.clientHeight,scrollable:body.scrollHeight>body.clientHeight+2}:null;
 res.docScroll={sw:document.documentElement.scrollWidth,vw,sh:document.documentElement.scrollHeight,vh};return res;});}
for(const [vname,vp] of Object.entries(VP)){
 for(const count of [1,3,5]){
  const {browser,page,logs}=await launch(vp);
  try{
   await setup(page,count);
   const key=`${vname}-${count}`;
   await page.locator('[data-open]').click();
   const t0=Date.now();
   await page.waitForTimeout(450);await shot(page,`chest-${key}-a-shake`);
   await page.waitForTimeout(900);await shot(page,`chest-${key}-b-reveal`);
   const midLayout=await layout(page);
   const auto=await page.evaluate(()=>{const c=window.__GAME.scene.getScene('Chest');return {animationMs:Math.round(c.animationMs),claimDisabled:document.querySelector('[data-claim]').disabled};});
   await page.waitForTimeout(2800);await shot(page,`chest-${key}-c-done`);
   const done=await layout(page);
   const claimEnabled=!(await page.locator('[data-claim]').isDisabled());
   const coinText=await page.locator('[data-chest-coins]').textContent();
   const names=await page.locator('.chest-reward strong').allTextContents();
   const icons=await page.evaluate(()=>[...document.querySelectorAll('.chest-reward .reward-icon, .chest-reward img')].map(i=>i.tagName+':'+(i.naturalWidth??'')));
   const sound=null;
   await page.locator('[data-claim]').click();await page.locator('.chest').waitFor({state:'detached'});
   const after=await st(page);
   out.push({key,count,mid:midLayout,midAuto:auto,done,claimEnabled,coinText,names,icons,sceneAfter:after.scene,logs:logs.filter(l=>l.t==='pageerror'),errs:logs.length});
   console.log(key,'doneInside',done.frame.inside,done.rewards.inside,done.cards.allInside,done.claim.inside,'bodyScroll',JSON.stringify(done.bodyScroll),'claim',claimEnabled,'coins',coinText,names.length);
  }finally{await browser.close();}
 }
}
save('item6-chest-layout',out);
