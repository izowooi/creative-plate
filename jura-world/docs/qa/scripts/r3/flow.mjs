import {launch,shot,st,SHOTS,URL} from './lib.mjs';
const vpName=process.argv[2]||'d';const vp=vpName==='m'?{width:390,height:844}:{width:1280,height:720};
const {browser,page,logs}=await launch(vp);
await page.goto(URL);await page.waitForTimeout(2500);await shot(page,`${vpName}-01-title`);
await page.getByRole('button',{name:'도감',exact:true}).click();await page.waitForTimeout(400);await shot(page,`${vpName}-02-codex-weapons`);
for(const t of ['passives','recipes','enemies']){await page.locator(`[data-tab="${t}"]`).click();await page.waitForTimeout(300);await shot(page,`${vpName}-02-codex-${t}`);}
await page.locator('[data-close]').click();
await page.getByRole('button',{name:'설정',exact:true}).click();await page.waitForTimeout(300);await shot(page,`${vpName}-03-settings`);await page.getByRole('button',{name:'설정 닫기'}).click();
await page.getByTestId('start').click();await page.waitForTimeout(800);await shot(page,`${vpName}-04-charselect`);
for(const c of ['mongi','blue','mickey','ari','lucy','mao']){await page.locator(`[data-character="${c}"]`).click();await page.waitForTimeout(150);await shot(page,`${vpName}-04-char-${c}-locked`);
  console.log(c,'desc:',(await page.locator('.character-description').innerText()).replace(/\n+/g,' | '));}
await page.locator('[data-character="anni"]').click();await page.getByTestId('play').click();await page.waitForTimeout(600);await shot(page,`${vpName}-05-stage`);
await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();await page.waitForTimeout(1500);await shot(page,`${vpName}-06-game-start`);
console.log(JSON.stringify(await st(page)).slice(0,600));
console.log('LOGS',logs);
await browser.close();
