import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { firstWeeks, heardAt, topPlace, total, type HeardFile } from '../../shared/heard.ts';
import { HEAD, roundsFrom } from '../../site/src/games/guess.ts';
import { stacked } from '../../site/src/draw/pond.ts';
import { faint, gameLayout, LIT, mapIn, openStory, problemsOn, shining, shutOut, spotsIn, toGame, toPart, withAddressBar } from './helpers.ts';

/* The site as it will be when the study’s authors say yes. The places, weeks and words here are made up. */
const { places, weeks, guess, stills, neighbour, sources, slots } = JSON.parse(readFileSync(process.env.HEARD || 'tests/fixtures/heard-full.json', 'utf8')) as Required<HeardFile>;
/** The middle of a week’s time on the page. */
const during = (i: number) => 0.12 + ((i + 0.5) / weeks.length) * 0.83;
const day = (from: string) => new Date(`${from}T00:00Z`).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const words = (i: number) => ({ when: `Week of ${day(weeks[i]!.from)}`, heard: `Heard ${total(weeks[i]!).toLocaleString('en-AU')} times, at ${heardAt(weeks[i]!)} places` });
const wander = (page: Page) => page.locator('[data-part="wander"]');
const map = (page: Page) => wander(page).locator('.scene');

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
    await expect.poll(async () => (await shining(map(page), places)).map((v) => v > LIT), { message: `week ${i + 1}` }).toEqual(counts.map((n) => n > 0));
    // The lights change slowly from one week to the next.
    await expect.poll(async () => { const lights = await shining(map(page), places); return lights.indexOf(Math.max(...lights)); }, { message: `week ${i + 1}` }).toBe(topPlace(weeks[i]!));
  }
});

/** Whether there is a ring of this colour round a place. */
const ringed = async (page: Page, place: number, is: 'white' | 'pink') => {
  const { x, y, r } = (await spotsIn(map(page), places))[place]!;
  return map(page).evaluate((c: HTMLCanvasElement, [x, y, r, pink]) => {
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

for (const [width, height] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [320, 568], [812, 375], [667, 375], [812, 325], [740, 280], [710, 280], [667, 335], [640, 330]] as const) {
  test(`at ${width} by ${height} the map has its own room, and no name touches another`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    const { w, h, room, names } = await mapIn(map(page), places);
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
      // Nor do they touch each other.
      const touching = await wander(page).evaluate((part) => {
        const all = [...part.querySelectorAll('.card, .note')].filter((e) => getComputedStyle(e).opacity !== '0').map((e) => ({ name: e.id || e.className, b: e.getBoundingClientRect() }));
        return all.flatMap(({ name, b }, i) => all.slice(i + 1).filter(({ b: o }) => Math.min(b.right, o.right) - Math.max(b.left, o.left) > 0 && Math.min(b.bottom, o.bottom) - Math.max(b.top, o.top) > 0).map((o) => `${name} and ${o.name} by ${Math.round(Math.min(b.bottom, o.b.bottom) - Math.max(b.top, o.b.top))}`));
      });
      expect(touching, `at ${p}`).toEqual([]);
    }
    for (const [i, { box: a, lines }] of names!.entries()) {
      expect([a.x >= room.x, a.x + a.w <= room.x + room.w, a.y >= room.y - 1, a.y + a.h <= room.y + room.h + 1], lines.join(' ')).toEqual([true, true, true, true]);
      for (const { box: b, lines: other } of names!.slice(i + 1)) expect(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) > 0 && Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) > 0, `${lines.join(' ')} and ${other.join(' ')}`).toBe(false);
    }
    expect(stacked(w, h) || room.x > w * 0.3).toBe(true);
  });
}

