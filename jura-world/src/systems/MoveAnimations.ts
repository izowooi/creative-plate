import type Phaser from 'phaser';

export interface MoveSheet {
  id: string; key: string; path: string; frameWidth: number; frameHeight: number;
  frames: number; columns: number; facing: 'left'|'right'|'front'; kind: 'walk'|'hover';
  heightScale: number;
}
const manifests=import.meta.glob('/public/assets/anim/anim.json',{eager:true,import:'default'});
export const moveSheets=new Map<string,MoveSheet>();
const raw=Object.values(manifests)[0];
if(raw && typeof raw==='object')for(const [id,value]of Object.entries(raw)){
  if(!/^[\w-]+$/.test(id) || !value || typeof value!=='object')continue;
  const r=value as Record<string,unknown>,numbers=['frameWidth','frameHeight','frames','columns'];
  if(!numbers.every(k=>Number.isSafeInteger(r[k]) && Number(r[k])>0) || !['left','right','front'].includes(String(r.facing)) || !['walk','hover'].includes(String(r.kind)))continue;
  moveSheets.set(id,{id,key:`move_${id}`,path:`anim/${id}_move.webp`,frameWidth:Number(r.frameWidth),frameHeight:Number(r.frameHeight),frames:Number(r.frames),columns:Number(r.columns),facing:r.facing as MoveSheet['facing'],kind:r.kind as MoveSheet['kind'],heightScale:1});
}

export function createMoveAnimations(scene:Phaser.Scene):void {
  for(const sheet of moveSheets.values()){
    if(!scene.textures.exists(sheet.key))continue;
    const tex=scene.textures.get(sheet.key),source=tex.getSourceImage() as HTMLImageElement;
    if(source.width!==sheet.frameWidth*sheet.columns || source.height<Math.ceil(sheet.frames/sheet.columns)*sheet.frameHeight || !tex.has(String(sheet.frames-1)))continue;
    // Measure transparent padding once at boot, never in the enemy render loop.
    const canvas=document.createElement('canvas');canvas.width=source.width;canvas.height=source.height;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(ctx){
      ctx.drawImage(source,0,0);const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;let total=0;
      for(let i=0;i<sheet.frames;i++){
        const x=i%sheet.columns*sheet.frameWidth,y=Math.floor(i/sheet.columns)*sheet.frameHeight;let top=sheet.frameHeight,bottom=-1;
        for(let row=0;row<sheet.frameHeight;row++)for(let col=0;col<sheet.frameWidth;col++)if(pixels[((y+row)*canvas.width+x+col)*4+3]>16){top=Math.min(top,row);bottom=row;break;}
        total+=Math.max(1,bottom-top+1);
      }
      // Keep frame-box height within 10% too; residual variation belongs to the pose.
      sheet.heightScale=Math.min(1.1,sheet.frameHeight/(total/sheet.frames));
    }
    if(!scene.anims.exists(sheet.key))scene.anims.create({key:sheet.key,frames:scene.anims.generateFrameNumbers(sheet.key,{start:0,end:sheet.frames-1}),frameRate:sheet.frames/1.1,repeat:-1});
  }
}

export function playMove(sprite:Phaser.GameObjects.Sprite,id:string,speedRatio:number,startFrame=0):boolean {
  const sheet=moveSheets.get(id);
  if(!sheet || !sprite.scene.anims.exists(sheet.key))return false;
  if(sprite.anims.currentAnim?.key!==sheet.key || !sprite.anims.isPlaying && !sprite.anims.isPaused)sprite.play({key:sheet.key,startFrame:startFrame%sheet.frames});
  else if(sprite.anims.isPaused)sprite.anims.resume();
  sprite.anims.timeScale=Math.max(.7,Math.min(1.4,speedRatio));return true;
}
export function stopMove(sprite:Phaser.GameObjects.Sprite):void {
  if(sprite.anims.isPaused)sprite.anims.resume();
  if(sprite.anims.isPlaying)sprite.anims.stop();
}
export function faceMovement(sprite:Phaser.GameObjects.Sprite,id:string,vx:number,holdMs=250):void {
  if(Math.abs(vx)<12)return;
  const flip=moveSheets.get(id)?.facing==='left'?vx>0:vx<0,now=sprite.scene.time.now;
  if(flip===sprite.flipX)return;
  // Enemies jittering around a standing player swap sides every frame; hold each facing briefly.
  if(now-(sprite.getData('flippedAt') ?? -Infinity)<holdMs)return;
  sprite.setData('flippedAt',now).setFlipX(flip);
}
export function moveHeightScale(sprite:Phaser.GameObjects.Sprite,id:string):number {
  const sheet=moveSheets.get(id);return sheet && sprite.texture.key===sheet.key?sheet.heightScale:1;
}
