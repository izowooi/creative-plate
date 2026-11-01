import Phaser from 'phaser';
import { save } from '../store';
import { bindTexture } from './Atlas';
import { texture } from './Assets';
import { Pool } from './Pool';
interface Effect { active: boolean; visual: Phaser.GameObjects.Image | Phaser.GameObjects.Text; age: number; life: number; amount?:number; x: number; y: number; vx: number; vy: number }
export class Effects {
  lowSpec = false; private emitted = 0;private numberFrame=-1;private grouped=new Map<string,Effect>();
  private dirtyNumbers=new Set<Effect>();
  private numbers: Pool<Effect>;
  private stars: Pool<Effect>;
  constructor(private scene: Phaser.Scene) {
    const make = (star: boolean): Effect => ({ active: false, visual: (star ? scene.add.image(0, 0, texture(scene,['effect_pop_star'],'star')) : scene.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '13px', color: '#ffffff', stroke: '#243c42', strokeThickness: 3 })).setDepth(20).setVisible(false), age: 0, life: 0.6, x: 0, y: 0, vx: 0, vy: 0 });
    this.numbers = new Pool(120, () => make(false), e => e.visual.setVisible(false));
    this.stars = new Pool(180, () => make(true), e => e.visual.setVisible(false));
  }
  damage(x: number, y: number, amount: number): void {
    if(!save.value.settings.damageNumbers || amount<=0)return;
    const frame=this.scene.game.loop.frame;if(frame!==this.numberFrame){this.numberFrame=frame;this.grouped.clear();this.emitted=0;}
    const key=`${Math.round(x/24)},${Math.round(y/24)}`,existing=this.grouped.get(key);
    if(existing?.active){existing.amount=(existing.amount ?? 0)+amount;this.dirtyNumbers.add(existing);return;}
    if(++this.emitted>(this.lowSpec?3:12))return;
    const e = this.numbers.acquire(); if (!e) return;
    Object.assign(e, { x, y, age: 0, vx: 0, vy: -40,amount });this.grouped.set(key,e);
    this.dirtyNumbers.add(e); e.visual.setPosition(x, y).setAlpha(1).setVisible(true);
  }
  pop(x: number, y: number): void {
    for (let i = 0; i < (this.lowSpec || save.value.settings.reducedMotion ? 1:4); i++) {
      const e = this.stars.acquire(); if (!e) break;
      const a = Math.random() * Math.PI * 2;
      Object.assign(e, { x, y, age: 0, vx: Math.cos(a) * 75, vy: Math.sin(a) * 75 - 20 });
      const key=i===2?texture(this.scene,['fx_pop'],'smoke'):i===0?'heart':i===1?'star':'smoke';
      bindTexture(this.scene,e.visual as Phaser.GameObjects.Image,key).setDisplaySize(i===2?32:18,i===2?32:18);
      e.visual.setPosition(x, y).setAlpha(1).setVisible(true);
    }
  }
  burst(kind: string,x: number,y: number): void {
    const key=texture(this.scene,[`fx_${kind}`],'');if(!key)return;
    const e=this.stars.acquire();if(!e)return;Object.assign(e,{x,y,age:0,vx:0,vy:-15});bindTexture(this.scene,e.visual as Phaser.GameObjects.Image,key).setDisplaySize(72,72).setPosition(x,y).setAlpha(1).setVisible(true);
  }
  render():void {
    // Several weapons can hit the same number in one frame; upload its canvas texture once.
    for(const e of this.dirtyNumbers)if(e.active)(e.visual as Phaser.GameObjects.Text).setText(`${Math.round(e.amount ?? 0)}`);
    this.dirtyNumbers.clear();
  }
  debugNumbers(){this.render();return this.numbers.items.filter(e=>e.active).map(e=>({text:(e.visual as Phaser.GameObjects.Text).text,fontSize:(e.visual as Phaser.GameObjects.Text).style.fontSize}));}
  update(dt: number): void {
    for (const pool of [this.numbers, this.stars]) for (const e of pool.items) if (e.active) {
      e.age += dt; if (e.age >= e.life) { pool.release(e); continue; }
      e.x += e.vx * dt; e.y += e.vy * dt; e.visual.setPosition(e.x, e.y).setAlpha(1 - e.age / e.life);
    }
  }
}
