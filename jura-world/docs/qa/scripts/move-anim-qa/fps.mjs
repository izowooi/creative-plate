// usage: PORT=4174 node fps.mjs [desktop|portrait|landscape]   10분 진행(고정 스텝, 무적) 후 실시간 40초 표본: FPS, 적 수, 움직이는 적 중 이동 시트 미사용 개수
import fs from 'fs';
import {launch,startGame,st,VPS} from './lib.mjs';
const mode=process.argv[2]||'desktop';
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname;
const {browser,page,logs}=await launch(VPS[mode],{dsf:1,touch:mode!=='desktop'});
await startGame(page,'anni','normal');
await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.autopilot(true);d.setInvincible(true);});
const pump=async()=>{const s=await st(page);if(['LevelUp','Chest','Revive'].includes(s.scene)){await page.evaluate(()=>{window.__ANI_DEBUG__.chooseUpgrade?.(0);});await page.locator('[data-open]').click({timeout:300}).catch(()=>{});await page.locator('[data-upgrade]').first().click({timeout:300}).catch(()=>{});await page.locator('[data-claim]').click({timeout:300}).catch(()=>{});await page.locator('[data-resume]:visible').first().click({timeout:300}).catch(()=>{});}return s;};
for(let t=0;t<600;t+=15){await page.evaluate(()=>window.__ANI_DEBUG__.advance(15));for(let i=0;i<25;i++){const s=await pump();if(!['LevelUp','Chest','Revive'].includes(s.scene))break;}}
// 레벨업 대기 상태 해소 후 실시간 표본
await page.waitForTimeout(1500);
const samples=[];const by={};
for(let i=0;i<80;i++){await page.waitForTimeout(500);await pump();
  const r=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');if(!g?.enemies)return null;const act=g.enemies.pool.items.filter(e=>e.active&&e.sprite.visible);
    const mv=act.filter(e=>Math.hypot(e.vx,e.vy)>.5);const na=mv.filter(e=>!e.sprite.texture.key.startsWith('move_')).map(e=>e.data.id+':'+e.sprite.texture.key);
    return {fps:window.__ANI_DEBUG__.getState().fps,visible:act.length,total:g.enemies.pool.count,moving:mv.length,notAnim:na,anims:act.filter(e=>e.sprite.anims.isPlaying).length,lowSpec:g.effects.lowSpec,modal:!!g.modal};});
  if(r){samples.push(r);for(const n of r.notAnim)by[n]=(by[n]||0)+1;}}
const f=samples.map(s=>s.fps).sort((a,b)=>a-b);
const out={mode,median:f[f.length>>1],p10:f[Math.floor(f.length*.1)],min:f[0],maxEnemies:Math.max(...samples.map(s=>s.total)),notAnimSamples:samples.filter(s=>s.notAnim.length).length,by,lowSpec:samples.at(-1)?.lowSpec,logs,samples};
fs.writeFileSync(`${DATA}fps-${mode}.json`,JSON.stringify(out,null,1));
console.log(mode,'median',out.median,'p10',out.p10,'min',out.min,'maxEnemies',out.maxEnemies,'notAnimSamples',out.notAnimSamples,JSON.stringify(by),'lowSpec',out.lowSpec,'logs',logs.length);
await browser.close();
