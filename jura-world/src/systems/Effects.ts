import Phaser from 'phaser';
import { Pool } from './Pool';
interface Effect { active: boolean; visual: Phaser.GameObjects.Image | Phaser.GameObjects.Text; age: number; life: number; x: number; y: number; vx: number; vy: number }
export class Effects {
  private numbers: Pool<Effect>;
  private stars: Pool<Effect>;
  constructor(scene: Phaser.Scene) {
    const make = (star: boolean): Effect => ({ active: false, visual: (star ? scene.add.image(0, 0, 'star') : scene.add.text(0, 0, '', { fontFamily: 'sans-serif', fontSize: '15px', color: '#ffffff', stroke: '#243c42', strokeThickness: 3 })).setDepth(20).setVisible(false), age: 0, life: 0.6, x: 0, y: 0, vx: 0, vy: 0 });
    this.numbers = new Pool(120, () => make(false), e => e.visual.setVisible(false));
    this.stars = new Pool(180, () => make(true), e => e.visual.setVisible(false));
  }
  damage(x: number, y: number, amount: number): void {
    const e = this.numbers.acquire(); if (!e) return;
    Object.assign(e, { x, y, age: 0, vx: 0, vy: -40 });
    (e.visual as Phaser.GameObjects.Text).setText(`${Math.round(amount)}`); e.visual.setPosition(x, y).setAlpha(1).setVisible(true);
  }
  pop(x: number, y: number): void {
    for (let i = 0; i < 4; i++) {
      const e = this.stars.acquire(); if (!e) break;
      const a = Math.random() * Math.PI * 2;
      Object.assign(e, { x, y, age: 0, vx: Math.cos(a) * 75, vy: Math.sin(a) * 75 - 20 });
      e.visual.setPosition(x, y).setAlpha(1).setVisible(true).setScale(0.6);
    }
  }
  update(dt: number): void {
    for (const pool of [this.numbers, this.stars]) for (const e of pool.items) if (e.active) {
      e.age += dt; if (e.age >= e.life) { pool.release(e); continue; }
      e.x += e.vx * dt; e.y += e.vy * dt; e.visual.setPosition(e.x, e.y).setAlpha(1 - e.age / e.life);
    }
  }
}
