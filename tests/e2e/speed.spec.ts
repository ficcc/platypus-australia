import { expect, test, type Page } from '@playwright/test';
import { openStory, slowPhone, toPart } from './helpers.ts';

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

test('the story is ready within three seconds, and fetches nothing it does not need', async ({ page }) => {
  const { asked, seconds } = await slowPhone(page);
  await page.goto('/story.html', { waitUntil: 'commit' });
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true', { timeout: 10_000 });
  await expect(page.locator('.beat.on').first()).toBeInViewport();
  const ready = seconds();
  console.log(`story ready in ${ready.toFixed(2)} s`);
  expect(ready).toBeLessThan(3);
  expect(asked.filter((path) => /scene|front|sources/.test(path)), 'nothing of another page is fetched').toEqual([]);
});

/** How many pictures a second a slow phone draws, scrolling from one moment to another in three seconds. */
async function smoothness(page: Page, from: [string, number], to: [string, number]): Promise<number> {
  const at = async (moment: [string, number]) => { await toPart(page, ...moment); return page.evaluate(() => scrollY); };
  const end = await at(to);
  const start = await at(from);
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return page.evaluate(([from, to]) => new Promise<number>((done) => {
    const start = performance.now();
    let frames = 0;
    const next = (now: number): void => {
      const t = (now - start) / 3000;
      if (t >= 1) { done(frames / 3); return; }
      frames++;
      scrollTo({ top: from + (to - from) * Math.max(0, t), behavior: 'instant' });
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }), [start, end] as const);
}
for (const [name, from, to] of [['the drying pond', ['dry', 0], ['dry', 1]], ['the ring that opens the zoo', ['dry', 1], ['zoo', 0.2]], ['the pool at the zoo', ['zoo', 0], ['zoo', 1]], ['the hunt', ['hunt', 0.2], ['hunt', 0.6]], ['the rain', ['rain', 0.5], ['rain', 1]], ['the pond to fill', ['fill', 0.2], ['fill', 0.6]], ['the way home', ['home', 0], ['home', 1]], ['the ping game', ['ping', 0.2], ['ping', 0.6]], ['the wanderer', ['wander', 0.2], ['wander', 1]], ['the silence', ['silence', 0], ['silence', 1]]] as [string, [string, number], [string, number]][]) {
  test(`${name} moves smoothly on a slow phone`, async ({ page }) => {
    await openStory(page);
    const speed = await smoothness(page, from, to);
    console.log(`${name}: ${speed.toFixed(0)} pictures a second`);
    expect(speed).toBeGreaterThanOrEqual(30);
  });
}
