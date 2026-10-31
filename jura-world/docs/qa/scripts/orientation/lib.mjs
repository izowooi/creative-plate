import { chromium } from '../../../../node_modules/playwright-core/index.mjs';
import {fileURLToPath} from 'url';
import fs from 'fs';
export const SHOTS=fileURLToPath(new globalThis.URL(`../../shots/${process.env.SHOT_DIR||'orientation'}`,import.meta.url));
export const DATA=fileURLToPath(new globalThis.URL(`../../data/${process.env.DATA_DIR||'orientation'}`,import.meta.url));
fs.mkdirSync(SHOTS,{recursive:true});fs.mkdirSync(DATA,{recursive:true});
export const BASE=`http://127.0.0.1:${process.env.PORT||4173}/?debug=1`;
export async function launch({width,height,touch=false,safe,seed=101}){
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']});
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:false});
  const page=await ctx.newPage();
  await page.route('**/assets/index-*.js',async route=>{const r=await route.fetch();let b=await r.text();
    b=b.replace(/\(window\.__ANI_DEBUG__=([$\w]+)\(([$\w]+)\)\)/,'(window.__ANI_DEBUG__=$1($2),window.__GAME=$2)');await route.fulfill({response:r,body:b});});
  const logs=[];
  page.on('pageerror',e=>logs.push('PAGEERROR '+e.message));
  page.on('console',m=>{if(['error'].includes(m.type()))logs.push('ERROR '+m.text());if(m.type()==='warning'&&!/GPU stall|ReadPixels/.test(m.text()))logs.push('WARN '+m.text());});
  page.on('requestfailed',r=>logs.push('REQFAIL '+r.url()));
  page.on('response',r=>{if(r.status()>=400)logs.push('HTTP'+r.status()+' '+r.url());});
  await page.goto(`${BASE}&seed=${seed}`);await page.getByTestId('start').waitFor();
  if(safe){await setSafe(page,safe);}
  return {browser,ctx,page,logs};
}
export async function setSafe(page,s){
  await page.evaluate(s=>{for(const e of ['top','right','bottom','left'])document.documentElement.style.setProperty(`--safe-${e}`,`${s[e]||0}px`);window.__ANI_DEBUG__.refreshViewport();},s);
  await page.waitForTimeout(400);
}
export const st=(page)=>page.evaluate(()=>window.__ANI_DEBUG__.getState());
export const D=(page,f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);
export const G=(page,fn)=>page.evaluate(`(()=>{const g=window.__GAME.scene.getScene('Game');return (${fn})(g);})()`);

