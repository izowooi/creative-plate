import type { GameScene } from '../scenes/Game';

export function steerAutopilot(g:GameScene):void {
  const p=g.player,enemies=g.enemies.pool.items.filter(e=>e.active),boss=enemies.find(e=>e.data.role==='boss');
  const pickups=[...g.pickups.pool.items.filter(e=>e.active && (e.kind==='chest' && !g.storedChest || e.kind==='heal' && p.hp<p.stats.maxHp*.75)),...g.gems.pool.items.filter(e=>e.active)];
  const target=pickups.sort((a,b)=>Math.hypot(a.x-p.x,a.y-p.y)-Math.hypot(b.x-p.x,b.y-p.y))[0] ?? boss;
  let best=-Infinity,bx=0,by=0;
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8,x=Math.cos(a),y=Math.sin(a),nx=p.x+x*65,ny=p.y+y*65;
    let score=target?(Math.hypot(target.x-p.x,target.y-p.y)-Math.hypot(target.x-nx,target.y-ny))*.8:Math.cos(a-g.simulationTime*.2)*12;
    for(const e of enemies){const distance=Math.hypot(nx-e.x,ny-e.y)-e.radius-p.radius;if(distance<100)score-=Math.max(0,100-distance)*1.7;if(distance<10)score-=400;}
    for(const h of g.enemies.hazards.items)if(h.active && Math.hypot(nx-h.x,ny-h.y)<h.radius+50)score-=150;
    if(score>best){best=score;bx=x;by=y;}
  }
  g.movement.direction.set(bx,by);g.movement.facing.set(bx,by);
}
