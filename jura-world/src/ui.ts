import type Phaser from 'phaser';
import { viewport } from './viewport';
import { save } from './store';
export function mount(scene:Phaser.Scene,className:string,html:string):HTMLElement {
  const previous=document.activeElement as HTMLElement|null,element=document.createElement('section');element.className=className;element.dataset.scene=scene.scene.key;element.innerHTML=html;
  // Redraws of the same screen (selection changes) must not replay the entrance.
  applyMotionPreference();if(!document.querySelector(`#ui>[data-scene="${scene.scene.key}"]`))element.classList.add('enter');
  document.querySelector('#ui')!.append(element);
  const orderActions=()=>{
    const active=document.activeElement as HTMLElement|null,portrait=viewport.value.mode==='phone-portrait',controls=element.querySelector('.pause-controls'),resumeButton=controls?.querySelector('[data-resume]'),actions=controls?.querySelector('.actions');
    if(controls && resumeButton && actions){if(portrait)controls.insertBefore(actions,resumeButton);else controls.insertBefore(resumeButton,actions);}
    if(className==='hud'){const pause=element.querySelector('[data-pause]'),parent=element.querySelector(portrait?'.hud-bottom':'.hud-top');if(pause && parent)parent.append(pause);}
    if(className.split(' ').includes('shop')){const footer=element.querySelector('.screen-footer'),detail=element.querySelector('.shop-detail'),purchase=element.querySelector('[data-purchase]'),friend=element.querySelector('[data-character]'),header=element.querySelector('.screen-header');if(footer && detail && purchase){if(portrait)footer.prepend(purchase);else detail.append(purchase);}if(footer && friend && header){if(portrait)footer.append(friend);else header.append(friend);}}
    if(className.includes('revive')){const footer=element.querySelector('.screen-footer'),primary=footer?.querySelector('[data-revive]'),end=footer?.querySelector('[data-end]');if(footer && primary && end)footer.insertBefore(portrait?primary:end,portrait?end:primary);}
    if(active && element.contains(active))active.focus({preventScroll:true});
  };orderActions();viewport.addEventListener('change',orderActions);
  const pause=()=>{element.hidden=true;element.inert=true;},resume=()=>{element.hidden=false;element.inert=false;};
  scene.events.on('pause',pause);scene.events.on('resume',resume);
  if(className.includes('modal')){element.setAttribute('role','dialog');element.setAttribute('aria-modal','true');element.setAttribute('aria-label',element.querySelector('h1')?.textContent ?? scene.scene.key);}
  const focusables=()=>Array.from((element.querySelector<HTMLElement>('[role=alertdialog]:not([hidden])') ?? element).querySelectorAll<HTMLElement>('button:not(:disabled),input,select,[tabindex="0"]')).filter(e=>e.getClientRects().length>0);
  const key=(event:KeyboardEvent)=>{if(event.key!=='Tab' || element.hidden || !scene.scene.isActive())return;const list=focusables(),first=list[0],last=list.at(-1);if(event.shiftKey && (document.activeElement===first || !element.contains(document.activeElement))){event.preventDefault();last?.focus();}else if(!event.shiftKey && (document.activeElement===last || !element.contains(document.activeElement))){event.preventDefault();first?.focus();}};
  element.addEventListener('keydown',key);
  const guarded=Array.from(element.querySelectorAll<HTMLButtonElement>('[data-upgrade]:not(:disabled),[data-revive]:not(:disabled),[data-open]:not(:disabled)'));guarded.forEach(b=>b.disabled=true);
  const arm=()=>{if(!element.isConnected)return;if(viewport.pointers.size){setTimeout(arm,32);return;}guarded.forEach(b=>b.disabled=false);};setTimeout(arm,260);
  const ready=performance.now()+250;let down:{x:number;y:number}|undefined,dragged=false;
  element.addEventListener('pointerdown',e=>{down={x:e.clientX,y:e.clientY};dragged=false;});
  element.addEventListener('pointermove',e=>{if(down && Math.hypot(e.clientX-down.x,e.clientY-down.y)>8)dragged=true;});
  element.addEventListener('click',e=>{const target=e.target as HTMLElement;if(target.closest('[data-upgrade],[data-revive],[data-open]') && (viewport.settling || dragged || performance.now()<ready || viewport.pointers.size)){e.preventDefault();e.stopImmediatePropagation();}down=undefined;},true);
  scene.events.once('shutdown',()=>{element.remove();viewport.removeEventListener('change',orderActions);scene.events.off('pause',pause);scene.events.off('resume',resume);if(previous?.isConnected)previous.focus({preventScroll:true});});
  requestAnimationFrame(()=>{if(element.isConnected && scene.scene.isActive() && className.includes('modal'))focusables()[0]?.focus({preventScroll:true});});return element;
}
export function escape(value:string):string{return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]!);}
export function clock(seconds:number):string{return `${Math.floor(seconds/60).toString().padStart(2,'0')}:${Math.floor(seconds%60).toString().padStart(2,'0')}`;}
const reducedQuery=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined;
export function applyMotionPreference():void{document.documentElement.dataset.motion=save.value.settings.reducedMotion || reducedQuery?.matches?'reduced':'full';}
let splashGone=false,showFirst!:()=>void;
/** Resolves when the first screen's own art is in; background loading waits for it so it cannot starve the title. */
export const firstScreenShown=new Promise<void>(resolve=>{showFirst=resolve;});
/** Hand over from the inline loading screen once the first screen's art has decoded (capped so slow art never blocks play). */
export function dismissSplash(first:HTMLElement):void{
  if(splashGone)return;splashGone=true;const splash=document.getElementById('splash');
  const art=Array.from(first.querySelectorAll('img')).map(img=>img.decode().catch(()=>undefined));
  void Promise.race([Promise.all(art),new Promise(resolve=>setTimeout(resolve,1200))]).then(()=>{showFirst();splash?.classList.add('out');setTimeout(()=>splash?.remove(),450);});
}
