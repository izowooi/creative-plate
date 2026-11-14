import { expect, test } from '@playwright/test';
const sizes=[{mode:'desktop',width:1280,height:720},{mode:'phone-portrait',width:390,height:844},{mode:'phone-landscape',width:844,height:390}];
test('loading screen paints from HTML alone, before any script arrives',async({page})=>{
  await page.route(/\.js(\?|$)/,route=>setTimeout(()=>void route.continue().catch(()=>undefined),4000));
  const started=Date.now();await page.goto('/',{waitUntil:'commit'});
  await expect(page.locator('#splash')).toBeVisible();await expect(page.locator('#splash .bar')).toBeVisible();
  expect(Date.now()-started).toBeLessThan(1000);
  await page.waitForTimeout(1100);await page.screenshot({path:'docs/qa/shots/first-screen-r7/splash-desktop.png'});
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'docs/qa/shots/first-screen-r7/splash-phone-portrait.png'});
});
test('title appears while play assets are still loading, and departure waits for them',async({page})=>{
  let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});
  await page.route(/\/assets\/(audio|anim|enemies)\//,async route=>{await gate;await route.continue().catch(()=>undefined);});
  await page.goto('/?debug=1');await page.getByTestId('start').click();
  await expect(page.locator('#splash')).toHaveCount(0);
  await page.getByTestId('play').click();await page.getByTestId('depart').click();
  await expect(page.getByTestId('depart')).toContainText('소풍 가방 싸는 중');
  expect(await page.evaluate(()=>window.__ANI_DEBUG__.getState().scene)).toBe('StageSelect');
  release();
  await expect.poll(()=>page.evaluate(()=>window.__ANI_DEBUG__.getState().scene),{timeout:20_000}).toBe('Game');
});
test('every public asset request carries a content version so it can be cached forever',async({page})=>{
  const loose:string[]=[];page.on('request',request=>{const url=new URL(request.url());if(url.pathname.startsWith('/assets/') && !url.searchParams.has('v') && !/-[\w-]{8}\.(js|css)$/.test(url.pathname))loose.push(url.pathname);});
  await page.goto('/?debug=1');await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();
  await expect.poll(()=>page.evaluate(()=>window.__ANI_DEBUG__.getState().scene),{timeout:20_000}).toBe('Game');
  expect(loose).toEqual([]);
});
for(const size of sizes)test(`title art and motion fit ${size.mode}`,async({page})=>{
  await page.setViewportSize(size);await page.goto('/?debug=1');await page.getByTestId('start').waitFor();
  await expect(page.locator('#splash')).toHaveCount(0);await page.waitForTimeout(1500);
  expect(await page.evaluate(()=>document.documentElement.dataset.motion)).toBe('full');
  const box=await page.getByTestId('start').boundingBox();expect(box && box.x>=0 && box.y>=0 && box.x+box.width<=size.width && box.y+box.height<=size.height).toBe(true);
  await page.screenshot({path:`docs/qa/shots/first-screen-r7/title-${size.mode}.png`});
});
