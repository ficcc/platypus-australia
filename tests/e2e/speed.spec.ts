import { expect, test } from '@playwright/test';

/* Timed one at a time, after every other test, so nothing else is using the computer. */
test('the sources page is ready within three seconds', async ({ page }) => {
  await page.goto('/sources.html');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 3_000 });
});
