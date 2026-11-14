import Phaser from 'phaser';
import { viewport } from '../viewport';
import { touchSettings } from '../systems/Input';
import { data } from '../data';
import { clock, escape, mount } from '../ui';
import { assetPath, imageMarkup } from '../systems/Assets';
import type { GameScene } from './Game';
export class HUD extends Phaser.Scene {
  private target!:GameScene;private ui!:HTMLElement;private clock=0;private equipment='';private directionsHtml='';private warningVersion=0;
  constructor(){super('HUD');}
  create(payload:{game:GameScene}):void{
    this.target=payload.game;this.clock=0;this.warningVersion=0;this.equipment='';this.directionsHtml='';
    document.documentElement.dataset.stickHand=touchSettings().stickHand;
    this.ui=mount(this,'hud',`<div class="hud-top"><div class="xp-row"><div class="meter xp"><i></i></div><b data-level></b></div><div class="meter hp"><i></i><span></span></div><strong data-time></strong><div class="run-row"><span data-kills></span><span data-coins></span></div><button aria-label="일시정지" data-pause><img src="${assetPath('ui/ui_pause_icon.png')}" alt=""></button><div class="boss-hud" hidden><span data-boss-label></span><div class="meter boss"><i></i></div></div><div data-equipment></div></div><div class="hud-bottom"><button data-chest aria-label="보관 상자 열기">▣<small>0</small></button></div><small class="control-hint">WASD / 방향키 · ESC/P 일시정지</small><div class="pickup-directions"></div><div class="toast" aria-live="polite"></div>${new URLSearchParams(location.search).get('debug')==='1'?'<pre class="debug" data-testid="debug-overlay"></pre>':''}`);
    for(const [selector,action] of [['[data-pause]',()=>this.target.pauseGame()],['[data-chest]',()=>this.target.openChest()]] as const){
      const button=this.ui.querySelector<HTMLButtonElement>(selector)!;
      const presses=new Map<number,{x:number;y:number;dragged:boolean}>();
      button.addEventListener('pointerdown',event=>{if(event.button===0 && !button.disabled)presses.set(event.pointerId,{x:event.clientX,y:event.clientY,dragged:false});});
      button.addEventListener('pointermove',event=>{const press=presses.get(event.pointerId);if(press && Math.hypot(event.clientX-press.x,event.clientY-press.y)>8)press.dragged=true;});
      button.addEventListener('pointercancel',event=>presses.delete(event.pointerId));
      button.addEventListener('pointerup',event=>{
        const press=presses.get(event.pointerId);presses.delete(event.pointerId);
        const rect=button.getBoundingClientRect();
        if(!press || press.dragged || Math.hypot(event.clientX-press.x,event.clientY-press.y)>8 || event.clientX<rect.left || event.clientX>rect.right || event.clientY<rect.top || event.clientY>rect.bottom || button.disabled || viewport.settling || this.target.modal)return;
        event.preventDefault();action();
      });
      button.addEventListener('pointerleave',event=>presses.delete(event.pointerId));
      // Pointer taps run on release; only keyboard/assistive clicks need a fallback.
      button.addEventListener('click',event=>{if(event.detail===0 && !button.disabled && !viewport.settling && !this.target.modal)action();});
    }
    this.refresh();
  }
  private refresh():void{
    document.documentElement.dataset.stickHand=touchSettings().stickHand;
    const g=this.target,p=g.player,pr=g.progression;
    this.ui.querySelector<HTMLElement>('.hp i')!.style.width=`${Math.max(0,p.hp/p.stats.maxHp*100)}%`;this.ui.querySelector('.hp span')!.textContent=`${Math.max(0,Math.ceil(p.hp))} / ${Math.ceil(p.stats.maxHp)}`;
    this.ui.querySelector<HTMLElement>('.xp i')!.style.width=`${pr.xp/pr.requiredXp*100}%`;this.ui.querySelector('[data-level]')!.textContent=`Lv.${pr.level}`;
    this.ui.querySelector('[data-time]')!.textContent=g.bossStarted?`보스 +${clock(g.bossElapsedSeconds)}`:`${clock(g.elapsed)}`;
    this.ui.querySelector('[data-kills]')!.textContent=`✦ ${g.combat.kills}퐁`;this.ui.querySelector('[data-coins]')!.textContent=`✿ ${g.coins()}`;
    const boss=g.enemies.pool.items.find(e=>e.active && e.data.role==='boss');this.ui.querySelector<HTMLElement>('.boss-hud')!.hidden=!boss;
    if(boss){this.ui.querySelector('[data-boss-label]')!.textContent=`${boss.data.name} ${Math.ceil(boss.hp)} / ${boss.maxHp}`;this.ui.querySelector<HTMLElement>('.boss i')!.style.width=`${boss.hp/boss.maxHp*100}%`;}
    const signature=JSON.stringify([pr.weapons.map(w=>[w.data.id,w.level,w.evolved]),[...pr.passives]]);
    if(signature!==this.equipment){
      this.equipment=signature;const weapons=pr.weapons.map(w=>`<span title="${escape(w.data.name)}">${imageMarkup([`icon_${w.evolved?'evolution':'weapon'}_${w.evolved?w.data.evolution!.id:w.data.id}`],w.data.icon,'slot-icon')}<small>${w.evolved?'★':w.level}</small></span>`),passives=Array.from(pr.passives,([id,l])=>{const p=data.passives.find(p=>p.id===id)!;return `<span title="${escape(p.name)}">${imageMarkup([`icon_passive_${id}`],p.icon,'slot-icon')}<small>${l}</small></span>`;});
      const slots=(filled:string[])=>filled.join('')+Array.from({length:Math.max(0,6-filled.length)},()=>'<span class="empty" aria-hidden="true"></span>').join('');this.ui.querySelector('[data-equipment]')!.innerHTML=`<div class="slots">${slots(weapons)}</div><div class="slots passive">${slots(passives)}</div>`;
    }
    const chest=this.ui.querySelector<HTMLButtonElement>('[data-chest]')!;chest.disabled=!g.storedChest || !!g.modal;chest.querySelector('small')!.textContent=g.storedChest?'1':'0';this.ui.querySelector<HTMLElement>('.control-hint')!.hidden=g.simulationTime>=30;
    this.ui.querySelector('.toast')!.textContent=!g.bossStarted && g.elapsed>=g.duration-90 && g.elapsed<g.duration-86?'낮잠왕이 곧 와요! 소풍 마무리까지 '+Math.ceil(g.duration-g.elapsed)+'초':g.bossStarted && g.bossElapsedSeconds>=90?'보스 옆을 둥글게 걸어 보세요':g.message;
    const v=viewport.value,w=v.width,h=v.height,c=g.view;
    const obstacles=Array.from(this.ui.querySelectorAll<HTMLElement>('.hp,.xp-row,[data-equipment],[data-pause],.run-row,.boss-hud,.hud-bottom')).filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect());
    const stick=document.querySelector('.joystick:not(.preview-stick)');if(stick?.getClientRects().length)obstacles.push(stick.getBoundingClientRect());
    const placed:{x:number;y:number;halfWidth:number;halfHeight:number}[]=[];
    const place=(dx:number,dy:number,boss=false)=>{
      const halfWidth=boss?58:34,halfHeight=boss?40:18;
      const left=v.safe.left+v.padding+halfWidth,right=w-v.safe.right-v.padding-halfWidth,top=v.safe.top+v.padding+halfHeight,bottom=h-v.safe.bottom-v.padding-halfHeight;
      const factor=Math.min((c.width/2-halfWidth-12)/Math.max(.01,Math.abs(dx)),(c.height/2-halfHeight-12)/Math.max(.01,Math.abs(dy)));
      const x=Phaser.Math.Clamp(w/2+dx*factor,left,right);let y=Phaser.Math.Clamp(h/2+dy*factor,top,bottom);
      for(let i=0;i<20;i++){
        const hit=obstacles.find(q=>x+halfWidth+8>q.left-v.left && x-halfWidth-8<q.right-v.left && y+halfHeight+8>q.top-v.top && y-halfHeight-8<q.bottom-v.top);
        const other=placed.find(q=>Math.abs(x-q.x)<halfWidth+q.halfWidth+8 && Math.abs(y-q.y)<halfHeight+q.halfHeight+8);
        if(!hit && !other)break;
        const next=hit?hit.bottom-v.top+halfHeight+10:other!.y+other!.halfHeight+halfHeight+10;
        y=next<=bottom?next:Math.max(top,(hit?hit.top-v.top:other!.y-other!.halfHeight)-halfHeight-10);
      }
      const pos={x,y,halfWidth,halfHeight};placed.push(pos);return pos;
    };
    const directions=this.ui.querySelector('.pickup-directions')!;let directionHtml='';

