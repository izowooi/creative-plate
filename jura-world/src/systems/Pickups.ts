import type { Telemetry } from './Telemetry';
import Phaser from 'phaser';
import { Pool } from './Pool';
import type { Player } from './Entities';
import { bindTexture } from './Atlas';
import { texture } from './Assets';
export type PickupKind='heal'|'magnet'|'bomb'|'chest'|'coin';
interface Pickup {active:boolean;x:number;y:number;kind:PickupKind;value:number;bornAt:number;sprite:Phaser.GameObjects.Image;label:Phaser.GameObjects.Text}
const icons:Record<PickupKind,string>={heal:'♥',magnet:'U',bomb:'✦',chest:'▣',coin:'✿'};
export class Pickups {
  telemetry?:Telemetry;
  private clock=0;
  readonly pool:Pool<Pickup>;readonly pending:{kind:PickupKind;x:number;y:number;value:number;bornAt:number}[]=[];
  constructor(private scene:Phaser.Scene,private collect:(kind:PickupKind,value:number)=>boolean){
    this.pool=new Pool<Pickup>(96,()=>({active:false,x:0,y:0,kind:'heal',value:1,bornAt:0,sprite:scene.add.image(0,0,'orb').setDepth(2).setVisible(false),label:scene.add.text(0,0,'',{fontSize:'24px',color:'#fff4a8',stroke:'#315659',strokeThickness:4}).setOrigin(.5).setDepth(2).setVisible(false)}),p=>{p.sprite.setVisible(false);p.label.setVisible(false);});
  }
  drop(kind:PickupKind,x:number,y:number,value=1,reserved=false,bornAt=this.clock):void{
    if(kind==='chest' && !reserved){this.telemetry?.inc('chests.spawned');this.telemetry?.event('chestSpawn');}
    const p=this.pool.acquire();if(!p){const coin=kind==='coin'?this.pool.items.find(p=>p.active && p.kind==='coin'):undefined;if(coin)coin.value+=value;else this.pending.push({kind,x,y,value,bornAt});return;}
    Object.assign(p,{kind,x,y,value,bornAt});const key=texture(this.scene,[`pickup_${kind}`,kind==='heal'?'pickup_sandwich':kind==='bomb'?'pickup_balloon':`pickup_${kind}`],'orb');bindTexture(this.scene,p.sprite,key).setPosition(x,y).setDisplaySize(kind==='coin'?18:kind==='heal'?28:kind==='chest'?36:32,kind==='coin'?18:kind==='heal'?28:kind==='chest'?36:32).setVisible(key!=='orb');p.label.setText(icons[kind]).setPosition(x,y).setVisible(key==='orb');
  }
  update(player:Player,dt=0):void{
    this.clock+=dt;
    while(this.pending.length && this.pool.count<this.pool.capacity){const p=this.pending.shift()!;this.drop(p.kind,p.x,p.y,p.value,true,p.bornAt);}
    for(const p of this.pool.items)if(p.active){
      const dx=player.x-p.x,dy=player.y-p.y,distance=Math.hypot(dx,dy);
      if(p.kind==='chest' && distance>0){
        const movingSeconds=Math.min(dt,Math.max(0,this.clock-p.bornAt-6));
        const move=Math.min(distance,60*movingSeconds);
        p.x+=dx/distance*move;p.y+=dy/distance*move;
        p.sprite.setPosition(p.x,p.y);p.label.setPosition(p.x,p.y);
      }
      if(Math.hypot(p.x-player.x,p.y-player.y)<player.radius+22 && this.collect(p.kind,p.value)){
        this.pool.release(p);if(p.kind==='chest')break;
      }
    }
  }
  directions(player:Player,width:number,height:number):{kind:PickupKind;angle:number}[]{
    return this.pool.items.filter(p=>p.active && p.kind!=='coin' && (Math.abs(p.x-player.x)>width/2-40 || Math.abs(p.y-player.y)>height/2-40)).slice(0,6).map(p=>({kind:p.kind,angle:Math.atan2(p.y-player.y,p.x-player.x)}));
  }
}
