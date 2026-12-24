import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import type { DataSource, Sourced } from '../../content/schema.ts';
import { shutOut, stray } from './helpers.ts';

const read = <T>(name: string) => JSON.parse(readFileSync(`content/${name}.json`, 'utf8')) as T;
const sources = read<DataSource[]>('sources');
const facts = ['parts', 'story'].flatMap((name) => Object.values(read<Record<string, Sourced>>(name))).flatMap((s) => s.facts);
const DISAGREE = 'What the sources disagree on';
const OURS = 'What we made up';
const openAll = async (page: Page) => { for (const summary of await page.locator('.why summary').all()) await summary.click(); };

test('it says who told us each fact, with a link to the page and the place on it', async ({ page }) => {
  await page.goto('/sources.html');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Where every fact comes from');
  await expect(page.locator('[id^="source-"] h3')).toHaveText(sources.map((s) => s.name));
  // Each page is there once, however many facts came from it.
  const links = await page.locator('[id^="source-"] a').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).getAttribute('href')));
  expect(new Set(links).size).toBe(links.length);
  for (const { url } of facts) expect(links).toContain(url);
  await openAll(page);
  for (const f of facts) await expect(page.locator('.told li', { hasText: f.text }).filter({ hasText: f.where }), f.id).toBeVisible();
});

test('it says what the sources disagree on, and what this site says', async ({ page }) => {
  await page.goto('/sources.html');
  const part = page.locator('section', { has: page.getByRole('heading', { name: DISAGREE }) });
  await expect(part.getByRole('heading', { level: 3 })).toHaveText(['When did he go home?', 'Which two never made it home?']);
  await expect(part).toContainText('We can’t tell who is right. The scientists who followed the platypuses wrote the study, so this site uses its month: May 2020.');
  await expect(part).toContainText('So this site says only: two never made it home.');
});

test('it says what we made up, and gives him no name', async ({ page }) => {
  await page.goto('/sources.html');
  const part = page.locator('section', { has: page.getByRole('heading', { name: OURS }) });
  await expect(part.getByRole('heading', { level: 3 })).toHaveText(['The platypus', 'The ponds', 'The games', 'Not his name']);
  await expect(part).toContainText('Scientists call him M5. We don’t give him a made-up name.');
});

test('the first lines lead to every part of the page', async ({ page }) => {
  await page.goto('/sources.html');
  for (const [words, heading] of [['what they disagree on', DISAGREE], ['what we made up', OURS]] as const) {
    await page.goto('/sources.html');
    await page.getByRole('link', { name: words }).click();
    await expect(page.getByRole('heading', { name: heading })).toBeInViewport({ ratio: 1 });
  }
});

for (const [width, height] of [[1280, 800], [768, 1024], [375, 812], [320, 568]] as const) {
  test(`at ${width} by ${height} nothing on the sources page overlaps or sticks out, open or closed`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/sources.html');
    const blocks = '#menu a, h1, h2, h3, main p, main li, main summary';
    expect(await stray(page, blocks)).toEqual([]);
    await openAll(page);
    expect(await stray(page, blocks)).toEqual([]);
  });
}

test('everyone can use it', async ({ page }) => {
  await page.goto('/sources.html');
  expect(await shutOut(page)).toEqual([]);
  await openAll(page);
  expect(await shutOut(page)).toEqual([]);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('all of it is there', async ({ page }) => {
    await page.goto('/sources.html');
    await expect(page.locator('[id^="source-"]')).toHaveCount(sources.length);
    for (const name of [DISAGREE, OURS]) await expect(page.getByRole('heading', { name })).toBeVisible();
    await page.locator('.why summary').first().click();
    await expect(page.locator('.told li').first()).toBeVisible();
  });
});
