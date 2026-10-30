import Phaser from 'phaser';
import type { Pattern, WeaponLevel } from '../data/schema';
import type { Enemy, Enemies, Player } from './Entities';
import type { OwnedWeapon } from './Progression';
import { Pool } from './Pool';
interface Projectile {
  active: boolean; sprite: Phaser.GameObjects.Image; pattern: Pattern; x: number; y: number; vx: number; vy: number;
  age: number; life: number; damage: number; radius: number; range: number; pierce: number; speed: number; angle: number; phase: number;
  hits: Map<number, number>; bounces: number;
}
export class Weapons {
  readonly pool: Pool<Projectile>;
  constructor(scene: Phaser.Scene, capacity: number, private enemies: Enemies, private damage: (enemy: Enemy, damage: number) => void) {
    this.pool = new Pool<Projectile>(capacity, () => ({ active: false, sprite: scene.add.image(0, 0, 'orb').setDepth(4).setVisible(false), pattern: 'projectile', x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 0, damage: 0, radius: 0, range: 0, pierce: 0, speed: 0, angle: 0, phase: 0, hits: new Map(), bounces: 0 }), p => p.sprite.setVisible(false));
  }
  private emit(pattern: Pattern, s: WeaponLevel, player: Player, angle: number, phase: number, color: number, cooldown: number): void {
    const p = this.pool.acquire(); if (!p) return;
    const area = Math.sqrt(player.stats.area), radius = s.radius * area;
    Object.assign(p, { pattern, x: player.x, y: player.y, vx: Math.cos(angle) * s.speed * player.stats.projectileSpeed, vy: Math.sin(angle) * s.speed * player.stats.projectileSpeed, age: 0, life: s.duration * player.stats.duration, damage: s.damage, radius, range: s.range * area, pierce: s.pierce, speed: s.speed * player.stats.projectileSpeed, angle, phase, bounces: 4 });
    p.hits.clear();
    if (pattern === 'orbit') p.life = Math.max(cooldown, 0.1) * 1.02;
    if (pattern === 'aura') { p.life = Math.max(cooldown, 0.1) * 1.02; p.radius = s.range * area; }
    if (pattern === 'area_drop') {
      const target = this.enemies.grid.nearest(player.x, player.y, s.range);
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * s.range;
      p.x = target ? target.x + Math.cos(a) * 35 : player.x + Math.cos(a) * r;
      p.y = target ? target.y + Math.sin(a) * 35 : player.y + Math.sin(a) * r;
    }
    if (pattern === 'melee_arc') { p.life = Math.min(0.45 * player.stats.duration, cooldown); p.radius = Math.max(20, radius); }
    p.sprite.setPosition(p.x, p.y).setDisplaySize(p.radius * 2, p.radius * 2).setTint(color).setAlpha(['aura', 'area_drop'].includes(pattern) ? 0.24 : 0.9).setVisible(true);
  }
  private chain(player: Player, s: WeaponLevel, amount: number): void {
    const hit = new Set<number>(); let x = player.x, y = player.y;
    for (let i = 0; i < amount; i++) {
      const target = this.enemies.grid.nearest(x, y, i ? Math.max(140, s.range * 0.4) : s.range, hit);
      if (!target) break;
      hit.add(target.id); this.damage(target, s.damage * Math.max(0.5, 1 - i * 0.08)); x = target.x; y = target.y;
    }
  }
  update(dt: number, player: Player, owned: OwnedWeapon[], facing: Phaser.Math.Vector2, width: number, height: number): void {
    for (const w of owned) {
      w.clock -= dt; w.phase += dt;
      if (w.clock > 0) continue;
      const evolution = w.evolved ? w.data.evolution : undefined;
      const pattern = evolution?.pattern ?? w.data.pattern, s = evolution?.stats ?? w.data.levels[w.level - 1];
      const cooldown = Math.max(0.06, s.cooldown * player.stats.cooldown);
      w.clock += cooldown;
      const count = Math.min(32, Math.max(1, s.amount + player.stats.amount));
      if (pattern === 'chain') { this.chain(player, s, count); continue; }
      const target = this.enemies.grid.nearest(player.x, player.y, s.range);
      if (['projectile', 'boomerang', 'bounce'].includes(pattern) && !target) continue;
      const aim = pattern === 'directional' || pattern === 'melee_arc' || !target ? Math.atan2(facing.y, facing.x) : Math.atan2(target.y - player.y, target.x - player.x);
      for (let i = 0; i < count; i++) this.emit(pattern, s, player, aim + (i - (count - 1) / 2) * 0.16, w.phase + i / count * Math.PI * 2, w.data.color, cooldown);
    }
    for (const p of this.pool.items) if (p.active) {
      p.age += dt; if (p.age >= p.life) { this.pool.release(p); continue; }
      const oldX = p.x, oldY = p.y;
      if (p.pattern === 'orbit' || p.pattern === 'melee_arc') {
        const angle = p.pattern === 'orbit' ? p.phase + p.age * p.speed : p.angle - 1.2 + p.age / p.life * 2.4;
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
        const last = p.hits.get(e.id);
        if (last !== undefined && (!persistent || p.age - last < 0.4)) return;
        p.hits.set(e.id, p.age); this.damage(e, p.damage);
        if (!persistent && --p.pierce <= 0) this.pool.release(p);
      });
      if (p.active) p.sprite.setPosition(p.x, p.y).setRotation(p.age * 2);
    }
  }
}
