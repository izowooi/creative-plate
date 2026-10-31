// camera contract + spawn visibility + center-axis observation space (with boss HUD) per mode
import {launch,st,D,G,DATA,SHOTS} from './lib.mjs';
import fs from 'fs';
const VPS=[[360,740,1],[390,844,1],[430,932,1],[360,932,1],[740,360,1],[844,390,1],[932,360,1],[932,430,1],[1280,720,0],[1024,768,1],[1920,1080,0],[2560,1080,0],[390,400,1]];
const out=[];
for(const [w,h,t] of VPS){
  const {browser,page}=await launch({width:w,height:h,touch:!!t});
  await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('.hud').waitFor();await D(page,'setManualStep');await D(page,'setInvincible',true);
  const r=await G(page,g=>{
    const c=g.view,cam=g.cameras.main;g.enemies.pool.clear();
    const rows=[];const q={top:0,bottom:0,left:0,right:0};
    for(let i=0;i<150;i++){const e=g.spawner.spawn(g.player,c.worldWidth,c.worldHeight,'hedgehog');if(!e)continue;const dx=e.x-g.player.x,dy=e.y-g.player.y;const rr=Math.max(e.radius,e.sprite.displayWidth/2,e.sprite.displayHeight/2);
      const outside=Math.abs(dx)-rr>c.worldWidth/2||Math.abs(dy)-rr>c.worldHeight/2;
      const horiz=Math.abs(dx)/c.worldWidth*2>Math.abs(dy)/c.worldHeight*2;
      if(horiz)q[dx<0?'left':'right']++;else q[dy<0?'top':'bottom']++;
      // time to enter along straight line toward player: distance to nearest visible edge / speed
      const speed=(e.data.speed||e.speed||60);const gapX=Math.abs(dx)-rr-c.worldWidth/2,gapY=Math.abs(dy)-rr-c.worldHeight/2;const dist=Math.max(gapX,gapY);
      rows.push({outside,dist:Math.max(0,dist),speed});}
    const speed=rows[0]?.speed||60;
    g.enemies.pool.clear();
    return {view:{ww:c.worldWidth,wh:c.worldHeight,zoom:c.zoom,cw:c.width,ch:c.height,area:c.worldWidth*c.worldHeight},camZoom:cam.zoom,n:rows.length,bodyVisible:rows.filter(r=>!r.outside).length,quad:q,minDist:Math.min(...rows.map(r=>r.dist)),meanDist:rows.reduce((s,r)=>s+r.dist,0)/rows.length,speed,
      playerPx:g.player.sprite.displayHeight*cam.zoom,enemyPx:44*cam.zoom,bossPx:180*cam.zoom};});
  // boss HUD + center-axis observation space
  await G(page,g=>{const e=g.progression.data.enemies.find(e=>e.role==='boss');g.enemies.spawn(e,g.player.x+400,g.player.y);});
  await page.waitForTimeout(500);
  const hud=await page.evaluate(()=>{const R=s=>{const e=document.querySelector(s);if(!e||e.hidden||!e.getClientRects().length)return null;const r=e.getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height),b:Math.round(r.bottom)};};
    return {bossHud:R('.boss-hud'),hudTop:R('.hud-top'),time:R('[data-time]'),equip:R('[data-equipment]'),pause:R('[data-pause]'),chest:R('[data-chest]'),aux:R('[data-aux-pause]'),run:R('.run-row'),xp:R('.xp-row'),hp:R('.meter.hp')};});
  const lay=await st(page);const safe=lay.layout.safe;
  const zoom=r.view.zoom;
  // center axis: x = W/2. HUD elements crossing the center column
  const cx=w/2;const cross=Object.entries(hud).filter(([k,v])=>v&&v.x<=cx&&v.x+v.w>=cx&&k!=='hudTop').map(([k,v])=>[k,v.b]);
  const topBlock=Math.max(0,...cross.map(([k,b])=>b));
  const abovePx=h/2-topBlock;const above=abovePx/zoom,below=(h/2)/zoom;
  // overall top HUD occupancy at the left/right columns
  const topOcc=Math.max(...['hudTop','equip','bossHud','xp','hp'].map(k=>hud[k]?hud[k].b:0));
  const row={vp:`${w}x${h}`,mode:lay.layout.mode,...r,areaErr:+((r.view.area/921600-1)*100).toFixed(2),shortAxis:Math.min(r.view.ww,r.view.wh),hud,topOcc,centerAxisAboveWorld:Math.round(above),centerAxisBelowWorld:Math.round(below),centerBlockers:cross};
  out.push(row);console.log(row.vp,row.mode,'area',row.areaErr+'%','zoom',zoom.toFixed(3),'playerPx',row.playerPx.toFixed(1),'enemyPx',row.enemyPx.toFixed(1),'bodyVisible',row.bodyVisible+'/'+row.n,'quad',JSON.stringify(row.quad),'minEntryDist',row.minDist.toFixed(0),'mean',row.meanDist.toFixed(0),'above',row.centerAxisAboveWorld,'below',row.centerAxisBelowWorld,'topOcc',topOcc,'bossHud',JSON.stringify(hud.bossHud));
  if([[390,844],[844,390],[1280,720],[360,740],[740,360]].some(([a,b])=>a===w&&b===h))await page.screenshot({path:`${SHOTS}/boss-hud-${w}x${h}.png`});
  await browser.close();
}
fs.writeFileSync(`${DATA}/spawn-camera.json`,JSON.stringify(out,null,1));
