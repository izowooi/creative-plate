// 4장 카드 모달이 낮은 데스크톱 창에서 잘리는지: 뷰포트 높이별로 리롤/스킵 버튼 가시·클릭 가능 여부.
import {launch,shot,st,toGame} from './lib.mjs';
for(const h of [720,650,560]){
  const {browser,page}=await launch({width:1280,height:h});
  await toGame(page,{difficulty:'normal',character:'lucy',unlock:true});
  const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);await D('setInvincible',true);
  for(let i=0;i<8;i++)await D('givePassive','bell');
  let ok=false;for(let i=0;i<80&&!ok;i++){await D('levelUp',1);await page.waitForTimeout(120);if(await page.locator('[data-upgrade]').count()>=4){ok=true;break;}
    for(let k=0;k<6;k++){if((await st(page)).scene==='LevelUp'){await D('chooseUpgrade',0);await page.waitForTimeout(80);}}}
  if(!ok){console.log(h,'no 4 cards');await browser.close();continue;}
  const info=await page.evaluate(()=>{const f=s=>{const e=document.querySelector(s);if(!e)return null;const r=e.getBoundingClientRect();const cx=r.left+r.width/2,cy=Math.min(r.top+r.height/2,innerHeight-1);const hit=document.elementFromPoint(cx,cy);return {top:Math.round(r.top),bottom:Math.round(r.bottom),vh:innerHeight,hitSelf:!!hit&&(hit===e||e.contains(hit)),pageScroll:document.scrollingElement.scrollHeight>innerHeight,bodyOverflow:getComputedStyle(document.body).overflow};};
    const m=document.querySelector('.modal-card');const mo=m&&getComputedStyle(m).overflowY;return {reroll:f('[data-reroll]'),skip:f('[data-skip]'),modalOverflowY:mo,modalBottom:Math.round(m.getBoundingClientRect().bottom)};});
  console.log(h,JSON.stringify(info));await shot(page,`d-4cards-h${h}`);await browser.close();
}