// There is no room for both on a low screen.
for (const [width, height, both] of [[740, 280, false], [667, 335, false], [844, 390, true]] as const) {
  test(`at ${width} by ${height} the week ${both ? 'is there beside the words' : 'waits until the words have gone'}`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    await toPart(page, 'wander', 0.6);
    await expect(wander(page).locator('.card')).toHaveCSS('opacity', '1');
    await expect(page.locator('#week')).toHaveCSS('opacity', both ? '1' : '0');
    await toPart(page, 'wander', 0.85);
    await expect(wander(page).locator('.card')).toHaveCSS('opacity', '0');
    await expect(page.locator('#week')).toHaveCSS('opacity', '1');
  });
}

for (const [width, height] of [[375, 700], [320, 568], [740, 320]] as const) {
  test(`at ${width} by ${height} with the address bar showing, every place is on the screen and above the words`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await withAddressBar(page);
    await openStory(page);
    await toPart(page, 'wander', 0.2);
    // The picture shows them where these sums say, and nothing lies on top of them there.
    await expect.poll(async () => (await shining(map(page), places)).map((v) => v > LIT)).toEqual(weeks[Math.floor(((0.2 - 0.12) / 0.83) * weeks.length)]!.counts.map((n) => n > 0));
    const spots = await spotsIn(map(page), places);
    const hidden = await page.evaluate((spots) => spots.flatMap(({ x, y, r }, i) => [[x, y - r], [x, y + r], [x - r, y], [x + r, y]].some(([a, b]) => { const top = document.elementFromPoint(a!, b!); return !top?.matches('.scene'); }) ? [i] : []), spots);
    expect(hidden.map((i) => places[i]!.name)).toEqual([]);
  });
}

