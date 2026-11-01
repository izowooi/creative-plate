import type { Telemetry } from './Telemetry';
import Phaser from 'phaser';
import type { CharacterData, Difficulty, EnemyData, Stats } from '../data/schema';
import { Pool } from './Pool';
import { SpatialGrid, type SpatialEntity } from './SpatialGrid';
import { bindTexture } from './Atlas';
import { texture } from './Assets';
import { save } from '../store';
import { audio } from './Audio';
import { enemySpawnStats } from './Stats';
import { faceMovement, moveHeightScale, moveSheets, playMove, stopMove } from './MoveAnimations';
import { viewport } from '../viewport';

// CSS-pixel floors change presentation only; collision radii stay in world units.
export function displayHeight(base:number,minimum:number):number {
  const v=viewport.value;return v.mode==='desktop'?base:Math.max(base,minimum/v.camera.zoom);
}
export function enemyDisplayHeight(data:EnemyData):number {
  const base=data.role==='boss'?180:data.role==='elite'?72:Math.max(44,Math.min(56,data.radius*3));
  return data.role==='boss'?base:displayHeight(base,34);
}
export interface Player { x: number; y: number; radius: number; hp: number; stats: Stats; sprite: Phaser.GameObjects.Sprite; invulnerability: number; revivalsUsed: number }
export interface Enemy extends SpatialEntity { sprite: Phaser.GameObjects.Sprite; vx: number; vy: number; moveFrame: number; staticKey: string; data: EnemyData; hp: number; maxHp: number; damage: number; speed: number; speedMultiplier: number; xp: number; catchUpXp: number; flash: number; flashCooldown: number; knockX: number; knockY: number; knockTime: number; knockCooldown: number; color: number; elite: boolean; age: number; centerX: number; centerY: number; offsetX: number; offsetY: number; state: 'chase'|'telegraph'|'dash'|'rest'; stateClock: number; heading: number; cycle: number; ring: boolean; telegraphId: number }
interface Hazard { active: boolean; x: number; y: number; vx: number; vy: number; radius: number; life: number; damage: number; sprite: Phaser.GameObjects.Image }
export const normalDifficulty: Difficulty={id:'normal',name:'보통',enemyHpMultiplier:1,enemyDamageMultiplier:1,enemySpeedMultiplier:1,spawnMultiplier:1,bonusRevivals:0};
export function createPlayer(scene: Phaser.Scene, character: CharacterData, stats: Stats): Player {
  const key=texture(scene,[`character_${character.id}_side`,`character_${character.id}_base`,`character_${character.id}_sprite`],'friend');
  const sprite=scene.add.sprite(0,0,key).setDepth(5), h=displayHeight(64,44)*(character.displayScale ?? 1);
  sprite.setDisplaySize(h*sprite.width/sprite.height,h); if (key==='friend') sprite.setTint(character.color);
  return {x:0,y:0,radius:16,hp:stats.maxHp,stats,sprite,invulnerability:0,revivalsUsed:0};
}
export class Enemies {
  telegraphVersion=0;
  telemetry?:Telemetry;
  readonly pool: Pool<Enemy>; readonly hazards: Pool<Hazard>; readonly grid=new SpatialGrid<Enemy>(64); private nextId=0; private guides: Phaser.GameObjects.Graphics;
  constructor(private scene: Phaser.Scene, capacity: number, readonly difficulty: Difficulty=normalDifficulty, private random:()=>number=()=>Math.random(), private stageSeconds:()=>number=()=>0) {
    this.guides=scene.add.graphics().setDepth(2);
    this.pool=new Pool<Enemy>(capacity,()=>({active:false,vx:0,vy:0,moveFrame:0,staticKey:'friend',id:0,x:0,y:0,radius:0,hp:0,maxHp:0,speed:0,speedMultiplier:1,damage:0,xp:0,catchUpXp:0,flash:0,flashCooldown:0,knockX:0,knockY:0,knockTime:0,knockCooldown:0,color:0,elite:false,data:{} as EnemyData,age:0,centerX:0,centerY:0,offsetX:0,offsetY:0,state:'chase',stateClock:0,heading:0,cycle:0,ring:false,telegraphId:0,sprite:scene.add.sprite(0,0,'friend').setVisible(false).setDepth(3)}),e=>{stopMove(e.sprite);e.sprite.setVisible(false);});
    this.hazards=new Pool<Hazard>(80,()=>({active:false,x:0,y:0,vx:0,vy:0,radius:0,life:0,damage:0,sprite:scene.add.image(0,0,texture(scene,['boss_ring_projectile','projectile_boss_bubble'],'orb')).setDepth(4).setVisible(false)}),h=>h.sprite.setVisible(false));
  }
  spawn(data: EnemyData,x: number,y: number,reason='debug'): Enemy | undefined {
    if (data.role==='boss' && this.pool.count>=this.pool.capacity) {const normal=this.pool.items.find(e=>e.active && !e.elite);if(normal)this.pool.release(normal);}
    const e=this.pool.acquire();this.telemetry?.spawn(data.id,data.role ?? 'normal',reason,!!e);if(!e)return;
    Object.assign(e,{id:++this.nextId,vx:0,vy:0,moveFrame:Math.floor(Math.random()*(moveSheets.get(data.id)?.frames ?? 1)),data,x,y,centerX:x,centerY:y,offsetX:0,offsetY:0,radius:data.radius,...enemySpawnStats(data,this.difficulty,this.stageSeconds()),damage:data.damage*this.difficulty.enemyDamageMultiplier,xp:data.xp,catchUpXp:0,flash:0,flashCooldown:0,knockX:0,knockY:0,knockTime:0,knockCooldown:0,color:data.color,elite:!!data.role && data.role!=='normal',age:0,state:'chase',stateClock:2+(this.nextId%17)/10,heading:0,cycle:0,ring:false,telegraphId:0});
    const key=texture(this.scene,[`enemy_${data.id}`,`boss_${data.id}`,data.id],'friend');
    stopMove(e.sprite);e.staticKey=key;e.sprite.setData('assetKey',null).setData('flippedAt',undefined);
    bindTexture(this.scene,e.sprite,key).setPosition(x,y).setDisplaySize(enemyDisplayHeight(data),enemyDisplayHeight(data)).setAlpha(1).setVisible(true).setRotation(0).setFlipX(false).clearTint();if(key==='friend')e.sprite.setTint(e.color);
    save.discover(data.id);return e;
  }
  knockback(e:Enemy,x:number,y:number,speed:number):void {
    if(!e.active || speed<=0 || e.knockCooldown>0)return;
    const resistance=e.data.role==='boss'?.05:e.elite?.5:1,dx=e.x-x,dy=e.y-y,d=Math.hypot(dx,dy)||1;
    const impulse=Math.min(420,speed)*resistance;
    e.knockX=dx/d*impulse;e.knockY=dy/d*impulse;e.knockTime=.2;e.knockCooldown=.2;
  }
  reflow():void {for(const e of this.pool.items)if(e.active){const h=enemyDisplayHeight(e.data);this.size(e,h);}}
  private ring(e: Enemy): void {
    const p=e.data.behaviorParams!, gap=(p.ringGapDegrees ?? 100)*Math.PI/180, count=p.ringProjectileCount ?? 10;
    for(let i=0;i<count;i++){const h=this.hazards.acquire();if(!h)break;const a=e.heading+gap/2+(Math.PI*2-gap)*(i+.5)/count,s=(p.ringProjectileSpeed ?? 70)*this.difficulty.enemySpeedMultiplier;Object.assign(h,{x:e.x,y:e.y,vx:Math.cos(a)*s,vy:Math.sin(a)*s,radius:p.ringProjectileRadius ?? 12,life:p.ringProjectileDuration ?? 4,damage:(p.ringProjectileDamage ?? 12)*this.difficulty.enemyDamageMultiplier});h.sprite.setPosition(h.x,h.y).setDisplaySize(h.radius*2,h.radius*2).setTint(0xffda91).setAlpha(.8).setVisible(true);}
  }
  update(dt: number,player: Player,viewRadius: number): void {
    for(const e of this.pool.items)if(e.active){
      e.age+=dt;e.flash=Math.max(0,e.flash-dt);e.flashCooldown=Math.max(0,e.flashCooldown-dt);e.knockCooldown=Math.max(0,e.knockCooldown-dt);let dx=player.x-e.x,dy=player.y-e.y,distance=Math.hypot(dx,dy);
      if(distance>viewRadius*2.5 && !e.elite){const a=this.random()*Math.PI*2;e.x=player.x+Math.cos(a)*viewRadius;e.y=player.y+Math.sin(a)*viewRadius;e.centerX=e.x;e.centerY=e.y;e.offsetX=0;e.offsetY=0;dx=player.x-e.x;dy=player.y-e.y;distance=Math.hypot(dx,dy);}
      const beforeX=e.x,beforeY=e.y;
      const behavior=e.data.behavior ?? 'chase',p=e.data.behaviorParams ?? {};let speed=e.speed;
      if(behavior==='pause_step' && e.age%((p.moveSeconds ?? 2)+(p.restSeconds ?? .7))>(p.moveSeconds ?? 2))speed=0;
      if(behavior==='dash_pause' || behavior==='boss_picnic'){
        e.stateClock-=dt;
        if(e.stateClock<=0){
          if(e.state==='chase'){this.telegraphVersion++;e.state='telegraph';e.stateClock=p.telegraphSeconds ?? 1;e.heading=Math.atan2(dy,dx);e.cycle++;e.ring=behavior==='boss_picnic' && e.hp/e.maxHp<=(p.phaseHpFraction ?? .5) && e.cycle%2===0;e.telegraphId++;audio.sfx('telegraph');}
          else if(e.state==='telegraph'){e.state='dash';e.stateClock=p.dashSeconds ?? .6;if(e.ring)this.ring(e);}
          else if(e.state==='dash'){e.state='rest';e.stateClock=p.restSeconds ?? 1.6;}
          else {e.state='chase';e.stateClock=behavior==='boss_picnic'?Math.max(.1,(p.cycleSeconds ?? 10)-(p.telegraphSeconds ?? 1.4)-(p.dashSeconds ?? 1)-(p.restSeconds ?? 2)):2;}
        }
        if(e.state==='telegraph' || e.state==='rest' || e.state==='dash' && e.ring)speed=0;
        else if(e.state==='dash'){speed=(p.dashSpeed ?? 135)*e.speedMultiplier;dx=Math.cos(e.heading);dy=Math.sin(e.heading);distance=1;}
      }
      if(behavior==='sway_chase'){
        const cx=player.x-e.centerX,cy=player.y-e.centerY,d=Math.hypot(cx,cy)||1;
        e.centerX+=cx/d*speed*dt;e.centerY+=cy/d*speed*dt;
        const offset=(p.amplitudePx ?? 20)*Math.sin(e.age*Math.PI*2/(p.periodSeconds ?? 1.6));e.x=e.centerX-cy/d*offset;e.y=e.centerY+cx/d*offset;
      }else if(distance>.1){e.x+=dx/distance*speed*dt;e.y+=dy/distance*speed*dt;}
      if(e.knockTime>0){
        // A finite linear impulse (at most 42px) never stacks or pushes past a view edge.
        const t=Math.min(dt,e.knockTime),factor=(e.knockTime-t/2)/.2,v=viewport.value.camera;
        const view={left:player.x-v.worldWidth/2,right:player.x+v.worldWidth/2,top:player.y-v.worldHeight/2,bottom:player.y+v.worldHeight/2};
        const nx=e.x+e.knockX*t*factor,ny=e.y+e.knockY*t*factor;
        const x=Math.max(Math.min(e.x,view.left+e.radius),Math.min(Math.max(e.x,view.right-e.radius),nx));
        const y=Math.max(Math.min(e.y,view.top+e.radius),Math.min(Math.max(e.y,view.bottom-e.radius),ny));
        e.centerX+=x-e.x;e.centerY+=y-e.y;e.x=x;e.y=y;e.knockTime=Math.max(0,e.knockTime-t);
        if(!e.knockTime)e.knockX=e.knockY=0;
      }
      e.vx=dt>0?(e.x-beforeX)/dt:0;e.vy=dt>0?(e.y-beforeY)/dt:0;
    }
    this.grid.rebuild(this.pool.items);
    for(const e of this.pool.items)if(e.active){let neighbors=0;this.grid.query(e.x,e.y,e.radius,other=>{
      if(other.id<=e.id || ++neighbors>12)return;let dx=other.x-e.x,dy=other.y-e.y,length=Math.hypot(dx,dy);if(length<.01){dx=e.id%2?1:-1;dy=0;length=1;}
      const push=Math.min(2,Math.max(0,e.radius+other.radius-length)*3*dt);e.x-=dx/length*push;e.y-=dy/length*push;other.x+=dx/length*push;other.y+=dy/length*push;
    });}
    this.grid.rebuild(this.pool.items);
    for(const h of this.hazards.items)if(h.active){h.life-=dt;if(h.life<=0){this.hazards.release(h);continue;}h.x+=h.vx*dt;h.y+=h.vy*dt;h.sprite.setPosition(h.x,h.y);}
  }
  private size(e:Enemy,height=enemyDisplayHeight(e.data)):void {
    const h=height*moveHeightScale(e.sprite,e.data.id);e.sprite.setDisplaySize(h*e.sprite.width/e.sprite.height,h);
  }
  render(): void {
    this.guides.clear();const reduced=save.value.settings.reducedMotion;
    const view=this.scene.cameras.main.worldView;
    for(const e of this.pool.items)if(e.active){
      const margin=enemyDisplayHeight(e.data),visible=e.x>=view.x-margin && e.x<=view.right+margin && e.y>=view.y-margin && e.y<=view.bottom+margin;
      e.sprite.setVisible(visible);
      if(!visible){if(e.sprite.anims.isPlaying)e.sprite.anims.pause();}
      else {
        const moving=Math.hypot(e.vx,e.vy)>.5,hover=moveSheets.get(e.data.id)?.kind==='hover';
        const animated=!reduced && (moving || hover) && playMove(e.sprite,e.data.id,(moving?Math.hypot(e.vx,e.vy):e.speed)/Math.max(1,e.data.speed),e.moveFrame);
        if(animated)e.sprite.setData('assetKey',null);
        else {stopMove(e.sprite);bindTexture(this.scene,e.sprite,e.staticKey);}
        this.size(e);faceMovement(e.sprite,e.data.id,e.vx);
        const bounce=reduced || animated?0:Math.sin(e.age*8+e.id)*2;e.sprite.setPosition(e.x,e.y+bounce).setRotation(0);
        if(e.flash>0){if(save.value.settings.flashes)e.sprite.setTintFill(0xffffff);else e.sprite.setTint(0xffead5);}else if(e.sprite.texture.key==='friend')e.sprite.setTint(e.color);else e.sprite.clearTint();
      }
      if(e.elite){this.guides.lineStyle(2,e.data.role==='boss'?0xffb499:0xffe59c,.8);this.guides.strokeCircle(e.x,e.y,e.radius+6);}
      if(e.state==='telegraph'){
        const p=e.data.behaviorParams ?? {},length=(p.dashSpeed ?? 135)*e.speedMultiplier*(p.dashSeconds ?? .6), spread=(p.ringGapDegrees ?? 100)*Math.PI/360;
        this.guides.lineStyle(10,0xffd575,.9);
        if(e.ring){this.guides.beginPath();this.guides.arc(e.x,e.y,100,e.heading+spread,e.heading+Math.PI*2-spread);this.guides.strokePath();}
        else {const x=e.x+Math.cos(e.heading)*length,y=e.y+Math.sin(e.heading)*length;
          this.guides.lineBetween(e.x,e.y,x,y);this.guides.fillStyle(0xffd575,.95);this.guides.fillTriangle(x,y,x-Math.cos(e.heading-.5)*38,y-Math.sin(e.heading-.5)*38,x-Math.cos(e.heading+.5)*38,y-Math.sin(e.heading+.5)*38);}
      }
    }
  }
}
