export const statKeys = ['maxHp', 'recovery', 'armor', 'moveSpeed', 'area', 'projectileSpeed', 'duration', 'amount', 'cooldown', 'luck', 'growth', 'magnet', 'revival'] as const;
export type Stat = typeof statKeys[number];
export type Stats = Record<Stat, number>;
export interface Modifier { add?: Partial<Stats>; multiply?: Partial<Stats> }
export const patterns = ['projectile', 'directional', 'orbit', 'aura', 'area_drop', 'boomerang', 'bounce', 'chain', 'melee_arc'] as const;
export type Pattern = typeof patterns[number];
export interface CharacterData { id: string; name: string; animal: string; color: number; weapon: string; modifier: Modifier }
export interface WeaponLevel { damage: number; cooldown: number; speed: number; duration: number; amount: number; radius: number; range: number; pierce: number }
export interface WeaponData { id: string; name: string; icon: string; color: number; pattern: Pattern; levels: WeaponLevel[]; evolution?: { passiveId: string; name: string; pattern: Pattern; stats: WeaponLevel } }
export interface PassiveData { id: string; name: string; icon: string; levels: Modifier[] }
export interface EnemyData { id: string; name: string; hp: number; speed: number; damage: number; radius: number; xp: number; color: number }
export interface Wave { minute: number; weights: Record<string, number>; minAlive: number; interval: number; batch: number; events?: { at: number; enemyId: string; kind: 'elite' | 'boss' }[] }
export interface Config { durationMinutes: number; maxEnemies: number; maxProjectiles: number; maxGems: number; maxWeapons: number; maxPassives: number; upgradeChoices: number; baseXp: number; xpStep: number; baseStats: Stats }
export interface GameData { characters: CharacterData[]; weapons: WeaponData[]; passives: PassiveData[]; enemies: EnemyData[]; waves: Wave[]; config: Config }
