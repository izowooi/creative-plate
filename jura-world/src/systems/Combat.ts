import type { Enemies, Enemy, Player } from './Entities';
import type { Effects } from './Effects';
import type { Gems } from './Gems';
import { audio } from './Audio';
export interface DamageStats { damage: number; pops: number; base: number; evolved: number }
export class Combat {
  kills=0; invincible=false; readonly statistics: Record<string,DamageStats>={};
  constructor(private enemies: Enemies,private gems: Gems,private effects: Effects,private onPop: (e: Enemy)=>void,private invulnerability=.7) {}
  damage=(enemy: Enemy,amount: number,source='pickup',evolved=false): void=>{
    if(!enemy.active)return;const effective=Math.min(enemy.hp,Math.max(0,amount));
    const stat=this.statistics[source] ??= {damage:0,pops:0,base:0,evolved:0};stat.damage+=effective;stat[evolved?'evolved':'base']+=effective;
    enemy.hp-=effective;enemy.flash=.1;this.effects.damage(enemy.x,enemy.y,effective);audio.sfx('hit');
    if(enemy.hp>0)return;stat.pops++;this.kills++;this.effects.pop(enemy.x,enemy.y);audio.sfx('pop');
    if(enemy.data.role!=='boss')this.gems.drop(enemy.x,enemy.y,enemy.xp);
    this.enemies.pool.release(enemy);this.onPop(enemy);
  };
  hurt(player: Player,amount: number): void {
    if(this.invincible || player.invulnerability>0)return;const damage=Math.max(1,amount-player.stats.armor);player.hp-=damage;player.invulnerability=this.invulnerability;this.effects.damage(player.x,player.y-25,damage);audio.sfx('hurt');
  }
  update(dt: number,player: Player): 'revive'|'over'|undefined {
    player.invulnerability=Math.max(0,player.invulnerability-dt);player.hp=Math.min(player.stats.maxHp,player.hp+player.stats.recovery*dt);
    if(player.invulnerability<=0)this.enemies.grid.query(player.x,player.y,player.radius,e=>this.hurt(player,e.damage));
    for(const h of this.enemies.hazards.items)if(h.active && Math.hypot(h.x-player.x,h.y-player.y)<=h.radius+player.radius){this.hurt(player,h.damage);this.enemies.hazards.release(h);}
    if(player.hp<=0)return player.revivalsUsed<player.stats.revival?'revive':'over';
  }
}
