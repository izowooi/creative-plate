import Phaser from 'phaser';
import { Pool } from './Pool';
import type { Player } from './Entities';
export type PickupKind = 'heal' | 'magnet' | 'bomb' | 'chest';
interface Pickup { active: boolean; x: number; y: number; kind: PickupKind; sprite: Phaser.GameObjects.Text }
const icons: Record<PickupKind, string> = { heal: '♥', magnet: 'U', bomb: '✦', chest: '▣' };
export class Pickups {
  readonly pool: Pool<Pickup>;
  constructor(scene: Phaser.Scene, private collect: (kind: PickupKind) => void) {
    this.pool = new Pool<Pickup>(64, () => ({ active: false, x: 0, y: 0, kind: 'heal', sprite: scene.add.text(0, 0, '', { fontSize: '26px', color: '#fff4a8', backgroundColor: '#315659' }).setOrigin(0.5).setDepth(2).setVisible(false) }), p => p.sprite.setVisible(false));
  }
  drop(kind: PickupKind, x: number, y: number): void { const p = this.pool.acquire(); if (p) { Object.assign(p, { kind, x, y }); p.sprite.setText(icons[kind]).setPosition(x, y).setVisible(true); } }
  update(player: Player): void { for (const p of this.pool.items) if (p.active && Math.hypot(p.x - player.x, p.y - player.y) < player.radius + 22) { const kind = p.kind; this.pool.release(p); this.collect(kind); } }
}
