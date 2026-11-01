import { test, expect } from '@playwright/test';
test('slow human click resumes',async({page})=>{
  await page.goto('/');await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
  await page.waitForTimeout(800);await page.keyboard.press('Escape');await page.locator('[data-resume]').waitFor();await page.waitForTimeout(400);
  const b=(await page.locator('[data-resume]').boundingBox())!;await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.waitForTimeout(150);await page.mouse.up();
  await expect(page.locator('[data-scene="Pause"]')).toHaveCount(0);
});
test.describe('touch',()=>{
  test.use({hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  test('held tap resumes',async({page})=>{
    await page.goto('/?debug=1');await page.getByTestId('start').click();await page.getByTestId('play').click();await page.getByTestId('depart').click();await page.locator('[data-scene="HUD"]').waitFor();
    await page.locator('[data-pause]').tap();await page.locator('[data-resume]').waitFor();await page.waitForTimeout(400);
    const b=(await page.locator('[data-resume]').boundingBox())!,cdp=await page.context().newCDPSession(page),point=[{x:b.x+b.width/2,y:b.y+b.height/2}];
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:point});await page.waitForTimeout(150);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await expect(page.locator('[data-scene="Pause"]')).toHaveCount(0);
  });
});
