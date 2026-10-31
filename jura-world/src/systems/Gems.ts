import type { Telemetry } from './Telemetry';
import Phaser from 'phaser';
import { bindTexture } from './Atlas';
import { texture } from './Assets';
import { Pool } from './Pool';
import type { Player } from './Entities';
import type { Config } from '../data/schema';
interface Gem { active: boolean; x: number; y: number; value: number; order: number; attracted: boolean; batch?: number; sprite: Phaser.GameObjects.Image }
export class Gems {
  telemetry?:Telemetry;
  readonly pool: Pool<Gem>;
  private nextOrder = 0; private mergeClock = 0; private nextBatch = 0; private localBatch?:number; private batches = new Set<number>(); rawDropped=0; rawCollected=0; modifiedCollected=0;
  constructor(private scene: Phaser.Scene, capacity: number, private onCollect: (xp: number, batch?:number) => void, private xpMultiplier=1, private endBatch:(batch:number)=>void=()=>{}) {
    this.pool = new Pool<Gem>(capacity, () => ({ active: false, x: 0, y: 0, value: 0, order: 0, attracted: false, sprite: scene.add.image(0, 0, 'gem').setDepth(1).setVisible(false) }), g => g.sprite.setVisible(false));
  }
  drop(x: number, y: number, value: number,source='normal'): void {
    this.rawDropped+=value;this.telemetry?.inc('xp.rawGenerated',value);this.telemetry?.inc(`xp.bySource.${source}`,value);
    const g = this.pool.acquire();
    if (!g) {
      let closest: Gem | undefined, distance = Infinity;
      for (const item of this.pool.items) if (item.active) { const d = (item.x - x) ** 2 + (item.y - y) ** 2; if (d < distance) { closest = item; distance = d; } }
      if (closest) closest.value += value;
      return;
    }
    Object.assign(g, { x, y, value, order:++this.nextOrder, attracted: false, batch:undefined }); g.sprite.setPosition(x, y).setDisplaySize(value<3?14:value<10?18:24,value<3?14:value<10?18:24).setVisible(true);
  }
  attractAll(): void {
    const batch=++this.nextBatch;this.batches.add(batch);
    for (const g of this.pool.items) if (g.active) { g.attracted=true;g.batch ??=batch; }
  }
  update(dt: number, p: Player, width: number, height: number, collectionRadius=p.stats.magnet, drift?: Config['earlyGemDrift'], difficultyId='default'): void {
    const driftRadius=drift?(typeof drift.radius==='number'?drift.radius:drift.radius[difficultyId] ?? drift.radius.default):0;
    const collected=new Map<number|undefined,number>();
    // Pool slots are recycled; creation order keeps older blocks first after reuse.
    const blocks=drift?this.pool.items.filter(g=>g.active).sort((a,b)=>a.order-b.order):this.pool.items;
    for (const g of blocks) if (g.active) {
      const dx = p.x - g.x, dy = p.y - g.y, distance = Math.hypot(dx, dy);
      if (distance <= collectionRadius && !g.attracted) {
        this.localBatch ??=++this.nextBatch;this.batches.add(this.localBatch);
        g.attracted=true;g.batch=this.localBatch;
      }
      if (g.attracted) {
        const move = Math.min(distance, (320 + distance * 2) * dt);
        if (distance > 0) { g.x += dx / distance * move; g.y += dy / distance * move; }
        if (distance - move <= p.radius + 6) { const xp = g.value; this.pool.release(g); this.rawCollected+=xp;this.telemetry?.event('firstXp',{},true);this.telemetry?.inc('xp.rawAbsorbed',xp);this.telemetry?.inc('xp.modifiedAbsorbed',xp*p.stats.growth*this.xpMultiplier); this.modifiedCollected+=xp*p.stats.growth*this.xpMultiplier; collected.set(g.batch,(collected.get(g.batch) ?? 0)+xp*p.stats.growth*this.xpMultiplier); continue; }
      }
      if (!g.attracted && drift && distance<=driftRadius && distance>0) {
        const move=Math.min(distance,drift.speed*dt);
        g.x+=dx/distance*move;g.y+=dy/distance*move;
      }
      const tier=g.value<3?1:g.value<10?2:3; bindTexture(this.scene,g.sprite,texture(this.scene,[tier===1?'pickup_xp_small':tier===2?'pickup_xp_medium':'pickup_xp_large',`pickup_block_${tier}`,`block_${tier}`],tier===1?'gem':`gem${tier}`));
      g.sprite.setPosition(g.x, g.y).setDisplaySize(tier===1?14:tier===2?18:24,tier===1?14:tier===2?18:24);
    }
    for(const [batch,xp] of collected)this.onCollect(xp,batch);
    const activeBatches=new Set(this.pool.items.filter(g=>g.active).map(g=>g.batch));
    for(const batch of this.batches)if(!activeBatches.has(batch)){this.endBatch(batch);this.batches.delete(batch);if(this.localBatch===batch)this.localBatch=undefined;}
    this.mergeClock += dt;
    if (this.mergeClock < 1) return;
    this.mergeClock = 0;
    const cells = new Map<string, Gem>();
    for (const g of this.pool.items) if (g.active && !g.attracted && (Math.abs(g.x - p.x) > width / 2 + 80 || Math.abs(g.y - p.y) > height / 2 + 80)) {
      const key = `${Math.floor(g.x / 192)},${Math.floor(g.y / 192)}`, anchor = cells.get(key);
      if (anchor) { anchor.value += g.value; anchor.order=Math.min(anchor.order,g.order); this.pool.release(g); } else cells.set(key, g);
    }
  }
}
