import { statKeys, type Difficulty, type EnemyData, type Modifier, type Stats } from '../data/schema';
export function enemySpawnStats(enemy: EnemyData, difficulty: Difficulty, stageSeconds: number) {
  const minutes=(enemy.role ?? 'normal')==='normal'?Math.max(0,Math.min(stageSeconds,900)-(difficulty.threatGrowthStartSeconds ?? 180))/60:0;
  const hpMultiplier=enemy.role==='boss'?(difficulty.bossHpMultiplier ?? difficulty.enemyHpMultiplier):difficulty.enemyHpMultiplier;
  const hp=enemy.hp*hpMultiplier*(1+minutes*(difficulty.normalHpGrowthPerMinute ?? 0));
  const speedMultiplier=difficulty.enemySpeedMultiplier*(1+minutes*(difficulty.normalSpeedGrowthPerMinute ?? 0));
  return {hp,maxHp:hp,speed:enemy.speed*speedMultiplier,speedMultiplier};
}
export function calculateStats(base: Stats, modifiers: Modifier[]): Stats {
  const result = { ...base };
  for (const key of statKeys) {
    const add = modifiers.reduce((sum, m) => sum + (m.add?.[key] ?? 0), 0);
    const multiply = modifiers.reduce((product, m) => product * (m.multiply?.[key] ?? 1), 1);
    result[key] = Math.max(0, (base[key] + add) * multiply);
  }
  result.maxHp = Math.max(1, result.maxHp);
  result.cooldown = Math.max(0.05, result.cooldown);
  result.amount = Math.floor(result.amount); result.revival = Math.floor(result.revival);
  return result;
}
