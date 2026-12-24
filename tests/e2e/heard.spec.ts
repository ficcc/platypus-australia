import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { firstWeeks, heardAt, topPlace, total, type HeardFile } from '../../shared/heard.ts';
import { stacked } from '../../site/src/draw/pond.ts';
import { layoutPlaces, mapFrame, mapRoom, nameSpots } from '../../site/src/draw/map.ts';
import { faint, openStory, shining, shutOut, toPart } from './helpers.ts';

/* The site as it will be when the study’s authors say yes. The places, weeks and words here are made up. */
const { places, weeks, stills, neighbour } = JSON.parse(readFileSync('tests/fixtures/heard-full.json', 'utf8')) as Required<HeardFile>;
/** The middle of a week’s time on the page. */
const during = (i: number) => 0.12 + ((i + 0.5) / weeks.length) * 0.83;
const day = (from: string) => new Date(`${from}T00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const words = (i: number) => ({ when: `Week of ${day(weeks[i]!.from)}`, heard: `Heard ${total(weeks[i]!).toLocaleString('en-AU')} times, at ${heardAt(weeks[i]!)} places` });
const wander = (page: Page) => page.locator('[data-part="wander"]');

test('scrolling goes through the weeks, and says how often he was heard in each', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'wander', 0.04);
  await expect(page.locator('#week')).toHaveCSS('opacity', '0');
  await expect(page.locator('#week[aria-live], #week[role=status]')).toHaveCount(0);
  for (const i of weeks.keys()) {
    await toPart(page, 'wander', during(i));
    await expect(page.locator('#week b')).toHaveText(words(i).when);
    await expect(page.locator('#week span')).toHaveText(words(i).heard);
  }
  await expect(page.locator('#week')).toHaveCSS('opacity', '1');
  // Backwards too.
  await toPart(page, 'wander', during(3));
  await expect(page.locator('#week b')).toHaveText(words(3).when);
});

test('exactly the places that heard him shine, and the one that heard him most shines brightest', async ({ page }) => {
  await openStory(page);
  for (const i of [0, 4, 9, 13, 19]) {
    await toPart(page, 'wander', during(i));
    const { counts } = weeks[i]!;
    await expect.poll(async () => (await shining(page, 'wander', places)).map((v) => v > -15), { message: `week ${i + 1}` }).toEqual(counts.map((n) => n > 0));
    const lights = await shining(page, 'wander', places);
    expect(lights.indexOf(Math.max(...lights)), `week ${i + 1}`).toBe(topPlace(weeks[i]!));
  }
});

/** Whether there is a ring of this colour round a place. */
const ringed = async (page: Page, place: number, is: 'white' | 'pink') => {
  const picture = wander(page).locator('.scene');
  const { w, h } = await picture.evaluate((c) => ({ w: c.clientWidth, h: c.clientHeight }));
  const { x, y, r } = layoutPlaces(places, mapFrame(w, h, { named: true, ring: false }))[place]!;
  return picture.evaluate((c: HTMLCanvasElement, [x, y, r, pink]) => {
    const k = c.width / c.clientWidth;
    const round = Array.from({ length: 24 }, (_, i) => [...c.getContext('2d')!.getImageData((x! + Math.cos(i * 0.2618) * r!) * k, (y! + Math.sin(i * 0.2618) * r!) * k, 1, 1).data]);
    return round.filter(([red, green, blue]) => red! > 235 && (pink ? green! < 215 && green! > 150 && blue! > 120 : green! > 235 && blue! > 235)).length > 12;
  }, [x, y, r + 7, is === 'pink' ? 1 : 0]);
};
test('a place that hears him for the first time has a white ring for three weeks, and hers a pink one', async ({ page }) => {
  await openStory(page);
  const first = firstWeeks(weeks);
  const i = first.findIndex((f) => f > 1 && f < weeks.length - 4);
  for (const [week, ring] of [[first[i]! - 1, false], [first[i]!, true], [first[i]! + 2, true], [first[i]! + 3, false]] as const) {
    await toPart(page, 'wander', during(week));
    await expect.poll(() => ringed(page, i, 'white'), { message: `${places[i]!.name}, week ${week + 1}` }).toBe(ring);
  }
  // Those that heard him in the first week of all are not news.
  await toPart(page, 'wander', during(0));
  await page.waitForTimeout(300);
  for (const [j, f] of first.entries()) if (f === 0) expect(await ringed(page, j, 'white'), places[j]!.name).toBe(false);
  const hers = places.findIndex((p) => p.name === neighbour);
  for (const [p, ring] of [[0.45, false], [0.6, true], [0.8, false]] as const) {
    await toPart(page, 'wander', p);
    await expect.poll(() => ringed(page, hers, 'pink'), { message: `at ${p}` }).toBe(ring);
  }
});

test('when the words have gone the weeks go on, and the sources can still be reached by keyboard', async ({ page, isMobile }) => {
  await openStory(page);
  await toPart(page, 'wander', 0.6);
  await expect(wander(page).locator('.card')).toHaveCSS('opacity', '1');
  await toPart(page, 'wander', 0.85);
  await expect(wander(page).locator('.card')).toHaveCSS('opacity', '0');
  await expect(page.locator('#week')).toHaveCSS('opacity', '1');
  if (isMobile) return;
  // The words come back with the focus, so that nobody is on a button they cannot see.
  await wander(page).locator('summary').focus();
  await expect(wander(page).locator('.card')).toHaveCSS('opacity', '1');
  await expect(wander(page).locator('summary')).toBeInViewport({ ratio: 1 });
});

for (const [width, height] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [320, 568], [812, 375], [667, 375]] as const) {
  test(`at ${width} by ${height} the map has its own room, and no name touches another`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    const { w, h } = await wander(page).locator('.scene').evaluate((c) => ({ w: c.clientWidth, h: c.clientHeight }));
    const room = mapRoom(w, h);
    // The words, the note and the week with the longest name are outside the room of the map.
    for (const p of [0.02, 0.2, 0.31, 0.6]) {
      await toPart(page, 'wander', p);
      if (p > 0.1) await page.locator('#week').evaluate((week) => { week.querySelector('b')!.textContent = 'Week of 27 September 2020'; week.querySelector('span')!.textContent = 'Heard 2,888 times, at 11 places'; });
      const inTheWay = await wander(page).evaluate((part, room) => [...part.querySelectorAll('.card, .note')].filter((e) => getComputedStyle(e).opacity !== '0').flatMap((e) => {
        const b = e.getBoundingClientRect();
        const [across, down] = [Math.min(b.right, room.x + room.w) - Math.max(b.left, room.x), Math.min(b.bottom, room.y + room.h) - Math.max(b.top, room.y)];
        return across > 0 && down > 0 ? [`${e.id || e.className} by ${Math.round(across)} and ${Math.round(down)}`] : [];
      }), room);
      expect(inTheWay, `at ${p}`).toEqual([]);
    }
    // With the letters as wide as they really are.
    const wide = await page.evaluate(([names, size]) => {
      const g = document.createElement('canvas').getContext('2d')!;
      g.font = `600 ${size}px "Source Sans 3", sans-serif`;
      return Object.fromEntries((names as string[]).map((n) => [n, g.measureText(n).width]));
    }, [places.flatMap((p) => [p.name, ...p.name.split(' ')]), w < 500 ? 14 : 16] as const);
    const names = nameSpots(layoutPlaces(places, mapFrame(w, h, { named: true, ring: false })), places.map((p) => p.name), (t) => wide[t]!, room);
    for (const [i, { box: a, lines }] of names.entries()) {
      expect([a.x >= room.x, a.x + a.w <= room.x + room.w, a.y >= room.y - 1, a.y + a.h <= room.y + room.h + 1], lines.join(' ')).toEqual([true, true, true, true]);
      for (const { box: b, lines: other } of names.slice(i + 1)) expect(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0, `${lines.join(' ')} and ${other.join(' ')}`).toBe(false);
    }
    expect(stacked(w, h) || room.x > w * 0.3).toBe(true);
  });
}

test('with less motion three weeks stand still, each with its own number', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await expect(page.locator('#week')).toHaveCount(0);
  const figures = page.locator('.weeks figure');
  await expect(figures).toHaveCount(3);
  for (const [n, from] of stills.entries()) {
    const i = weeks.findIndex((w) => w.from === from);
    await expect(figures.nth(n).locator('figcaption')).toHaveText(`${words(i).when} ${words(i).heard}`);
    const canvas = figures.nth(n).locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    const { w, h } = await canvas.evaluate((c) => ({ w: c.clientWidth, h: c.clientHeight }));
    const spots = layoutPlaces(places, mapFrame(w, h, { named: true, ring: false, alone: true }));
    const lights = await canvas.evaluate((c: HTMLCanvasElement, spots) => spots.map(({ x, y }) => { const [red, , blue] = c.getContext('2d')!.getImageData((x * c.width) / c.clientWidth, (y * c.height) / c.clientHeight, 1, 1).data; return red! - blue! > -15; }), spots);
    expect(lights, from).toEqual(weeks[i]!.counts.map((c) => c > 0));
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
});

test('the week and the words can be read, and everyone can use the chapter', async ({ page, context }) => {
  await openStory(page);
  const blank = await context.newPage();
  await page.bringToFront();
  for (const p of [0.02, 0.2, 0.31, 0.6, 0.9]) {
    await toPart(page, 'wander', p);
    expect(await faint(page, blank, '[data-part="wander"]:not(.hushed) :is(.beat.on :is(h3, p), summary), .note:not(.started):not(#week), #week.on :is(b, span)'), `at ${p}`).toEqual([]);
  }
  await toPart(page, 'wander', 0.3);
  expect(await shutOut(page)).toEqual([]);
});

test('the front page has a button for the game', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#chapter-cards').getByRole('link', { name: 'Guess the pond' })).toHaveAttribute('href', 'story.html#guess');
});
