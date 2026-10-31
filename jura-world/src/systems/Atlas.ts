import type Phaser from 'phaser';
import { assetEntries } from './Assets';
const key='play-atlas';
export function packPlayAtlas(scene:Phaser.Scene):void{
  const candidates=assetEntries.filter(e=>e.type!=='audio' && !e.key.startsWith('move_') && !e.key.startsWith('character_') && !e.key.startsWith('portrait_') && !e.key.startsWith('ui_') && !e.key.startsWith('icon_') && !e.key.startsWith('tile_') && !e.key.startsWith('deco_') && scene.textures.exists(e.key));
  if(!candidates.length || scene.textures.exists(key))return;
  const atlas=scene.textures.createCanvas(key,2048,2048);if(!atlas)return;
  const cell=132,columns=Math.floor(2048/cell);
  for(const [i,e]of candidates.slice(0,columns*columns).entries()){
    const source=scene.textures.get(e.key),frame=source.get(source.has('0')?'0':undefined),scale=Math.min(1,128/frame.cutWidth,128/frame.cutHeight),width=Math.max(1,Math.round(frame.cutWidth*scale)),height=Math.max(1,Math.round(frame.cutHeight*scale)),x=i%columns*cell+2,y=Math.floor(i/columns)*cell+2;
    atlas.context.drawImage(frame.source.image as CanvasImageSource,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,x,y,width,height);atlas.add(e.key,0,x,y,width,height);
  }
  atlas.refresh();
}
export function bindTexture(scene:Phaser.Scene,image:Phaser.GameObjects.Image,assetKey:string):Phaser.GameObjects.Image{
  if(image.getData('assetKey')===assetKey)return image;
  const atlas=scene.textures.exists(key)?scene.textures.get(key):undefined;
  if(atlas?.has(assetKey))image.setTexture(key,assetKey);else image.setTexture(assetKey);
  image.setData('assetKey',assetKey);return image;
}
