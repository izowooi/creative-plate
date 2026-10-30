// 해금 조건(몽이 2분 생존) → 결과 안내 → 새로고침 후 유지 → 캐릭터 선택 → 구매 해금(믹키 180) → 다시 소풍(재도전).
import {launch,shot,st,toGame,handleModal,URL} from './lib.mjs';
const {browser,page,logs}=await launch();
await toGame(page,{difficulty:'relaxed'});
const D=(f,...a)=>page.evaluate(([f,a])=>window.__ANI_DEBUG__[f](...a),[f,a]);const ctx={};
await D('setInvincible',true);await D('autopilot',true);
for(let i=0;i<600;i++){const s=await st(page);if(await handleModal(page,s,ctx))continue;if(s.time>=125)break;await D('advance',2);await page.waitForTimeout(40);}
await D('setInvincible',false);await D('autopilot',false);await D('damagePlayer',99999);
for(let i=0;i<20;i++){const s=await st(page);if(s.scene==='Revive'){await page.locator('[data-end]').click();}if(s.scene==='Result')break;if(s.scene==='LevelUp'){await handleModal(page,s,ctx);}await page.waitForTimeout(300);}
await page.waitForTimeout(500);
console.log('result unlock line:',(await page.locator('[data-scene="Result"]').innerText()).split('\n').filter(l=>/새 친구|해금/.test(l)).join(' | '));
await shot(page,'d-unlock-result');
console.log('save unlocked',JSON.stringify((await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).unlocked));
await page.reload();await page.waitForTimeout(1200);
console.log('after reload unlocked',JSON.stringify((await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).unlocked));
await page.getByTestId('start').click();await page.waitForTimeout(500);
console.log('char states',JSON.stringify(await page.evaluate(()=>[...document.querySelectorAll('[data-character]')].map(c=>[c.dataset.character,c.className.replace(/\s+/g,'.'),c.getAttribute('aria-disabled'),c.innerText.replace(/\n+/g,'/')]))));
await shot(page,'d-unlock-charselect');
// 구매 해금
await page.evaluate(()=>window.__ANI_DEBUG__.setCoins(200));
await page.locator('[data-character="mickey"]').click();await page.waitForTimeout(300);
const btns=await page.evaluate(()=>[...document.querySelectorAll('button')].map(b=>b.textContent.trim()).filter(Boolean));console.log('buttons after selecting locked mickey',JSON.stringify(btns));
await page.getByRole('button',{name:/초대/}).first().click().catch(e=>console.log('invite click fail',e.message.slice(0,80)));await page.waitForTimeout(400);
console.log('after purchase unlocked',JSON.stringify((await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).unlocked),'coins',(await page.evaluate(()=>window.__ANI_DEBUG__.getSave())).coins);
await shot(page,'d-unlock-mickey-bought');
await page.locator('[data-character="mickey"]').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();await page.waitForTimeout(800);
const s=await st(page);console.log('retry as mickey: scene',s.scene,'character',s.characterId,'weapons',JSON.stringify(s.weapons.map(w=>w.id)),'difficulty',s.difficulty);
console.log('LOGS',logs.filter(l=>!l.includes('GPU stall')));
await browser.close();
