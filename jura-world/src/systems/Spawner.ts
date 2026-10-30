import type { GameData } from '../data/schema';
import { Enemies, type Player } from './Entities';
export class Spawner {
  private clock = 0;
  private fired = new Set<string>();
  eventLabel = '';
  constructor(private data: GameData, private enemies: Enemies) {}
  spawn(player: Player, width: number, height: number, id?: string, scale = 1): void {
    const a = Math.random() * Math.PI * 2;
    // Circumscribed ring guarantees spawns outside both portrait and landscape views.
    const r = Math.hypot(width, height) / 2 + 90 + Math.random() * 100;
    const enemy = this.data.enemies.find(e => e.id === id) ?? this.data.enemies[0];
    this.enemies.spawn(enemy, player.x + Math.cos(a) * r, player.y + Math.sin(a) * r, scale);
  }
  update(dt: number, time: number, player: Player, width: number, height: number): void {
    const wave = [...this.data.waves].reverse().find(w => w.minute * 60 <= time) ?? this.data.waves[0];
    this.clock -= dt;
    if (this.clock <= 0) {
      this.clock = wave.interval;
      const deficit = Math.max(0, wave.minAlive - this.enemies.pool.count);
      const count = Math.min(24, Math.max(wave.batch, deficit));
      const entries = Object.entries(wave.weights), total = entries.reduce((s, [, n]) => s + n, 0);
      for (let i = 0; i < count; i++) {
        let roll = Math.random() * total, id = entries[0][0];
        for (const [key, weight] of entries) { roll -= weight; if (roll <= 0) { id = key; break; } }
        this.spawn(player, width, height, id);
      }
    }
    for (const w of this.data.waves) for (const [index, event] of (w.events ?? []).entries()) {
      const key = `${w.minute}:${index}`;
      if (time >= event.at && !this.fired.has(key)) { this.fired.add(key); this.spawn(player, width, height, event.enemyId, event.kind === 'boss' ? 18 : 6); this.eventLabel = event.kind === 'boss' ? '커다란 친구 등장!' : '특별한 친구 등장!'; }
    }
  }
}
