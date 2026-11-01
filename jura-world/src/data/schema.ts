export const statKeys = ['maxHp', 'recovery', 'armor', 'moveSpeed', 'area', 'projectileSpeed', 'duration', 'amount', 'cooldown', 'luck', 'growth', 'magnet', 'revival'] as const;
export type Stat = typeof statKeys[number];
export type Stats = Record<Stat, number>;
export interface Modifier { add?: Partial<Stats>; multiply?: Partial<Stats> }
export const patterns = ['projectile', 'directional', 'orbit', 'aura', 'area_drop', 'boomerang', 'bounce', 'chain', 'melee_arc'] as const;
export type Pattern = typeof patterns[number];
export interface CharacterData { id: string; name: string; animal: string; color: number; weapon: string; modifier: Modifier; trait?: string; quote?: string; unlock?: UnlockCondition; displayScale?: number }
export interface WeaponLevel { damage: number; cooldown: number; speed: number; duration: number; amount: number; radius: number; range: number; pierce: number; knockback?: number }
export interface WeaponBonuses { soloRepeat?: { maxRepeats: number; damageFraction: number }; bonusDamageScaling?: Partial<Record<'amount' | 'duration' | 'projectileSpeed', number>> }
export interface WeaponData extends WeaponBonuses { id: string; name: string; icon: string; color: number; pattern: Pattern; levels: WeaponLevel[]; description?: string; scaling?: ScalingFlags; hitIntervalSeconds?: number; soloRepeat?: { maxRepeats: number; damageFraction: number }; evolution?: WeaponBonuses & { id?: string; description?: string; minSeconds?: number; scaling?: ScalingFlags; passiveId: string; name: string; pattern: Pattern; stats: WeaponLevel } }
export interface PassiveData { id: string; name: string; icon: string; description?: string; levels: Modifier[] }
export interface EnemyData { id: string; name: string; hp: number; speed: number; damage: number; radius: number; xp: number; color: number; appearance?: string; role?: 'normal' | 'elite' | 'boss'; firstAppearsSeconds?: number; behavior?: Behavior; behaviorParams?: BehaviorParams }
export interface Wave { minute: number; weights: Record<string, number>; minAlive: number; interval: number; batch: number; stopNormalSpawns?: boolean; events?: { at: number; enemyId: string; kind: 'elite' | 'boss' }[] }
export interface Config { durationMinutes: number; maxEnemies: number; lowSpecMaxEnemies?: number; lateSpawnBatch?: number; maxProjectiles: number; maxGems: number; maxWeapons: number; maxPassives: number; upgradeChoices: number; baseXp: number; xpStep: number; baseStats: Stats; earlySoftCap?: { untilSeconds: number; maxAlive: number | Record<string, number>; releaseUntilSeconds?: number }; earlyGemDrift?: { untilSeconds: number; radius: number | Record<string, number>; speed: number }; firstElite?: { hpMultiplier: number; spawnDistance: number[]; catchUpXp?: { difficultyId: string; belowLevel: number; bonus: number } }; earlyCollectionBonus?: { untilSeconds: number; baseRadiusFraction: number } }
export interface GameData { characters: CharacterData[]; weapons: WeaponData[]; passives: PassiveData[]; enemies: EnemyData[]; waves: Wave[]; config: Config; upgrades: MetaUpgrade[]; stages: StageData[] }

export type UnlockCondition = { kind: 'default' } | { kind: 'purchase'; coins: number } | { kind: 'achievement'; event: 'surviveSeconds' | 'enemiesPopped' | 'reachLevel' | 'evolveWeapon'; scope: 'run' | 'lifetime'; threshold: number; targetId?: string };
export type ScalingFlags = Record<'amount' | 'area' | 'duration' | 'projectileSpeed' | 'cooldown', boolean>;
export type Behavior = 'chase' | 'pause_step' | 'sway_chase' | 'dash_pause' | 'boss_picnic';
export interface BehaviorParams { moveSeconds?: number; restSeconds?: number; amplitudePx?: number; periodSeconds?: number; telegraphSeconds?: number; dashSeconds?: number; dashSpeed?: number; cycleSeconds?: number; ringGapDegrees?: number; ringProjectileCount?: number; ringProjectileSpeed?: number; ringProjectileRadius?: number; ringProjectileDuration?: number; ringProjectileDamage?: number; phaseHpFraction?: number }
export interface Resources { reroll: number; skip: number; banish: number }
export interface UpgradeLevel { modifier: Modifier; greedBonus?: number; resources?: Resources }
export interface MetaUpgrade { id: string; name: string; costs: number[]; levels: UpgradeLevel[] }
export interface Difficulty { id: string; name: string; enemyHpMultiplier: number; enemyDamageMultiplier: number; enemySpeedMultiplier: number; spawnMultiplier: number; bonusRevivals: number; xpMultiplier?: number; bossHpMultiplier?: number; threatGrowthStartSeconds?: number; normalHpGrowthPerMinute?: number; normalSpeedGrowthPerMinute?: number; minAliveBoost?: { fromSeconds: number; untilSeconds: number; multiplier: number } }
export interface StatCaps { armor: number; minCooldown: number; area: number; duration: number; amount: number }
export interface StageRules {
  schemaVersion: number; defaultDifficultyId: string; difficultyOptions: Difficulty[];
  endCondition: 'bossDefeated'; bossClockMode: 'freezeAtDuration'; bossTimeoutSeconds: null;
  stopNormalSpawnsAtSeconds: number; clearExistingNormalsOnBoss: boolean; eventStatsMode: 'absolute';
  baseResources: Resources; invulnerabilitySeconds: number; reviveInvulnerabilitySeconds: number; evolutionMinSeconds: number;
  selection: { ownedWeight: number; newWeight: number; startingWeaponOfferLevels: number[]; materialOfferLevels: number[]; fourthCardChancePerLuckBonus: number; fourthCardChanceCap: number; skipXpFraction: number; fallbackCoinReward: number };
  chest: { coinReward: number; fallbackHealFraction: number; eligibleEvolutionGuaranteed: boolean; selection: 'automatic'; normalReward: 'ownedLevels'; preserveUntilCollected: boolean; storageSlots: number; rewardCountWeights?: { one: number; three: number; five: number } };
  pickups: { healFraction: number; bombDamage: number; bombRadius: number; bombBossDamage: number; normalDropChance: number; dropWeights: Record<'coin' | 'heal' | 'magnet' | 'bomb', number>; luckDropChanceCap: number; healGuaranteeSeconds: number; lowHpThreshold: number; lowHpHealCooldownSeconds: number };
  scheduledPickups: { at: number; kind: 'heal' | 'magnet' }[];
  economy: { coinValue: number; coinsPerActiveMinute: number; popsPerCoin: number; clearBonus: number; greedAppliesTo: 'pickupCoinsOnly'; refundFraction: number };
  statCaps: StatCaps; combo: { windowSeconds: number; thresholds: number[]; reward: 'visualOnly' };
  save: { schemaVersion: number; storage: 'local'; checkpointSeconds: number; allowRunResume: boolean; persistUnlocksImmediately: boolean };
}
export interface StageData { id: string; name: string; description: string; durationMinutes: number; wavesFile: string; bossId: string; tileIds: string[]; decorationIds: string[]; bgmIds: Record<'title' | 'stage' | 'boss', string>; unlock?: UnlockCondition; rules: StageRules }