for (const why of ['with less motion', 'on a very low screen'] as const) test(`${why} three weeks stand still, each with its own number`, async ({ page }) => {
  if (why === 'with less motion') await page.emulateMedia({ reducedMotion: 'reduce' }); else await page.setViewportSize({ width: 667, height: 300 });
  await openStory(page);
  await toPart(page, 'wander', 0.9);
  await expect(page.locator('#week')).toBeHidden();
  await expect(map(page)).toBeHidden();
  const figures = page.locator('.weeks figure');
  await expect(figures).toHaveCount(3);
  for (const [n, from] of stills.entries()) {
    const i = weeks.findIndex((w) => w.from === from);
    await expect(figures.nth(n).locator('figcaption')).toHaveText(`${words(i).when} ${words(i).heard}`);
    const canvas = figures.nth(n).locator('canvas');
    await canvas.scrollIntoViewIfNeeded();
    const lights = (await shining(canvas, places, {})).map((v) => v > LIT);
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

test('the sources page names the data right after the study, and tells what is real about the circles', async ({ page }) => {
  await page.goto('/sources.html');
  await expect(page.locator('[id^="source-"] h3').nth(0)).toHaveText('The study');
  await expect(page.locator('[id^="source-"] h3').nth(1)).toHaveText(sources[0]!.name);
  const data = page.locator(`#source-${sources[0]!.id}`);
  await expect(data).toContainText(sources[0]!.terms!);
  await data.locator('summary').click();
  await expect(data.locator('.told li').first()).toBeVisible();
  const circles = page.locator('#ours .fact', { has: page.getByRole('heading', { name: 'The ponds' }) });
  await expect(circles).toContainText(slots['made-map'] ?? 'That is not a map.');
});

test('the front page has a button for the game', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#chapter-cards').getByRole('link', { name: 'Guess the pond' })).toHaveAttribute('href', 'story.html#guess');
});

/* ---- Guess the pond ---- */

const rounds = roundsFrom({ mode: 'full', places, weeks, guess });
const nameOf = (i: number) => places[i]!.name;
const says = (page: Page) => page.locator('#guess-say');
const pad = (page: Page) => page.locator('#guess-pad');
const pick = (page: Page, place: number) => page.locator('#guess-picks').getByRole('button', { name: nameOf(place), exact: true });
const lit = async (page: Page) => (await shining(pad(page), places, { head: HEAD })).map((v) => v > LIT);
const heardIn = (i: number, when: 'before' | 'week') => rounds[i]![when].counts.map((n) => n > 0);
type Way = 'finger' | 'mouse' | 'keys' | 'map';
async function choose(page: Page, way: Way, place: number): Promise<void> {
  const button = pick(page, place);
  await expect(button).toBeEnabled();
  if (way === 'keys') { await button.focus(); await page.keyboard.press('Enter'); return; }
  if (way === 'finger') { await button.tap(); return; }
  if (way === 'mouse') { await button.click(); return; }
  const { x, y } = (await spotsIn(pad(page), places, { head: HEAD }))[place]!;
  await pad(page).click({ position: { x, y } });
}
const next = (page: Page, name = 'Next one') => page.getByRole('button', { name, exact: true });
/** Goes on to the next round. The button cannot be pressed at once. */
const goOn = async (page: Page) => { await expect(next(page)).toBeEnabled(); await next(page).click(); };

for (const way of ['finger', 'mouse', 'keys', 'map'] as const) {
  test(`the ponds can be guessed with ${{ finger: 'a finger', mouse: 'the mouse', keys: 'the keyboard', map: 'a click on the map' }[way]}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    const problems = problemsOn(page);
    await openStory(page);
    await toGame(page, 'guess');
    const top = await page.evaluate(() => scrollY);
    // The second and the fourth are guessed wrong.
    for (const [i, { answer, choices, before, week }] of rounds.entries()) {
      await expect(says(page)).toHaveText(`${i + 1} of 5. Pick one of the places with a ring.`);
      await expect(page.locator('#guess-week')).toHaveText(`Week of ${day(before.from)}`);
      await expect(page.locator('#guess-picks button')).toHaveText(choices.map(nameOf));
      await expect.poll(() => lit(page), { message: `before round ${i + 1}` }).toEqual(heardIn(i, 'before'));
      const right = i !== 1 && i !== 3;
      await choose(page, way, right ? answer : choices.find((c) => c !== answer)!);
      const said = right ? `Yes! ${nameOf(answer)} heard him most that week.` : `Not this time. ${nameOf(answer)} heard him most.`;
      await expect(says(page)).toHaveText(i < 4 ? said : `${said} You got 3 of 5.`);
      await expect(page.locator('#guess-week')).toHaveText(`Week of ${day(week.from)}`);
      await expect.poll(() => lit(page), { message: `round ${i + 1}` }).toEqual(heardIn(i, 'week'));
      // Two places can be nearly as bright, and the lights change gently.
      await expect.poll(async () => { const lights = await shining(pad(page), places, { head: HEAD }); return lights.indexOf(Math.max(...lights)); }, { message: `the brightest in round ${i + 1}` }).toBe(answer);
      const go = next(page, i < 4 ? 'Next one' : 'Play again');
      // Nobody who uses a keyboard is left without a button.
      await expect(go).toBeFocused();
      await expect(go).toBeEnabled();
      if (way === 'keys') { await page.keyboard.press('Enter'); await expect(page.locator('#guess-picks button').first()).toBeFocused(); } else await go.click();
    }
    await expect(says(page)).toHaveText('1 of 5. Pick one of the places with a ring.');
    expect(await page.evaluate(() => scrollY)).toBe(top);
    expect(problems).toEqual([]);
  });
}

test('a double tap does not skip the answer, or pick the next place', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'guess');
  await expect(pick(page, rounds[0]!.choices[1]!)).toBeEnabled();
  const { x, y, width, height } = (await pick(page, rounds[0]!.choices[1]!).boundingBox())!;
  const twice = async () => { for (let i = 0; i < 2; i++) await page.mouse.click(x + width / 2, y + height / 2); };
  await twice();
  await page.waitForTimeout(700);
  await expect(says(page)).toHaveText(/heard him most/);
  const go = (await next(page).boundingBox())!;
  for (let i = 0; i < 2; i++) await page.mouse.click(go.x + go.width / 2, go.y + go.height / 2);
  await page.waitForTimeout(700);
  await expect(says(page)).toHaveText('2 of 5. Pick one of the places with a ring.');
});

test('a click beside the places picks nothing, and a game left half way is as it was', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'guess');
  await expect(pick(page, rounds[0]!.answer)).toBeEnabled();
  await pad(page).click({ position: { x: 6, y: 90 } });
  await expect(says(page)).toHaveText('1 of 5. Pick one of the places with a ring.');
  // A place without a ring is no choice.
  const spots = await spotsIn(pad(page), places, { head: HEAD });
  const free = (i: number) => rounds[0]!.choices.every((c) => Math.hypot(spots[c]!.x - spots[i]!.x, spots[c]!.y - spots[i]!.y) > spots[c]!.r + spots[i]!.r + 20);
  const { x, y } = spots[places.findIndex((_, i) => !rounds[0]!.choices.includes(i) && free(i))]!;
  await pad(page).click({ position: { x, y } });
  await expect(says(page)).toHaveText('1 of 5. Pick one of the places with a ring.');
  await choose(page, 'mouse', rounds[0]!.answer);
  await goOn(page);
  await choose(page, 'mouse', rounds[1]!.answer);
  const said = `Yes! ${nameOf(rounds[1]!.answer)} heard him most that week.`;
  await expect(says(page)).toHaveText(said);
  await toPart(page, 'dry', 0.2);
  await page.waitForTimeout(600);
  await toGame(page, 'guess');
  await expect(says(page)).toHaveText(said);
  expect(await lit(page)).toEqual(heardIn(1, 'week'));
  await goOn(page);
  await expect(says(page)).toHaveText('3 of 5. Pick one of the places with a ring.');
});

test('the picture of the game says in words which places heard him', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'guess');
  const { before, week, answer } = rounds[0]!;
  const inWords = (w: typeof week) => {
    const order = w.counts.map((n, i) => ({ n, i })).filter((p) => p.n > 0).sort((a, b) => b.n - a.n).map((p) => nameOf(p.i));
    return `Week of ${day(w.from)}. These places heard him, the one that heard him most first: ${order.join(', ')}.`;
  };
  await expect(pad(page)).toHaveAttribute('aria-label', inWords(before));
  await choose(page, 'mouse', answer);
  await expect(pad(page)).toHaveAttribute('aria-label', inWords(week));
  expect(await shutOut(page)).toEqual([]);
});

test('with less motion the game stands still between picks, and can be played', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await toGame(page, 'guess');
  const picture = () => pad(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await page.waitForTimeout(300);
  const still = await picture();
  await page.waitForTimeout(400);
  expect(await picture()).toBe(still);
  await choose(page, 'mouse', rounds[0]!.answer);
  await expect.poll(() => lit(page)).toEqual(heardIn(0, 'week'));
});

for (const [width, height] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [375, 667], [320, 640], [320, 568], [812, 375]] as const) {
  test(`at ${width} by ${height} the guessing game fits, before and after a pick`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    await toGame(page, 'guess');
    expect(await gameLayout(page, 'guess')).toEqual([]);
    // On the smallest screens the page scrolls to the button, but the parts of the game keep their places.
    const place = () => pad(page).evaluate((c) => { const [a, b] = [c.getBoundingClientRect(), c.closest('.hold')!.getBoundingClientRect()]; return [a.width, a.height, a.top - b.top].map(Math.round); });
    const was = await place();
    await choose(page, 'mouse', rounds[0]!.choices.find((c) => c !== rounds[0]!.answer)!);
    // The longest thing it ever says.
    await says(page).evaluate((p) => { p.textContent = 'Not this time. Reading Lamp heard him most. You got 3 of 5.'; });
    expect(await gameLayout(page, 'guess')).toEqual([]);
    expect(await place(), 'the picture stays where it was').toEqual(was);
  });
}