    if(boss){const dx=boss.x-p.x,dy=boss.y-p.y;
      if(Math.abs(dx)>c.worldWidth/2-90 || Math.abs(dy)>c.worldHeight/2-90){const angle=Math.atan2(dy,dx),pos=place(dx,dy,true);
        directionHtml+=`<span class="boss-direction" aria-label="보스 방향" style="left:${pos.x}px;top:${pos.y}px"><i class="danger-arrow" aria-hidden="true" style="transform:rotate(${angle}rad)"></i><small>보스 · 낮잠왕</small></span>`;
      }
    }
    for(const d of g.pickups.directions(p,c.worldWidth,c.worldHeight)){
      const pos=place(Math.cos(d.angle),Math.sin(d.angle));
      directionHtml+=`<span class="pickup-direction" style="left:${pos.x}px;top:${pos.y}px">${d.kind==='chest'?'▣':d.kind==='heal'?'♥':d.kind==='magnet'?'U':'✦'} <i style="display:inline-block;transform:rotate(${d.angle}rad)">➜</i></span>`;
    }
    // Dense waves can telegraph dozens of dashes at once; only the most imminent few stay readable.
    const threats=g.enemies.pool.items.filter(e=>e.active && e.state==='telegraph' && (Math.abs(e.x-p.x)>c.worldWidth/2-40 || Math.abs(e.y-p.y)>c.worldHeight/2-40)).sort((a,b)=>a.stateClock-b.stateClock).slice(0,3);
    for(const e of threats){
      const pos=place(e.x-p.x,e.y-p.y);directionHtml+=`<span class="threat-direction" aria-label="달리기 예고 방향" style="left:${pos.x}px;top:${pos.y}px">⚠ ${Math.ceil(e.stateClock*10)/10}초 <i style="display:inline-block;transform:rotate(${Math.atan2(e.y-p.y,e.x-p.x)}rad)">➜</i></span>`;
    }
    if(directionHtml!==this.directionsHtml){this.directionsHtml=directionHtml;directions.innerHTML=directionHtml;}
    const toast=this.ui.querySelector<HTMLElement>('.toast')!;toast.style.top='';
    const badge=directions.querySelector('.boss-direction')?.getBoundingClientRect(),notice=toast.getBoundingClientRect();
    if(badge && notice.width && badge.left<notice.right && badge.right>notice.left && badge.top<notice.bottom && badge.bottom>notice.top)toast.style.top=`${badge.bottom+12}px`;
    const debug=this.ui.querySelector('.debug');if(debug)debug.textContent=`${Math.round(this.game.loop.actualFps)} FPS · ${g.enemies.pool.count} friends\nx${g.timeScale} · blocks ${g.gems.pool.count} · shots ${g.weapons.pool.count}\n${g.effects.lowSpec?'저사양':'기본'} · ${g.difficulty.name}`;
  }
  update(_time:number,delta:number):void{this.clock+=delta;if(this.clock>=100 || this.warningVersion!==this.target.enemies.telegraphVersion){this.warningVersion=this.target.enemies.telegraphVersion;this.clock=0;this.refresh();}}
}
