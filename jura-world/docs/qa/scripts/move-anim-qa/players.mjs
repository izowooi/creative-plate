// usage: node players.mjs <desktop|portrait|landscape> [id,id,...]
// 캐릭터별: 이동(ArrowRight) 8장 + 정지 4장 + 왼쪽 이동 4장을 약 100ms 간격으로 연속 캡처하고 수치를 기록한다.
import fs from 'fs';
import {launch,startGame,quiet,playerInfo,clipAround,VPS} from './lib.mjs';
const mode=process.argv[2]||'desktop';const ids=(process.argv[3]||'anni,mongi,blue,mickey,lucy,mao,ari').split(',');
const RAW=process.env.RAW||'/tmp/anim-qa-raw';fs.mkdirSync(RAW,{recursive:true});
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname;
const out={mode,characters:{}};
for(const id of ids){
  const {browser,page,logs}=await launch(VPS[mode],{touch:mode!=='desktop',dsf:2});
  await startGame(page,id);await quiet(page);await page.waitForTimeout(400);
  const rec={idle:await playerInfo(page),moveR:[],stop:[],moveL:[]};
  const shoot=async(phase,i)=>{const t=Date.now();const info=await playerInfo(page);const g=await page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return [g.player.x,g.player.y];});
    const clip=await clipAround(page,g[0],g[1],mode==='portrait'?90:110);await page.screenshot({path:`${RAW}/${mode}-${id}-${phase}-${String(i).padStart(2,'0')}.png`,clip});rec[phase].push({i,t,...info});};
  await shoot('stop',-1);rec.stop.pop();
  await page.keyboard.down('ArrowRight');await page.waitForTimeout(150);
  for(let i=0;i<8;i++){await shoot('moveR',i);await page.waitForTimeout(60);}
  await page.keyboard.up('ArrowRight');await page.waitForTimeout(30);
  for(let i=0;i<4;i++){await shoot('stop',i);await page.waitForTimeout(60);}
  await page.keyboard.down('ArrowLeft');await page.waitForTimeout(150);
  for(let i=0;i<4;i++){await shoot('moveL',i);await page.waitForTimeout(60);}
  await page.keyboard.up('ArrowLeft');
  rec.logs=logs;out.characters[id]=rec;
  console.log(mode,id,'idle',JSON.stringify(rec.idle),'moveR keys',[...new Set(rec.moveR.map(r=>r.key))],'frames',rec.moveR.map(r=>r.frame).join(','),'h',[...new Set(rec.moveR.map(r=>r.h))],'stop',rec.stop.map(r=>r.key+':'+r.frame+':'+r.h+':'+r.offY).join(' '),'logs',logs.length);
  await browser.close();
}
fs.writeFileSync(`${DATA}players-${mode}.json`,JSON.stringify(out,null,1));
