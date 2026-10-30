import Phaser from 'phaser';
import { data } from '../data';
import { clock, escape, mount } from '../ui';
import { imageMarkup } from '../systems/Assets';
import type { GameScene } from './Game';
export class HUD extends Phaser.Scene {
  private target!:GameScene;private ui!:HTMLElement;private clock=0;private equipment='';
  constructor(){super('HUD');}
  create(payload:{game:GameScene}):void{
    this.target=payload.game;this.clock=0;this.equipment='';
    this.ui=mount(this,'hud',`<div class="hud-top"><div class="status-row"><span class="brand">✿ 팡팡 소풍</span><button aria-label="일시정지" data-pause>Ⅱ</button></div><div class="meter hp"><i></i><span></span></div><div class="xp-row"><b data-level></b><div class="meter xp"><i></i></div></div><div class="run-row"><strong data-time></strong><span data-kills></span><span data-coins></span></div><div class="boss-hud" hidden><span data-boss-label></span><div class="meter boss"><i></i></div></div></div><div class="hud-bottom"><button data-chest disabled>보관 상자 없음</button><div data-equipment></div><small>WASD / 방향키 · 터치 드래그 · ESC/P 일시정지</small></div><div class="pickup-directions"></div><div class="toast" aria-live="polite"></div>${new URLSearchParams(location.search).get('debug')==='1'?'<pre class="debug" data-testid="debug-overlay"></pre>':''}`);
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
      const slots=(filled:string[],count:number)=>filled.join('')+'<span class="empty">·</span>'.repeat(Math.max(0,count-filled.length));this.ui.querySelector('[data-equipment]')!.innerHTML=`<div class="slots">${slots(weapons,data.config.maxWeapons)}</div><div class="slots passive">${slots(passives,data.config.maxPassives)}</div>`;
    }
    const chest=this.ui.querySelector<HTMLButtonElement>('[data-chest]')!;chest.disabled=!g.storedChest || !!g.modal;chest.textContent=g.storedChest?'▣ 보관 상자 열기':'보관 상자 없음';
    this.ui.querySelector('.toast')!.textContent=g.message;
    this.ui.querySelector('.pickup-directions')!.innerHTML=g.pickups.directions(p,this.scale.width,this.scale.height).map(d=>{const x=Math.cos(d.angle),y=Math.sin(d.angle),t=1/Math.max(Math.abs(x),Math.abs(y));return `<span style="left:${50+x*t*44}%;top:${50+y*t*38}%">${d.kind==='chest'?'▣':d.kind==='heal'?'♥':d.kind==='magnet'?'U':'✦'} <i style="display:inline-block;transform:rotate(${d.angle}rad)">➜</i></span>`;}).join('');
    const debug=this.ui.querySelector('.debug');if(debug)debug.textContent=`${Math.round(this.game.loop.actualFps)} FPS · ${g.enemies.pool.count} friends\nx${g.timeScale} · blocks ${g.gems.pool.count} · shots ${g.weapons.pool.count}\n${g.effects.lowSpec?'저사양':'기본'} · ${g.difficulty.name}`;
  }
  update(_time:number,delta:number):void{this.clock+=delta;if(this.clock>=100){this.clock=0;this.refresh();}}
}
