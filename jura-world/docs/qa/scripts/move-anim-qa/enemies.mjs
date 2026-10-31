// usage: node enemies.mjs <desktop|portrait|landscape>
// 적 13종: 좌/우에서 실제 추격 시뮬레이션으로 접근시키며 연속 캡처(이동 8장)+수치. 같은 종 6마리의 프레임 분포, 수직 접근 시 flip 로그도 기록.
import fs from 'fs';
import {launch,startGame,G,clipAround,VPS} from './lib.mjs';
const mode=process.argv[2]||'desktop';
const IDS=['raccoon','mole','crow','bee','hedgehog','boar','lamb','squirrel','otter','elite_raccoon','elite_hedgehog','elite_otter','boss_capybara'];
const RAW=process.env.RAW||'/tmp/anim-qa-raw';fs.mkdirSync(RAW,{recursive:true});
const DATA=new URL('../../data/move-anim-qa/',import.meta.url).pathname;
const {browser,page,logs}=await launch(VPS[mode],{touch:mode!=='desktop',dsf:2});
await startGame(page,'anni');
await page.evaluate(()=>{const d=window.__ANI_DEBUG__,g=window.__GAME.scene.getScene('Game');d.setInvincible();d.resetBuild();g.spawner.stopped=true;g.enemies.pool.clear();});
const out={mode,species:{},vertical:{}};
const snap=()=>page.evaluate(()=>{const g=window.__GAME.scene.getScene('Game');return g.enemies.pool.items.filter(e=>e.active).map(e=>({id:e.data.id,gen:e.id,x:+(e.x-g.player.x).toFixed(1),y:+(e.y-g.player.y).toFixed(1),vx:+e.vx.toFixed(1),vy:+e.vy.toFixed(1),key:e.sprite.texture.key,frame:e.sprite.frame.name,playing:e.sprite.anims.isPlaying,flip:e.sprite.flipX,h:+e.sprite.displayHeight.toFixed(1),state:e.state,vis:e.sprite.visible,rot:e.sprite.rotation,tint:e.sprite.isTinted,elite:e.elite,wx:e.x,wy:e.y}));});
const spawn=(id,pts)=>page.evaluate(([id,pts])=>{const g=window.__GAME.scene.getScene('Game');g.enemies.pool.clear();g.stopped=false;for(const [x,y]of pts)window.__ANI_DEBUG__.spawnEnemy(id,x,y);},[id,pts]);
for(const id of IDS){
  const R=id==='boss_capybara'?230:150;
  // 6마리: 좌(−R,0) 우(+R,0) + 대각 4
  await spawn(id,[[-R,0],[R,0],[-R*.7,R*.6],[R*.7,-R*.6],[-R*.5,-R*.7],[R*.5,R*.7]]);
  const rec={shots:[]};await page.waitForTimeout(250);
  for(let i=0;i<8;i++){
    const s=await snap();const L=s.find(e=>e.x<0&&Math.abs(e.y)<5)||s[0];
    const clip=await clipAround(page,L.wx,L.wy,id==='boss_capybara'?150:90);
    await page.screenshot({path:`${RAW}/${mode}-enemy-${id}-${String(i).padStart(2,'0')}.png`,clip});
    rec.shots.push({i,left:{x:L.x,vx:L.vx,flip:L.flip,key:L.key,frame:L.frame,playing:L.playing,h:L.h,rot:L.rot},all:s.map(e=>({x:e.x,y:e.y,vx:e.vx,flip:e.flip,frame:e.frame,playing:e.playing})) });
    await page.waitForTimeout(50);
  }
  const last=rec.shots[1].all;rec.frames=last.map(e=>e.frame);rec.flipsVsVx=rec.shots.flatMap(s=>s.all.filter(e=>Math.abs(e.vx)>3).map(e=>({vx:e.vx,flip:e.flip})));
  out.species[id]=rec;
  console.log(mode,id,'key',rec.shots[0].left.key,'h',rec.shots[0].left.h,'frames@1',rec.frames.join(','),'distinct',new Set(rec.frames).size);
}
// 수직 접근: 위/아래에서 직선 접근 시 flip 변화 로그(100ms 샘플 4초)
for(const id of ['crow','squirrel','raccoon','bee','otter']){
  for(const [lab,pt] of [['above',[0,-220]],['below',[0,220]]]){
    await spawn(id,[pt]);const seq=[];
    for(let i=0;i<40;i++){const s=await snap();const e=s[0];if(e)seq.push({t:i*100,x:e.x,y:e.y,vx:e.vx,flip:e.flip,state:e.state,playing:e.playing});await page.waitForTimeout(100);}
    const flips=seq.filter((s,i)=>i&&s.flip!==seq[i-1].flip).length;out.vertical[`${id}-${lab}`]={flips,seq};
    console.log(mode,'vertical',id,lab,'flipChanges',flips,'of',seq.length);
  }
}
out.logs=logs;fs.writeFileSync(`${DATA}enemies-${mode}.json`,JSON.stringify(out,null,1));console.log('logs',logs);
await browser.close();
