import {test,expect,type Page} from '@playwright/test';

async function openSelect(page:Page){
  await page.goto('/');await page.getByTestId('start').click();await page.locator('[data-character]').first().waitFor();
}
const lockedCount=(page:Page)=>page.locator('[data-character].locked').count();

test('cheat unlock is hidden when the server does not allow it',async({page})=>{
  await openSelect(page);
  await expect(page.locator('[data-cheat-unlock]')).toHaveCount(0);
  expect(await lockedCount(page)).toBeGreaterThan(0);
});

test('cheat unlock appears for an allowed caller and unlocks every character persistently',async({page})=>{
  await page.route('**/api/cheat',route=>route.fulfill({json:{cheat:true}}));
  await openSelect(page);
  await page.locator('[data-cheat-unlock]').click();
  await expect(page.locator('[data-character].locked')).toHaveCount(0);
  await page.reload();await page.getByTestId('start').click();
  await expect(page.locator('[data-character].locked')).toHaveCount(0);
});

test('a denied answer keeps the button hidden',async({page})=>{
  await page.route('**/api/cheat',route=>route.fulfill({json:{cheat:false}}));
  await openSelect(page);
  await expect(page.locator('[data-cheat-unlock]')).toHaveCount(0);
});
