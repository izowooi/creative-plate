// R4 vs fix-r3 determinism check + early soft-cap / minute-6~7 surge check. usage: node cmp.mjs
import fs from 'fs';
const R4='../../data/r4/',F3='../../data/fix-r3/';
const lvAt=(t,i)=>t.minutes.filter(m=>m.phase==='stage')[i]?.endState.level??null;
const ev=(t,ty)=>t.events.filter(e=>e.type===ty);
const pairs=[];
for(const d of ['normal','challenge'])for(const s of [101,102,103,104])pairs.push([d,s,`${F3}five-minute-check/${d}-${s}.json`]);
pairs.push(['challenge',101,F3+'challenge-101.json'],['relaxed',101,F3+'relaxed-101.json'],['relaxed',102,F3+'relaxed-102.json']);
console.log('| 난이도 시드 | fix-r3 5분 Lv | R4 5분 Lv | fix-r3 첫상자 | R4 첫상자 | fix-r3 보스 | R4 보스 | 일치 |');console.log('|---|---|---|---|---|---|---|---|');
for(const [d,s,f] of pairs){
  const p=`${R4}s-${d}-${s}.json`;if(!fs.existsSync(p)||!fs.existsSync(f)){console.log('|',d,s,'| missing |');continue;}
  const a=JSON.parse(fs.readFileSync(f)).tel,b=JSON.parse(fs.readFileSync(p)).tel;
  const boss=t=>{const x=ev(t,'bossDefeat')[0],y=ev(t,'bossSpawn')[0];return x&&y?+(x.activeSeconds-y.activeSeconds).toFixed(1):null;};
  const ch=t=>{const x=ev(t,'chestCollect')[0];return x?+x.activeSeconds.toFixed(1):null;};
  const full=f.includes('five-minute-check');
  const same=lvAt(a,4)===lvAt(b,4)&&ch(a)===ch(b)&&(full||boss(a)===boss(b));
  console.log(`| ${d} ${s} | ${lvAt(a,4)} | ${lvAt(b,4)} | ${ch(a)} | ${ch(b)} | ${full?'-':boss(a)} | ${boss(b)} | ${same?'✓':'✗'} |`);
}
console.log('\nearly soft cap: 360초 이전 총 적 수 최대(샘플 15초 간격)와 6~8분 분별 피격·Lv');
for(const f of fs.readdirSync(R4).filter(f=>/^s-/.test(f)).sort()){
  const d=JSON.parse(fs.readFileSync(R4+f)),t=d.tel;const early=d.samples.filter(s=>s.t<360&&!s.boss);const late=d.samples.filter(s=>s.t>=360&&s.t<480&&!s.boss);
  const st=t.minutes.filter(m=>m.phase==='stage');
  console.log(f.replace('.json','').padEnd(18),'max alive <360s',Math.max(...early.map(s=>s.enemies)),'| 360~480s max',Math.max(...late.map(s=>s.enemies)),'| 분별 피격(5~8분)',st.slice(4,8).map(m=>m.counters.player.hitsTaken).join(','),'| peakAlive/분 0~8',st.slice(0,8).map(m=>m.endState.peakAlive).join(','));
}
