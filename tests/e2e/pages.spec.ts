import { expect, test } from '@playwright/test';
import { openStory, toPart } from './helpers.ts';

const PAGES = ['index.html', 'story.html', 'sources.html'];

test('every page has one main heading, its own title and the same menu', async ({ page }) => {
  const titles = new Set<string>();
  for (const path of PAGES) {
    await page.goto(`/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    const menu = page.getByRole('navigation', { name: 'Main' });
    await expect(menu.getByRole('link')).toHaveText(['The story', 'Games', 'Sources']);
    await expect(menu.locator('[aria-current]')).toHaveCount(path === 'index.html' ? 0 : 1);
    titles.add(await page.title());
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(titles.size).toBe(PAGES.length);
});

test('the licences of the lettering and of the 3D library are beside the pages', async ({ page }) => {
  const got = await page.request.get('/licences.txt');
  expect(got.status()).toBe(200);
  expect(got.headers()['content-type']).toContain('text/plain');
  for (const words of ['Source Serif 4', 'Source Sans 3', 'SIL OPEN FONT LICENSE', 'three.js']) expect(await got.text()).toContain(words);
});

test('no page has an error, or asks another site for anything', async ({ page, baseURL }) => {
  const problems: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith(`${baseURL}/`) && !r.url().startsWith('data:')) problems.push(r.url()); });
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  for (const path of PAGES) { await page.goto(`/${path}`); await page.waitForLoadState('networkidle'); }
  expect(problems).toEqual([]);
});

test('Games, on any page, opens the front page at the chapters', async ({ page, baseURL }) => {
  for (const path of ['story.html', 'sources.html']) {
    await page.goto(`/${path}`);
    // In the story the menu waits at the end.
    if (path === 'story.html') { await openStory(page); await toPart(page, 'end', 0.5); }
    await page.locator('#menu').getByRole('link', { name: 'Games' }).click();
    await expect(page).toHaveURL(`${baseURL}/index.html#chapters`);
  }
});
