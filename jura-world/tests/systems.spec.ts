import { test, expect } from '@playwright/test';
import { data, validateData } from '../src/data';
import { calculateStats } from '../src/systems/Stats';
import { Pool } from '../src/systems/Pool';
import { SpatialGrid } from '../src/systems/SpatialGrid';
import { Progression } from '../src/systems/Progression';
test('stats: addition precedes multipliers, cooldown and integer counts are bounded', () => {
  const stats = calculateStats(data.config.baseStats, [{ add: { maxHp: 20, amount: 1.8 }, multiply: { maxHp: 1.5, cooldown: 0 } }]);
  expect(stats.maxHp).toBe(180); expect(stats.amount).toBe(1); expect(stats.cooldown).toBe(0.05);
});
test('pool capacity, reuse and double release', () => {
  const p = new Pool<{active:boolean;value:number}>(2, () => ({ active: false, value: 0 }));
  const a = p.acquire()!, b = p.acquire()!; expect(p.acquire()).toBeUndefined(); p.release(a); p.release(a); expect(p.count).toBe(1); expect(p.acquire()).toBe(a); expect(b.active).toBe(true); expect(p.items).toHaveLength(2);
});
test('grid agrees with brute-force circles across negative cells and large enemies', () => {
  const items = Array.from({length:800}, (_,id) => ({id, active:id%9!==0, x:((id*137)%2100)-1050, y:((id*251)%2100)-1050, radius:id%7===0?100:13}));
  const grid = new SpatialGrid<typeof items[number]>(); grid.rebuild(items);
  for (let i=0;i<40;i++) {
    const x=i*43-800, y=i*13-500, r=i%2?30:150, actual:number[]=[];
    grid.query(x,y,r,e=>actual.push(e.id));
    const expected = items.filter(e=>e.active&&(e.x-x)**2+(e.y-y)**2<=(r+e.radius)**2).map(e=>e.id);
    expect(actual.sort((a,b)=>a-b)).toEqual(expected.sort((a,b)=>a-b));
  }
});
test('evolution requires max level, passive and explicit chest trigger; choices remain available at max', () => {
  const p = new Progression(data,data.characters[0]); expect(p.evolve()).toBeUndefined();
  p.giveWeapon('petal'); p.giveWeapon('petal'); expect(p.evolve()).toBeUndefined();
  p.passives.set('sprout',1); expect(p.weapons[0].evolved).toBe(false); expect(p.evolve()).toContain('꽃잎'); expect(p.evolve()).toBeUndefined();
  for (const w of data.weapons) for(let i=0;i<w.levels.length;i++) p.giveWeapon(w.id);
  p.passives.set('sprout',3); expect(p.candidates()).toHaveLength(3); expect(p.candidates().every(c=>c.kind==='heal')).toBe(true);
});
test('invalid wave reference and zero cooldown fail before boot', () => {
  const invalid = structuredClone(data); invalid.waves[0].weights = {unknown:1}; expect(()=>validateData(invalid)).toThrow('wave enemy');
  const badWeapon = structuredClone(data); badWeapon.weapons[0].levels[0].cooldown = 0; expect(()=>validateData(badWeapon)).toThrow('weapon level bounds');
});
