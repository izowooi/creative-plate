import {launch,toGame,st,shot,save,VP,url} from './lib.mjs';
const out={coins:[],toggle:[]};
for(const swarm of [false,true]){
 const {browser,page,logs}=await launch(VP.desktop);
 try{
  await toGame(page,{difficulty:'relaxed',swarm,seed:202});
  await page.evaluate(()=>{const d=window.__ANI_DEBUG__;d.setInvincible();d.setManualStep();d.setElapsed(200);});
  await page.evaluate(()=>window.__ANI_DEBUG__.advance(2));
  const s=await st(page);
  await page.locator('[data-pause]').click();await page.locator('.pause-screen').waitFor();const summary=await page.locator('.pause-summary').textContent();
  await page.locator('[data-title]').click();await page.locator('[data-end-run]').click();await page.locator('.result').waitFor();await page.waitForTimeout(300);
  const text=await page.locator('.result').innerText();const title=await page.locator('.result h1, .result header, .result .screen-frame > *').first().innerText().catch(()=>'');
  const coins=+(text.match(/획득 금화\s*\+(\d+)/)?.[1]??-1);
  await shot(page,`result-coins-${swarm?'swarm':'noswarm'}`);
  out.coins.push({swarm,coinsAtEnd:s.coins,coinsResult:coins,summary,resultHead:text.split('\n')[0],modeTagOnResult:text.includes('와글와글'),kills:s.kills,time:s.time});
  console.log(JSON.stringify(out.coins.at(-1)));
 }finally{await browser.close();}
}
// toggle persistence + layout in 3 viewports
for(const [vn,vp] of Object.entries(VP)){
 const {browser,page,logs}=await launch(vp);
 try{
  await page.goto(url('?debug=1&seed=7'));await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();
  const box=page.locator('[data-swarm-mode]');const before=await box.isChecked();
  await page.locator('label.swarm-toggle').scrollIntoViewIfNeeded();
  await shot(page,`stage-select-${vn}-off`);
  await page.locator('label.swarm-toggle').click();const on=await box.isChecked();
  const bb=await page.locator('label.swarm-toggle').boundingBox();const inside=bb.x>=0&&bb.x+bb.width<=vp.width&&bb.y>=0&&bb.y+bb.height<=vp.height;
  await shot(page,`stage-select-${vn}-on`);
  const saved=await page.evaluate(()=>window.__ANI_DEBUG__.getSave().settings.swarmMode);
  await page.reload();await page.getByTestId('start').click();await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();
  const afterReload=await page.locator('[data-swarm-mode]').isChecked();
  out.toggle.push({vn,before,on,saved,afterReload,toggleBox:bb,insideViewport:inside});console.log(JSON.stringify(out.toggle.at(-1)));
 }finally{await browser.close();}
}
save('item5b-coins-toggle',out);
