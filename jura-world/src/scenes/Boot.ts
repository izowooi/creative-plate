import Phaser from 'phaser';
import { data } from '../data';
export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload(): void {
    const files = import.meta.glob('/public/assets/characters/*/base.png');
    for (const c of data.characters) if (`/public/assets/characters/${c.id}/base.png` in files) this.load.image(`character-${c.id}`, `/assets/characters/${c.id}/base.png`);
  }
  create(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff); g.fillCircle(20, 21, 17); g.fillCircle(10, 7, 7); g.fillCircle(30, 7, 7);
    g.fillStyle(0x213b42); g.fillCircle(14, 20, 2); g.fillCircle(26, 20, 2); g.fillRoundedRect(17, 26, 6, 3, 2); g.generateTexture('friend', 40, 40); g.clear();
    g.fillStyle(0xffffff); g.fillCircle(16, 16, 14); g.lineStyle(2, 0xffffff, 0.5); g.strokeCircle(16, 16, 15); g.generateTexture('orb', 32, 32); g.clear();
    g.fillStyle(0x8ce8da); g.fillPoints([{x:8,y:0},{x:16,y:8},{x:8,y:16},{x:0,y:8}], true); g.generateTexture('gem', 16, 16); g.clear();
    g.fillStyle(0xffe69b); const points: {x:number;y:number}[] = [];
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 5 : 11; points.push({x:12+Math.cos(a)*r,y:12+Math.sin(a)*r}); }
    g.fillPoints(points, true); g.generateTexture('star', 24, 24); g.clear();
    g.fillStyle(0x23464a); g.fillRect(0, 0, 96, 96); g.lineStyle(1, 0x2b5053); g.strokeRect(0, 0, 96, 96);
    g.fillStyle(0x31575a); g.fillCircle(24, 25, 2); g.fillCircle(73, 72, 2); g.generateTexture('floor', 96, 96); g.destroy();
    this.scene.start('Title');
  }
}
