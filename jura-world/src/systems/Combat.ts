import type { Enemies, Enemy, Player } from './Entities';
import { Effects } from './Effects';
import { Gems } from './Gems';
import { Pickups } from './Pickups';
export class Combat {
  kills = 0; invincible = false;
  constructor(private enemies: Enemies, private gems: Gems, private effects: Effects, private pickups: Pickups) {}
  damage = (enemy: Enemy, amount: number): void => {
    if (!enemy.active) return;
    enemy.hp -= amount; enemy.flash = 0.1; this.effects.damage(enemy.x, enemy.y, amount);
    if (enemy.hp > 0) return;
    this.kills++; this.effects.pop(enemy.x, enemy.y); this.gems.drop(enemy.x, enemy.y, enemy.xp);
    if (enemy.elite) this.pickups.drop('chest', enemy.x, enemy.y);
    this.enemies.pool.release(enemy);
  };
  update(dt: number, player: Player): boolean {
    player.invulnerability = Math.max(0, player.invulnerability - dt);
    player.hp = Math.min(player.stats.maxHp, player.hp + player.stats.recovery * dt);
    if (!this.invincible && player.invulnerability <= 0) this.enemies.grid.query(player.x, player.y, player.radius, enemy => {
      if (player.invulnerability > 0) return;
      player.hp -= Math.max(1, enemy.damage - player.stats.armor); player.invulnerability = 0.7;
      this.effects.damage(player.x, player.y - 25, enemy.damage);
    });
    if (player.hp <= 0 && player.revivalsUsed < player.stats.revival) { player.revivalsUsed++; player.hp = player.stats.maxHp; player.invulnerability = 3; }
    return player.hp <= 0;
  }
}
