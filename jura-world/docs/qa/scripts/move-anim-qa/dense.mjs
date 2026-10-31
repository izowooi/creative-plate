// usage: PORT=4174|4175 node dense.mjs [desktop|portrait]  적 240마리를 플레이어 주변에 깔고 이동하며 실시간 20초 FPS 표본(헤드리스 SwiftShader 상대 비교용)
import fs from 'fs';
import {launch,startGame,VPS} from './lib.mjs';
const mode=process.argv[2]||'desktop';const port=process.env.PORT||4174;
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname;
const {browser,page}=await launch(VPS[mode],{dsf:1,touch:mode!=='desktop'});
await startGame(page,'anni','normal');
await page.evaluate(()=>{const d=window.__ANI_DEBUG__,g=window.__GAME.scene.getScene('Game');d.setInvincible();d.resetBuild();g.spawner.stopped=true;g.enemies.pool.clear();d.spawnEnemies(240,380,1e9);});
await page.waitForTimeout(1500);if(!process.env.STILL)await page.keyboard.down('ArrowRight');
const fps=[];for(let i=0;i<40;i++){await page.waitForTimeout(500);fps.push(await page.evaluate(()=>window.__ANI_DEBUG__.getState().fps));}
const mvVis=await page.evaluate(()=>window.__GAME.scene.getScene('Game').enemies.pool.items.filter(e=>e.active&&e.sprite.visible&&Math.hypot(e.vx,e.vy)>.5).length);const info=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');const a=g.enemies.pool.items.filter(e=>e.active);return {total:a.length,visible:a.filter(e=>e.sprite.visible).length,playing:a.filter(e=>e.sprite.anims?.isPlaying).length};});
const s=[...fps].sort((a,b)=>a-b);const out={mode,port,median:s[s.length>>1],p10:s[Math.floor(s.length*.1)],min:s[0],mean:fps.reduce((a,b)=>a+b)/fps.length,...info,movingVisible:mvVis};
fs.writeFileSync(`${DATA}dense-${mode}-${port}${process.env.STILL?'-still':''}.json`,JSON.stringify(out));console.log(JSON.stringify(out));await browser.close();
