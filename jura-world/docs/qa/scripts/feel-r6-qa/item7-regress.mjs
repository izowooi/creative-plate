import {launch,toGame,st,shot,save,VP,url} from './lib.mjs';
import fs from 'node:fs';
const out={};
// (A) characters: size, shadow, facing
{
 const {browser,page,logs}=await launch(VP.desktop);
 try{
  await page.goto(url('?debug=1&seed=5'));await page.getByTestId('start').click();await page.evaluate(()=>window.__ANI_DEBUG__.unlockAll());await page.getByTestId('start').count();
  await page.evaluate(()=>{});
  out.chars=[];
  for(const id of ['anni','mongi','blue','mickey','ari','lucy','mao']){
   const p2=page;await p2.goto(url('?debug=1&seed=5'));await p2.getByTestId('start').click();await p2.evaluate(()=>window.__ANI_DEBUG__.unlockAll());
   await p2.reload();await p2.getByTestId('start').click();
   await p2.locator(`[data-character="${id}"]`).click();await p2.getByTestId('play').click();await p2.getByTestId('depart').click();await p2.locator('[data-scene="HUD"]').waitFor();
   await p2.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.trainingTarget(1e9,'normal',2000,2000);});
   await p2.waitForTimeout(600);
   const info0=await p2.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const s=g.player.sprite;return {h:+s.displayHeight.toFixed(1),w:+s.displayWidth.toFixed(1),shadowY:+(g.shadow.y-g.player.y).toFixed(1),shadowScale:+g.shadow.scaleX.toFixed(2),spriteY:+(s.y-g.player.y).toFixed(1),shadowDispW:+g.shadow.displayWidth.toFixed(1)};});
   const crop={x:640-90,y:360-90,width:180,height:180};
   const row={id,idle:info0,dirs:{}};await p2.screenshot({path:`docs/qa/shots/feel-r6-qa/char-${id}-idle.png`,clip:crop});
   for(const [dir,key] of [['right','ArrowRight'],['left','ArrowLeft']]){
    await p2.keyboard.down(key);await p2.waitForTimeout(450);
    const f=await p2.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const s=g.player.sprite;return {flipX:s.flipX,tex:s.texture.key,frame:s.frame?.name,anim:s.anims?.currentAnim?.key??null,dx:g.movement.direction.x};});
    await p2.screenshot({path:`docs/qa/shots/feel-r6-qa/char-${id}-${dir}.png`,clip:crop});await p2.keyboard.up(key);row.dirs[dir]=f;await p2.waitForTimeout(120);
   }
   out.chars.push(row);console.log(id,JSON.stringify(row));
  }
  out.charLogs=logs;
 }finally{await browser.close();}
}
save('item7-chars',out);
