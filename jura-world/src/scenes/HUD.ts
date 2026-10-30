import Phaser from 'phaser';
import { data } from '../data';
import { clock, escape, mount } from '../ui';
import { imageMarkup } from '../systems/Assets';
import type { GameScene } from './Game';
export class HUD extends Phaser.Scene {
  private target!:GameScene;private ui!:HTMLElement;private clock=0;private equipment='';private directionsHtml='';
  constructor(){super('HUD');}
  create(payload:{game:GameScene}):void{
    this.target=payload.game;this.clock=0;this.equipment='';this.directionsHtml='';
    this.ui=mount(this,'hud',`<div class="hud-top"><div class="status-row"><span class="brand">${escape(this.target.stage.name)}</span><button aria-label="일시정지" data-pause>Ⅱ</button></div><div class="meter hp"><i></i><span></span></div><div class="xp-row"><b data-level></b><div class="meter xp"><i></i></div></div><div class="run-row"><strong data-time></strong><span data-kills></span><span data-coins></span></div><div class="boss-hud" hidden><span data-boss-label></span><div class="meter boss"><i></i></div></div><div data-equipment></div><button data-chest hidden>▣ 보관 상자 열기</button></div><small class="control-hint">WASD / 방향키 · 터치 드래그 · ESC/P 일시정지</small><div class="pickup-directions"></div><div class="toast" aria-live="polite"></div>${new URLSearchParams(location.search).get('debug')==='1'?'<pre class="debug" data-testid="debug-overlay"></pre>':''}`);
    this.ui.querySelector('[data-pause]')!.addEventListener('click',()=>this.target.pauseGame());this.ui.querySelector('[data-chest]')!.addEventListener('click',()=>this.target.openChest());this.refresh();
  }
  private refresh():void{
    const g=this.target,p=g.player,pr=g.progression;
    this.ui.querySelector<HTMLElement>('.hp i')!.style.width=`${Math.max(0,p.hp/p.stats.maxHp*100)}%`;this.ui.querySelector('.hp span')!.textContent=`${Math.max(0,Math.ceil(p.hp))} / ${Math.ceil(p.stats.maxHp)}`;
    this.ui.querySelector<HTMLElement>('.xp i')!.style.width=`${pr.xp/pr.requiredXp*100}%`;this.ui.querySelector('[data-level]')!.textContent=`Lv.${pr.level}`;
    this.ui.querySelector('[data-time]')!.textContent=g.bossStarted?`${clock(g.duration)} · 보스 +${clock(g.bossElapsedSeconds)}`:`${clock(g.elapsed)} / ${clock(g.duration)}`;
    this.ui.querySelector('[data-kills]')!.textContent=`✦ ${g.combat.kills}퐁`;this.ui.querySelector('[data-coins]')!.textContent=`✿ ${g.coins()}`;
    const boss=g.enemies.pool.items.find(e=>e.active && e.data.role==='boss');this.ui.querySelector<HTMLElement>('.boss-hud')!.hidden=!boss;
    if(boss){this.ui.querySelector('[data-boss-label]')!.textContent=`${boss.data.name} ${Math.ceil(boss.hp)} / ${boss.maxHp}`;this.ui.querySelector<HTMLElement>('.boss i')!.style.width=`${boss.hp/boss.maxHp*100}%`;}
    const signature=JSON.stringify([pr.weapons.map(w=>[w.data.id,w.level,w.evolved]),[...pr.passives]]);
    if(signature!==this.equipment){
      this.equipment=signature;const weapons=pr.weapons.map(w=>`<span title="${escape(w.data.name)}">${imageMarkup([`icon_${w.evolved?'evolution':'weapon'}_${w.evolved?w.data.evolution!.id:w.data.id}`],w.data.icon,'slot-icon')}<small>${w.evolved?'★':w.level}</small></span>`),passives=Array.from(pr.passives,([id,l])=>{const p=data.passives.find(p=>p.id===id)!;return `<span title="${escape(p.name)}">${imageMarkup([`icon_passive_${id}`],p.icon,'slot-icon')}<small>${l}</small></span>`;});
      const slots=(filled:string[])=>filled.join('');this.ui.querySelector('[data-equipment]')!.innerHTML=`<div class="slots">${slots(weapons)}</div><div class="slots passive">${slots(passives)}</div>`;
    }
    const chest=this.ui.querySelector<HTMLButtonElement>('[data-chest]')!;chest.disabled=!g.storedChest || !!g.modal;chest.hidden=!g.storedChest;this.ui.querySelector<HTMLElement>('.control-hint')!.hidden=g.simulationTime>=30;
    this.ui.querySelector('.toast')!.textContent=!g.bossStarted && g.elapsed>=g.duration-90?'낮잠왕이 곧 와요! 소풍 마무리까지 '+Math.ceil(g.duration-g.elapsed)+'초':g.bossStarted && g.bossElapsedSeconds>=90?'보스 옆을 둥글게 걸어 보세요':g.message;
    const w=this.scale.width,h=this.scale.height,panel=this.ui.querySelector('.hud-top')!.getBoundingClientRect();
    const place=(dx:number,dy:number,boss=false)=>{
      const halfWidth=boss?58:34,halfHeight=boss?40:18;
      const factor=Math.min((w/2-halfWidth-12)/Math.max(.01,Math.abs(dx)),(h/2-halfHeight-12)/Math.max(.01,Math.abs(dy)));
      const x=w/2+dx*factor;let y=h/2+dy*factor;
      if(x+halfWidth>panel.left-10 && x-halfWidth<panel.right+10 && y-halfHeight<panel.bottom+10)y=panel.bottom+halfHeight+12;
      return {x,y:Math.min(h-halfHeight-12,y),halfWidth,halfHeight};
    };
    const directions=this.ui.querySelector('.pickup-directions')!;let directionHtml='';
    let bossPosition:ReturnType<typeof place>|undefined;
    if(boss){const dx=boss.x-p.x,dy=boss.y-p.y;
      if(Math.abs(dx)>w/2-90 || Math.abs(dy)>h/2-90){const angle=Math.atan2(dy,dx),pos=place(dx,dy,true);bossPosition=pos;
        directionHtml+=`<span class="boss-direction" aria-label="보스 방향" style="left:${pos.x}px;top:${pos.y}px"><i class="danger-arrow" aria-hidden="true" style="transform:rotate(${angle}rad)"></i><small>보스 · 낮잠왕</small></span>`;
      }
    }
    for(const d of g.pickups.directions(p,w,h)){
      const pos=place(Math.cos(d.angle),Math.sin(d.angle));
      if(bossPosition && Math.abs(pos.x-bossPosition.x)<pos.halfWidth+bossPosition.halfWidth+8 && Math.abs(pos.y-bossPosition.y)<pos.halfHeight+bossPosition.halfHeight+8){
        pos.y=bossPosition.y+bossPosition.halfHeight+pos.halfHeight+12;
        if(pos.y>h-pos.halfHeight-12)pos.y=bossPosition.y-bossPosition.halfHeight-pos.halfHeight-12;
      }
      directionHtml+=`<span class="pickup-direction" style="left:${pos.x}px;top:${pos.y}px">${d.kind==='chest'?'▣':d.kind==='heal'?'♥':d.kind==='magnet'?'U':'✦'} <i style="display:inline-block;transform:rotate(${d.angle}rad)">➜</i></span>`;
    }
    if(directionHtml!==this.directionsHtml){this.directionsHtml=directionHtml;directions.innerHTML=directionHtml;}
    const toast=this.ui.querySelector<HTMLElement>('.toast')!;toast.style.top='';
    const badge=directions.querySelector('.boss-direction')?.getBoundingClientRect(),notice=toast.getBoundingClientRect();
    if(badge && notice.width && badge.left<notice.right && badge.right>notice.left && badge.top<notice.bottom && badge.bottom>notice.top)toast.style.top=`${badge.bottom+12}px`;
    const debug=this.ui.querySelector('.debug');if(debug)debug.textContent=`${Math.round(this.game.loop.actualFps)} FPS · ${g.enemies.pool.count} friends\nx${g.timeScale} · blocks ${g.gems.pool.count} · shots ${g.weapons.pool.count}\n${g.effects.lowSpec?'저사양':'기본'} · ${g.difficulty.name}`;
  }
  update(_time:number,delta:number):void{this.clock+=delta;if(this.clock>=100){this.clock=0;this.refresh();}}
}
