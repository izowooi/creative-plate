import characters from './characters.json' with { type: 'json' };
import weapons from './weapons.json' with { type: 'json' };
import passives from './passives.json' with { type: 'json' };
import enemies from './enemies.json' with { type: 'json' };
import waves from './waves.json' with { type: 'json' };
import upgrades from './upgrades.json' with { type: 'json' };
import stages from './stages.json' with { type: 'json' };
import config from './config.json' with { type: 'json' };
import { patterns, statKeys, type GameData, type StageRules, type UnlockCondition, type Modifier } from './schema';
function check(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(`Game data: ${message}`); }
function finite(n: unknown, min = 0): boolean { return typeof n === 'number' && Number.isFinite(n) && n >= min; }
function modifier(m: Modifier): void {
  check(m && typeof m==='object' && !Array.isArray(m), 'modifier object');
  for (const [kind, values] of Object.entries(m)) {
    check(kind === 'add' || kind === 'multiply', `modifier ${kind}`);
    check(values && typeof values==='object' && !Array.isArray(values), 'modifier values');
    for (const [key, value] of Object.entries(values)) check(statKeys.includes(key as typeof statKeys[number]) && finite(value, kind === 'multiply' ? 0 : -Infinity), `modifier ${key}`);
  }
}
export function validateData(d: GameData): GameData {
  for (const [name, rows] of Object.entries({ characters: d.characters, weapons: d.weapons, passives: d.passives, enemies: d.enemies, upgrades: d.upgrades, stages: d.stages })) {
    check(Array.isArray(rows) && rows.length > 0, `${name} empty`);
    const ids = new Set<string>();
    for (const row of rows) { check(typeof row.id === 'string' && row.id.length && !ids.has(row.id) && typeof row.name === 'string', `${name} id/name`); ids.add(row.id); }
  }
  const level = (l: GameData['weapons'][number]['levels'][number]) => {
    for (const key of ['damage', 'cooldown', 'speed', 'duration', 'amount', 'radius', 'range', 'pierce'] as const) check(finite(l[key]), `weapon ${key}`);
    check(l.knockback===undefined || finite(l.knockback) && l.knockback<=500, 'weapon knockback');
    check(l.cooldown > 0 && l.duration > 0 && l.radius > 0 && Number.isInteger(l.amount) && l.amount > 0 && Number.isInteger(l.pierce) && l.pierce > 0, 'weapon level bounds');
  };
  const unlock = (u?: UnlockCondition) => {
    if (!u) return;
    check(['default', 'purchase', 'achievement'].includes(u.kind), 'unlock kind');
    if (u.kind === 'purchase') check(finite(u.coins, 1) && Number.isInteger(u.coins), 'unlock coins');
    if (u.kind === 'achievement') {
      check(['surviveSeconds','enemiesPopped','reachLevel','evolveWeapon'].includes(u.event) && ['run','lifetime'].includes(u.scope) && finite(u.threshold, 1), 'unlock achievement');
      if (u.event === 'evolveWeapon') check(d.weapons.some(w => w.id === u.targetId), 'unlock target');
    }
  };
  const scaling = (s: unknown) => { if (s) for (const [k,v] of Object.entries(s)) check(['amount','area','duration','projectileSpeed','cooldown'].includes(k) && typeof v === 'boolean', 'scaling'); };
  const evoIds = new Set<string>();
  for (const w of d.weapons) {
    check(patterns.includes(w.pattern) && w.levels.length, `weapon ${w.id}`); w.levels.forEach(level); scaling(w.scaling);
    for(const definition of [w,w.evolution])if(definition){
      const repeat=definition.soloRepeat;
      if(repeat)check(Number.isInteger(repeat.maxRepeats) && repeat.maxRepeats>=0 && repeat.maxRepeats<=9 && finite(repeat.damageFraction) && repeat.damageFraction<=1,'solo repeat');
      for(const [key,value]of Object.entries(definition.bonusDamageScaling ?? {}))check(['amount','duration','projectileSpeed'].includes(key) && finite(value),'bonus damage scaling');
    }
    if (w.hitIntervalSeconds !== undefined) check(finite(w.hitIntervalSeconds, 0.001), 'hit interval');
    if (w.evolution) { scaling(w.evolution.scaling); if (w.evolution.minSeconds !== undefined) check(finite(w.evolution.minSeconds), 'evolution time'); if (w.evolution.id) { check(!evoIds.has(w.evolution.id) && !d.weapons.some(x=>x.id===w.evolution!.id), 'evolution id'); evoIds.add(w.evolution.id); } }
    if (w.evolution) { check(d.passives.some(p => p.id === w.evolution!.passiveId) && patterns.includes(w.evolution.pattern), `evolution ${w.id}`); level(w.evolution.stats); }
  }
  for (const c of d.characters) { check(d.weapons.some(w => w.id === c.weapon), `character weapon ${c.id}`); check(c.displayScale === undefined || c.displayScale > 0 && c.displayScale <= 2, `character displayScale ${c.id}`); modifier(c.modifier); unlock(c.unlock); }
  for (const p of d.passives) { check(p.levels.length, `passive ${p.id}`); p.levels.forEach(modifier); }
  for (const e of d.enemies) for (const k of ['hp', 'speed', 'damage', 'radius', 'xp'] as const) check(finite(e[k]) && (k !== 'radius' && k !== 'hp' || e[k] > 0), `enemy ${e.id}.${k}`);
  for (const e of d.enemies) {
    check(!e.role || ['normal','elite','boss'].includes(e.role), 'enemy role');
    check(!e.behavior || ['chase','pause_step','sway_chase','dash_pause','boss_picnic'].includes(e.behavior), 'enemy behavior');
    for (const [k,v] of Object.entries(e.behaviorParams ?? {})) check(finite(v, k === 'amplitudePx' ? 0 : 0.001), `behavior ${k}`);
    if (e.behaviorParams?.phaseHpFraction !== undefined) check(e.behaviorParams.phaseHpFraction <= 1, 'boss phase');
  }
  check(d.waves.length && d.waves[0].minute === 0, 'waves must start at zero');
  d.waves.forEach((w, i) => {
    check(finite(w.minute) && (!i || w.minute > d.waves[i - 1].minute) && finite(w.minAlive) && Number.isInteger(w.minAlive) && finite(w.interval, 0.01) && Number.isInteger(w.batch) && w.batch > 0, 'wave bounds');
    check(w.stopNormalSpawns || Object.values(w.weights).some(v => v > 0), 'wave weights empty');
    for (const [id, weight] of Object.entries(w.weights)) check(d.enemies.some(e => e.id === id) && finite(weight), `wave enemy ${id}`);
    for (const event of w.events ?? []) check(finite(event.at, w.minute * 60) && d.enemies.some(e => e.id === event.enemyId) && ['elite', 'boss'].includes(event.kind), 'wave event');
    for (const event of w.events ?? []) check(event.at < (d.waves[i + 1]?.minute ?? Infinity) * 60 && d.enemies.find(e=>e.id===event.enemyId)?.role === event.kind, 'wave event interval/role');
  });
  for (const key of ['durationMinutes','maxEnemies','maxProjectiles','maxGems','maxWeapons','maxPassives','upgradeChoices','baseXp','xpStep'] as const) check(finite(d.config[key],1), `config ${key}`);
  for (const key of ['maxEnemies','maxProjectiles','maxGems','maxWeapons','maxPassives','upgradeChoices'] as const) check(Number.isInteger(d.config[key]), `config integer ${key}`);
  check(d.config.lateSpawnBatch===undefined || Number.isInteger(d.config.lateSpawnBatch) && d.config.lateSpawnBatch>0 && d.config.lateSpawnBatch<=128,'late spawn batch');
  check(d.config.lowSpecMaxEnemies===undefined || Number.isInteger(d.config.lowSpecMaxEnemies) && d.config.lowSpecMaxEnemies>0 && d.config.lowSpecMaxEnemies<=d.config.maxEnemies,'low spec enemy cap');
  for (const key of statKeys) check(finite(d.config.baseStats[key]), `base stat ${key}`);
  const cap=d.config.earlySoftCap,collection=d.config.earlyCollectionBonus;
  if(cap){
    const limits=typeof cap.maxAlive==='number'?[cap.maxAlive]:Object.values(cap.maxAlive);
    check(finite(cap.untilSeconds) && limits.length>0 && limits.every(n=>Number.isInteger(n) && n>0 && n<=d.config.maxEnemies),'early soft cap');
    if(typeof cap.maxAlive!=='number')check('default' in cap.maxAlive && Object.keys(cap.maxAlive).every(id=>id==='default' || d.stages.some(s=>s.rules.difficultyOptions.some(v=>v.id===id))),'early soft cap difficulty');
    if(cap.releaseUntilSeconds!==undefined)check(finite(cap.releaseUntilSeconds) && cap.releaseUntilSeconds>cap.untilSeconds,'early soft cap release');
  }
  const drift=d.config.earlyGemDrift;
  if(drift){
    const radii=typeof drift.radius==='number'?[drift.radius]:Object.values(drift.radius);
    check(finite(drift.untilSeconds) && radii.length>0 && radii.every(n=>finite(n,0.01)) && finite(drift.speed,0.01),'early gem drift');
    if(typeof drift.radius!=='number')check('default' in drift.radius && Object.keys(drift.radius).every(id=>id==='default' || d.stages.some(s=>s.rules.difficultyOptions.some(v=>v.id===id))),'early gem drift difficulty');
  }
  const first=d.config.firstElite;
  if(first)check(finite(first.hpMultiplier,0.01) && Array.isArray(first.spawnDistance) && first.spawnDistance.length===2 && first.spawnDistance.every(n=>finite(n,0.01)) && first.spawnDistance[0]<=first.spawnDistance[1],'first elite');
  if(first?.catchUpXp){const c=first.catchUpXp;check(d.stages.some(s=>s.rules.difficultyOptions.some(v=>v.id===c.difficultyId)) && Number.isInteger(c.belowLevel) && c.belowLevel>1 && finite(c.bonus,0.01),'first elite catch-up XP');}
  if(collection)check(finite(collection.untilSeconds) && finite(collection.baseRadiusFraction),'early collection bonus');
  check([3, 4].includes(d.config.upgradeChoices), 'upgrade choices must be 3 or 4');
  for (const u of d.upgrades) {
    check(u.costs.length > 0 && u.costs.length === u.levels.length && u.costs.every(c=>finite(c,1) && Number.isInteger(c)), 'upgrade costs');
    for (const l of u.levels) { modifier(l.modifier); if (l.greedBonus !== undefined) check(finite(l.greedBonus), 'greed'); for (const n of Object.values(l.resources ?? {})) check(finite(n) && Number.isInteger(n), 'resources'); }
  }
  for (const s of d.stages) {
    check(s.wavesFile === 'waves.json' && d.enemies.some(e=>e.id===s.bossId && e.role==='boss') && finite(s.durationMinutes,1), 'stage reference'); unlock(s.unlock);
    const rewardCountWeights=s.rules.chest?.rewardCountWeights;
    const r = s.rules = withDefaults(stages[0].rules, s.rules) as StageRules;
    r.chest.rewardCountWeights=rewardCountWeights;
    r.difficultyOptions=r.difficultyOptions.map(d=>({...d,xpMultiplier:d.xpMultiplier ?? 1,threatGrowthStartSeconds:d.threatGrowthStartSeconds ?? 180,normalHpGrowthPerMinute:d.normalHpGrowthPerMinute ?? 0,normalSpeedGrowthPerMinute:d.normalSpeedGrowthPerMinute ?? 0}));
    typedLike(stages[0].rules,r,'stage rules');
    for (const key of Object.keys(r)) if (!(key in stages[0].rules)) console.debug('Game data: unsupported stage rule',key);
    check(r.schemaVersion===1 && r.endCondition==='bossDefeated' && r.bossClockMode==='freezeAtDuration' && r.bossTimeoutSeconds===null && r.eventStatsMode==='absolute', 'stage contract');
    check(r.save.schemaVersion===2 && r.save.storage==='local' && !r.save.allowRunResume && r.save.checkpointSeconds>0, 'save rules');
    check(r.economy.greedAppliesTo==='pickupCoinsOnly' && r.economy.popsPerCoin>0 && r.economy.refundFraction===1, 'economy');
    if(r.chest.rewardCountWeights)check(['one','three','five'].every(k=>finite(r.chest.rewardCountWeights![k as 'one'|'three'|'five'])) && Object.keys(r.chest.rewardCountWeights).length===3 && Object.values(r.chest.rewardCountWeights).reduce((a,b)=>a+b,0)>0,'chest reward weights');
    check(r.chest.storageSlots===1 && r.chest.selection==='automatic' && r.chest.normalReward==='ownedLevels', 'chest rules');
    check(r.difficultyOptions.some(v=>v.id===r.defaultDifficultyId) && new Set(r.difficultyOptions.map(v=>v.id)).size===r.difficultyOptions.length, 'difficulty ids');
    for (const v of r.difficultyOptions) {
      for (const k of ['enemyHpMultiplier','enemySpeedMultiplier','enemyDamageMultiplier','spawnMultiplier'] as const) check(finite(v[k],0.01), 'difficulty multiplier');
      check(Number.isInteger(v.bonusRevivals), 'revivals'); if(v.xpMultiplier!==undefined)check(finite(v.xpMultiplier,.01),'difficulty XP');
      if(v.minAliveBoost){const b=v.minAliveBoost;check(finite(b.fromSeconds) && finite(b.untilSeconds,b.fromSeconds) && finite(b.multiplier,1),'difficulty minAlive boost');}
      if(v.bossHpMultiplier!==undefined)check(finite(v.bossHpMultiplier) && v.bossHpMultiplier>0,'difficulty boss HP');
      for(const k of ['threatGrowthStartSeconds','normalHpGrowthPerMinute','normalSpeedGrowthPerMinute'] as const)check(finite(v[k]),`difficulty ${k}`);
    }
    for (const n of Object.values(r.baseResources)) check(Number.isInteger(n), 'base resources');
    for (const event of r.scheduledPickups) check(finite(event.at) && event.at<=s.durationMinutes*60 && ['heal','magnet'].includes(event.kind), 'scheduled pickup');
    for (const n of [r.pickups.healFraction,r.pickups.normalDropChance,r.pickups.luckDropChanceCap,r.pickups.lowHpThreshold,r.selection.fourthCardChanceCap,r.selection.skipXpFraction,r.chest.fallbackHealFraction]) check(finite(n) && n<=1, 'rule fraction');
    check(r.invulnerabilitySeconds>0 && r.reviveInvulnerabilitySeconds>0 && r.statCaps.minCooldown>0 && r.statCaps.minCooldown<=1 && r.combo.windowSeconds>0 && r.combo.thresholds.every((n,i)=>n>0 && (!i || n>r.combo.thresholds[i-1])), 'rule bounds');
    check(Object.values(r.pickups.dropWeights).reduce((a,b)=>a+b,0)>0 && r.selection.ownedWeight>0 && r.selection.newWeight>0, 'rule weights');
  }
  return d;
}
function withDefaults(template: unknown, value: unknown): unknown {
  if(value===undefined)return structuredClone(template);
  if(template && typeof template==='object' && !Array.isArray(template) && value && typeof value==='object' && !Array.isArray(value)) {
    const result={...value} as Record<string,unknown>;for(const [key,fallback]of Object.entries(template))result[key]=withDefaults(fallback,result[key]);return result;
  }
  return value;
}
function typedLike(template: unknown, value: unknown, path: string): void {
  if(typeof template==='number'){check(finite(value),path);return;}
  if(template===null){check(value===null,path);return;}
  if(Array.isArray(template)){check(Array.isArray(value),path);if(template.length)for(const row of value)typedLike(template[0],row,path+'[]');return;}
  if(typeof template==='object'){check(value && typeof value==='object' && !Array.isArray(value),path);for(const [key,expected]of Object.entries(template!)){if((path==='stage rules.chest' && key==='rewardCountWeights' || path==='stage rules.difficultyOptions[]' && ['bossHpMultiplier','minAliveBoost'].includes(key)) && (value as Record<string,unknown>)[key]===undefined)continue;typedLike(expected,(value as Record<string,unknown>)[key],path+'.'+key);}return;}
  check(typeof value===typeof template,path);
}
export const data = validateData({ characters, weapons, passives, enemies, waves, config, upgrades, stages } as GameData);
