import type { Pattern, ScalingFlags, WeaponLevel } from '../data/schema';
import type { Player } from './Entities';

export function inferScaling(pattern: Pattern): ScalingFlags { return {amount:['projectile','directional','boomerang','bounce','chain'].includes(pattern),area:['orbit','aura','area_drop','melee_arc'].includes(pattern),duration:['orbit','area_drop','boomerang','bounce'].includes(pattern),projectileSpeed:['projectile','directional','boomerang','bounce','orbit'].includes(pattern),cooldown:true}; }
export function scaledLevel(base: WeaponLevel,flags: ScalingFlags,player: Pick<Player,'stats'>): WeaponLevel {
  const s=player.stats,area=flags.area?Math.sqrt(s.area):1;
  return {...base,cooldown:base.cooldown*(flags.cooldown?s.cooldown:1),amount:base.amount+(flags.amount?s.amount:0),radius:base.radius*area,range:base.range*area,duration:base.duration*(flags.duration?s.duration:1),speed:base.speed*(flags.projectileSpeed?s.projectileSpeed:1)};
}
