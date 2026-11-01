import type { GameScene } from '../scenes/Game';
import type { Enemy } from './Entities';
import { save } from '../store';

export const telemetryCapabilities = {version:1, minuteCounters:true,deferredXp:true,seed:true, xpMultiplier:true, soloRepeat:true, bonusDamageScaling:true, chestRewardCounts:true};
export interface CounterTree { [key:string]: number | CounterTree }
const counters = ():CounterTree => ({
  spawn:{attempted:0,actual:0,blocked:0,byReason:{},byEnemyId:{},byRole:{}}, pops:{total:0,byEnemyId:{},byRole:{}},
  despawns:{bossTransition:0,offscreen:0,other:0,transitionReward:0},
  xp:{rawGenerated:0,rawAbsorbed:0,modifiedAbsorbed:0,skipGranted:0,debugGranted:0,explicitRawXpLost:0,bySource:{normal:0,elite:0,transition:0,bossResultOnly:0}},
  levels:{gained:0},choices:{presented:0,accepted:0,rerolled:0,skipped:0,banished:0,fourthCardRolls:0,fourthCardHits:0,fourthCardDisplayed:0},
  coins:{earned:0,pickupBase:0,pickupGreedBonus:0,activeMinutes:0,popMilestones:0,chest:0,levelChoice:0,clear:0,pickupRounding:0,modeRounding:0,persistedDelta:0},
  weapons:{},damage:{effectiveDamage:0,hits:0,soloRepeatHits:0,bySource:{}},
  player:{hitsTaken:0,damageTaken:0,contactAttempts:0,invulnerabilityBlocked:0,revivals:0},
  healing:{regen:0,pickup:0,chest:0,levelChoice:0,revive:0,overheal:0},
  chests:{spawned:0,collected:0,opened:0,rewardCounts:{one:0,three:0,five:0},evolutions:0},
});
function add(tree:CounterTree,path:string,value:number):void {
  const keys=path.split('.'),last=keys.pop()!;let node=tree;
  for(const key of keys){if(typeof node[key]!=='object')node[key]={};node=node[key] as CounterTree;}
  node[last]=(typeof node[last]==='number'?node[last] as number:0)+value;
}
interface Minute {phase:'stage'|'boss';minute:number;bossMinute?:number;startSeconds:number;durationSeconds:number;realDurationSeconds:number;complete:boolean;counters:CounterTree;endState:ReturnType<Telemetry['state']>}
export class Telemetry {
  readonly totals=counters();readonly minutes:Minute[]=[];
  readonly events:{type:string;activeSeconds:number;stageSeconds:number;bossActiveSeconds:number;[key:string]:unknown}[]=[];
  readonly debugActions:{action:string;activeSeconds:number;timeScale?:number}[]=[];
  assisted=false;eventsTruncated=false;activeSeconds=0;stageSeconds=0;bossActiveSeconds=0;phase:'stage'|'boss'|'result'='stage';
  result:{won:boolean;awardedThisRun:number}|null=null;
  private row?:Minute;private minimumHp=Infinity;private minimumHpFraction=1;private lowHpSeconds=0;private peakEnemies=0;private peakProjectiles=0;private frames:number[]=[];
  private first=new Set<string>();readonly metaUpgradeLevels:Record<string,number>;
  constructor(private g:GameScene){this.metaUpgradeLevels={...save.value.upgrades};}
  private ensure():Minute {
    if(!this.row){const boss=this.phase==='boss',time=boss?this.bossActiveSeconds:this.stageSeconds,minute=Math.floor((time+1e-7)/60);
      this.row={phase:boss?'boss':'stage',minute,...(boss?{bossMinute:minute}:{}),startSeconds:this.activeSeconds,durationSeconds:0,realDurationSeconds:0,complete:false,counters:counters(),endState:this.state()};
    }return this.row;
  }
  inc(path:string,value=1):void{if(!Number.isFinite(value)||value===0)return;if(path.endsWith('.emissions'))this.peakProjectiles=Math.max(this.peakProjectiles,this.g.weapons.pool.count);add(this.totals,path,value);add(this.ensure().counters,path,value);}
  event(type:string,details:Record<string,unknown>={},once=false):void {
    const key=type+(typeof details.id==='string'?`:${details.id}`:'');if(once && this.first.has(key))return;this.first.add(key);
    if(this.events.length>=2048){this.eventsTruncated=true;return;}
    this.events.push({type,activeSeconds:this.activeSeconds,stageSeconds:this.stageSeconds,bossActiveSeconds:this.bossActiveSeconds,...details});
  }
  debug(action:string,timeScale?:number):void{this.assisted=true;if(this.debugActions.length<2048)this.debugActions.push({action,activeSeconds:this.activeSeconds,...(timeScale!==undefined?{timeScale}:{})});}
  coin(source:string,amount:number):void{if(source!=='persistedDelta')amount*=this.g.coinMultiplier;this.inc(`coins.${source}`,amount);if(source!=='persistedDelta')this.inc('coins.earned',amount);}
  settleCoins(expected:number):void {
    const earned=Number((this.totals.coins as CounterTree).earned),rounding=expected-earned;
    this.inc('coins.modeRounding',rounding);this.inc('coins.earned',rounding);
  }
  heal(source:string,requested:number):void{const p=this.g.player,effective=Math.max(0,Math.min(p.stats.maxHp-p.hp,requested));this.inc(`healing.${source}`,effective);this.inc('healing.overheal',Math.max(0,requested-effective));p.hp+=effective;}
  damage(e:Enemy,amount:number,source:string,evolved:boolean,solo:boolean):void {
    if(amount<=0)return;this.inc('damage.effectiveDamage',amount);this.inc('damage.hits');this.inc(`damage.bySource.${source}`,amount);if(solo)this.inc('damage.soloRepeatHits');
    if(source==='debug'||source==='pickup')return;
    for(const suffix of ['',`.${evolved?'evolved':'base'}`,`.byRole.${e.data.role ?? 'normal'}`,`.${evolved?'evolved':'base'}.byRole.${e.data.role ?? 'normal'}`]){const prefix=`weapons.${source}${suffix}`;this.inc(`${prefix}.effectiveDamage`,amount);this.inc(`${prefix}.hits`);if(solo)this.inc(`${prefix}.soloRepeatHits`);if(e.hp<=amount)this.inc(`${prefix}.pops`);}
  }
  spawn(id:string,role:string,reason:string,success:boolean):void {
    this.inc('spawn.attempted');this.inc(success?'spawn.actual':'spawn.blocked');
    this.inc(`spawn.byReason.${reason}.${success?'actual':'blocked'}`);
    if(success){this.peakEnemies=Math.max(this.peakEnemies,this.g.enemies.pool.count);this.inc(`spawn.byEnemyId.${id}`);this.inc(`spawn.byRole.${role}`);if(role==='elite')this.event('eliteSpawn',{enemyId:id});if(role==='boss')this.event('bossSpawn',{enemyId:id});}
  }
  frame(ms:number):void{if(ms>0){this.frames.push(ms);}}
  // Fixed steps are split at the boundary by GameScene before entering combat.
  tick(dt:number):void {
    const row=this.ensure();row.durationSeconds+=dt;row.realDurationSeconds+=dt/this.g.modeSpeed;this.activeSeconds+=dt/this.g.modeSpeed;if(this.phase==='boss')this.bossActiveSeconds+=dt;else this.stageSeconds=Math.min(900,this.stageSeconds+dt);
    const g=this.g,p=g.player;this.minimumHp=Math.min(this.minimumHp,p.hp);this.minimumHpFraction=Math.min(this.minimumHpFraction,p.hp/p.stats.maxHp);if(p.hp<p.stats.maxHp*.35)this.lowHpSeconds+=dt;
    this.peakEnemies=Math.max(this.peakEnemies,g.enemies.pool.count);this.peakProjectiles=Math.max(this.peakProjectiles,g.weapons.pool.count);
    for(const w of g.progression.weapons){this.inc(`weapons.${w.data.id}.activeSeconds`,dt);this.inc(`weapons.${w.data.id}.${w.evolved?'evolved':'base'}.activeSeconds`,dt);if(this.phase==='boss')this.inc(`weapons.${w.data.id}.bossActiveSeconds`,dt);}
  }
  closeBoundary():void {
    const row=this.row,time=this.phase==='boss'?this.bossActiveSeconds:this.stageSeconds;if(!row || row.durationSeconds<=0 || Math.abs(time/60-Math.round(time/60))>1e-7)return;
    row.complete=Math.abs(row.durationSeconds-60)<1e-7;if(row.complete)row.durationSeconds=60;this.close();
  }
  close():void{if(!this.row)return;this.row.endState=this.state();this.minutes.push(this.row);this.row=undefined;this.minimumHp=Infinity;this.minimumHpFraction=1;this.lowHpSeconds=0;this.peakEnemies=0;this.peakProjectiles=0;this.frames=[];}
  boss():void{this.close();this.phase='boss';this.bossActiveSeconds=0;}
  finish(won:boolean):void{this.event('result',{won});this.close();this.result={won,awardedThisRun:save.value.ledger[this.g.runId]?.coins ?? 0};this.phase='result';}
  state(){
    const g=this.g,p=g.player,pr=g.progression;
    return {level:pr.level,xpInLevel:pr.xp,deferredXp:pr.deferredXp,requiredXp:pr.requiredXp,pendingChoices:pr.pending,hp:p.hp,maxHp:p.stats.maxHp,minHpThisMinute:Math.min(this.minimumHp,p.hp),minHpFractionThisMinute:Math.min(this.minimumHpFraction,p.hp/p.stats.maxHp),secondsBelow35Percent:this.lowHpSeconds,
      coinsEarnedSoFar:g.coins(g.bossDefeated),weapons:pr.weapons.map(w=>({id:w.data.id,level:w.level,evolved:w.evolved})),passives:Object.fromEntries(pr.passives),stats:{...p.stats},enemyAlive:g.enemies?.pool.count ?? 0,peakAlive:this.peakEnemies,projectilesAlive:g.weapons?.pool.count ?? 0,peakProjectilesAlive:this.peakProjectiles,
      rawXpOnGround:g.gems?.pool.items.reduce((s,e)=>s+(e.active?e.value:0),0) ?? 0,rawXpPendingSpawn:0,pickupCoinsOnGround:(g.pickups?.pool.items.reduce((s,e)=>s+(e.active && e.kind==='coin'?e.value:0),0) ?? 0)+(g.pickups?.pending.reduce((s,e)=>s+(e.kind==='coin'?e.value:0),0) ?? 0),chestStored:g.storedChest?1:0,chestOnGround:(g.pickups?.pool.items.filter(e=>e.active && e.kind==='chest').length ?? 0)+(g.pickups?.pending.filter(e=>e.kind==='chest').length ?? 0),poolMiss:null,
      fpsAverage:this.frames.length?1000/(this.frames.reduce((a,b)=>a+b,0)/this.frames.length):null,frameMsP95:this.frames.length?[...this.frames].sort((a,b)=>a-b)[Math.min(this.frames.length-1,Math.floor(this.frames.length*.95))]:null};
  }
  snapshot(){return structuredClone({version:1,balanceRevision:'6',swarmMode:this.g.swarmMode,modeSpeed:this.g.modeSpeed,coinMultiplier:this.g.coinMultiplier,seed:this.g.random.seed,characterId:this.g.progression.character.id,difficultyId:this.g.difficulty.id,stageId:this.g.stage.id,metaUpgradeLevels:this.metaUpgradeLevels,assisted:this.assisted,timeScale:this.g.timeScale,phase:this.phase,activeSeconds:this.activeSeconds,stageSeconds:this.stageSeconds,bossActiveSeconds:this.bossActiveSeconds,capabilities:telemetryCapabilities,minutes:[...this.minutes,...(this.row?[{...this.row,endState:this.state()}]:[])],totals:this.totals,events:this.events,eventsTruncated:this.eventsTruncated,debugActions:this.debugActions,result:this.result});}
}
