import type Phaser from 'phaser';
import { assetEntries } from './Assets';
const key='play-atlas';
export function packPlayAtlas(scene:Phaser.Scene):void{
  const candidates=assetEntries.filter(e=>e.type!=='audio' && !e.key.startsWith('move_') && !e.key.startsWith('character_') && !e.key.startsWith('portrait_') && !e.key.startsWith('ui_') && !e.key.startsWith('icon_') && !e.key.startsWith('tile_') && !e.key.startsWith('deco_') && scene.textures.exists(e.key));
  if(!candidates.length || scene.textures.exists(key))return;
  const atlas=scene.textures.createCanvas(key,2048,2048);if(!atlas)return;
  const frames:{key:string;x:number;y:number;width:number;height:number}[]=[];
  const cell=132,columns=Math.floor(2048/cell);
  for(const [i,e]of candidates.slice(0,columns*columns).entries()){
    const source=scene.textures.get(e.key),frame=source.get(source.has('0')?'0':undefined),scale=Math.min(1,128/frame.cutWidth,128/frame.cutHeight),width=Math.max(1,Math.round(frame.cutWidth*scale)),height=Math.max(1,Math.round(frame.cutHeight*scale)),x=i%columns*cell+2,y=Math.floor(i/columns)*cell+2;
    atlas.context.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,x,y,width,height);frames.push({key:e.key,x,y,width,height});
  }
  // Skip transparent border fragments while keeping the original frame size, origin and hitbox.
  const pixels=atlas.context.getImageData(0,0,2048,2048).data;
  for(const f of frames){
    let left=f.width,top=f.height,right=-1,bottom=-1;
    for(let y=0;y<f.height;y++)for(let x=0;x<f.width;x++)if(pixels[((f.y+y)*2048+f.x+x)*4+3]){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
    if(right<0){atlas.add(f.key,0,f.x,f.y,f.width,f.height);continue;}
    left=Math.max(0,left-1);top=Math.max(0,top-1);right=Math.min(f.width-1,right+1);bottom=Math.min(f.height-1,bottom+1);
    const w=right-left+1,h=bottom-top+1;
    atlas.add(f.key,0,f.x+left,f.y+top,w,h)?.setTrim(f.width,f.height,left,top,w,h);
  }
  atlas.refresh();
}
export function bindTexture(scene:Phaser.Scene,image:Phaser.GameObjects.Image,assetKey:string):Phaser.GameObjects.Image{
  if(image.getData('assetKey')===assetKey)return image;
  const atlas=scene.textures.exists(key)?scene.textures.get(key):undefined;
  if(atlas?.has(assetKey))image.setTexture(key,assetKey);else image.setTexture(assetKey);
  image.setData('assetKey',assetKey);return image;
}
