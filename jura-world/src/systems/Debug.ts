import Phaser from 'phaser';
import { viewport } from '../viewport';
import { save } from '../store';
import { data } from '../data';
import { telemetryCapabilities } from './Telemetry';
import { assetEntries } from './Assets';
import { patterns, type Pattern } from '../data/schema';
import type { GameScene } from '../scenes/Game';
import type { LevelUp } from '../scenes/Menus';
import type { PickupKind } from './Pickups';
export function installDebug(game: Phaser.Game) {
  const current = (): GameScene | undefined => {
    const scene = game.scene.getScene('Game') as GameScene | null;
    return scene?.player && !scene.ended && (game.scene.isActive('Game') || game.scene.isPaused('Game')) ? scene : undefined;
  };
  const api = {
    refreshViewport:():void=>viewport.refresh(),
    setSeed: (seed:number):void=>{if(!Number.isFinite(seed))return;const g=game.scene.getScene('Game') as GameScene;g?.setSeed(seed);},
    setManualStep: (value=true):void=>{const g=game.scene.getScene('Game') as GameScene;if(g)g.manualStep=Boolean(value);},
    getTelemetry: () => (game.scene.getScene('Game') as GameScene | null)?.telemetry?.snapshot() ?? null,
    telemetry: () => (game.scene.getScene('Game') as GameScene | null)?.telemetry?.snapshot().minutes ?? [],
    getTelemetryCapabilities: () => ({...telemetryCapabilities}),
    autopilot: (value=true):void => {const g=current();if(g)g.autopilotEnabled=Boolean(value);},
    advance: (seconds:number):void => {const g=current();if(g && Number.isFinite(seconds))g.debugAdvance(Math.max(0,Math.min(60,seconds)));},
    movePlayer: (x:number,y:number):void => {const g=current();if(g && Number.isFinite(x) && Number.isFinite(y)){g.player.x=x;g.player.y=y;}},
    getState: () => {
      const g = current();
      return {
        layout:viewport.value,settling:viewport.settling,pauseReasons:g?[...g.pauseReasons]:[],camera:g?{...g.view,centerX:g.player.x,centerY:g.player.y}:null,
        swarmMode:g?.swarmMode ?? false,modeSpeed:g?.modeSpeed ?? 1,spawnDensity:g?.spawner.densityMultiplier ?? 1,autopilot:g?.autopilotEnabled ?? false,damageNumbers:g?.effects.debugNumbers() ?? [],display:g?{player:g.player.sprite.displayHeight,enemies:g.enemies.pool.items.filter(e=>e.active).map(e=>({role:e.data.role,size:e.sprite.displayHeight})),gems:g.gems.pool.items.filter(e=>e.active).map(e=>({value:e.value,size:e.sprite.displayHeight})),pickups:g.pickups.pool.items.filter(e=>e.active).map(e=>({kind:e.kind,size:e.sprite.displayHeight})),decorations:g.children.list.filter(e=>e instanceof Phaser.GameObjects.Image && e.depth===-5).map(e=>({x:(e as Phaser.GameObjects.Image).x,y:(e as Phaser.GameObjects.Image).y}))}:null,
        scene: game.scene.getScenes(true).map(s => s.scene.key).filter(key => key !== 'HUD').at(-1) ?? 'Boot',
        characterId:g?.progression.character.id, difficulty:g?.difficulty.id, bossStarted:g?.bossStarted ?? false,bossElapsedSeconds:g?.bossElapsedSeconds ?? 0,modal:g?.modal,storedChest:g?.storedChest ?? false, coins:g?.coins() ?? 0, resources:g?{reroll:g.rerolls,skip:g.skips,banish:g.banishes}:null,lowSpec:g?.effects.lowSpec ?? false, hazards:g?.enemies.hazards.count ?? 0,
        enemyDetails:g?.enemies.pool.items.filter(e=>e.active).sort((a,b)=>(b.elite?1:0)-(a.elite?1:0)).slice(0,20).map(e=>({id:e.data.id,generation:e.id,hp:e.hp,maxHp:e.maxHp,flash:e.flash,flashCooldown:e.flashCooldown,knockX:e.knockX,knockY:e.knockY,knockTime:e.knockTime,tintFill:e.sprite.tintFill,tint:e.sprite.tintTopLeft,damage:e.damage,speed:e.speed,role:e.data.role,state:e.state,heading:e.heading,x:e.x,y:e.y})) ?? [],
        statistics:g?.combat.statistics ?? {},rawXp:g?{dropped:g.gems.rawDropped,collected:g.gems.rawCollected,modified:g.gems.modifiedCollected,onGround:g.gems.pool.items.reduce((sum,gem)=>sum+(gem.active?gem.value:0),0)}:null,assetCount:assetEntries.length,
        fps: game.loop.actualFps, enemies: g?.enemies.pool.count ?? 0, projectiles: g?.weapons.pool.count ?? 0, gems: g?.gems.pool.count ?? 0,
        playerStats: g ? { ...g.player.stats } : null,
        player: g ? { x: g.player.x, y: g.player.y, hp: g.player.hp, stats: { ...g.player.stats } } : null,
        deferredXp:g?.progression.deferredXp ?? 0,pendingChoices:g?.progression.pending ?? 0,level: g?.progression.level ?? 0, xp: g?.progression.xp ?? 0, time: g?.elapsed ?? 0, duration: g?.duration ?? 0,
        kills: g?.combat.kills ?? 0, timeScale: g?.timeScale ?? 1, invincible: g?.combat.invincible ?? false,
        paused: game.scene.isPaused('Game'), weapons: g?.progression.weapons.map(w => ({ id: w.data.id, level: w.level, evolved: w.evolved, pattern: w.evolved ? w.data.evolution!.pattern : w.data.pattern })) ?? [],
        passives: g ? Object.fromEntries(g.progression.passives) : {},
      };
    },
    setInvincible: (value = true): void => { const g = current(); if (g) g.combat.invincible = Boolean(value); },
    setTimeScale: (value: number): void => { const g = current(); if (g && Number.isFinite(value)) g.timeScale = Phaser.Math.Clamp(value, 0.1, 30); },
    levelUp: (count = 1): void => {
      const g = current(); if (!g || !Number.isFinite(count)) return;
      const pr=g.progression,levels=Math.min(100,Math.max(1,Math.floor(count)));
      let xp=-pr.xp;for(let i=0;i<levels;i++)xp+=pr.data.config.baseXp+(pr.level+i-1)*pr.data.config.xpStep;
      g.telemetry.inc('xp.debugGranted',xp);pr.gain(xp);g.openLevelUp();
    },
    chooseUpgrade: (index = 0): boolean => game.scene.isActive('LevelUp') && (game.scene.getScene('LevelUp') as LevelUp).choose(index),
    giveWeapon: (id: string): boolean => current()?.progression.giveWeapon(id) ?? false,
    givePassive: (id: string): boolean => {
      const g = current(), p = g?.progression.data.passives.find(p => p.id === id); if (!g || !p) return false;
      const oldHp = g.player.stats.maxHp;
      g.progression.passives.set(id, Math.min(p.levels.length, (g.progression.passives.get(id) ?? 0) + 1));
      g.player.stats = g.progression.stats(); g.player.hp = Math.min(g.player.stats.maxHp, g.player.hp + Math.max(0, g.player.stats.maxHp - oldHp)); return true;
    },
    setWeaponPattern: (id: string, pattern: Pattern): boolean => {
      const weapon = current()?.progression.weapons.find(w => w.data.id === id); if (!weapon || !patterns.includes(pattern)) return false;
      weapon.data = { ...weapon.data, pattern }; weapon.evolved = false; weapon.clock = 0; return true;
    },
    spawnEnemies: (count: number, radius?: number, hp?: number): void => {
      const g = current(); if (!g || !Number.isFinite(count)) return;
      for (let i = 0; i < Math.min(g.enemies.pool.capacity, Math.max(0, Math.floor(count))); i++) {
        if (radius !== undefined && Number.isFinite(radius)) {
          const a = g.random.next() * Math.PI * 2, r = Math.sqrt(g.random.next()) * Phaser.Math.Clamp(radius, 25, 2000);
          const enemy=g.enemies.spawn(g.progression.data.enemies[0], g.player.x + Math.cos(a) * r, g.player.y + Math.sin(a) * r); if(enemy && hp!==undefined && Number.isFinite(hp) && hp>0)enemy.hp=enemy.maxHp=hp;
        } else g.spawner.spawn(g.player, g.view.worldWidth, g.view.worldHeight);
      }
    },
    spawnPickup: (kind: PickupKind): boolean => { const g = current(); if (!g || !['heal','magnet','bomb','chest','coin'].includes(kind)) return false; g.pickups.drop(kind, g.player.x, g.player.y); return true; },
    unlockAll: ():void=>{save.value.unlocked=data.characters.map(c=>c.id);save.persist();},
    getSave: ()=>structuredClone(save.value),
    setCoins: (coins:number):void=>{if(Number.isFinite(coins)){save.value.coins=Math.max(0,Math.floor(coins));save.persist();}},
    setElapsed: (seconds:number):void=>{const g=current();if(g && Number.isFinite(seconds)){g.telemetry.close();g.elapsed=Math.min(g.duration,Math.max(0,seconds));g.telemetry.stageSeconds=g.elapsed;}},
    damagePlayer: (amount:number):void=>{const g=current();if(g && Number.isFinite(amount))g.player.hp=Math.max(0,g.player.hp-Math.max(0,amount));},
    damageEnemies: (amount:number,role?:string):void=>{const g=current();if(g && Number.isFinite(amount))for(const e of g.enemies.pool.items)if(e.active && (!role || e.data.role===role))g.combat.damage(e,Math.max(0,amount),'debug');},
    trainingTarget: (hp=100000,role:'normal'|'elite'|'boss'='normal',x=0,y=0):void=>{const g=current();if(!g || !Number.isFinite(hp) || hp<=0)return;for(const e of g.enemies.pool.items)if(e.active)g.telemetry.inc('despawns.other');g.enemies.pool.clear();g.spawner.stopped=true;g.enemies.spawn({...data.enemies.find(e=>(e.role ?? 'normal')===role)!,hp,role,behavior:'chase',speed:0,xp:0,damage:0},g.player.x+x,g.player.y+y);},
    spawnEnemy: (id:string,x=100,y=0):boolean=>{const g=current(),e=data.enemies.find(e=>e.id===id);return !!(g && e && g.enemies.spawn(e,g.player.x+x,g.player.y+y));},
    checkpoint: ():void=>current()?.checkpoint(),
    resetBuild: ():void=>{const g=current();if(!g)return;g.progression.weapons.length=0;g.progression.passives.clear();for(const p of g.weapons.pool.items)if(p.active)g.weapons.pool.release(p);g.refreshStats();},
    evolve: (id?:string):boolean=>{const g=current();return !!g?.progression.evolve(g.elapsed,id);},
    setDuration: (seconds: number): void => { const g = current(); if (g && Number.isFinite(seconds)) g.duration = Phaser.Math.Clamp(seconds, 1, 1800); },
  };
  const readOnly=new Set(['getState','getTelemetry','telemetry','getTelemetryCapabilities','getSave']);
  return new Proxy(api,{get(target,key,receiver){const value=Reflect.get(target,key,receiver);if(typeof value!=='function'||readOnly.has(String(key)))return value;
    return (...args:unknown[])=>{current()?.telemetry.debug(String(key),key==='setTimeScale' && typeof args[0]==='number'?args[0]:undefined);return Reflect.apply(value,target,args);};
  }});
}
export type AniDebug = ReturnType<typeof installDebug>;
declare global { interface Window { __ANI_DEBUG__: AniDebug } }
