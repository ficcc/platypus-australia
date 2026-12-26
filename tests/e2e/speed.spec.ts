import { expect, test, type Page } from '@playwright/test';
import { openStory, slowPhone, toGame, toPart } from './helpers.ts';
import { canPick, dropThree, HUMPS, huntUntil, level, makeItRain, pickOne, pingSays, spotSays, startHunt } from './play.ts';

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

/** How many pictures a second a slow phone draws in the next three seconds. It can scroll from one place to another meanwhile. */
async function pictures(page: Page, path?: [from: number, to: number]): Promise<number> {
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  return page.evaluate((path) => new Promise<number>((done) => {
    const start = performance.now();
    let frames = 0;
    const next = (now: number): void => {
      const t = (now - start) / 3000;
      if (t >= 1) { done(frames / 3); return; }
      frames++;
      if (path) scrollTo({ top: path[0] + (path[1] - path[0]) * Math.max(0, t), behavior: 'instant' });
      requestAnimationFrame(next);
    };
    requestAnimationFrame(next);
  }), path);
}
/** GitHub's machines draw on the processor, which no phone does, and some are a third slower than others: the same scene came to 29 and to 43. There the limit only finds what has become much slower. */
const LEAST = process.env.GITHUB_ACTIONS ? 20 : 30;
const keepsUp = (name: string, speed: number): void => {
  console.log(`${name}: ${speed.toFixed(0)} pictures a second`);
  expect(speed, name).toBeGreaterThanOrEqual(LEAST);
};

type Moment = [part: string, p: number];
const scrolling = (rows: [name: string, from: Moment, to: Moment][]): void => {
  for (const [name, from, to] of rows) {
    test(`${name} moves smoothly on a slow phone`, async ({ page }) => {
      await openStory(page);
      const at = async (moment: Moment) => { await toPart(page, ...moment); return page.evaluate(() => scrollY); };
      const end = await at(to);
      keepsUp(name, await pictures(page, [await at(from), end]));
    });
  }
};
scrolling([
  ['the drying pond', ['dry', 0], ['dry', 1]], ['the ring that opens the zoo', ['dry', 1], ['zoo', 0.2]], ['the pool at the zoo', ['zoo', 0], ['zoo', 1]], ['the hunt', ['hunt', 0.2], ['hunt', 0.6]],
  ['the rain', ['rain', 0.5], ['rain', 1]], ['the pond to fill', ['fill', 0.2], ['fill', 0.6]], ['the way home', ['home', 0], ['home', 1]], ['the ping game', ['ping', 0.2], ['ping', 0.6]],
  ['the wanderer', ['wander', 0.2], ['wander', 1]], ['the silence', ['silence', 0], ['silence', 1]], ['the pond at dusk', ['find', 0], ['find', 1]], ['the four shapes', ['spot', 0.2], ['spot', 0.6]], ['the last ring', ['end', 0], ['end', 1]],
]);

test('hunting stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await startHunt(page, 'finger');
  const [speed] = await Promise.all([pictures(page), huntUntil(page, 5, 'finger')]);
  keepsUp('playing the hunt', speed);
});

test('the rain in the game falls smoothly on a slow phone', async ({ page }) => {
  await openStory(page);
  const stop = await makeItRain(page, 'finger');
  keepsUp('playing with the rain', await pictures(page));
  // It rained all that time.
  expect(await level(page)).toBeGreaterThan(0.2);
  await stop();
});

test('listening for him stays smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'ping');
  await dropThree(page, 'finger');
  await expect(pingSays(page)).not.toHaveText('');
  keepsUp('listening for the ping', await pictures(page));
});

test('four shapes on the water, and the dive, stay smooth on a slow phone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'spot');
  for (const many of [2, 3, 4]) { await canPick(page, many); await pickOne(page, 'finger', HUMPS); }
  await canPick(page, 4);
  keepsUp('four shapes on the water', await pictures(page));
  await pickOne(page, 'finger', HUMPS);
  await expect(spotSays(page)).toHaveText(/^All four!/);
  keepsUp('the dive', await pictures(page));
});

/* As it will be if the study’s authors say yes, with made-up places and weeks. */
test.describe('with data', () => {
  test.use({ baseURL: 'http://localhost:4174' });
  scrolling([['the map week by week', ['wander', 0.1], ['wander', 1]], ['the map gone quiet', ['silence', 0], ['silence', 1]], ['the map to guess on', ['guess', 0.2], ['guess', 0.6]]]);
  test('guessing stays smooth on a slow phone', async ({ page }) => {
    await openStory(page);
    await toGame(page, 'guess');
    await page.locator('#guess-picks button').first().click();
    keepsUp('the next week lights up', await pictures(page));
  });
});
