import type { Telemetry } from './Telemetry';
import type { CharacterData, GameData, Modifier, StageRules, Stats, WeaponData } from '../data/schema';
import { calculateStats } from './Stats';
export interface OwnedWeapon { data: WeaponData; level: number; evolved: boolean; clock: number; phase: number; activeSeconds: number; revision: number }
export interface Upgrade { kind: 'weapon' | 'passive' | 'heal' | 'coin' | 'evolution'; id: string; name: string; icon: string; description: string; recommended?: string; level?: number }
export class Progression {
  telemetry?:Telemetry;
  level = 1; xp = 0; pending = 0; deferredXp = 0;
  private releaseClock = 0;
  private batchLevels = new Map<number, number>();
  readonly weapons: OwnedWeapon[] = []; readonly passives = new Map<string, number>(); readonly banished = new Set<string>(); readonly evolutions: string[]=[];
  constructor(readonly data: GameData, readonly character: CharacterData, readonly rules: StageRules=data.stages[0].rules, private meta: Modifier[]=[], private random:()=>number=()=>Math.random()) { this.giveWeapon(character.weapon); }
  get requiredXp(): number { return this.data.config.baseXp + (this.level - 1) * this.data.config.xpStep; }
  gain(xp: number, batch?: number): void {
    if (!Number.isFinite(xp) || xp<0) return;
    // Once a burst overflows, subsequent arrivals join its deferred reservoir.
    if (this.deferredXp>0) { this.deferredXp+=xp; return; }
    this.xp+=xp;
    let budget=Math.max(0,2-Math.max(this.pending,batch===undefined?0:this.batchLevels.get(batch) ?? 0)),gained=0;
    while (this.xp>=this.requiredXp && budget-->0) { this.addLevel(); gained++; }
    if(batch!==undefined)this.batchLevels.set(batch,(this.batchLevels.get(batch) ?? 0)+gained);
    if(this.xp>=this.requiredXp){this.deferredXp=this.xp;this.xp=0;this.releaseClock=0;}
  }
  endBatch(batch:number):void { this.batchLevels.delete(batch); }
  private addLevel():void {
    this.xp-=this.requiredXp;this.level++;this.pending++;
    this.telemetry?.inc('levels.gained');this.telemetry?.event('firstLevelUp',{},true);
  }
  update(dt:number):void {
    if(this.deferredXp<=0)return;
    this.releaseClock+=dt;if(this.releaseClock<2-1e-8)return;
    this.releaseClock=0;this.xp+=this.deferredXp;this.deferredXp=0;
    if(this.xp>=this.requiredXp)this.addLevel();
    if(this.xp>=this.requiredXp){this.deferredXp=this.xp;this.xp=0;}
  }
  stats(): Stats {
    const s=calculateStats(this.data.config.baseStats,[this.character.modifier,...this.meta,...Array.from(this.passives,([id,l])=>this.data.passives.find(p=>p.id===id)!.levels[l-1])]), c=this.rules.statCaps;
    s.armor=Math.min(c.armor,s.armor); s.cooldown=Math.max(c.minCooldown,s.cooldown); s.area=Math.min(c.area,s.area); s.duration=Math.min(c.duration,s.duration); s.amount=Math.min(c.amount,s.amount); return s;
  }
  giveWeapon(id: string): boolean {
    const existing=this.weapons.find(w=>w.data.id===id);
    if (existing) { if (existing.evolved || existing.level>=existing.data.levels.length) return false; existing.level++; return true; }
    const definition=this.data.weapons.find(w=>w.id===id); if (!definition || this.weapons.length>=this.data.config.maxWeapons) return false;
    this.weapons.push({data:definition,level:1,evolved:false,clock:0,phase:0,activeSeconds:0,revision:0}); return true;
  }
  available(ownedOnly=false): Upgrade[] {
    const options:Upgrade[]=[];
    for (const w of this.data.weapons) {
      if (this.banished.has(w.id)) continue; const owned=this.weapons.find(o=>o.data.id===w.id);
      if (owned ? !owned.evolved && owned.level<w.levels.length : !ownedOnly && this.weapons.length<this.data.config.maxWeapons) {
        const next=w.levels[owned?.level ?? 0], previous=owned ? w.levels[owned.level-1] : undefined;
        options.push({kind:'weapon',id:w.id,name:w.name,icon:w.icon,level:(owned?.level ?? 0)+1,description:`${w.description ?? ''}\n피해 ${previous ? previous.damage+' → ' : ''}${next.damage} · 간격 ${next.cooldown}초 · 기본 ${next.amount}개`,recommended:owned ? '보유 무기 강화' : undefined});
      }
    }
    for (const p of this.data.passives) {
      if (this.banished.has(p.id)) continue; const l=this.passives.get(p.id) ?? 0;
      if (l<p.levels.length && (l || !ownedOnly && this.passives.size<this.data.config.maxPassives)) options.push({kind:'passive',id:p.id,name:p.name,icon:p.icon,level:l+1,description:`${p.description ?? ''}\n${l ? modifierText(p.levels[l-1])+' → ' : ''}${modifierText(p.levels[l])}`,recommended:!l && this.weapons.some(w=>w.data.evolution?.passiveId===p.id && !w.evolved) ? '진화 재료':undefined});
    }
    return options;
  }
  weighted(options:Upgrade[]):Upgrade {
    const r=this.rules.selection,weight=(o:Upgrade)=>this.weapons.some(w=>w.data.id===o.id)||this.passives.has(o.id)?r.ownedWeight:r.newWeight;
    let roll=this.random()*options.reduce((sum,o)=>sum+weight(o),0);
    return options.find(o=>(roll-=weight(o))<0) ?? options[options.length-1];
  }
  chestRewards(seconds:number,count:number):Upgrade[] {
    // Resolve on a private build so later slots see earlier upgrades, without granting before “받기”.
    const preview=new Progression(this.data,this.character,this.rules,this.meta,this.random);
    preview.weapons.splice(0,preview.weapons.length,...this.weapons.map(w=>({...w})));
    for(const [id,l]of this.passives)preview.passives.set(id,l);
    for(const id of this.banished)preview.banished.add(id);
    const rewards:Upgrade[]=[];
    for(let i=0;i<count;i++){
      const evolutions=preview.evolutionCandidates(seconds),w=evolutions[0];
      if(w){rewards.push({kind:'evolution',id:w.data.id,name:w.data.evolution!.name,icon:w.data.icon,description:w.data.evolution!.description ?? '',recommended:'진화 준비 완료'});preview.evolve(seconds,w.data.id);continue;}
      const options=preview.available(true);
      if(options.length){const chosen=preview.weighted(options);rewards.push(chosen);preview.choose(chosen,false);}
      else rewards.push({kind:'coin',id:`chest-coins-${i}`,name:`금화 ${this.rules.selection.fallbackCoinReward}`,icon:'✿',description:'모든 놀이가 완성되어 금화로 바꿨어요'});
    }
    return rewards;
  }
  candidates(previous: string[]=[], hurt=true): Upgrade[] {
    let options=this.available(), chosen:Upgrade[]=[]; const r=this.rules.selection, selectionLevel=this.level-this.pending+1;
    if (previous.length) { const fresh=options.filter(o=>!previous.includes(o.id)); if (fresh.length>=Math.min(3,options.length)) options=fresh; }
    else {
      const id=r.startingWeaponOfferLevels.includes(selectionLevel) ? this.character.weapon : r.materialOfferLevels.includes(selectionLevel) && !this.passives.has(this.weapons[0]?.data.evolution?.passiveId ?? '') ? this.weapons[0]?.data.evolution?.passiveId:undefined;
      const reserved=options.find(o=>o.id===id); if (reserved) {this.telemetry?.event('reservedOffer',{id:reserved.id,level:selectionLevel});chosen.push({...reserved,recommended:reserved.kind==='weapon' ? '시작 무기 추천':'진화 재료'}); options=options.filter(o=>o!==reserved);}
    }
    if(selectionLevel>=2 && this.weapons.length<Math.min(3,this.data.config.maxWeapons)){
      let fresh=options.filter(o=>o.kind==='weapon' && !this.weapons.some(w=>w.data.id===o.id));
      if(!fresh.length)fresh=this.available().filter(o=>o.kind==='weapon' && !this.weapons.some(w=>w.data.id===o.id));
      const weapon=fresh[Math.floor(this.random()*fresh.length)];
      if(weapon){chosen.push({...weapon,recommended:'새 무기 추천'});options=options.filter(o=>o!==weapon);}
    }
    const probability=Math.min(r.fourthCardChanceCap,Math.max(0,this.stats().luck-1)*r.fourthCardChancePerLuckBonus),eligible=options.length+chosen.length>=4 && probability>0;
    const fourth=eligible && this.random()<probability;
    if(eligible)this.telemetry?.inc('choices.fourthCardRolls');if(fourth)this.telemetry?.inc('choices.fourthCardHits');
    const count=this.data.config.upgradeChoices+(fourth?1:0);
    while (chosen.length<count && options.length) {
      const selected=this.weighted(options);chosen.push(selected);options.splice(options.indexOf(selected),1);
    }
    while (chosen.length<count) chosen.push({kind:hurt?'heal':'coin',id:`rest-${chosen.length}`,name:hurt?'잠깐의 간식':`금화 ${r.fallbackCoinReward}`,icon:hurt?'♥':'✿',description:hurt?'최대 HP의 25% 회복':`금화 ${r.fallbackCoinReward} 획득`});
    this.telemetry?.inc('choices.presented');if(chosen.length===4)this.telemetry?.inc('choices.fourthCardDisplayed');return chosen;
  }
  choose(upgrade: Upgrade, consume=true): void {
    if (upgrade.kind==='weapon') this.giveWeapon(upgrade.id);
    if (upgrade.kind==='passive') { const p=this.data.passives.find(p=>p.id===upgrade.id)!; this.passives.set(p.id,Math.min(p.levels.length,(this.passives.get(p.id) ?? 0)+1)); }
    if (consume) this.pending=Math.max(0,this.pending-1);
  }
  evolutionCandidates(seconds: number): OwnedWeapon[] { return this.weapons.filter(w=>!w.evolved && w.level===w.data.levels.length && w.data.evolution && this.passives.has(w.data.evolution.passiveId) && seconds>=Math.max(this.rules.evolutionMinSeconds,w.data.evolution.minSeconds ?? 0)); }
  evolve(seconds: number, id?: string): string | undefined {
    const w=this.evolutionCandidates(seconds).find(w=>!id || w.data.id===id); if (!w) return;
    this.telemetry?.event('evolution',{id:w.data.id});w.evolved=true; w.clock=0; w.revision++; this.evolutions.push(w.data.id); return w.data.evolution!.name;
  }
}
export function modifierText(m: Modifier): string { return [m.add ? Object.entries(m.add).map(([k,v])=>`${statNames[k] ?? k} ${v>=0?'+':''}${Number(v.toFixed(3))}`).join(' · '):'',m.multiply ? Object.entries(m.multiply).map(([k,v])=>`${statNames[k] ?? k} ×${v}`).join(' · '):''].filter(Boolean).join(' · '); }
const statNames:Record<string,string>={maxHp:'최대 HP',recovery:'초당 회복',armor:'방어',moveSpeed:'이동',area:'면적 계수',projectileSpeed:'탄속 계수',duration:'지속 계수',amount:'추가 개수',cooldown:'간격 계수',luck:'행운',growth:'성장',magnet:'수집 반경',revival:'부활'};

export function statsText(stats: Stats): string { return Object.entries(stats).map(([k,v])=>`${statNames[k] ?? k} ${Number(v.toFixed(3))}`).join(' · '); }
