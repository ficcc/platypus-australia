import { expect, test } from '@playwright/test';
import { slowPhone } from './helpers.ts';

/* Timed one at a time, after every other test, so nothing else is using the computer. */
test('the front page can be read and used within three seconds, and the platypus is in 3D within eight', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/index.html', { waitUntil: 'commit' });
  await expect(page.locator('#chips button').first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => page.locator('#pond-still img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0), { intervals: [50] }).toBe(true);
  const usable = seconds();
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'ready', { timeout: 15_000 });
  const whole = seconds();
  console.log(`front page usable in ${usable.toFixed(2)} s, platypus in 3D in ${whole.toFixed(2)} s`);
  expect(usable).toBeLessThan(3);
  expect(whole).toBeLessThan(8);
  expect(asked.filter((path) => /story|sources/.test(path)), 'nothing of another page is fetched').toEqual([]);
});

test('the sources page is ready within three seconds', async ({ page }) => {
  const { seconds } = await slowPhone(page);
  await page.goto('/sources.html', { waitUntil: 'commit' });
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 10_000 });
  await page.evaluate(() => document.fonts.ready);
  const ready = seconds();
  console.log(`sources page ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
});
