import {launch,shot,st,toGame,view,VP} from './lib.mjs';
const {browser,page}=await launch(VP.desktop);await toGame(page,{difficulty:'normal'});
let dir='';const setDir=async(d)=>{if(d===dir)return;for(const k of ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'])if(dir.includes(k)&&!d.includes(k))await page.keyboard.up(k);for(const k of d.split(',').filter(Boolean))if(!dir.includes(k))await page.keyboard.down(k);dir=d;};
// hold a constant key for 4s and verify the player actually moves
await setDir('ArrowRight');await page.waitForTimeout(2000);let s=await st(page);console.log('after 2s Right: t',s.time.toFixed(1),'player',Math.round(s.player.x),Math.round(s.player.y));
await setDir('');await page.waitForTimeout(500);s=await st(page);console.log('stopped: t',s.time.toFixed(1),'player',Math.round(s.player.x),Math.round(s.player.y));
// now wait with no input until modal/ death and log
for(let i=0;i<40;i++){await page.waitForTimeout(1000);s=await st(page);if(s.scene!=='Game'){console.log('scene',s.scene,'t',s.time.toFixed(1));break;}if(i%4===0)console.log('t',s.time.toFixed(1),'hp',s.player.hp.toFixed(0),'enemies',s.enemies,'player',Math.round(s.player.x),Math.round(s.player.y));}
await browser.close();
