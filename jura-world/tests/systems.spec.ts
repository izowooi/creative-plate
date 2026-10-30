import { test, expect } from '@playwright/test';
import { data, validateData } from '../src/data';
import { calculateStats } from '../src/systems/Stats';
import { Pool } from '../src/systems/Pool';
import { SpatialGrid } from '../src/systems/SpatialGrid';
import { Progression } from '../src/systems/Progression';
import { SaveSystem } from '../src/systems/Save';
test('complete content references and invalid contracts fail before boot',()=>{
  expect([data.characters.length,data.weapons.length,data.passives.length,data.weapons.filter(w=>w.evolution).length,data.enemies.length,data.upgrades.length,data.stages.length]).toEqual([7,14,12,7,13,14,1]);
  const bad=structuredClone(data);bad.waves[0].weights={unknown:1};expect(()=>validateData(bad)).toThrow('wave enemy');
  const weapon=structuredClone(data);weapon.weapons[0].levels[0].cooldown=0;expect(()=>validateData(weapon)).toThrow('weapon level bounds');
  const stage=structuredClone(data);stage.stages[0].bossId='missing';expect(()=>validateData(stage)).toThrow('stage reference');
  const difficulty=structuredClone(data);difficulty.stages[0].rules.difficultyOptions[0].enemyHpMultiplier=0;expect(()=>validateData(difficulty)).toThrow('difficulty multiplier');
});
test('stats use snapshots, addition precedes multiplication, final game caps apply',()=>{
  const stats=calculateStats(data.config.baseStats,[{add:{maxHp:20,amount:1.8},multiply:{maxHp:1.5,cooldown:0}}]);expect(stats.maxHp).toBe(180);expect(stats.amount).toBe(1);expect(stats.cooldown).toBe(.05);
  const p=new Progression(data,data.characters[0],data.stages[0].rules,[{add:{armor:100,amount:50,area:10,duration:10,cooldown:-1}}]);p.passives.set('cushion',4);expect(p.stats().maxHp).toBe(175);expect(p.stats()).toMatchObject({armor:7,amount:4,area:2.5,duration:2,cooldown:.6});
});
test('pool capacity, reuse and double release',()=>{
  const p=new Pool<{active:boolean;value:number}>(2,()=>({active:false,value:0}));const a=p.acquire()!,b=p.acquire()!;expect(p.acquire()).toBeUndefined();p.release(a);p.release(a);expect(p.count).toBe(1);expect(p.acquire()).toBe(a);expect(b.active).toBe(true);expect(p.items).toHaveLength(2);
});
test('grid agrees with brute-force circles across negative cells and large friends',()=>{
  const items=Array.from({length:800},(_,id)=>({id,active:id%9!==0,x:((id*137)%2100)-1050,y:((id*251)%2100)-1050,radius:id%7===0?100:13})),grid=new SpatialGrid<typeof items[number]>();grid.rebuild(items);
  for(let i=0;i<40;i++){const x=i*43-800,y=i*13-500,r=i%2?30:150,actual:number[]=[];grid.query(x,y,r,e=>actual.push(e.id));const expected=items.filter(e=>e.active&&(e.x-x)**2+(e.y-y)**2<=(r+e.radius)**2).map(e=>e.id);expect(actual.sort((a,b)=>a-b)).toEqual(expected.sort((a,b)=>a-b));}
});
test('evolution requires L6, material and configured minimum time, replaces one slot and preserves passive',()=>{
  const p=new Progression(data,data.characters[0]);expect(p.evolve(900)).toBeUndefined();for(let i=1;i<6;i++)p.giveWeapon('petal');expect(p.evolve(900)).toBeUndefined();p.passives.set('sprout',1);const gate=Math.max(data.stages[0].rules.evolutionMinSeconds,p.weapons[0].data.evolution!.minSeconds ?? 0);expect(p.evolve(gate-1)).toBeUndefined();expect(p.evolve(gate,'petal')).toBe('꽃수첩 퍼레이드');expect(p.weapons).toHaveLength(1);expect(p.passives.get('sprout')).toBe(1);expect(p.evolve(900)).toBeUndefined();
});
test('smart cards prepare starting evolution by level 14, rerolls differ and banish persists',()=>{
  const p=new Progression(data,data.characters[0]);for(let l=2;l<=14;l++){p.gain(p.requiredXp-p.xp);const cards=p.candidates(),reserved=cards.find(c=>c.recommended==='시작 무기 추천'||c.recommended==='진화 재료');p.choose(reserved ?? cards[0]);}
  expect(p.weapons[0].level).toBe(6);expect(p.passives.get('sprout')).toBeGreaterThanOrEqual(1);
  const first=p.candidates().map(c=>c.id),second=p.candidates(first).map(c=>c.id);expect(second.some(id=>!first.includes(id))).toBe(true);p.banished.add('popcorn');expect(Array.from({length:20},()=>p.candidates()).flat().some(c=>c.id==='popcorn')).toBe(false);
});
test('full slots suppress new equipment, queue preserves XP and fallback never blocks',()=>{
  const p=new Progression(data,data.characters[0]);for(const w of data.weapons.slice(0,6))for(let i=0;i<w.levels.length;i++)p.giveWeapon(w.id);for(const passive of data.passives.slice(0,6))p.passives.set(passive.id,passive.levels.length);
  expect(p.candidates().every(c=>c.kind==='heal')).toBe(true);expect(p.candidates([],false).every(c=>c.kind==='coin')).toBe(true);p.gain(1000);expect(p.pending).toBe(2);expect(p.deferredXp).toBeGreaterThan(0);while(p.deferredXp>0){const level=p.level;p.update(2);expect(p.level-level).toBeLessThanOrEqual(1);}expect(p.pending).toBeGreaterThan(10);expect(p.xp).toBeGreaterThanOrEqual(0);expect(p.xp).toBeLessThan(p.requiredXp);
});
test('save migration, purchase/refund snapshots and checkpoint/result ledger prevent double payment',()=>{
  const memory=new Map<string,string>();Object.defineProperty(globalThis,'localStorage',{value:{getItem:(k:string)=>memory.get(k) ?? null,setItem:(k:string,v:string)=>memory.set(k,v)},configurable:true});
  memory.set('ani-survivor-v1',JSON.stringify({version:1,coins:1500,bestSeconds:60,bestKills:10,unlocked:data.characters.map(c=>c.id)}));const save=new SaveSystem(data);expect(save.value.unlocked).toEqual(['anni']);expect(save.value.coins).toBe(1500);
  expect(save.purchase('wellness')).toBe(true);expect(save.purchase('wellness')).toBe(true);expect(save.meta().modifiers[0].add?.maxHp).toBe(20);expect(save.refund('wellness')).toBe(data.upgrades.find(u=>u.id==='wellness')!.costs.slice(0,2).reduce((a,b)=>a+b,0));expect(save.value.coins).toBe(1500);expect(save.purchaseCharacter('mickey')).toBe(true);expect(save.purchaseCharacter('mickey')).toBe(false);expect(save.value.coins).toBe(1320);
  save.checkpoint('run-test',30,60,120,10,[]);expect(save.value.coins).toBe(1350);expect(save.value.unlocked).toContain('mongi');save.checkpoint('run-test',50,110,180,20,['petal'],true);save.checkpoint('run-test',50,110,180,20,['petal'],true);expect(save.value.coins).toBe(1370);expect(save.value.lifetimeKills).toBe(110);expect(save.value.unlocked).toEqual(expect.arrayContaining(['blue','ari','lucy']));const restored=new SaveSystem(data);expect(restored.value).toEqual(save.value);
});
test('pattern scaling keeps area square-root, amount and duration roles distinct',async()=>{
  const {scaledLevel}=await import('../src/systems/WeaponStats');const stats={...data.config.baseStats,amount:4,area:2.25,duration:2,projectileSpeed:1.48,cooldown:.6};
  for(const w of data.weapons){const base=w.levels[5],s=scaledLevel(base,w.scaling!,{stats});expect(s.amount).toBe(base.amount+(w.scaling!.amount?4:0));expect(s.radius).toBeCloseTo(base.radius*(w.scaling!.area?1.5:1));expect(s.duration).toBeCloseTo(base.duration*(w.scaling!.duration?2:1));expect(s.speed).toBeCloseTo(base.speed*(w.scaling!.projectileSpeed?1.48:1));expect(s.cooldown).toBeCloseTo(base.cooldown*.6);}
  const bad=structuredClone(data);(bad.stages[0].rules.chest as unknown as {coinReward:string}).coinReward='20';expect(()=>validateData(bad)).toThrow('stage rules.chest.coinReward');
});

