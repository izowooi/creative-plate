import Phaser from 'phaser';
import { assetLoad, finishAssetLoad, loadAssets, preloadUiIcons } from '../systems/Assets';
import { createMoveAnimations } from '../systems/MoveAnimations';
import { packPlayAtlas } from '../systems/Atlas';
import { audio } from '../systems/Audio';
import { firstScreenShown } from '../ui';
export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }
  create(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff); g.fillCircle(20, 21, 17); g.fillCircle(10, 7, 7); g.fillCircle(30, 7, 7);
    g.fillStyle(0x213b42); g.fillCircle(14, 20, 2); g.fillCircle(26, 20, 2); g.fillRoundedRect(17, 26, 6, 3, 2); g.generateTexture('friend', 40, 40); g.clear();
    g.fillStyle(0xffffff); g.fillCircle(16, 16, 14); g.lineStyle(2, 0xffffff, 0.5); g.strokeCircle(16, 16, 15); g.generateTexture('orb', 32, 32); g.clear();
    g.fillStyle(0xffc9dc); g.fillCircle(7, 8, 6); g.fillCircle(17, 8, 6); g.fillTriangle(1,10,23,10,12,24); g.generateTexture('heart',24,24); g.clear();
    g.fillStyle(0xffffff); g.fillCircle(12,12,10); g.fillCircle(5,17,5); g.generateTexture('smoke',24,24); g.clear();
    g.fillStyle(0x8ce8da); g.fillPoints([{x:8,y:0},{x:16,y:8},{x:8,y:16},{x:0,y:8}], true); g.fillStyle(0x25444b); g.fillCircle(8,8,2); g.generateTexture('gem', 16, 16); g.clear();
    g.fillStyle(0xffe69b); g.fillRoundedRect(0,0,18,18,5); g.fillStyle(0x25444b); g.fillCircle(6,9,2); g.fillCircle(12,9,2); g.generateTexture('gem2',18,18); g.clear();
    g.fillStyle(0xffb6d2); for(let i=0;i<6;i++){const a=i*Math.PI/3;g.fillCircle(11+Math.cos(a)*6,11+Math.sin(a)*6,5);} g.fillStyle(0x25444b);g.fillCircle(7,10,1.5);g.fillCircle(11,13,1.5);g.fillCircle(15,10,1.5);g.generateTexture('gem3',22,22);g.clear();
    g.fillStyle(0xffe69b); const points: {x:number;y:number}[] = [];
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, r = i % 2 ? 5 : 11; points.push({x:12+Math.cos(a)*r,y:12+Math.sin(a)*r}); }
    g.fillPoints(points, true); g.generateTexture('star', 24, 24); g.clear();
    g.fillStyle(0x23464a); g.fillRect(0, 0, 96, 96); g.lineStyle(1, 0x2b5053); g.strokeRect(0, 0, 96, 96);
    g.fillStyle(0x31575a); g.fillCircle(24, 25, 2); g.fillCircle(73, 72, 2); g.generateTexture('floor', 96, 96); g.destroy();
    audio.attach(this.game);
    // Boot stays alive as the background loader; Title must not wait for 200+ play assets.
    this.scene.launch('Title');
    loadAssets(this);
    this.load.on('progress',(value:number)=>{assetLoad.progress=Math.min(0.99,value);});
    this.load.on('filecomplete-audio-bgm_title',()=>audio.refresh());
    this.load.once('complete',()=>{
      createMoveAnimations(this);
      packPlayAtlas(this);
      void preloadUiIcons().finally(()=>{finishAssetLoad();this.scene.sleep();});
    });
    void firstScreenShown.then(()=>this.load.start());
  }
}
