import type { CharacterData, GameData, Modifier, Resources, UpgradeLevel } from '../data/schema';
export interface Settings { swarmMode: boolean; master: number; bgm: number; sfx: number; muted: boolean; reducedMotion: boolean; shake: boolean; flashes: boolean; damageNumbers: boolean; lowSpec: boolean; stickMode:'floating'|'fixed'; stickHand:'left'|'right'; stickSize:'small'|'normal'|'large'; stickOpacity:number; stickVisible:boolean; auxiliaryPause:boolean; stickPortraitHand:'left'|'right';stickLandscapeHand:'left'|'right';stickPortraitSize:'small'|'normal'|'large';stickLandscapeSize:'small'|'normal'|'large';stickPortraitX:number; stickPortraitY:number; stickLandscapeX:number; stickLandscapeY:number }
export interface SaveData { version: 2; bestSeconds: number; bestKills: number; bestLevel: number; coins: number; lifetimeKills: number; unlocked: string[]; upgrades: Record<string, number>; discovered: string[]; evolutions: string[]; difficulty: string; settings: Settings; ledger: Record<string, { coins: number; kills: number; finished: boolean }> }
export const defaultSettings: Settings = { swarmMode: false, master: 0.8, bgm: 0.5, sfx: 0.55, muted: false, reducedMotion: false, shake: true, flashes: true, damageNumbers: true, lowSpec: false, stickMode:'floating',stickHand:'left',stickSize:'normal',stickOpacity:1,stickVisible:true,auxiliaryPause:true,stickPortraitHand:'left',stickLandscapeHand:'left',stickPortraitSize:'normal',stickLandscapeSize:'normal',stickPortraitX:0,stickPortraitY:1,stickLandscapeX:0,stickLandscapeY:1 };
export class SaveSystem {
  private key = 'ani-survivor-v1';
  value: SaveData;
  available = true; warning = '';
  constructor(private data: GameData) {
    this.value = { version: 2, bestSeconds: 0, bestKills: 0, bestLevel: 1, coins: 0, lifetimeKills: 0, unlocked: data.characters.filter(c=>!c.unlock || c.unlock.kind==='default').map(c=>c.id), upgrades: {}, discovered: [], evolutions: [], difficulty: data.stages[0].rules.defaultDifficultyId, settings: { ...defaultSettings }, ledger: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(this.key) ?? 'null');
      if (!raw || typeof raw !== 'object') return;
      if (![1,2].includes(raw.version)) { this.warning = '지원하지 않는 저장 형식입니다. 기본값으로 시작합니다.'; return; }
      const number = (v: unknown): v is number => typeof v==='number' && Number.isFinite(v) && v>=0;
      for (const k of ['bestSeconds','bestKills','coins','bestLevel','lifetimeKills'] as const) if (number(raw[k])) this.value[k] = Math.floor(raw[k]);
      if (raw.version===1) { this.warning = '이전 기록과 금화를 가져왔어요. 친구 해금은 새 소풍 규칙을 따릅니다.'; return; }
      const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string=>typeof x==='string') : [];
      this.value.unlocked = [...new Set([...this.value.unlocked,...strings(raw.unlocked).filter(id=>data.characters.some(c=>c.id===id))])];
      this.value.discovered = strings(raw.discovered); this.value.evolutions = strings(raw.evolutions).filter(id=>data.weapons.some(w=>w.id===id));
      for (const u of data.upgrades) if (number(raw.upgrades?.[u.id])) this.value.upgrades[u.id] = Math.min(u.levels.length,Math.floor(raw.upgrades[u.id]));
      if (data.stages[0].rules.difficultyOptions.some(d=>d.id===raw.difficulty)) this.value.difficulty = raw.difficulty;
      for (const [k,v] of Object.entries(defaultSettings)) { const stored = raw.settings?.[k]; if (typeof v==='boolean' && typeof stored==='boolean') (this.value.settings as unknown as Record<string,unknown>)[k] = stored; else if (typeof v==='string' && typeof stored==='string' && ({stickMode:['floating','fixed'],stickHand:['left','right'],stickSize:['small','normal','large'],stickPortraitHand:['left','right'],stickLandscapeHand:['left','right'],stickPortraitSize:['small','normal','large'],stickLandscapeSize:['small','normal','large']} as Record<string,string[]>)[k]?.includes(stored)) (this.value.settings as unknown as Record<string,unknown>)[k]=stored; else if (typeof v==='number' && number(stored)) (this.value.settings as unknown as Record<string,unknown>)[k] = Math.min(1,stored); }
      for (const [id,entry] of Object.entries(raw.ledger ?? {})) { const l = entry as Record<string,unknown>; if (l && number(l.coins) && number(l.kills) && typeof l.finished==='boolean') this.value.ledger[id] = {coins:l.coins,kills:l.kills,finished:l.finished}; }
    } catch { this.warning = '저장 기록을 읽지 못했어요. 이번 기록은 새로 저장합니다.'; }
  }
  persist(): void { try { localStorage.setItem(this.key,JSON.stringify(this.value)); } catch { this.available=false; this.warning='저장 공간을 사용할 수 없어 이번 세션에만 유지됩니다.'; } }
  isUnlocked(id: string): boolean { return this.value.unlocked.includes(id); }
  purchaseCharacter(id: string): boolean {
    const c=this.data.characters.find(c=>c.id===id), u=c?.unlock;
    if (!c || this.isUnlocked(id) || u?.kind!=='purchase' || this.value.coins<u.coins) return false;
    this.value.coins-=u.coins; this.value.unlocked.push(id); this.persist(); return true;
  }
  purchase(id: string): boolean {
    const u=this.data.upgrades.find(u=>u.id===id), level=this.value.upgrades[id] ?? 0, cost=u?.costs[level];
    if (!u || cost===undefined || this.value.coins<cost) return false;
    this.value.coins-=cost; this.value.upgrades[id]=level+1; this.persist(); return true;
  }
  refund(id?: string): number {
    let sum=0;
    for (const u of this.data.upgrades) if (!id || id===u.id) { sum+=u.costs.slice(0,this.value.upgrades[u.id] ?? 0).reduce((a,b)=>a+b,0); delete this.value.upgrades[u.id]; }
    this.value.coins+=sum; this.persist(); return sum;
  }
  meta(): { modifiers: Modifier[]; greed: number; resources: Resources } {
    const rows: UpgradeLevel[]=this.data.upgrades.flatMap(u=>{const l=this.value.upgrades[u.id] ?? 0;return l ? [u.levels[l-1]]:[];});
    return { modifiers:rows.map(r=>r.modifier), greed:rows.reduce((s,r)=>s+(r.greedBonus ?? 0),0), resources:rows.reduce((s,r)=>({reroll:s.reroll+(r.resources?.reroll ?? 0),skip:s.skip+(r.resources?.skip ?? 0),banish:s.banish+(r.resources?.banish ?? 0)}),{reroll:0,skip:0,banish:0}) };
  }
  discover(id: string): void { if (!this.value.discovered.includes(id)) this.value.discovered.push(id); }
  checkpoint(id: string, coins: number, kills: number, seconds: number, level: number, evolutions: string[], finished=false): string[] {
    const previous=this.value.ledger[id] ?? {coins:0,kills:0,finished:false}; if (previous.finished) return [];
    const total=Math.max(0,Math.floor(coins)); this.value.coins+=Math.max(0,total-previous.coins);
    this.value.lifetimeKills+=Math.max(0,kills-previous.kills); this.value.bestSeconds=Math.max(this.value.bestSeconds,seconds); this.value.bestKills=Math.max(this.value.bestKills,kills); this.value.bestLevel=Math.max(this.value.bestLevel,level);
    this.value.evolutions=[...new Set([...this.value.evolutions,...evolutions])];
    this.value.ledger[id]={coins:total,kills,finished};
    const unlocked=this.checkUnlocks(seconds,kills,level,evolutions); this.persist(); return unlocked;
  }
  checkUnlocks(seconds: number,kills: number,level: number,evolutions: string[]): string[] {
    const unlocked:string[]=[];
    for (const c of this.data.characters) {
      if (this.isUnlocked(c.id) || c.unlock?.kind!=='achievement') continue;
      const u=c.unlock;
      const value=u.event==='surviveSeconds' ? seconds : u.event==='reachLevel' ? level : u.event==='enemiesPopped' ? (u.scope==='lifetime' ? this.value.lifetimeKills : kills) : (evolutions.includes(u.targetId!) || this.value.evolutions.includes(u.targetId!) ? 1:0);
      if (value>=u.threshold) { this.value.unlocked.push(c.id); unlocked.push(c.id); }
    }
    if (unlocked.length) this.persist(); return unlocked;
  }
  unlockText(c: CharacterData): string {
    const u=c.unlock; if (!u || u.kind==='default' || this.isUnlocked(c.id)) return '함께 출발할 수 있어요';
    if (u.kind==='purchase') return `금화 ${u.coins}개로 초대`;
    if (u.event==='surviveSeconds') return `한 판 ${u.threshold/60}분 생존 (최고 ${Math.floor(this.value.bestSeconds/60)}분)`;
    if (u.event==='enemiesPopped') return `누적 ${u.threshold}퐁 (${this.value.lifetimeKills}/${u.threshold})`;
    if (u.event==='reachLevel') return `한 판 레벨 ${u.threshold} (최고 ${this.value.bestLevel})`;
    return `${this.data.weapons.find(w=>w.id===u.targetId)?.evolution?.name} 진화`;
  }
}
