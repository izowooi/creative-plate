import type { Telemetry } from './Telemetry';
import type { Difficulty, GameData } from '../data/schema';
import { Enemies, type Enemy, type Player } from './Entities';
export class Spawner {
  telemetry?:Telemetry;
  private clock=0; private fired=new Set<string>(); eventLabel=''; stopped=false;
  constructor(private data: GameData,private enemies: Enemies,private difficulty: Difficulty=enemies.difficulty, private random:()=>number=()=>Math.random()) {}
  spawn(player: Player,width: number,height: number,id?: string,reason='debug'): Enemy | undefined {
    const a=this.random()*Math.PI*2,r=Math.hypot(width,height)/2+90+this.random()*100;
    return this.enemies.spawn(this.data.enemies.find(e=>e.id===id) ?? this.data.enemies[0],player.x+Math.cos(a)*r,player.y+Math.sin(a)*r,reason);
  }
  update(dt: number,time: number,player: Player,width: number,height: number): void {
    const wave=[...this.data.waves].reverse().find(w=>w.minute*60<=time) ?? this.data.waves[0];this.clock-=dt;
    const cap=this.data.config.earlySoftCap;
    const initial=cap?(typeof cap.maxAlive==='number'?cap.maxAlive:cap.maxAlive[this.difficulty.id] ?? cap.maxAlive.default):this.data.config.maxEnemies;
    const release=cap?.releaseUntilSeconds ?? cap?.untilSeconds ?? 0;
    const early=cap && time<release;
    const progress=cap && release>cap.untilSeconds?Math.max(0,Math.min(1,(time-cap.untilSeconds)/(release-cap.untilSeconds))):0;
    const limit=Math.floor(initial+(this.data.config.maxEnemies-initial)*progress+1e-8);
    const normalAlive=early?this.enemies.pool.items.filter(e=>e.active && (e.data.role ?? 'normal')==='normal').length:0;
    const boost=this.difficulty.minAliveBoost,minAliveScale=boost && time>=boost.fromSeconds && time<boost.untilSeconds?boost.multiplier:1;
    if(!this.stopped && !wave.stopNormalSpawns && (!early || normalAlive<limit) && this.clock<=0){
      this.clock=wave.interval;const deficit=Math.max(0,Math.round(wave.minAlive*minAliveScale*this.difficulty.spawnMultiplier)-this.enemies.pool.count),count=Math.min(24,Math.max(1,Math.round(wave.batch*this.difficulty.spawnMultiplier),deficit));
      const budget=early?Math.min(count,limit-normalAlive):count;
      const entries=Object.entries(wave.weights).filter(([id,n])=>n>0 && this.data.enemies.find(e=>e.id===id)?.role!=='boss' && this.data.enemies.find(e=>e.id===id)?.role!=='elite'),total=entries.reduce((s,[,n])=>s+n,0);
      if(total>0)for(let i=0;i<budget;i++){let roll=this.random()*total,id=entries[0][0];for(const [key,weight]of entries){roll-=weight;if(roll<0){id=key;break;}}this.spawn(player,width,height,id,i<Math.round(wave.batch*this.difficulty.spawnMultiplier)?'timer':'minimumTopUp');}
    }
    for(const w of this.data.waves)for(const [index,event]of(w.events ?? []).entries()){
      const key=`${w.minute}:${index}`;if(event.kind==='boss')continue;
      if(time>=event.at && !this.fired.has(key)){const e=this.spawn(player,width,height,event.enemyId,'event');if(e){this.fired.add(key);this.eventLabel='특별한 친구 등장! 상자를 찾아보세요';}}
    }
  }
}
