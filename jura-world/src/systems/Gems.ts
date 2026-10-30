import Phaser from 'phaser';
import { Pool } from './Pool';
import type { Player } from './Entities';
interface Gem { active: boolean; x: number; y: number; value: number; attracted: boolean; sprite: Phaser.GameObjects.Image }
export class Gems {
  readonly pool: Pool<Gem>;
  private mergeClock = 0;
  constructor(scene: Phaser.Scene, capacity: number, private onCollect: (xp: number) => void) {
    this.pool = new Pool<Gem>(capacity, () => ({ active: false, x: 0, y: 0, value: 0, attracted: false, sprite: scene.add.image(0, 0, 'gem').setDepth(1).setVisible(false) }), g => g.sprite.setVisible(false));
  }
  drop(x: number, y: number, value: number): void {
    const g = this.pool.acquire();
    if (!g) {
      let closest: Gem | undefined, distance = Infinity;
      for (const item of this.pool.items) if (item.active) { const d = (item.x - x) ** 2 + (item.y - y) ** 2; if (d < distance) { closest = item; distance = d; } }
      if (closest) closest.value += value;
      return;
    }
    Object.assign(g, { x, y, value, attracted: false }); g.sprite.setPosition(x, y).setScale(1).setVisible(true);
  }
  attractAll(): void { for (const g of this.pool.items) if (g.active) g.attracted = true; }
  update(dt: number, p: Player, width: number, height: number): void {
    for (const g of this.pool.items) if (g.active) {
      const dx = p.x - g.x, dy = p.y - g.y, distance = Math.hypot(dx, dy);
      if (distance <= p.stats.magnet) g.attracted = true;
      if (g.attracted) {
        const move = Math.min(distance, (320 + distance * 2) * dt);
        if (distance > 0) { g.x += dx / distance * move; g.y += dy / distance * move; }
        if (distance - move <= p.radius + 6) { const xp = g.value; this.pool.release(g); this.onCollect(xp * p.stats.growth); continue; }
      }
      g.sprite.setPosition(g.x, g.y).setScale(Math.min(2.5, 1 + Math.log2(g.value + 1) * 0.12));
    }
    this.mergeClock += dt;
    if (this.mergeClock < 1) return;
    this.mergeClock = 0;
    const cells = new Map<string, Gem>();
    for (const g of this.pool.items) if (g.active && !g.attracted && (Math.abs(g.x - p.x) > width / 2 + 80 || Math.abs(g.y - p.y) > height / 2 + 80)) {
      const key = `${Math.floor(g.x / 192)},${Math.floor(g.y / 192)}`, anchor = cells.get(key);
      if (anchor) { anchor.value += g.value; this.pool.release(g); } else cells.set(key, g);
    }
  }
}
