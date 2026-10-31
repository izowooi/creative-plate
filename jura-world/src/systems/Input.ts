import Phaser from 'phaser';
import { viewport } from '../viewport';
import { save } from '../store';
export function touchSettings(mode=viewport.value.mode){const s=save.value.settings;return {...s,stickHand:mode==='phone-portrait'?s.stickPortraitHand:s.stickLandscapeHand,stickSize:mode==='phone-portrait'?s.stickPortraitSize:s.stickLandscapeSize};}
export const stickDimensions={small:{base:96,handle:40,radius:28},normal:{base:112,handle:44,radius:34},large:{base:128,handle:48,radius:40}};
export class MovementInput {
  private keys:Record<string,Phaser.Input.Keyboard.Key>;
  private pointerId=-1;private origin=new Phaser.Math.Vector2();private touch=new Phaser.Math.Vector2();private center=new Phaser.Math.Vector2();
  private visual=document.createElement('div');private knob=document.createElement('div');private owner:'keyboard'|'pointer'='keyboard';
  readonly direction=new Phaser.Math.Vector2();readonly facing=new Phaser.Math.Vector2(0,1);
  constructor(private scene:Phaser.Scene){
    this.keys=scene.input.keyboard!.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT') as Record<string,Phaser.Input.Keyboard.Key>;
    this.visual.className='joystick';this.knob.className='joystick-knob';this.visual.append(this.knob);document.querySelector('#ui')!.append(this.visual);
    scene.game.canvas.addEventListener('pointerdown',this.down);window.addEventListener('pointermove',this.move);window.addEventListener('pointerup',this.up);window.addEventListener('pointercancel',this.up);
    scene.game.canvas.addEventListener('pointerleave',this.cancel);window.addEventListener('blur',this.cancel);viewport.addEventListener('interrupt',this.cancel);
    document.addEventListener('keydown',this.key);scene.events.on('pause',this.cancel);scene.events.once('shutdown',()=>this.destroy());
  }
  private key=(e:KeyboardEvent)=>{if(['w','a','s','d','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key.toLowerCase().length===1?e.key.toLowerCase():e.key))this.owner='keyboard';};
  private down=(e:PointerEvent)=>{
    if(!this.scene.scene.isActive() || viewport.settling || this.pointerId!==-1)return;
    const v=viewport.value,s=touchSettings();if(v.mode==='desktop' && e.pointerType==='mouse')return;
    const x=e.clientX-v.left,y=e.clientY-v.top,p=v.padding,l=v.safe.left+p,r=v.width-v.safe.right-p,t=v.safe.top+p,b=v.height-v.safe.bottom-p;
    if(x<l || x>r || y<t || y>b)return;
    if(v.mode==='phone-portrait'){if(y<b-(b-t)/3)return;}
    else if(y<b-(b-t)*.55 || (s.stickHand==='left'?x>l+(r-l)*.44:x<r-(r-l)*.44))return;
    const blocked=Array.from(document.querySelectorAll<HTMLElement>('.hud button')).some(button=>{const q=button.getBoundingClientRect();return !button.hidden && x+v.left>=q.left-8 && x+v.left<=q.right+8 && y+v.top>=q.top-8 && y+v.top<=q.bottom+8;});if(blocked)return;
    const d=stickDimensions[s.stickSize],margin=d.base/2+12;
    let cx=x,cy=y;
    if(s.stickMode==='fixed'){
      const portrait=v.mode==='phone-portrait',fx=portrait?s.stickPortraitX:s.stickLandscapeX,fy=portrait?s.stickPortraitY:s.stickLandscapeY;
      cx=l+margin+((r-l)*.44-margin*2)* (s.stickHand==='left'?fx:1-fx)+(s.stickHand==='right'?(r-l)*.56:0);cy=b-margin-((b-t)* (portrait?1/3:.55)-margin)* (1-fy);
    }
    this.center.set(Phaser.Math.Clamp(cx,l+margin,r-margin),Phaser.Math.Clamp(cy,t+margin,b-margin));
    for(const button of Array.from(document.querySelectorAll<HTMLElement>('.hud-bottom button'))){
      if(!button.getClientRects().length)continue;const q=button.getBoundingClientRect(),radius=d.base/2;
      if(this.center.x+radius>q.left-v.left-8 && this.center.x-radius<q.right-v.left+8 && this.center.y+radius>q.top-v.top-8 && this.center.y-radius<q.bottom-v.top+8){
        const left=q.left-v.left-radius-8,right=q.right-v.left+radius+8;
        if(left>=l+margin)this.center.x=left;else if(right<=r-margin)this.center.x=right;else this.center.y=Math.max(t+margin,q.top-v.top-radius-8);
      }
    }
    this.pointerId=e.pointerId;this.origin.set(x,y);this.touch.set(0,0);this.owner='pointer';this.direction.set(0,0);
    this.visual.style.cssText=`display:${s.stickVisible?'block':'none'};left:${this.center.x}px;top:${this.center.y}px;width:${d.base}px;height:${d.base}px;--handle:${d.handle}px;--stick-opacity:${s.stickOpacity}`;this.knob.style.transform='translate(-50%,-50%)';
    e.preventDefault();
  };
  private move=(e:PointerEvent)=>{
    if(e.pointerId!==this.pointerId)return;
    const d=stickDimensions[touchSettings().stickSize];this.touch.set(e.clientX-viewport.value.left-this.origin.x,e.clientY-viewport.value.top-this.origin.y).limit(d.radius);this.owner='pointer';
    this.knob.style.transform=`translate(calc(-50% + ${this.touch.x}px),calc(-50% + ${this.touch.y}px))`;
  };
  private up=(e:PointerEvent)=>{if(e.pointerId===this.pointerId)this.reset();};private cancel=()=>this.reset();
  reset():void{this.pointerId=-1;this.touch.set(0,0);this.direction.set(0,0);this.visual.style.display='none';this.scene.input.keyboard?.resetKeys();}
  reflow():void{
    if(this.pointerId===-1)return;const v=viewport.value,margin=stickDimensions[touchSettings().stickSize].base/2+12;
    this.center.set(Phaser.Math.Clamp(this.center.x,v.safe.left+v.padding+margin,v.width-v.safe.right-v.padding-margin),Phaser.Math.Clamp(this.center.y,v.safe.top+v.padding+margin,v.height-v.safe.bottom-v.padding-margin));this.visual.style.left=`${this.center.x}px`;this.visual.style.top=`${this.center.y}px`;
  }
  update():void{
    const k=this.keys;this.direction.set(0,0);
    if(this.owner==='pointer' && this.pointerId!==-1){const length=this.touch.length(),a=Phaser.Math.Clamp((length/stickDimensions[touchSettings().stickSize].radius-.12)/.88,0,1);if(length)this.direction.copy(this.touch).scale(a/length);}
    else this.direction.set(Number(k.D.isDown||k.RIGHT.isDown)-Number(k.A.isDown||k.LEFT.isDown),Number(k.S.isDown||k.DOWN.isDown)-Number(k.W.isDown||k.UP.isDown)).limit(1);
    if(this.direction.lengthSq()>.01)this.facing.copy(this.direction).normalize();
  }
  private destroy(){this.visual.remove();this.scene.game.canvas.removeEventListener('pointerdown',this.down);window.removeEventListener('pointermove',this.move);window.removeEventListener('pointerup',this.up);window.removeEventListener('pointercancel',this.up);this.scene.game.canvas.removeEventListener('pointerleave',this.cancel);window.removeEventListener('blur',this.cancel);viewport.removeEventListener('interrupt',this.cancel);document.removeEventListener('keydown',this.key);this.scene.events.off('pause',this.cancel);}
}
