import fs from 'fs';const d=JSON.parse(fs.readFileSync(process.argv[2]));const s=d.samples.filter(x=>!x.boss);
const out=[];for(let m=0;m<15;m++){const r=s.filter(x=>x.t>=m*60&&x.t<m*60+60);if(!r.length)continue;const avg=k=>r.reduce((a,b)=>a+(b[k]??0),0)/r.length;
 out.push(`${m+1}분: alive ${avg('enemies').toFixed(0)} / 화면안 ${avg('onScreen').toFixed(1)} (min ${Math.min(...r.map(x=>x.onScreen))}, max ${Math.max(...r.map(x=>x.onScreen))}) / 화면안 블록 ${avg('gemsOnScreen').toFixed(1)}`);}
console.log(out.join('\n'));
