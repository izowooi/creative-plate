import {launch,shot,save,VP,url} from './lib.mjs';
const out=[];
for(const [vn,vp] of Object.entries(VP)){
 const {browser,page,logs}=await launch(vp,{patch:false});
 try{
  await page.goto(url(''));await page.waitForTimeout(800);
  const titleShot=await shot(page,`clean-title-${vn}`);
  const api=await page.evaluate(async()=>{const r=await fetch('/api/cheat',{cache:'no-store'});return {status:r.status,ct:r.headers.get('content-type'),body:(await r.text()).slice(0,60)};});
  const dbg=await page.evaluate(()=>({debugApi:typeof window.__ANI_DEBUG__}));
  await page.getByTestId('start').click();await page.waitForTimeout(400);
  const cheatSel=await page.locator('[data-cheat-unlock]').count();
  const textHasCheat=(await page.locator('body').innerText()).includes('치트');
  await shot(page,`clean-select-${vn}`);
  // play in default state: anni -> stage -> depart -> 25s of movement
  await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();
  const swarmDefault=await page.locator('[data-swarm-mode]').isChecked();
  await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
  const keys=['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
  for(let i=0;i<8;i++){await page.keyboard.down(keys[i%4]);await page.waitForTimeout(1500);await page.keyboard.up(keys[i%4]);
   if(await page.locator('.levelup').count()){await page.locator('[data-upgrade]').first().click();await page.waitForTimeout(300);}}
  await shot(page,`clean-play-${vn}`);
  const hud=await page.locator('[data-scene="HUD"]').innerText().catch(()=>'');
  out.push({vn,api,dbg,cheatButtons:cheatSel,textHasCheat,swarmDefaultChecked:swarmDefault,hud:hud.replace(/\n/g,' | ').slice(0,120),
    errors:logs.filter(l=>['pageerror','error','reqfail'].includes(l.t)||l.t.startsWith('http')),warnings:logs.filter(l=>l.t==='warning')});
  console.log(vn,JSON.stringify(out.at(-1)));
 }finally{await browser.close();}
}
save('item7-clean',out);