test('2b damage conversion uses capped bonus stats once; validates both evolution contracts',async()=>{
  const {scaledLevel}=await import('../src/systems/WeaponStats');
  const bubble=data.weapons.find(w=>w.id==='bubble_ball')!.evolution!,stats={...data.config.baseStats,amount:4,duration:1.48,projectileSpeed:1.72};
  expect(scaledLevel({...bubble.stats,damage:64},bubble.scaling!,{stats},{amount:.5,duration:.25,projectileSpeed:.25}).damage).toBeCloseTo(211.2);
  const acorn=data.weapons.find(w=>w.id==='hoop')!.evolution!;
  const s=scaledLevel(acorn.stats,acorn.scaling!,{stats:{...stats,projectileSpeed:1}},acorn.bonusDamageScaling);expect(s.damage).toBeCloseTo(140.8);expect(s.amount).toBe(7);
  for(const mutate of [(d:typeof data)=>{d.weapons[0].evolution!.soloRepeat={maxRepeats:10,damageFraction:.6};},(d:typeof data)=>{d.weapons[0].evolution!.bonusDamageScaling={amount:-1};},(d:typeof data)=>{d.weapons[0].soloRepeat={maxRepeats:1,damageFraction:Infinity};}]){const bad=structuredClone(data);mutate(bad);expect(()=>validateData(bad)).toThrow();}
});

test('2b optional fields default to no conversion, no repeats and a one-slot chest',()=>{
  const copy=structuredClone(data);delete copy.stages[0].rules.chest.rewardCountWeights;for(const d of copy.stages[0].rules.difficultyOptions)delete d.xpMultiplier;
  validateData(copy);expect(copy.stages[0].rules.chest.rewardCountWeights).toBeUndefined();expect(copy.stages[0].rules.difficultyOptions.every(d=>d.xpMultiplier===1)).toBe(true);
});
