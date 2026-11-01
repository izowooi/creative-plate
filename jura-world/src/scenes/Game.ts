import Phaser from 'phaser';
import { data } from '../data';
import type { Difficulty, StageData } from '../data/schema';
import { save } from '../store';
import { audio } from '../systems/Audio';
import { texture } from '../systems/Assets';
import { Pickups, type PickupKind } from '../systems/Pickups';
import { Enemies, displayHeight, createPlayer, type Enemy, type Player } from '../systems/Entities';
import { MovementInput } from '../systems/Input';
import { Gems } from '../systems/Gems';
import { Effects } from '../systems/Effects';
import { Combat } from '../systems/Combat';
import { Progression, type Upgrade } from '../systems/Progression';
import { Weapons } from '../systems/Weapons';
import { Telemetry } from '../systems/Telemetry';
import { steerAutopilot } from '../systems/Autopilot';
import { RunRandom, querySeed } from '../systems/Random';
import { chestRoll } from '../systems/ChestRewards';
import { Spawner } from '../systems/Spawner';
import { faceMovement, moveHeightScale, moveSheets, playMove, stopMove } from '../systems/MoveAnimations';
import { viewport } from '../viewport';
export type PauseReason='user'|'rotation'|'resize'|'hidden'|'levelup'|'chest'|'revive';
const modalReason:Record<string,PauseReason>={Pause:'user',LevelUp:'levelup',Chest:'chest',Revive:'revive'};
export class GameScene extends Phaser.Scene {
  player!:Player;enemies!:Enemies;gems!:Gems;effects!:Effects;combat!:Combat;progression!:Progression;weapons!:Weapons;spawner!:Spawner;pickups!:Pickups;movement!:MovementInput;
  telemetry!:Telemetry;autopilotEnabled=false;manualStep=false;random=new RunRandom();private seedOverride:number|null=null;private decorations:Phaser.GameObjects.Image[]=[];private chestEvolved=false;swarmMode=false;chestResults:Upgrade[]=[];
  get modeSpeed():number{return this.swarmMode?1.25:1;}
  get coinMultiplier():number{return this.swarmMode?1.5:1;}
  stage!:StageData;difficulty!:Difficulty;readonly pauseReasons=new Set<PauseReason>();
  get view(){return viewport.value.camera;}
  elapsed=0;stageActivitySeconds=0;simulationTime=0;bossElapsedSeconds=0;bossStarted=false;bossDefeated=false;timeScale=1;duration=900;rerolls=1;skips=1;banishes=0;ended=false;modal='';message='';messageUntil=0;storedChest=false;openedChests=0;chestRemaining=0;private chestHadUpgrade=false;pickupCoins=0;cardCoins=0;combo=0;runId='';newUnlocks:string[]=[];
  private greed=0;private accumulator=0;private skipFrame=false;private floor!:Phaser.GameObjects.TileSprite;private shadow!:Phaser.GameObjects.Ellipse;private checkpointAt=30;private scheduled=new Set<number>();private lastHeal=0;private guaranteedHealPending=false;private lastLowHeal=-45;private comboTimes:number[]=[];private slowSeconds=0;private lastHp=0;private hurtUntil=0;
  constructor(){super('Game');}
  create(payload:{characterId?:string;stageId?:string;difficultyId?:string}):void{
    this.stage=data.stages.find(s=>s.id===payload.stageId) ?? data.stages[0];this.difficulty=this.stage.rules.difficultyOptions.find(d=>d.id===(payload.difficultyId ?? save.value.difficulty)) ?? this.stage.rules.difficultyOptions[0];
    Object.assign(this,{elapsed:0,stageActivitySeconds:0,simulationTime:0,bossElapsedSeconds:0,bossStarted:false,bossDefeated:false,timeScale:1,duration:this.stage.durationMinutes*60,ended:false,modal:'',message:'',messageUntil:0,storedChest:false,openedChests:0,chestRemaining:0,chestHadUpgrade:false,pickupCoins:0,cardCoins:0,combo:0,accumulator:0,skipFrame:false,checkpointAt:this.stage.rules.save.checkpointSeconds,lastHeal:0,guaranteedHealPending:false,lastLowHeal:-45,slowSeconds:0,hurtUntil:0});
    this.pauseReasons.clear();this.swarmMode=save.value.settings.swarmMode;this.chestResults=[];
    this.random=new RunRandom(this.seedOverride ?? querySeed());
    this.autopilotEnabled=false;this.chestEvolved=false;this.decorations=[];this.runId=crypto.randomUUID();this.scheduled.clear();this.comboTimes=[];this.newUnlocks=[];
    const character=data.characters.find(c=>c.id===payload.characterId && save.isUnlocked(c.id)) ?? data.characters[0],meta=save.meta(),r=this.stage.rules;
    this.greed=meta.greed;this.rerolls=r.baseResources.reroll+meta.resources.reroll;this.skips=r.baseResources.skip+meta.resources.skip;this.banishes=r.baseResources.banish+meta.resources.banish;
    this.floor=this.add.tileSprite(0,0,this.scale.width,this.scale.height,texture(this,this.stage.tileIds,'floor')).setOrigin(0).setDepth(-10);
    for(let i=0;i<28;i++){const key=texture(this,[this.stage.decorationIds[i%this.stage.decorationIds.length]],'');if(key)this.decorations.push(this.add.image((i%7-3)*320+(i%3)*38,(Math.floor(i/7)-2)*340,key).setDisplaySize(70,70).setDepth(-5));}
    this.progression=new Progression(data,character,r,[...meta.modifiers,{add:{revival:this.difficulty.bonusRevivals}}],this.random.next);this.player=createPlayer(this,character,this.progression.stats());this.lastHp=this.player.hp;save.discover(character.weapon);
    this.shadow=this.add.ellipse(0,17,36,12,0x15352d,.25).setDepth(0);
    this.enemies=new Enemies(this,save.value.settings.lowSpec?(data.config.lowSpecMaxEnemies ?? data.config.maxEnemies):data.config.maxEnemies,this.difficulty,this.random.next,()=>this.elapsed);this.effects=new Effects(this);this.effects.lowSpec=save.value.settings.lowSpec;
    this.gems=new Gems(this,data.config.maxGems,(xp,batch)=>{this.progression.gain(xp,batch);audio.sfx(xp>=10?'block_high':xp>=3?'block_mid':'block_low');},this.difficulty.xpMultiplier ?? 1,batch=>this.progression.endBatch(batch));
    this.pickups=new Pickups(this,(kind,value)=>this.collectPickup(kind,value));this.combat=new Combat(this.enemies,this.gems,this.effects,e=>this.onPop(e),r.invulnerabilitySeconds,r.economy.popsPerCoin);
    this.weapons=new Weapons(this,data.config.maxProjectiles,this.enemies,this.combat.damage,this.random.next);this.spawner=new Spawner(data,this.enemies,this.difficulty,this.random.next,()=>this.progression.level);this.spawner.densityMultiplier=this.swarmMode?1.5:1;this.movement=new MovementInput(this);
    this.telemetry=new Telemetry(this);for(const system of [this.progression,this.enemies,this.gems,this.pickups,this.combat,this.weapons,this.spawner])system.telemetry=this.telemetry;
    this.applyViewport();audio.music(this.stage.bgmIds.stage);
    const changed=()=>this.applyViewport();viewport.addEventListener('change',changed);
    const interrupt=(event:Event)=>this.pauseFor((event as CustomEvent).detail);viewport.addEventListener('interrupt',interrupt);
    const resume=()=>{this.movement.reset();this.accumulator=0;this.skipFrame=true;};this.events.on('resume',resume);
    const hidden=()=>{if(document.hidden){this.checkpoint();this.pauseFor('hidden');}};document.addEventListener('visibilitychange',hidden);
    const unload=()=>this.checkpoint();window.addEventListener('pagehide',unload);
    this.events.once('shutdown',()=>{viewport.removeEventListener('change',changed);viewport.removeEventListener('interrupt',interrupt);this.events.off('resume',resume);document.removeEventListener('visibilitychange',hidden);window.removeEventListener('pagehide',unload);this.scene.stop('HUD');});
    this.input.keyboard!.on('keydown-ESC',(event:KeyboardEvent)=>{if(!event.repeat)this.pauseGame();});this.input.keyboard!.on('keydown-P',(event:KeyboardEvent)=>{if(!event.repeat)this.pauseGame();});this.scene.launch('HUD',{game:this});
  }
  toast(message:string,seconds=3):void{this.message=message;this.messageUntil=this.simulationTime+seconds;}
  applyViewport():void{
    const v=this.view,c=this.cameras.main;c.setViewport(v.x,v.y,v.width,v.height).setZoom(v.zoom).centerOn(this.player.x,this.player.y);
    this.floor.setSize(v.worldWidth+4,v.worldHeight+4).setPosition(this.player.x-v.worldWidth/2-2,this.player.y-v.worldHeight/2-2);
    this.movement.reflow();
    const h=displayHeight(64,44)*(this.progression.character.displayScale ?? 1);this.player.sprite.setDisplaySize(h*moveHeightScale(this.player.sprite,this.progression.character.id)*this.player.sprite.width/this.player.sprite.height,h*moveHeightScale(this.player.sprite,this.progression.character.id));this.enemies.reflow();
  }
  pauseFor(reason:PauseReason):void{
    if(this.ended)return;this.pauseReasons.add(reason);this.movement.reset();this.accumulator=0;
    if(!this.modal){this.modal='Pause';this.scene.launch('Pause',{game:this});this.scene.pause();}
  }
  openModal(name:string,payload:Record<string,unknown>={}):boolean{
    if(this.ended || this.modal)return false;this.pauseReasons.add(modalReason[name]);this.modal=name;this.movement.reset();this.accumulator=0;this.scene.launch(name,{game:this,...payload});this.scene.pause();return true;
  }
  completeModal(name:string):void{
    this.pauseReasons.delete(modalReason[name]);this.scene.stop(name);this.modal='';this.movement.reset();this.accumulator=0;
    if(this.pauseReasons.size){this.modal='Pause';this.scene.launch('Pause',{game:this});}else this.scene.resume();
  }
  resumePlay():boolean{
    // A real click holds the pointer down for several frames; gating on held pointers made the button unclickable.
    if(viewport.settling || document.hidden)return false;
    for(const reason of ['user','rotation','resize','hidden'] as const)this.pauseReasons.delete(reason);
    this.completeModal('Pause');return true;
  }
  pauseGame():void{this.pauseFor('user');}
  openLevelUp():void{if(this.progression.pending>0 && this.openModal('LevelUp'))audio.sfx('levelup');}
  openChest():void{if(this.storedChest)this.openModal('Chest');}
  get collectionRadius():number{
    const bonus=data.config.earlyCollectionBonus;
    return this.player.stats.magnet+(bonus && this.elapsed<bonus.untilSeconds?data.config.baseStats.magnet*bonus.baseRadiusFraction:0);
  }
  refreshStats():void{const old=this.player.stats.maxHp;this.player.stats=this.progression.stats();this.player.hp=Math.min(this.player.hp,this.player.stats.maxHp);this.telemetry?.heal('levelChoice',Math.max(0,this.player.stats.maxHp-old));}
  applyUpgrade(upgrade?:Upgrade,consume=true):void{
    if(upgrade){this.progression.choose(upgrade,consume);if(consume){this.telemetry.inc('choices.accepted');if(upgrade.recommended==='새 무기 추천'||upgrade.recommended==='시작 무기 추천'||upgrade.recommended==='진화 재료')this.telemetry.event('reservedAccept',{id:upgrade.id});}if(upgrade.kind==='heal')this.telemetry.heal('levelChoice',this.player.stats.maxHp*.25);if(upgrade.kind==='coin'){this.cardCoins+=this.stage.rules.selection.fallbackCoinReward;this.telemetry.coin('levelChoice',this.stage.rules.selection.fallbackCoinReward);}save.discover(upgrade.id);}
    else if(consume){if(this.skips<=0)return;this.skips--;this.telemetry.inc('choices.skipped');this.telemetry.inc('xp.skipGranted',this.progression.requiredXp*this.stage.rules.selection.skipXpFraction);this.progression.pending=Math.max(0,this.progression.pending-1);this.progression.gain(this.progression.requiredXp*this.stage.rules.selection.skipXpFraction);}
    this.refreshStats();for(const w of this.progression.weapons)if(!w.evolved && w.data.evolution && w.level===w.data.levels.length && this.progression.passives.has(w.data.evolution.passiveId))this.telemetry.event('materialReady',{id:w.data.id},true);this.maybeUnlock();
  }
  chestRewards():Upgrade[]{
    const evolutions=this.progression.evolutionCandidates(this.elapsed);if(evolutions.length)return evolutions.map(w=>({kind:'evolution',id:w.data.id,name:w.data.evolution!.name,icon:w.data.icon,description:w.data.evolution!.description ?? '',recommended:'진화 준비 완료'}));
    return this.progression.available(true).filter(o=>o.kind==='weapon' || o.kind==='passive');
  }
  beginChest():void {
    if(this.chestRemaining || !this.storedChest)return;
    this.chestHadUpgrade=false;this.chestEvolved=false;
    const luck=this.player.stats.luck,roll=chestRoll(this.stage.rules.chest.rewardCountWeights,luck,this.random.next);
    this.chestRemaining=roll.count;this.chestResults=this.progression.chestRewards(this.elapsed,roll.count);
    this.telemetry.inc(`chests.rewardCounts.${roll.count===1?'one':roll.count===3?'three':'five'}`);
    this.telemetry.event('chestRewardRoll',{luck,probabilities:roll.probabilities,rewardCount:roll.count});
  }
  get chestCoins():number{return (this.stage.rules.chest.coinReward+this.chestResults.filter(o=>o.kind==='coin').length*this.stage.rules.selection.fallbackCoinReward)*this.coinMultiplier;}
  claimChest():boolean{
    if(!this.storedChest)return false;if(!this.chestRemaining)this.beginChest();
    for(const chosen of this.chestResults){
      if(chosen.kind==='evolution'){
        const name=this.progression.evolve(this.elapsed,chosen.id);if(!name)continue;
        this.chestEvolved=true;this.telemetry.inc('chests.evolutions');this.toast(`${name} 진화!`,4);
        save.discover(this.progression.weapons.find(w=>w.data.id===chosen.id)!.data.evolution!.id!);this.effects.burst('evolve',this.player.x,this.player.y);audio.sfx('evolve');
      }else if(chosen.kind==='coin'){this.cardCoins+=this.stage.rules.selection.fallbackCoinReward;this.telemetry.coin('chest',this.stage.rules.selection.fallbackCoinReward);}
      else {this.applyUpgrade(chosen,false);this.chestHadUpgrade=true;}
    }
    if(this.chestHadUpgrade && !this.chestEvolved)this.telemetry.heal('chest',this.player.stats.maxHp*this.stage.rules.chest.fallbackHealFraction);
    this.chestRemaining=0;this.storedChest=false;this.openedChests++;this.telemetry.inc('chests.opened');
    this.telemetry.coin('chest',this.stage.rules.chest.coinReward);this.telemetry.event('chestOpen');audio.sfx('chest');
    this.maybeUnlock();return true;
  }
  collectPickup(kind:PickupKind,value=1):boolean{
    const p=this.player,r=this.stage.rules;
    if(kind==='chest'){if(this.storedChest || this.modal)return false;this.storedChest=true;this.telemetry.inc('chests.collected');this.telemetry.event('chestCollect');this.openChest();return true;}
    if(kind==='heal'){this.telemetry.heal('pickup',p.stats.maxHp*r.pickups.healFraction);this.lastHeal=this.simulationTime;this.guaranteedHealPending=false;}
    if(kind==='magnet')this.gems.attractAll();
    if(kind==='coin'){this.pickupCoins+=value*r.economy.coinValue*(1+this.greed);this.telemetry.coin('pickupBase',value*r.economy.coinValue);this.telemetry.coin('pickupGreedBonus',value*r.economy.coinValue*this.greed);}
    if(kind==='bomb')for(const e of this.enemies.pool.items)if(e.active && Math.hypot(e.x-p.x,e.y-p.y)<=r.pickups.bombRadius)this.combat.damage(e,e.data.role==='boss'?r.pickups.bombBossDamage:r.pickups.bombDamage,'pickup');
    this.effects.burst(kind,p.x,p.y);audio.sfx(kind);return true;
  }
  private onPop(e:Enemy):void{
    if(e.data.role==='boss'){this.bossDefeated=true;this.telemetry.coin('clear',this.stage.rules.economy.clearBonus);this.telemetry.inc('xp.bySource.bossResultOnly',e.xp);return;}
    if(e.catchUpXp>0){this.gems.drop(this.player.x,this.player.y,e.catchUpXp,'elite');this.telemetry.event('firstEliteCatchUp',{xp:e.catchUpXp});}
    if(e.elite)this.pickups.drop('chest',e.x,e.y);
    else{
      const r=this.stage.rules.pickups,low=this.player.hp/this.player.stats.maxHp<r.lowHpThreshold && this.simulationTime-this.lastLowHeal>=r.lowHpHealCooldownSeconds;
      if(this.simulationTime-this.lastHeal>=r.healGuaranteeSeconds && !this.guaranteedHealPending || low){this.pickups.drop('heal',e.x,e.y);this.guaranteedHealPending=true;if(low)this.lastLowHeal=this.simulationTime;}
      else if(this.random.next()<Math.min(r.luckDropChanceCap,r.normalDropChance*this.player.stats.luck)){const entries=Object.entries(r.dropWeights) as [PickupKind,number][],total=entries.reduce((s,[,n])=>s+n,0);let roll=this.random.next()*total;for(const [kind,n]of entries)if((roll-=n)<0){this.pickups.drop(kind,e.x,e.y);break;}}
    }
    const r=this.stage.rules.combo;this.comboTimes.push(this.simulationTime);while(this.comboTimes[0]<this.simulationTime-r.windowSeconds)this.comboTimes.shift();this.combo=this.comboTimes.length;
    const tier=r.thresholds.indexOf(this.combo);if(tier>=0){this.toast('팡'.repeat(tier+1)+'!',1);audio.sfx(tier===0?'combo_low':tier===1?'combo_mid':'combo_high');if(save.value.settings.shake && !save.value.settings.reducedMotion)this.cameras.main.shake(90,.001);}
    this.maybeUnlock();
  }
  private startBoss():void{
    if(this.bossStarted)return;this.elapsed=Math.min(this.duration,this.stage.rules.stopNormalSpawnsAtSeconds);this.telemetry.stageSeconds=this.elapsed;this.telemetry.closeBoundary();this.telemetry.boss();this.bossStarted=true;this.spawner.stopped=true;
    if(this.stage.rules.clearExistingNormalsOnBoss)for(const e of this.enemies.pool.items)if(e.active){if(e.data.role==='elite'){this.telemetry.inc('despawns.transitionReward');this.gems.drop(e.x,e.y,e.xp,'transition');this.pickups.drop('chest',e.x,e.y);}this.telemetry.inc('despawns.bossTransition');this.enemies.pool.release(e);}
    const boss=this.enemies.spawn(data.enemies.find(e=>e.id===this.stage.bossId)!,this.player.x+Math.min(300,this.view.worldWidth*.35),this.player.y-80,'boss');
    if(!boss)throw new Error('보스 생성 공간을 확보하지 못했습니다');this.toast('낮잠왕 등장! 퐁 보내면 소풍 성공',5);audio.music(this.stage.bgmIds.boss);audio.sfx('boss');
  }
  revive():void{
    const p=this.player;if(p.revivalsUsed>=p.stats.revival)return;p.revivalsUsed++;this.telemetry.inc('player.revivals');this.telemetry.event('revive');this.telemetry.heal('revive',p.stats.maxHp);p.hp=p.stats.maxHp;p.invulnerability=this.stage.rules.reviveInvulnerabilitySeconds;
    for(const e of this.enemies.pool.items)if(e.active && !e.elite && Math.hypot(e.x-p.x,e.y-p.y)<100){const a=Math.atan2(e.y-p.y,e.x-p.x);e.x=p.x+Math.cos(a)*(110+e.radius);e.y=p.y+Math.sin(a)*(110+e.radius);e.centerX=e.x;e.centerY=e.y;}
    audio.sfx('revive');this.toast('다시 신나는 소풍!');this.lastHp=p.hp;
  }
  coins(won=false):number{const e=this.stage.rules.economy;return Math.floor(this.coinMultiplier*(Math.floor(this.pickupCoins)+this.openedChests*this.stage.rules.chest.coinReward+this.cardCoins+Math.floor((Math.min(this.stageActivitySeconds,this.duration)+1e-7)/60)*e.coinsPerActiveMinute+Math.floor(this.combat.kills/e.popsPerCoin)+(won?e.clearBonus:0)));}
  checkpoint(finished=false,won=false):void{
    if(!this.runId || this.ended && !finished)return;const before=save.value.coins;const newly=save.checkpoint(this.runId,this.coins(won),this.combat.kills,this.elapsed,this.progression.level,this.progression.evolutions,finished);this.telemetry.coin('persistedDelta',save.value.coins-before);this.telemetry.event('checkpoint',{finished,awarded:save.value.coins-before});this.newUnlocks.push(...newly);if(newly.length){this.toast(newly.map(id=>data.characters.find(c=>c.id===id)!.name).join(' · ')+' 친구 해금!',5);audio.sfx('unlock');}
  }
  private maybeUnlock():void{
    const lifetime=save.value.lifetimeKills+this.combat.kills-(save.value.ledger[this.runId]?.kills ?? 0);
    const eligible=data.characters.some(c=>{const u=c.unlock;if(save.isUnlocked(c.id)||u?.kind!=='achievement')return false;return (u.event==='surviveSeconds'?this.elapsed:u.event==='reachLevel'?this.progression.level:u.event==='enemiesPopped'?u.scope==='lifetime'?lifetime:this.combat.kills:this.progression.evolutions.includes(u.targetId!)?1:0)>=u.threshold;});
    if(eligible)this.checkpoint();
  }
  private step(dt:number):void{
    const clock=this.bossStarted?this.bossElapsedSeconds:this.elapsed,boundary=(Math.floor((clock+1e-7)/60)+1)*60-clock;
    if(dt>boundary+1e-7){this.step(boundary);if(!this.ended && !this.modal)this.step(dt-boundary);return;}
    if(!this.bossStarted && this.elapsed>=Math.min(this.duration,this.stage.rules.stopNormalSpawnsAtSeconds)-1e-7)this.startBoss();
    this.telemetry.tick(dt);
    try {
    if(this.autopilotEnabled)steerAutopilot(this);
    const beforeMinute=Math.floor((this.stageActivitySeconds+1e-7)/60);
    this.simulationTime+=dt;if(this.bossStarted)this.bossElapsedSeconds+=dt;else {this.elapsed=Math.min(this.duration,this.elapsed+dt);this.stageActivitySeconds+=dt;}
    if(!this.bossStarted && Math.floor((this.stageActivitySeconds+1e-7)/60)>beforeMinute)this.telemetry.coin('activeMinutes',this.stage.rules.economy.coinsPerActiveMinute);
    const p=this.player,w=this.view.worldWidth,h=this.view.worldHeight;p.x+=this.movement.direction.x*p.stats.moveSpeed*dt;p.y+=this.movement.direction.y*p.stats.moveSpeed*dt;
    this.spawner.update(dt,this.elapsed,p,w,h);this.enemies.update(dt,p,Math.hypot(w,h)/2+150);this.weapons.update(dt,p,this.progression.weapons,this.movement.facing,w,h);
    if(this.bossDefeated){this.finish(true);return;}
    this.progression.update(dt);this.gems.update(dt,p,w,h,this.collectionRadius,data.config.earlyGemDrift && this.elapsed<data.config.earlyGemDrift.untilSeconds?data.config.earlyGemDrift:undefined,this.difficulty.id); this.pickups.update(p,dt);this.effects.update(dt);
    for(const [i,event]of this.stage.rules.scheduledPickups.entries())if(!this.scheduled.has(i) && this.elapsed>=event.at){this.scheduled.add(i);this.pickups.drop(event.kind,p.x+this.movement.facing.x*70,p.y+this.movement.facing.y*70);}
    if(this.modal)return;
    const state=this.combat.update(dt,p);if(state==='over'){this.finish(false);return;}if(state==='revive'){this.openModal('Revive');return;}
    this.maybeUnlock();if(this.simulationTime>=this.checkpointAt){this.checkpointAt+=this.stage.rules.save.checkpointSeconds;this.checkpoint();}
    if(this.progression.pending>0)this.openLevelUp();
    }finally{if(!this.ended && !this.bossStarted && this.elapsed>=Math.min(this.duration,this.stage.rules.stopNormalSpawnsAtSeconds)-1e-7)this.startBoss();else this.telemetry.closeBoundary();}
  }
  setSeed(seed:number):void{this.seedOverride=seed;this.random.setSeed(seed);}
  debugAdvance(seconds:number):void{
    // Count whole fixed steps instead of repeatedly subtracting dt: chunk sizes must
    // not introduce tiny partial steps that shift hit/spawn cooldown boundaries.
    const frames=Math.floor((seconds+1e-8)*60),remainder=seconds-frames/60;
    for(let i=0;i<frames && !this.ended && !this.modal;i++)this.step(1/60);
    if(remainder>1e-8 && !this.ended && !this.modal)this.step(remainder);
    if(!this.ended)this.update(0,0);
  }
  update(_time:number,delta:number):void{
    if(this.skipFrame && delta>0){this.skipFrame=false;this.accumulator=0;return;}
    if(this.ended || this.modal || this.manualStep && delta>0)return;if(this.progression.pending>0){this.openLevelUp();return;}
    this.telemetry.frame(delta);this.movement.update();this.accumulator+=Math.min(delta/1000,.1)*this.timeScale*this.modeSpeed;const dt=1/60;let steps=0;
    while(this.accumulator+1e-9>=dt && steps++<Math.ceil(6*this.timeScale*this.modeSpeed) && !this.ended && !this.modal){this.accumulator=Math.max(0,this.accumulator-dt);this.step(dt);}
    this.accumulator=Math.min(this.accumulator,Math.max(dt,.1*this.timeScale));if(this.ended)return;
    if(this.game.loop.actualFps<48)this.slowSeconds+=delta/1000;else this.slowSeconds=Math.max(0,this.slowSeconds-delta/1000);if(this.slowSeconds>4)this.effects.lowSpec=true;
    const p=this.player,c=this.progression.character,s=save.value.settings;if(p.hp<this.lastHp)this.hurtUntil=this.simulationTime+.16;this.lastHp=p.hp;
    const hurt=this.simulationTime<this.hurtUntil,key=texture(this,[...(hurt?[`character_${c.id}_hurt`]:[]),`character_${c.id}_side`,`character_${c.id}_base`,`character_${c.id}_sprite`],'friend');
    const moving=this.movement.direction.lengthSq()>.01,reduced=s.reducedMotion,hover=moveSheets.get(c.id)?.kind==='hover';
    const animated=!reduced && !hurt && (moving || hover) && playMove(p.sprite,c.id,(moving?this.movement.direction.length():1)*p.stats.moveSpeed/data.config.baseStats.moveSpeed);
    if(!animated){stopMove(p.sprite);if(p.sprite.texture.key!==key)p.sprite.setTexture(key);}
    const scale=c.displayScale ?? 1,bounce=(reduced?0:c.id==='ari'?Math.sin(this.simulationTime*3)*(animated?2:5)-9:animated?0:moving?-Math.abs(Math.sin(this.simulationTime*11))*5:0)*scale,height=displayHeight(64,44/(hurt?.88:1))*moveHeightScale(p.sprite,c.id)*scale;
    faceMovement(p.sprite,c.id,this.movement.direction.x*p.stats.moveSpeed,0);
    p.sprite.setDisplaySize(height*p.sprite.width/p.sprite.height*(hurt?1.08:1),height*(hurt?.88:1)).setPosition(p.x,p.y+bounce).setRotation(reduced || animated?0:moving?Math.sin(this.simulationTime*11)*.035:0).setAlpha(p.invulnerability>0?.75:1);
    if(hurt && s.flashes)p.sprite.setTintFill(0xffffff);else if(key==='friend')p.sprite.setTint(c.color);else p.sprite.clearTint();this.shadow.setPosition(p.x,p.y+22*scale).setScale(scale);
    for(const [i,decoration]of this.decorations.entries()){
      const col=i%7,row=Math.floor(i/7),cx=Math.floor(p.x/2240)*2240,cy=Math.floor(p.y/1360)*1360;
      let x=cx+(col-3)*320+(i%3)*38,y=cy+(row-2)*340;
      while(x<p.x-1120)x+=2240;while(x>p.x+1120)x-=2240;while(y<p.y-680)y+=1360;while(y>p.y+680)y-=1360;
      decoration.setPosition(x,y);
    }
    this.effects.render();this.enemies.render();this.cameras.main.centerOn(p.x,p.y);this.floor.setPosition(p.x-this.view.worldWidth/2-2,p.y-this.view.worldHeight/2-2);this.floor.tilePositionX=p.x-this.view.worldWidth/2;this.floor.tilePositionY=p.y-this.view.worldHeight/2;if(this.simulationTime>this.messageUntil)this.message='';
  }
  finish(won:boolean):void{
    if(this.ended)return;this.telemetry.coin('pickupRounding',Math.floor(this.pickupCoins)-this.pickupCoins);this.telemetry.settleCoins(this.coins(won));this.checkpoint(true,won);this.telemetry.finish(won);this.ended=true;
    const result={swarmMode:this.swarmMode,seconds:this.elapsed,bossSeconds:this.bossElapsedSeconds,kills:this.combat.kills,level:this.progression.level,won,coins:this.coins(won),unlocks:[...this.newUnlocks],statistics:this.combat.statistics,weapons:this.progression.weapons.map(w=>({id:w.data.id,name:w.evolved?`${w.data.name} → ${w.data.evolution!.name}`:w.data.name,seconds:w.activeSeconds,evolved:w.evolved})),characterId:this.progression.character.id,rawXpDropped:this.gems.rawDropped+(won?data.enemies.find(e=>e.id===this.stage.bossId)!.xp:0),rawXpCollected:this.gems.rawCollected,modifiedXpCollected:this.gems.modifiedCollected};
    audio.sfx(won?'clear':'gameover');for(const key of ['HUD','LevelUp','Chest','Pause','Revive','Codex','Settings'])this.scene.stop(key);this.scene.start('Result',result);
  }
}