// In-page audit. Returns JSON-able measurements for the currently visible DOM UI.
export const AUDIT=`(()=>{
const W=innerWidth,H=innerHeight,root=document.documentElement,mode=root.dataset.layout;
const cssv=n=>parseFloat(getComputedStyle(root).getPropertyValue(n))||0;
const safe={t:cssv('--safe-top'),r:cssv('--safe-right'),b:cssv('--safe-bottom'),l:cssv('--safe-left')};
const pad=mode==='desktop'?24:12;
const vis=e=>{const r=e.getBoundingClientRect();if(r.width<1||r.height<1)return false;for(let p=e;p&&p!==document;p=p.parentElement){if(p.hidden)return false;const s=getComputedStyle(p);if(s.display==='none'||s.visibility==='hidden'||(+s.opacity===0&&p!==e&&false))return false;}return true;};
const scroller=e=>{for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowY+' '+s.overflowX)&&(p.scrollHeight>p.clientHeight+1||p.scrollWidth>p.clientWidth+1))return p;}return null;};
const clippedRect=e=>{const r=e.getBoundingClientRect();let l=Math.max(0,r.left),t=Math.max(0,r.top),right=Math.min(W,r.right),bottom=Math.min(H,r.bottom);for(let p=e.parentElement;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p),b=p.getBoundingClientRect();if(/auto|scroll|hidden|clip/.test(s.overflowX)){l=Math.max(l,b.left);right=Math.min(right,b.right);}if(/auto|scroll|hidden|clip/.test(s.overflowY)){t=Math.max(t,b.top);bottom=Math.min(bottom,b.bottom);}}return {x:l,y:t,w:Math.max(0,right-l),h:Math.max(0,bottom-t)};};
const label=e=>((e.getAttribute('aria-label')||e.innerText||e.getAttribute('title')||e.id||[...e.attributes].map(a=>a.name).filter(n=>n.startsWith('data-')).join(' ')||e.tagName)+'').replace(/\\s+/g,' ').trim().slice(0,40);
const R=r=>({x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)});
const sel='button,select,input,summary,a[href],[role=button],[tabindex]:not([tabindex="-1"])';
const ignoreHud=__IGNOREHUD__;
const els=[...document.querySelectorAll(sel)].filter(e=>e.tagName!=='CANVAS'&&vis(e)&&!e.closest('[data-testid="debug-overlay"]')&&!(ignoreHud&&e.closest('.hud')));
const items=[];
const pre=els.map(e=>{let t=e;if((e.type==='checkbox'||e.type==='radio')&&e.closest('label'))t=e.closest('label');const r=t.getBoundingClientRect();return {e,t,visible:clippedRect(t),fr:{x:r.x,y:r.y,w:r.width,h:r.height}};});
for(const {e,t,fr,visible} of pre){
  const sc=scroller(t);let inScrollerHidden=false;
  if(sc){const a=t.getBoundingClientRect(),b=sc.getBoundingClientRect();if(a.bottom<b.top||a.top>b.bottom||a.right<b.left||a.left>b.right)inScrollerHidden=true;}
  const r0=t.getBoundingClientRect();
  if(sc)t.scrollIntoView({block:'nearest',inline:'nearest'});
  const r=t.getBoundingClientRect();
  const vr=clippedRect(t),cx=vr.x+vr.w/2,cy=vr.y+vr.h/2;
  const hit=document.elementFromPoint(cx,cy);
  const hitSelf=!!hit&&(hit===t||t.contains(hit)||hit.contains(t)&&hit!==document.body&&hit!==root&&hit.tagName!=='CANVAS'&&false||e.contains(hit));
  items.push({label:label(e),el:t,fr,visible,tag:e.tagName.toLowerCase(),type:e.type||'',rect:{x:Math.round(fr.x),y:Math.round(fr.y),w:Math.round(fr.w),h:Math.round(fr.h)},visRect:R(r),inScroller:!!sc,wasScrolledOut:inScrollerHidden,hitSelf,hitBy:hitSelf?'':(hit?hit.tagName.toLowerCase()+'.'+String(hit.className).slice(0,30):'none'),
    small:(Math.min(fr.w,fr.h)<43.5),disabled:!!e.disabled});
}
// reset scrollers to top so screenshot isn't affected by our probing
document.querySelectorAll('*').forEach(e=>{if(e.scrollTop&&getComputedStyle(e).overflowY!=='visible')e.scrollTop=0;});
const outsideSafe=items.filter(i=>!i.inScroller).filter(i=>i.rect.x<safe.l-1||i.rect.y<safe.t-1||i.rect.x+i.rect.w>W-safe.r+1||i.rect.y+i.rect.h>H-safe.b+1).map(i=>i.label+' '+JSON.stringify(i.rect));
const outsideU=items.filter(i=>!i.inScroller).filter(i=>i.rect.x<safe.l+pad-1||i.rect.y<safe.t+pad-1||i.rect.x+i.rect.w>W-safe.r-pad+1||i.rect.y+i.rect.h>H-safe.b-pad+1).map(i=>i.label+' '+JSON.stringify(i.rect));
const small=items.filter(i=>i.small).map(i=>i.label+' '+i.rect.w+'x'+i.rect.h);
const covered=items.filter(i=>!i.hitSelf).map(i=>i.label+' hitBy '+i.hitBy);
// overlaps / gaps between interactive rects (use rects as measured at scroll-nearest; approximate, ignore nested)
const over=[],gaps=[];
for(let a=0;a<items.length;a++)for(let b=a+1;b<items.length;b++){const A=items[a],B=items[b];if(A.el.contains(B.el)||B.el.contains(A.el))continue;const p=A.visible,q=B.visible;if(!p.w||!p.h||!q.w||!q.h)continue;
  const ix=Math.min(p.x+p.w,q.x+q.w)-Math.max(p.x,q.x),iy=Math.min(p.y+p.h,q.y+q.h)-Math.max(p.y,q.y);
  if(A.inScroller!==B.inScroller)continue;
  if(ix>1&&iy>1)over.push(A.label+' x '+B.label+' '+Math.round(ix)+'x'+Math.round(iy));
  else if((ix>0&&iy<=0&&iy>-7.9)||(iy>0&&ix<=0&&ix>-7.9))gaps.push(A.label+' | '+B.label+' gap '+Math.max(-iy,-ix).toFixed(1));}
// text
const smallText=[],clipped=[];
const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;const seen=new Set();
while(n=walker.nextNode()){const e=n.parentElement;if(!e||seen.has(e)||!n.textContent.trim())continue;seen.add(e);if(!vis(e)||e.closest('.safe-probe,script,style,[data-testid="debug-overlay"]')||(ignoreHud&&e.closest('.hud')))continue;
  const cs=getComputedStyle(e),fs=parseFloat(cs.fontSize);if(fs<12)smallText.push(label(e)+' '+fs+'px');
  const ox=cs.overflowX!=='visible'&&cs.overflowX!=='auto'&&cs.overflowX!=='scroll',oy=cs.overflowY!=='visible'&&cs.overflowY!=='auto'&&cs.overflowY!=='scroll';
  if((ox&&e.scrollWidth>e.clientWidth+1)||(oy&&e.scrollHeight>e.clientHeight+2))clipped.push(label(e)+' sw'+e.scrollWidth+'/cw'+e.clientWidth+' sh'+e.scrollHeight+'/ch'+e.clientHeight);}
const frames=[...document.querySelectorAll('.screen-frame,.modal-card,.panel,[data-scene]')].filter(vis).map(e=>({c:String(e.className).slice(0,24),r:R(e.getBoundingClientRect())}));
const frameOut=frames.filter(f=>f.r.x<-1||f.r.y<-1||f.r.x+f.r.w>W+1||f.r.y+f.r.h>H+1).map(f=>f.c+' '+JSON.stringify(f.r));
const cluster=(sel2)=>{const xs=new Set(),ys=new Set();document.querySelectorAll(sel2).forEach(e=>{if(!vis(e))return;const r=e.getBoundingClientRect();xs.add(Math.round(r.x/8));ys.add(Math.round(r.y/8));});return {cols:xs.size,rows:ys.size};};
const grid={character:cluster('[data-character]'),product:cluster('[data-product]'),upgrade:cluster('[data-upgrade]'),entry:cluster('[data-entry]'),difficulty:cluster('[data-difficulty]')};
const hudSel=['.hud-top','.xp-row','.meter.hp','[data-time]','[data-equipment]','.run-row','.boss-hud','[data-pause]','[data-chest]','.joystick'];
const hud={};for(const q of hudSel){const e=document.querySelector(q);if(e&&vis(e)){const r=e.getBoundingClientRect();hud[q]=R(r);}}
const itemsOut=items.map(i=>[i.label,i.rect.x,i.rect.y,i.rect.w,i.rect.h,i.inScroller?1:0]);
return {W,H,mode,safe,pad,hud,itemsOut,docOverflowX:root.scrollWidth>W,docOverflowY:root.scrollHeight>H,bodyScrollW:document.body.scrollWidth,
  nInteractive:items.length,small,outsideSafe,outsideU,covered,over,gaps,smallText:smallText.slice(0,8),clipped:clipped.slice(0,8),frameOut,grid,minFont:null,
  scrollOut:items.filter(i=>i.wasScrolledOut).length};})()`;
export const audit=(page,ignoreHud=false)=>page.evaluate(AUDIT.replace('__IGNOREHUD__',String(!!ignoreHud)));
