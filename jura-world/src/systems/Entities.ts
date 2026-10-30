import Phaser from 'phaser';
import type { CharacterData, EnemyData, Stats } from '../data/schema';
import { Pool } from './Pool';
import { SpatialGrid, type SpatialEntity } from './SpatialGrid';
export interface Player { x: number; y: number; radius: number; hp: number; stats: Stats; sprite: Phaser.GameObjects.Image; invulnerability: number; revivalsUsed: number }
export interface Enemy extends SpatialEntity { sprite: Phaser.GameObjects.Image; hp: number; damage: number; speed: number; xp: number; flash: number; color: number; elite: boolean }
export function createPlayer(scene: Phaser.Scene, character: CharacterData, stats: Stats): Player {
  const texture = scene.textures.exists(`character-${character.id}`) ? `character-${character.id}` : 'friend';
  const sprite = scene.add.image(0, 0, texture).setDisplaySize(42, 42).setDepth(5);
  if (texture === 'friend') sprite.setTint(character.color);
  return { x: 0, y: 0, radius: 16, hp: stats.maxHp, stats, sprite, invulnerability: 0, revivalsUsed: 0 };
}
export class Enemies {
  readonly pool: Pool<Enemy>;
  readonly grid = new SpatialGrid<Enemy>(64);
  private nextId = 0;
  constructor(scene: Phaser.Scene, capacity: number) {
    this.pool = new Pool<Enemy>(capacity, () => ({ active: false, id: 0, x: 0, y: 0, radius: 0, hp: 0, speed: 0, damage: 0, xp: 0, flash: 0, color: 0, elite: false, sprite: scene.add.image(0, 0, 'friend').setVisible(false).setDepth(3) }), e => e.sprite.setVisible(false));
  }
  spawn(data: EnemyData, x: number, y: number, scale = 1): Enemy | undefined {
    const e = this.pool.acquire(); if (!e) return;
    Object.assign(e, { id: ++this.nextId, x, y, radius: data.radius * (scale > 1 ? 1.6 : 1), hp: data.hp * scale, speed: data.speed, damage: data.damage * Math.sqrt(scale), xp: data.xp * scale, flash: 0, color: data.color, elite: scale > 1 });
    e.sprite.setPosition(x, y).setDisplaySize(e.radius * 2, e.radius * 2).setTint(e.color).setAlpha(1).setVisible(true);
    return e;
  }
  update(dt: number, player: Player, viewRadius: number): void {
    for (const e of this.pool.items) if (e.active) {
      let dx = player.x - e.x, dy = player.y - e.y, distance = Math.hypot(dx, dy);
      if (distance > viewRadius * 2.5) {
        const a = Math.random() * Math.PI * 2; e.x = player.x + Math.cos(a) * viewRadius; e.y = player.y + Math.sin(a) * viewRadius;
        dx = player.x - e.x; dy = player.y - e.y; distance = Math.hypot(dx, dy);
      }
      if (distance > 0.1) { e.x += dx / distance * e.speed * dt; e.y += dy / distance * e.speed * dt; }
      e.flash = Math.max(0, e.flash - dt);
    }
    this.grid.rebuild(this.pool.items);
    // Each pair is resolved once; small capped pushes avoid dense-crowd explosions.
    for (const e of this.pool.items) if (e.active) this.grid.query(e.x, e.y, e.radius, other => {
      if (other.id <= e.id) return;
      let dx = other.x - e.x, dy = other.y - e.y, length = Math.hypot(dx, dy);
      if (length < 0.01) { dx = e.id % 2 ? 1 : -1; dy = 0; length = 1; }
      const push = Math.min(2, Math.max(0, e.radius + other.radius - length) * 3 * dt);
      e.x -= dx / length * push; e.y -= dy / length * push; other.x += dx / length * push; other.y += dy / length * push;
    });
    // Rebuild after separation so projectile and contact queries see current positions.
    this.grid.rebuild(this.pool.items);
  }
  render(): void {
    for (const e of this.pool.items) if (e.active) {
      e.sprite.setPosition(e.x, e.y);
      if (e.flash > 0) e.sprite.setTintFill(0xffffff); else e.sprite.setTint(e.color);
    }
  }
}
