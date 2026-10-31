// usage: node clear.mjs [seed]   보통 난이도 15분 자동 진행(무적 없음, 배속 없이 고정 스텝 advance) 1판 + 분당 지표·불변식 검사
import fs from 'fs';
import {launch,startGame,st,VPS} from './lib.mjs';
const seed=Number(process.argv[2]||101);
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname;
const {browser,page,logs}=await launch(VPS.desktop,{dsf:1,seed});
await startGame(page,'anni','normal');
await page.evaluate(()=>{window.__ANI_DEBUG__.autopilot(true);});
const pump=async()=>{const s=await st(page);if(['LevelUp','Chest','Revive'].includes(s.scene)){await page.evaluate(()=>{window.__ANI_DEBUG__.chooseUpgrade?.(0);});await page.locator('[data-open]').click({timeout:300}).catch(()=>{});await page.locator('[data-upgrade]').first().click({timeout:300}).catch(()=>{});await page.locator('[data-claim]').click({timeout:300}).catch(()=>{});await page.locator('[data-revive]').click({timeout:300}).catch(()=>{});await page.locator('[data-resume]:visible').first().click({timeout:300}).catch(()=>{});}return s;};
const inv=()=>page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');if(!g||!g.enemies)return null;const act=g.enemies.pool.items.filter(e=>e.active);
  const bad=act.filter(e=>!Number.isFinite(e.sprite.displayHeight)||!Number.isFinite(e.sprite.x)||e.sprite.displayHeight<=0).length;
  const moving=act.filter(e=>Math.hypot(e.vx,e.vy)>.5&&e.sprite.visible);const notAnim=moving.filter(e=>!e.sprite.texture.key.startsWith('move_')).length;
  const flipWrong=moving.filter(e=>Math.abs(e.vx)>.5&&e.sprite.flipX!==((window.__SHEETFACE?.[e.data.id]??'left')==='left'?e.vx>0:e.vx<0)).length;
  const frames=new Set(moving.map(e=>e.sprite.frame.name)).size;
  return {enemies:act.length,bad,moving:moving.length,notAnim,frames,fps:window.__ANI_DEBUG__.getState().fps,lowSpec:g.effects.lowSpec};});
// facing 맵은 anim.json에서 읽어 주입
const face=JSON.parse(fs.readFileSync(new URL('../../../../public/assets/anim/anim.json',import.meta.url),'utf8'));
await page.evaluate(f=>{window.__SHEETFACE=Object.fromEntries(Object.entries(f).map(([k,v])=>[k,v.facing]));},face);
const rows=[];let done=false,t0=Date.now();
for(let t=0;t<1000 && !done;t++){
  await page.evaluate(()=>window.__ANI_DEBUG__.advance(15));
  for(let i=0;i<25;i++){const s=await pump();if(!['LevelUp','Chest','Revive'].includes(s.scene))break;}
  const s=await st(page);const v=await inv();
  rows.push({wall:Math.round((Date.now()-t0)/1000),time:Math.round(s.time),scene:s.scene,hp:s.player?.hp,level:s.level,kills:s.kills,boss:s.bossStarted,...v});
  if(rows.length%4===0||s.scene==='Result')console.log(JSON.stringify(rows.at(-1)));
  if(s.scene==='Result'||s.scene==='Boot'||s.scene==='Title'){done=true;}
}
await page.waitForTimeout(800);
const result=await page.locator('body').innerText().then(t=>t.replace(/\s+/g,' ').slice(0,300)).catch(()=>'');
await page.screenshot({path:new URL('../../shots/move-anim-qa/clear-result.png',import.meta.url).pathname});
const out={seed,rows,result,logs,errors:logs.filter(l=>/ERROR|PAGEERROR/.test(l))};
fs.writeFileSync(`${DATA}clear-${seed}.json`,JSON.stringify(out,null,1));console.log('RESULT',result,'logs',logs.length);
await browser.close();
