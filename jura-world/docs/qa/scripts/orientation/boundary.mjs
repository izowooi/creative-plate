import {launch,st,DATA} from './lib.mjs';
import fs from 'fs';
const modeOf=async page=>{await page.waitForTimeout(450);return page.evaluate(()=>document.documentElement.dataset.layout);};
const abbr={ 'phone-portrait':'P','phone-landscape':'L',desktop:'D'};
const seqs=[
 {name:'init 800x600',start:[800,600],steps:[],expect:['L']},
 {name:'800x560→600→640→600→560',start:[800,560],steps:[[800,600],[800,640],[800,600],[800,560]],expect:['L','L','D','D','L']},
 {name:'init 800x800 square',start:[800,800],steps:[],expect:['D']},
 {name:'P 720x800→800x800→850x800→870x800→800x800→740x800→720x800',start:[720,800],steps:[[800,800],[850,800],[870,800],[800,800],[740,800],[720,800]],expect:['P','P','P','D','D','D','P']},
 {name:'init 390x400',start:[390,400],steps:[],expect:['P']},
 {name:'init 650x540',start:[650,540],steps:[],expect:['L']},
 {name:'init 1366x650',start:[1366,650],steps:[],expect:['D']},
 {name:'init 768x1024 tablet',start:[768,1024],steps:[],expect:['P']},
 {name:'init 1024x768 tablet',start:[1024,768],steps:[],expect:['D']},
 {name:'init 932x430',start:[932,430],steps:[],expect:['L']},
 {name:'init 2560x1080',start:[2560,1080],steps:[],expect:['D']},
];
const out=[];
for(const s of seqs){
  const {browser,page}=await launch({width:s.start[0],height:s.start[1],touch:false});
  const got=[abbr[await modeOf(page)]];
  for(const [w,h] of s.steps){await page.setViewportSize({width:w,height:h});got.push(abbr[await modeOf(page)]);}
  const ok=JSON.stringify(got)===JSON.stringify(s.expect);out.push({...s,got,ok});console.log(ok?'PASS':'FAIL',s.name,got.join(','),'expected',s.expect.join(','));
  // overflow check at each start size (title)
  await browser.close();
}
fs.writeFileSync(`${DATA}/boundary.json`,JSON.stringify(out,null,1));
