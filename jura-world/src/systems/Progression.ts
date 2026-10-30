import type { CharacterData, GameData, Stats, WeaponData } from '../data/schema';
import { calculateStats } from './Stats';
export interface OwnedWeapon { data: WeaponData; level: number; evolved: boolean; clock: number; phase: number }
export interface Upgrade { kind: 'weapon' | 'passive' | 'heal'; id: string; name: string; icon: string; description: string }
export class Progression {
  level = 1; xp = 0; pending = 0;
  readonly weapons: OwnedWeapon[] = [];
  readonly passives = new Map<string, number>();
  constructor(readonly data: GameData, readonly character: CharacterData) { this.giveWeapon(character.weapon); }
  get requiredXp(): number { return this.data.config.baseXp + (this.level - 1) * this.data.config.xpStep; }
  gain(xp: number): void { this.xp += xp; while (this.xp >= this.requiredXp) { this.xp -= this.requiredXp; this.level++; this.pending++; } }
  stats(): Stats {
    return calculateStats(this.data.config.baseStats, [this.character.modifier, ...Array.from(this.passives, ([id, level]) => this.data.passives.find(p => p.id === id)!.levels[level - 1])]);
  }
  giveWeapon(id: string): boolean {
    const existing = this.weapons.find(w => w.data.id === id);
    if (existing) { if (existing.level >= existing.data.levels.length) return false; existing.level++; return true; }
    const definition = this.data.weapons.find(w => w.id === id);
    if (!definition || this.weapons.length >= this.data.config.maxWeapons) return false;
    this.weapons.push({ data: definition, level: 1, evolved: false, clock: 0, phase: 0 }); return true;
  }
  candidates(): Upgrade[] {
    const options: Upgrade[] = [];
    for (const w of this.data.weapons) {
      const owned = this.weapons.find(o => o.data.id === w.id);
      if (owned ? owned.level < w.levels.length : this.weapons.length < this.data.config.maxWeapons) options.push({ kind: 'weapon', id: w.id, name: w.name, icon: w.icon, description: owned ? `무기 레벨 ${owned.level + 1}` : '새 무기' });
    }
    for (const p of this.data.passives) {
      const level = this.passives.get(p.id) ?? 0;
      if (level < p.levels.length && (level || this.passives.size < this.data.config.maxPassives)) options.push({ kind: 'passive', id: p.id, name: p.name, icon: p.icon, description: `패시브 레벨 ${level + 1}` });
    }
    for (let i = options.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [options[i], options[j]] = [options[j], options[i]]; }
    const count = Math.min(4, Math.max(3, this.data.config.upgradeChoices));
    while (options.length < count) options.push({ kind: 'heal', id: `rest-${options.length}`, name: '잠깐의 간식', icon: '♥', description: '최대 HP의 25% 회복' });
    return options.slice(0, count);
  }
  choose(upgrade: Upgrade): void {
    if (upgrade.kind === 'weapon') this.giveWeapon(upgrade.id);
    if (upgrade.kind === 'passive') { const p = this.data.passives.find(p => p.id === upgrade.id)!; this.passives.set(p.id, Math.min(p.levels.length, (this.passives.get(p.id) ?? 0) + 1)); }
    this.pending = Math.max(0, this.pending - 1);
  }
  evolve(): string | undefined {
    const weapon = this.weapons.find(w => !w.evolved && w.level === w.data.levels.length && w.data.evolution && this.passives.has(w.data.evolution.passiveId));
    if (!weapon) return;
    weapon.evolved = true; weapon.clock = 0; return weapon.data.evolution!.name;
  }
}
