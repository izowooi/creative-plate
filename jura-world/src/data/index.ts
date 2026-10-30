import characters from './characters.json' with { type: 'json' };
import weapons from './weapons.json' with { type: 'json' };
import passives from './passives.json' with { type: 'json' };
import enemies from './enemies.json' with { type: 'json' };
import waves from './waves.json' with { type: 'json' };
import config from './config.json' with { type: 'json' };
import { patterns, statKeys, type GameData, type Modifier } from './schema';
function check(ok: unknown, message: string): asserts ok { if (!ok) throw new Error(`Game data: ${message}`); }
function finite(n: unknown, min = 0): boolean { return typeof n === 'number' && Number.isFinite(n) && n >= min; }
function modifier(m: Modifier): void {
  for (const [kind, values] of Object.entries(m)) {
    check(kind === 'add' || kind === 'multiply', `modifier ${kind}`);
    for (const [key, value] of Object.entries(values)) check(statKeys.includes(key as typeof statKeys[number]) && finite(value, kind === 'multiply' ? 0 : -Infinity), `modifier ${key}`);
  }
}
export function validateData(d: GameData): GameData {
  for (const [name, rows] of Object.entries({ characters: d.characters, weapons: d.weapons, passives: d.passives, enemies: d.enemies })) {
    check(Array.isArray(rows) && rows.length > 0, `${name} empty`);
    const ids = new Set<string>();
    for (const row of rows) { check(typeof row.id === 'string' && row.id.length && !ids.has(row.id) && typeof row.name === 'string', `${name} id/name`); ids.add(row.id); }
  }
  const level = (l: GameData['weapons'][number]['levels'][number]) => {
    for (const key of ['damage', 'cooldown', 'speed', 'duration', 'amount', 'radius', 'range', 'pierce'] as const) check(finite(l[key]), `weapon ${key}`);
    check(l.cooldown > 0 && l.duration > 0 && l.radius > 0 && Number.isInteger(l.amount) && l.amount > 0 && Number.isInteger(l.pierce) && l.pierce > 0, 'weapon level bounds');
  };
  for (const w of d.weapons) {
    check(patterns.includes(w.pattern) && w.levels.length, `weapon ${w.id}`); w.levels.forEach(level);
    if (w.evolution) { check(d.passives.some(p => p.id === w.evolution!.passiveId) && patterns.includes(w.evolution.pattern), `evolution ${w.id}`); level(w.evolution.stats); }
  }
  for (const c of d.characters) { check(d.weapons.some(w => w.id === c.weapon), `character weapon ${c.id}`); modifier(c.modifier); }
  for (const p of d.passives) { check(p.levels.length, `passive ${p.id}`); p.levels.forEach(modifier); }
  for (const e of d.enemies) for (const k of ['hp', 'speed', 'damage', 'radius', 'xp'] as const) check(finite(e[k]) && (k !== 'radius' && k !== 'hp' || e[k] > 0), `enemy ${e.id}.${k}`);
  check(d.waves.length && d.waves[0].minute === 0, 'waves must start at zero');
  d.waves.forEach((w, i) => {
    check(finite(w.minute) && (!i || w.minute > d.waves[i - 1].minute) && finite(w.minAlive) && Number.isInteger(w.minAlive) && finite(w.interval, 0.01) && Number.isInteger(w.batch) && w.batch > 0, 'wave bounds');
    check(Object.values(w.weights).some(v => v > 0), 'wave weights empty');
    for (const [id, weight] of Object.entries(w.weights)) check(d.enemies.some(e => e.id === id) && finite(weight), `wave enemy ${id}`);
    for (const event of w.events ?? []) check(finite(event.at, w.minute * 60) && d.enemies.some(e => e.id === event.enemyId) && ['elite', 'boss'].includes(event.kind), 'wave event');
  });
  for (const [key, value] of Object.entries(d.config)) if (key !== 'baseStats') check(finite(value, 1), `config ${key}`);
  for (const key of statKeys) check(finite(d.config.baseStats[key]), `base stat ${key}`);
  check([3, 4].includes(d.config.upgradeChoices), 'upgrade choices must be 3 or 4');
  return d;
}
export const data = validateData({ characters, weapons, passives, enemies, waves, config } as GameData);
