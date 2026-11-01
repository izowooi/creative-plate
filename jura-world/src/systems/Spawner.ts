import { enemySpawnStats } from './Stats';
import type { Telemetry } from './Telemetry';
import type { Difficulty, GameData } from '../data/schema';
import { enemyDisplayHeight, Enemies, type Enemy, type Player } from './Entities';
export class Spawner {
  telemetry?:Telemetry;
  private firstEliteSpawned=false;
  private stageSeconds=0;private clock=0; private fired=new Set<string>(); eventLabel=''; stopped=false; densityMultiplier=1;
  constructor(private data: GameData,private enemies: Enemies,private difficulty: Difficulty=enemies.difficulty, private random:()=>number=()=>Math.random(),private playerLevel:()=>number=()=>Infinity) {}
  spawn(player: Player,width: number,height: number,id?: string,reason='debug'): Enemy | undefined {
    const a=this.random()*Math.PI*2,roll=this.random();
    const enemy=this.data.enemies.find(e=>e.id===id) ?? this.data.enemies[0];
    const first=enemy.role==='elite' && !this.firstEliteSpawned?this.data.config.firstElite:undefined;
    const speed=enemySpawnStats(enemy,this.difficulty,this.stageSeconds).speed,er=Math.max(enemy.radius,enemyDisplayHeight(enemy)/2),m=er+Math.max(64,speed);
    const dx=Math.cos(a),dy=Math.sin(a),edge=Math.min((width/2+m)/Math.max(1e-12,Math.abs(dx)),(height/2+m)/Math.max(1e-12,Math.abs(dy)));
    let r=edge+roll*speed*.5,x=dx*r,y=dy*r;
    if(first){
      const halfW=Math.max(0,width/2-48),halfH=Math.max(0,height/2-48);
      r=Math.min(first.spawnDistance[0]+roll*(first.spawnDistance[1]-first.spawnDistance[0]),Math.hypot(halfW,halfH));
      // Preserve the sampled quadrant and distance while keeping the sprite inside the view.
      y=Math.sign(Math.sin(a))*Math.min(Math.abs(Math.sin(a)*r),halfH);
      x=Math.sign(Math.cos(a))*Math.sqrt(Math.max(0,r*r-y*y));
      if(Math.abs(x)>halfW){x=Math.sign(x)*halfW;y=Math.sign(Math.sin(a))*Math.sqrt(Math.max(0,r*r-x*x));}
    }
    const spawned=this.enemies.spawn(enemy,player.x+x,player.y+y,reason);
    if(spawned && enemy.role==='elite'){
      if(first){spawned.hp*=first.hpMultiplier;spawned.maxHp*=first.hpMultiplier;
        const catchUp=first.catchUpXp;
        if(catchUp && this.difficulty.id===catchUp.difficultyId && this.playerLevel()<catchUp.belowLevel)spawned.catchUpXp=catchUp.bonus;
      }
      this.firstEliteSpawned=true;
    }
    return spawned;
  }
  update(dt: number,time: number,player: Player,width: number,height: number): void {
    this.stageSeconds=time;const wave=[...this.data.waves].reverse().find(w=>w.minute*60<=time) ?? this.data.waves[0];this.clock-=dt;
    const cap=this.data.config.earlySoftCap;
    const initial=cap?(typeof cap.maxAlive==='number'?cap.maxAlive:cap.maxAlive[this.difficulty.id] ?? cap.maxAlive.default):this.data.config.maxEnemies;
    const release=cap?.releaseUntilSeconds ?? cap?.untilSeconds ?? 0;
    const early=cap && time<release;
    const progress=cap && release>cap.untilSeconds?Math.max(0,Math.min(1,(time-cap.untilSeconds)/(release-cap.untilSeconds))):0;
    const limit=Math.min(this.enemies.pool.capacity,Math.floor((initial+(this.enemies.pool.capacity-initial)*progress)*this.densityMultiplier+1e-8));
    const normalAlive=early?this.enemies.pool.items.filter(e=>e.active && (e.data.role ?? 'normal')==='normal').length:0;
    const boost=this.difficulty.minAliveBoost,minAliveScale=boost && time>=boost.fromSeconds && time<boost.untilSeconds?boost.multiplier:1;
    if(!this.stopped && !wave.stopNormalSpawns && (!early || normalAlive<limit) && this.clock<=0){
      this.clock=wave.interval;const deficit=Math.max(0,Math.round(wave.minAlive*minAliveScale*this.difficulty.spawnMultiplier*this.densityMultiplier)-this.enemies.pool.count),count=Math.min(time>=300?(this.data.config.lateSpawnBatch ?? 24):24,Math.max(1,Math.round(wave.batch*this.difficulty.spawnMultiplier*this.densityMultiplier),deficit));
      const budget=early?Math.min(count,limit-normalAlive):count;
      const entries=Object.entries(wave.weights).filter(([id,n])=>n>0 && this.data.enemies.find(e=>e.id===id)?.role!=='boss' && this.data.enemies.find(e=>e.id===id)?.role!=='elite'),total=entries.reduce((s,[,n])=>s+n,0);
      if(total>0)for(let i=0;i<budget;i++){let roll=this.random()*total,id=entries[0][0];for(const [key,weight]of entries){roll-=weight;if(roll<0){id=key;break;}}this.spawn(player,width,height,id,i<Math.round(wave.batch*this.difficulty.spawnMultiplier*this.densityMultiplier)?'timer':'minimumTopUp');}
    }
    for(const w of this.data.waves)for(const [index,event]of(w.events ?? []).entries()){
      const key=`${w.minute}:${index}`;if(event.kind==='boss')continue;
      if(time>=event.at && !this.fired.has(key)){const e=this.spawn(player,width,height,event.enemyId,'event');if(e){this.fired.add(key);this.eventLabel='특별한 친구 등장! 상자를 찾아보세요';}}
    }
  }
}
