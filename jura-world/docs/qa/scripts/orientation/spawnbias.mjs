import {launch,D,G,DATA} from './lib.mjs';
import fs from 'fs';
const out=[];
for(const [w,h] of [[390,844],[844,390],[1280,720]])for(const seed of [7,11,23]){
  const {browser,page}=await launch({width:w,height:h,touch:w<1000,seed});
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setManualStep');await D(page,'setInvincible',true);
  const r=await G(page,g=>{const c=g.view;const q={left:0,right:0,top:0,bottom:0};let n=0;for(let i=0;i<2000;i++){const e=g.spawner.spawn(g.player,c.worldWidth,c.worldHeight,'hedgehog');if(!e)continue;n++;const dx=e.x-g.player.x,dy=e.y-g.player.y;
    const hz=Math.abs(dx)*c.worldHeight>Math.abs(dy)*c.worldWidth;if(hz)q[dx<0?'left':'right']++;else q[dy<0?'top':'bottom']++;if(i%50===49)g.enemies.pool.clear();}return {n,q};});
  const o={vp:`${w}x${h}`,seed,...r};out.push(o);console.log(JSON.stringify(o));await browser.close();
}
fs.writeFileSync(`${DATA}/spawn-bias.json`,JSON.stringify(out,null,1));
