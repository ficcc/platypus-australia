import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openPlatypus, problemsOn, toPart } from './helpers.ts';
import { winFill, winHunt, winPing, winSpot, type Way } from './play.ts';

/* A visit from the first page to the last, the way a child would make it. */
const PARTS = [...readFileSync('site/story.html', 'utf8').matchAll(/data-part="([a-z]+)"/g)].map((m) => m[1]!);
const WINS: Record<string, (page: Page, way: Way) => Promise<void>> = { hunt: winHunt, fill: winFill, ping: winPing, spot: winSpot };
const ready = (page: Page) => expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
/** The names of the parts, or their glowing dots: whichever this screen shows. */
const names = (page: Page) => page.locator('#chips button, #dots button').filter({ visible: true });
const openedAll = async (page: Page) => { for (const summary of await page.locator('.why summary').all()) if (await summary.isVisible()) await summary.click(); };

test('a whole visit asks no other site for anything, and stores nothing', async ({ page, context, isMobile, baseURL }) => {
  test.slow();
  const outside: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(`${baseURL}/`) && !/^(data|blob):/.test(r.url())) outside.push(r.url()); });
  const problems = problemsOn(page);
  const stored = () => page.evaluate(() => localStorage.length + sessionStorage.length);

  // Every part of the platypus, with what it can do and how we know.
  await openPlatypus(page);
  await names(page).first().click();
  for (let i = 0; i < 6; i++) {
    const card = page.locator('#parts li.on');
    await expect(card).toBeVisible();
    await card.locator('summary').click();
    if (await page.locator('#act').isVisible()) await page.locator('#act').click();
    await page.getByRole('button', { name: 'Next part' }).click();
  }
  await page.getByRole('button', { name: 'Whole platypus' }).click();
  expect(await stored()).toBe(0);

  // The whole story, with every game won.
  await page.getByRole('link', { name: 'Follow him home' }).click();
  await ready(page);
  for (const id of PARTS) {
    if (WINS[id]) { await WINS[id](page, isMobile ? 'finger' : 'mouse'); continue; }
    for (const p of [0.2, 0.9]) await toPart(page, id, p);
    const summary = page.locator(`[data-part="${id}"] .why summary`);
    if (await summary.count() > 0) await summary.click();
  }
  expect(await stored()).toBe(0);

  // The sources, and back to the chapters.
  await page.locator('#menu').getByRole('link', { name: 'Sources' }).click();
  await expect(page).toHaveURL(`${baseURL}/sources.html`);
  await openedAll(page);
  await page.locator('#menu').getByRole('link', { name: 'Games' }).click();
  await expect(page).toHaveURL(`${baseURL}/index.html#chapters`);
  for (const picture of await page.locator('#chapter-cards img').all()) await picture.scrollIntoViewIfNeeded();
  await page.waitForLoadState('networkidle');

  expect(outside).toEqual([]);
  expect(problems).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await stored()).toBe(0);
});

test('the whole visit works from the keyboard', async ({ page, isMobile, baseURL }) => {
  test.skip(isMobile, 'needs a keyboard');
  test.slow();
  const problems = problemsOn(page);
  const enter = async (name: string, where = page.locator('main')) => { await where.getByRole('link', { name, exact: true }).focus(); await page.keyboard.press('Enter'); };

  await openPlatypus(page);
  const heading = page.locator('#parts li.on h2');
  await names(page).first().focus();
  for (let i = 0; i < 6; i++) {
    await page.keyboard.press('Enter');
    await expect(heading).toBeFocused();
    await page.getByRole('button', { name: 'Next part' }).focus();
  }
  await expect(page.locator('#parts li.on')).toContainText('You found every part!');
  await page.keyboard.press('Escape');
  await expect(heading).toHaveCount(0);

  // Each game has a button on its chapter's card, and can be won without a mouse.
  for (const [name, id] of [['Hunt in the dark', 'hunt'], ['Fill the pond', 'fill'], ['Hear his first ping', 'ping'], ['Spot the platypus', 'spot']] as const) {
    if (!page.url().includes('index.html')) await page.goto('/index.html');
    await enter(name, page.locator('#chapter-cards'));
    await expect(page).toHaveURL(`${baseURL}/story.html#${id}`);
    await ready(page);
    await expect(page.locator(`#${id}-title`)).toBeInViewport();
    await WINS[id]!(page, 'keys');
  }

  // The numbers in the bar go to the chapters.
  await page.goto('/story.html');
  await ready(page);
  for (const [i, number] of (await page.locator('#numbers a').all()).entries()) {
    await number.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#now-at')).toHaveText(new RegExp(`^Chapter ${i + 1}: `));
  }
  // From the last chapter, on to the end, the sources and back.
  await page.locator('#menu').getByRole('link', { name: 'Sources' }).focus();
  await expect(page.locator('#menu').getByRole('link', { name: 'Sources' })).toBeInViewport({ ratio: 1 });
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(`${baseURL}/sources.html`);
  const first = page.locator('.why').first();
  await first.locator('summary').focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('open');
  await page.locator('#menu').getByRole('link', { name: 'Games' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#chapters h2')).toBeInViewport();
  expect(problems).toEqual([]);
});
