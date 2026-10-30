import { test, expect, type Page } from '@playwright/test';
import type { AniDebug } from '../src/systems/Debug';
declare global { interface Window { __ANI_DEBUG__: AniDebug } }
async function start(page: Page, debug = true): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(debug ? '/?debug=1' : '/');
  await page.getByTestId('start').click();
  await expect(page.locator('[data-character]')).toHaveCount(7);
  await page.locator('[data-character="anni"]').click();
  await page.getByTestId('play').click();
  await expect(page.locator('[data-scene="HUD"]')).toBeVisible();
  await page.evaluate(() => window.__ANI_DEBUG__.setInvincible());
  return errors;
}
async function advance(page: Page, seconds: number, speed = 15): Promise<void> {
  const target = await page.evaluate(seconds => { window.__ANI_DEBUG__.setTimeScale(15); return window.__ANI_DEBUG__.getState().time + seconds; }, seconds);
  await page.evaluate(speed => window.__ANI_DEBUG__.setTimeScale(speed), speed);
  await expect.poll(async () => page.evaluate(() => {
    const d = window.__ANI_DEBUG__; if (d.getState().scene === 'LevelUp') d.chooseUpgrade(0); return d.getState().time;
  }), { timeout: 60_000, intervals: [50, 100] }).toBeGreaterThanOrEqual(target);
  await page.evaluate(() => window.__ANI_DEBUG__.setTimeScale(1));
}
test('title → character → 60 seconds, 600-enemy crowd, pause and result', async ({ page }) => {
  const errors = await start(page);
  await expect(page.getByTestId('debug-overlay')).toBeVisible();
  await advance(page, 60);
  let state = await page.evaluate(() => window.__ANI_DEBUG__.getState());
  expect(state.time).toBeGreaterThanOrEqual(60); expect(state.kills).toBeGreaterThan(0);
  expect(state.fps).toBeGreaterThan(30);
  if (state.scene === 'LevelUp') await page.evaluate(() => window.__ANI_DEBUG__.chooseUpgrade(0));
  await page.evaluate(() => window.__ANI_DEBUG__.spawnEnemies(900, 280));
  await expect.poll(() => page.evaluate(() => window.__ANI_DEBUG__.getState().enemies)).toBeGreaterThanOrEqual(600);
  // Keep the crowd dense despite automatic attacks; dismiss upgrades promptly so the simulation keeps running.
  const upkeep = await page.evaluate(() => window.setInterval(() => {
    const d = window.__ANI_DEBUG__; d.chooseUpgrade(-1);
    const count = d.getState().enemies;
    if (count < 900) d.spawnEnemies(900 - count, 280);
  }, 25));
  const samples: number[] = [];
  for (let i = 0; i < 6; i++) {
    await page.waitForTimeout(500);
    const sample = await page.evaluate(() => window.__ANI_DEBUG__.getState());
    expect(sample.enemies).toBeGreaterThanOrEqual(600); samples.push(sample.fps);
  }
  const averageFps = samples.reduce((s, n) => s + n, 0) / samples.length;
  console.log(`600+ crowd FPS samples: ${samples.map(n=>n.toFixed(1)).join(', ')}; mean ${averageFps.toFixed(1)}`);
  expect(averageFps).toBeGreaterThan(30);
  expect(await page.evaluate(() => window.__ANI_DEBUG__.getState().enemies)).toBeGreaterThanOrEqual(600);
  await page.screenshot({ path: 'test-results/visual-crowd.png' });
  await page.evaluate(id => clearInterval(id), upkeep);
  await expect.poll(() => page.evaluate(() => { const d = window.__ANI_DEBUG__; d.chooseUpgrade(-1); return d.getState().scene; })).toBe('Game');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-scene="Pause"]')).toBeVisible();
  const before = await page.evaluate(() => window.__ANI_DEBUG__.getState().time);
  await page.waitForTimeout(250);
  expect(await page.evaluate(() => window.__ANI_DEBUG__.getState().time)).toBe(before);
  await page.keyboard.press('p');
  await expect(page.locator('[data-scene="Pause"]')).toHaveCount(0);
  await page.evaluate(() => { const d = window.__ANI_DEBUG__; d.chooseUpgrade(-1); d.setDuration(d.getState().time + 1); d.setTimeScale(5); });
  await expect(page.getByTestId('retry')).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ani-survivor-v1') ?? '{}'));
  expect(saved.bestSeconds).toBeGreaterThan(60); expect(saved.bestKills).toBeGreaterThan(0);
  await page.getByTestId('retry').click(); await page.getByTestId('play').click();
  await expect(page.locator('[data-scene="HUD"]')).toBeVisible();
  state = await page.evaluate(() => window.__ANI_DEBUG__.getState());
  expect(state.time).toBeLessThan(2); expect(state.level).toBe(1); expect(state.timeScale).toBe(1);
  expect(errors).toEqual([]);
});
test('upgrade, passive, chest evolution and every weapon pattern', async ({ page }) => {
  const errors = await start(page, false);
  await expect(page.getByTestId('debug-overlay')).toHaveCount(0);
  await page.evaluate(() => window.__ANI_DEBUG__.levelUp());
  await expect(page.locator('[data-scene="LevelUp"]')).toBeVisible();
  await expect(page.locator('[data-upgrade]')).toHaveCount(3);
  await page.locator('[data-reroll]').click();
  await page.locator('[data-upgrade="0"]').click();
  await page.evaluate(() => {
    const d = window.__ANI_DEBUG__; d.giveWeapon('petal'); d.giveWeapon('petal'); d.givePassive('sprout'); d.spawnPickup('chest');
  });
  await expect.poll(() => page.evaluate(() => window.__ANI_DEBUG__.getState().weapons.find(w => w.id === 'petal')?.evolved)).toBe(true);
  const state = await page.evaluate(() => window.__ANI_DEBUG__.getState()); expect(state.playerStats!.growth).toBeGreaterThan(1);
  const patterns = ['projectile','directional','orbit','aura','area_drop','boomerang','bounce','chain','melee_arc'] as const;
  await page.evaluate(() => { window.__ANI_DEBUG__.giveWeapon('hoop'); window.__ANI_DEBUG__.giveWeapon('puddle'); window.__ANI_DEBUG__.spawnEnemies(200); });
  for (const pattern of patterns) {
    await page.evaluate(pattern => window.__ANI_DEBUG__.setWeaponPattern('petal', pattern), pattern);
    await advance(page, 3, 5);
    expect((await page.evaluate(() => window.__ANI_DEBUG__.getState())).weapons[0].pattern).toBe(pattern);
  }
  for (const kind of ['heal','magnet','bomb'] as const) { await page.evaluate(kind => window.__ANI_DEBUG__.spawnPickup(kind), kind); await page.waitForTimeout(100); }
  expect(errors).toEqual([]);
});
test('portrait / landscape resize and drag joystick', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await start(page);
  const startX = await page.evaluate(() => window.__ANI_DEBUG__.getState().player!.x);
  await page.mouse.move(120, 440); await page.mouse.down(); await page.mouse.move(200, 440); await page.waitForTimeout(350); await page.mouse.up();
  expect(await page.evaluate(() => window.__ANI_DEBUG__.getState().player!.x)).toBeGreaterThan(startX + 20);
  await page.setViewportSize({ width: 844, height: 390 });
  await expect(page.locator('canvas')).toHaveAttribute('width', '844');
  await expect(page.locator('canvas')).toHaveAttribute('height', '390');
  await page.getByRole('button', { name: '일시정지', exact: true }).click();
  await expect(page.locator('[data-scene="Pause"]')).toBeVisible();
  await page.locator('[data-resume]').click();
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(200); await page.keyboard.up('ArrowRight');
  expect(errors).toEqual([]);
});
