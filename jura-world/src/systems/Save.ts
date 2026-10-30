export interface SaveData { version: 1; bestSeconds: number; bestKills: number; coins: number; unlocked: string[] }
export class SaveSystem {
  private key = 'ani-survivor-v1';
  value: SaveData = { version: 1, bestSeconds: 0, bestKills: 0, coins: 0, unlocked: [] };
  available = true;
  constructor(ids: string[]) {
    this.value.unlocked = [...ids];
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(this.key) ?? 'null');
      if (raw && typeof raw === 'object' && 'version' in raw && raw.version === 1) {
        const s = raw as SaveData;
        for (const key of ['bestSeconds', 'bestKills', 'coins'] as const) if (typeof s[key] === 'number' && Number.isFinite(s[key]) && s[key] >= 0) this.value[key] = s[key];
        if (Array.isArray(s.unlocked)) this.value.unlocked = [...new Set([...ids, ...s.unlocked.filter((id): id is string => typeof id === 'string' && ids.includes(id))])];
      }
    } catch { this.available = false; }
  }
  record(seconds: number, kills: number): number {
    const coins = Math.floor(kills / 5 + seconds / 30);
    this.value.bestSeconds = Math.max(this.value.bestSeconds, seconds);
    this.value.bestKills = Math.max(this.value.bestKills, kills); this.value.coins += coins;
    try { localStorage.setItem(this.key, JSON.stringify(this.value)); } catch { this.available = false; }
    return coins;
  }
}
