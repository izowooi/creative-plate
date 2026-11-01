import type { Telemetry } from './Telemetry';
import type { Enemies, Enemy, Player } from './Entities';
import type { Effects } from './Effects';
import type { Gems } from './Gems';
import { audio } from './Audio';
export interface DamageStats { damage: number; pops: number; base: number; evolved: number }
export class Combat {
  telemetry?:Telemetry;
  kills=0; invincible=false; readonly statistics: Record<string,DamageStats>={};
  constructor(private enemies: Enemies,private gems: Gems,private effects: Effects,private onPop: (e: Enemy)=>void,private invulnerability: number,private popsPerCoin: number) {}
  damage=(enemy: Enemy,amount: number,source='pickup',evolved=false,soloRepeat=false): void=>{
    if(!enemy.active)return;const effective=Math.min(enemy.hp,Math.max(0,amount));
    const stat=this.statistics[source] ??= {damage:0,pops:0,base:0,evolved:0};stat.damage+=effective;stat[evolved?'evolved':'base']+=effective;
    this.telemetry?.damage(enemy,effective,source,evolved,soloRepeat);enemy.hp-=effective;if(effective>0 && enemy.flashCooldown<=0){enemy.flash=.07;enemy.flashCooldown=.12;}this.effects.damage(enemy.x,enemy.y,effective);audio.sfx('hit');
    if(enemy.hp>0)return;stat.pops++;this.kills++;this.telemetry?.inc('pops.total');this.telemetry?.inc(`pops.byEnemyId.${enemy.data.id}`);this.telemetry?.inc(`pops.byRole.${enemy.data.role ?? 'normal'}`);if(this.kills%this.popsPerCoin===0)this.telemetry?.coin('popMilestones',1);if(enemy.elite)this.telemetry?.event(enemy.data.role==='boss'?'bossDefeat':'elitePop',{enemyId:enemy.data.id});this.effects.pop(enemy.x,enemy.y);audio.sfx('pop');
    if(enemy.data.role!=='boss')this.gems.drop(enemy.x,enemy.y,enemy.xp,enemy.elite?'elite':'normal');
    this.enemies.pool.release(enemy);this.onPop(enemy);
  };
  hurt(player: Player,amount: number): void {
    this.telemetry?.inc('player.contactAttempts');if(this.invincible || player.invulnerability>0){this.telemetry?.inc('player.invulnerabilityBlocked');return;}const damage=Math.max(1,amount-player.stats.armor);this.telemetry?.inc('player.hitsTaken');this.telemetry?.inc('player.damageTaken',Math.min(Math.max(0,player.hp),damage));player.hp=Math.max(0,player.hp-damage);player.invulnerability=this.invulnerability;this.effects.damage(player.x,player.y-25,damage);audio.sfx('hurt');
  }
  update(dt: number,player: Player): 'revive'|'over'|undefined {
    if(player.hp<=0)return player.revivalsUsed<player.stats.revival?'revive':'over';
    player.invulnerability=Math.max(0,player.invulnerability-dt);if(this.telemetry)this.telemetry.heal('regen',player.stats.recovery*dt);else player.hp=Math.min(player.stats.maxHp,player.hp+player.stats.recovery*dt);
    this.enemies.grid.query(player.x,player.y,player.radius,e=>this.hurt(player,e.damage));
    for(const h of this.enemies.hazards.items)if(h.active && Math.hypot(h.x-player.x,h.y-player.y)<=h.radius+player.radius){this.hurt(player,h.damage);this.enemies.hazards.release(h);}
    if(player.hp<=0)return player.revivalsUsed<player.stats.revival?'revive':'over';
  }
}
