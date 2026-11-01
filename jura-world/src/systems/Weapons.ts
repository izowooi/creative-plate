import type { Telemetry } from './Telemetry';
import Phaser from 'phaser';
import type { Pattern, WeaponLevel } from '../data/schema';
import type { Enemy, Enemies, Player } from './Entities';
import type { OwnedWeapon } from './Progression';
import { inferScaling, scaledLevel } from './WeaponStats';
import { bindTexture } from './Atlas';
import { texture } from './Assets';
import { Pool } from './Pool';
interface Projectile {
  active: boolean; sprite: Phaser.GameObjects.Image; pattern: Pattern; x: number; y: number; vx: number; vy: number;
  age: number; life: number; damage: number; radius: number; range: number; pierce: number; speed: number; angle: number; phase: number;
  hits: Map<number, number>; bounces: number; slot: string; evolved: boolean; revision: number; hitInterval: number; arcWidth:number; knockback:number;
}
export class Weapons {
  telemetry?:Telemetry;
  private clock=0; private prune=0; private locks=new Map<string,Map<number,number>>(); private links: {x:number;y:number;tx:number;ty:number;life:number;width:number}[]=[]; private lines: Phaser.GameObjects.Graphics;
  readonly pool: Pool<Projectile>;
  constructor(private scene: Phaser.Scene, capacity: number, private enemies: Enemies, private damage: (enemy: Enemy, damage: number, source: string, evolved: boolean, soloRepeat?: boolean) => void, private random:()=>number=()=>Math.random()) {
    this.lines=scene.add.graphics().setDepth(4);
    this.pool = new Pool<Projectile>(capacity, () => ({ active: false, sprite: scene.add.image(0, 0, 'orb').setDepth(4).setVisible(false), pattern: 'projectile', x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, damage: 0, radius: 0, range: 0, pierce: 0, speed: 0, angle: 0, phase: 0, hits: new Map(), bounces: 0, slot:'', evolved:false, revision:0, hitInterval:.4,arcWidth:2.4,knockback:0 }), p => p.sprite.setVisible(false));
  }
  private emit(pattern: Pattern, s: WeaponLevel, player: Player, angle: number, phase: number, color: number, cooldown: number, owned: OwnedWeapon, arcWidth=2.4): void {
    const p = this.pool.acquire(); if (!p) return;this.telemetry?.inc(`weapons.${owned.data.id}.emissions`);this.telemetry?.inc(`weapons.${owned.data.id}.${owned.evolved?'evolved':'base'}.emissions`);
    const radius = s.radius;
    Object.assign(p, { knockback:s.knockback ?? 0,arcWidth,pattern, x: player.x, y: player.y, vx: Math.cos(angle) * s.speed, vy: Math.sin(angle) * s.speed, age: 0, life: s.duration, damage: s.damage, radius, range: s.range, pierce: s.pierce, speed: s.speed, angle, phase, bounces: 4, slot:owned.data.id, evolved:owned.evolved, revision:owned.revision, hitInterval:owned.data.hitIntervalSeconds ?? .4 });
    p.hits.clear();
    if (pattern === 'aura') { p.life = cooldown + 1/60; p.radius = s.range; }
    if (pattern === 'area_drop') {
      const target = this.enemies.grid.nearest(player.x, player.y, s.range);
      const a = this.random() * Math.PI * 2, r = Math.sqrt(this.random()) * s.range;
      p.x = target ? target.x + Math.cos(a) * 35 : player.x + Math.cos(a) * r;
      p.y = target ? target.y + Math.sin(a) * 35 : player.y + Math.sin(a) * r;
    }
    if (pattern === 'melee_arc') { p.life = Math.min(0.45, cooldown); p.radius = Math.max(20, radius); }
    bindTexture(this.scene,p.sprite,texture(this.scene,[`${owned.evolved?'evolution':'weapon'}_${owned.evolved ? owned.data.evolution?.id : owned.data.id}`,`projectile_${owned.evolved ? owned.data.evolution?.id : owned.data.id}`,`weapon_${owned.evolved ? owned.data.evolution?.id : owned.data.id}`],'orb'));
    p.sprite.setPosition(p.x, p.y).setDisplaySize(p.radius*2, p.radius*2).setTint(p.sprite.texture.key==='orb'?color:0xffffff).setAlpha(pattern==='aura' ? 0.5 : pattern==='area_drop' ? 0.42 : 0.9).setVisible(true);
  }
  private chain(player: Player, s: WeaponLevel, amount: number, owned: OwnedWeapon): void {
    const hit = new Set<number>(); let first:Enemy|undefined; let x = player.x, y = player.y;
    for (let i = 0; i < amount; i++) {
      const target = this.enemies.grid.nearest(x, y, i ? Math.max(140, s.range * 0.4) : s.range, hit);
      if (!target) {
        const repeat=(owned.evolved?owned.data.evolution:owned.data)?.soloRepeat;
        if(hit.size===1 && first?.active && repeat)for(let n=0;n<Math.min(amount-i,repeat.maxRepeats) && first.active;n++)this.damage(first,s.damage*repeat.damageFraction,owned.data.id,owned.evolved,true);
        break;
      }
      first ??= target;
      hit.add(target.id); if(this.links.length<100)this.links.push({x,y,tx:target.x,ty:target.y,life:.16,width:Math.max(3,s.radius*.35)}); this.damage(target, s.damage * Math.max(0.5, 1 - i * 0.08),owned.data.id,owned.evolved); x = target.x; y = target.y;
    }
  }
  update(dt: number, player: Player, owned: OwnedWeapon[], facing: Phaser.Math.Vector2, width: number, height: number): void {
    this.clock+=dt; this.prune+=dt;
    if(this.prune>=1){this.prune=0;const active=new Set(this.enemies.pool.items.filter(e=>e.active).map(e=>e.id));for(const locks of this.locks.values())for(const id of locks.keys())if(!active.has(id))locks.delete(id);}
    this.lines.clear();this.links=this.links.filter(l=>(l.life-=dt)>0);for(const l of this.links){this.lines.lineStyle(l.width,0xffdf9b,l.life/.16);this.lines.lineBetween(l.x,l.y,l.tx,l.ty);}
    for (const w of owned) {
      w.activeSeconds+=dt;
      w.clock -= dt; w.phase += dt;
      if (w.clock > 0) continue;
      const evolution = w.evolved ? w.data.evolution : undefined;
      const pattern = evolution?.pattern ?? w.data.pattern, base = evolution?.stats ?? w.data.levels[w.level - 1];
      const flags = evolution?.scaling ?? w.data.scaling ?? inferScaling(pattern);
      const s=scaledLevel(base,flags,player,(evolution ?? w.data).bonusDamageScaling); 
      const cooldown = Math.max(0.06, s.cooldown);
      w.clock = cooldown + (pattern==='orbit' ? s.duration:0);
      if(pattern==='aura')for(const p of this.pool.items)if(p.active && p.slot===w.data.id)this.pool.release(p);
      const count = Math.min(32, Math.max(1, s.amount));
      if (pattern === 'chain') { this.telemetry?.inc(`weapons.${w.data.id}.emissions`);this.telemetry?.inc(`weapons.${w.data.id}.${w.evolved?'evolved':'base'}.emissions`);this.chain(player, s, count,w); continue; }
      const target = this.enemies.grid.nearest(player.x, player.y, s.range);
      if (['projectile', 'boomerang', 'bounce'].includes(pattern) && !target) continue;
      const aim = pattern === 'directional' || pattern === 'melee_arc' || !target ? Math.atan2(facing.y, facing.x) : Math.atan2(target.y - player.y, target.x - player.x);
      for (let i = 0; i < count; i++) this.emit(pattern, s, player, aim + (i - (count - 1) / 2) * (pattern==='melee_arc'?2.4/count:0.16), w.phase + i / count * Math.PI * 2, w.data.color, cooldown,w,2.4/count);
    }
    for (const p of this.pool.items) if (p.active) {
      if(!owned.some(w=>w.data.id===p.slot && w.revision===p.revision)){this.pool.release(p);continue;}
      p.age += dt; if (p.age >= p.life) { this.pool.release(p); continue; }
      const oldX = p.x, oldY = p.y;
      if (p.pattern === 'orbit' || p.pattern === 'melee_arc') {
        const angle = p.pattern === 'orbit' ? p.phase + p.age * p.speed : p.angle - p.arcWidth/2 + p.age / p.life * p.arcWidth;
        p.x = player.x + Math.cos(angle) * p.range; p.y = player.y + Math.sin(angle) * p.range;
      } else if (p.pattern === 'aura') { p.x = player.x; p.y = player.y; }
      else if (p.pattern !== 'area_drop') {
        if (p.pattern === 'boomerang' && p.age > p.life / 2) {
          const dx = player.x - p.x, dy = player.y - p.y, d = Math.hypot(dx, dy);
          if (d < player.radius) { this.pool.release(p); continue; }
          p.vx = dx / d * p.speed * 1.3; p.vy = dy / d * p.speed * 1.3;
        }
        p.x += p.vx * dt; p.y += p.vy * dt;
        if (p.pattern === 'bounce') {
          const bx = width / 2 - p.radius, by = height / 2 - p.radius;
          let reflected = false;
          if (Math.abs(p.x - player.x) > bx) { p.x = player.x + Math.sign(p.x - player.x) * bx; p.vx *= -1; reflected = true; }
          if (Math.abs(p.y - player.y) > by) { p.y = player.y + Math.sign(p.y - player.y) * by; p.vy *= -1; reflected = true; }
          if (reflected && --p.bounces <= 0) { this.pool.release(p); continue; }
        }
      }
      const persistent = ['aura', 'area_drop', 'orbit'].includes(p.pattern);
      const sweep = !['orbit', 'melee_arc', 'aura', 'area_drop'].includes(p.pattern);
      const dx = p.x - oldX, dy = p.y - oldY, lengthSq = dx * dx + dy * dy;
      const qx = sweep ? (oldX + p.x) / 2 : p.x, qy = sweep ? (oldY + p.y) / 2 : p.y;
      this.enemies.grid.query(qx, qy, p.radius + (sweep ? Math.sqrt(lengthSq) / 2 : 0), e => {
        if (!p.active) return;
        if (sweep) {
          const t = lengthSq ? Math.max(0, Math.min(1, ((e.x - oldX) * dx + (e.y - oldY) * dy) / lengthSq)) : 0;
          if ((e.x - oldX - dx * t) ** 2 + (e.y - oldY - dy * t) ** 2 > (p.radius + e.radius) ** 2) return;
        }
        const locks=persistent ? (this.locks.get(p.slot) ?? new Map<number,number>()) : p.hits;
        if(persistent)this.locks.set(p.slot,locks);
        const last=locks.get(e.id);if(last!==undefined && (!persistent || this.clock-last<p.hitInterval))return;
        locks.set(e.id,this.clock);this.damage(e,p.damage,p.slot,p.evolved);
        if(p.knockback && (p.pattern!=='area_drop' || p.age<=.08))this.enemies.knockback(e,p.pattern==='melee_arc'?player.x:p.x,p.pattern==='melee_arc'?player.y:p.y,p.knockback);
        if (!persistent && --p.pierce <= 0) this.pool.release(p);
      });
      if (p.active) p.sprite.setPosition(p.x, p.y).setRotation(p.age * 2);
    }
  }
}
