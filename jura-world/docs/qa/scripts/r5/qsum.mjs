// usage: node qsum.mjs [prefix=h-] — 사람 근사 판 5분 Lv·360~480초 최대 적·첫 상자·바닥 XP·무기 수
import fs from 'fs';const dir='../../data/r5/';const p=process.argv[2]||'h-';
for(const f of fs.readdirSync(dir).filter(f=>f.startsWith(p)&&f.endsWith('.json')).sort()){
  const d=JSON.parse(fs.readFileSync(dir+f)),t=d.tel,m=t.minutes;const lv=i=>m[i]?.endState.level;
  const ev=ty=>t.events.filter(e=>e.type===ty);const fe=ev('elitePop')[0],fc=ev('chestCollect')[0]??null;
  const pk=(a,b)=>Math.max(...m.slice(a,b).map(x=>x.endState.peakAlive));
  const types=[...new Set(t.events.map(e=>e.type))].filter(x=>/chest/i.test(x));
  console.log(f.replace('.json','').padEnd(20),'Lv5',lv(4),'Lv7',lv(6),'| min Lv',m.map(x=>x.endState.level).join(','),'| 첫엘리트처치',fe?.activeSeconds.toFixed(0),'첫상자수집',fc?fc.activeSeconds.toFixed(1):'없음','chestEv',types.join('/'),
   '| 360~420 최대',pk(6,7),'| 6분(분6) 최대',pk(5,6),'| 5분 무기',m[4].endState.weapons.length,'바닥XP5/7',Math.round(m[4].endState.rawXpOnGround),Math.round(m[6].endState.rawXpOnGround),
   '| 피격',t.totals.player.hitsTaken,'HP최저',Math.min(...m.map(x=>x.endState.minHpFractionThisMinute)).toFixed(2),'FPS',(d.samples.reduce((a,s)=>a+s.fps,0)/d.samples.length).toFixed(0),'logs',d.logs.filter(l=>!l.includes('GPU stall')).length,'assisted',t.assisted);
}
