import { expect, test, type Page } from '@playwright/test';
import { drag, faint, no3D, openPlatypus, problemsOn, shutOut, stray, within } from './helpers.ts';

const NAMES = ['Bill', 'Eyes and ears', 'Front feet', 'Fur', 'Spur', 'Tail'] as const;
const ACTS: Partial<Record<(typeof NAMES)[number], string>> = { Bill: 'Sense something', 'Eyes and ears': 'Shut them', 'Front feet': 'Paddle hard', Tail: 'Flick it' };
const CHAPTERS = [
  ['dry', 'The ponds dry up', null], ['zoo', 'A strange place', ['hunt', 'Hunt in the dark']], ['rain', 'Rain', ['fill', 'Fill the pond']], ['home', 'Home', ['ping', 'Hear his first ping']],
  ['wander', 'The wanderer', null], ['silence', 'Silence', null], ['find', 'Could you find one?', ['spot', 'Spot the platypus']],
] as const;
const card = (page: Page) => page.locator('#parts li.on');
const number = async (page: Page, name: string) => Number(await page.locator('#pond').getAttribute(`data-${name}`));
/** Where the dots are now. They ride on a platypus that moves. */
const dots = (page: Page) => page.locator('#dots button').evaluateAll((all) => all.map((b) => {
  const r = b.getBoundingClientRect();
  return { name: b.textContent!, x: r.left + r.width / 2, y: r.top + r.height / 2, shown: getComputedStyle(b).visibility === 'visible' && r.left > -20 && r.right < innerWidth + 20 };
}));
const openFirst = (page: Page) => page.evaluate(() => { (document.querySelector('#dots button') as HTMLElement).click(); });

for (const [width, height] of [[1280, 800], [375, 812], [375, 667], [320, 568]] as const) {
  test(`at ${width} by ${height} the first screen shows a platypus, what this is, and the way into the story`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Meet the platypus.');
    await expect(page.getByRole('heading', { level: 1 })).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#intro')).toContainText('One dry summer, seven of them had to be rescued. This is the story of one who went home.');
    expect(await page.locator('#pond-still img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(300);
    await expect(page.getByRole('link', { name: 'Follow him home' })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole('link', { name: 'Follow him home' })).toHaveAttribute('href', 'story.html');
  });
}

test('seven numbered chapters in order, four with a game, each with its own picture', async ({ page }) => {
  await page.goto('/index.html');
  await expect(page.locator('#chapters > h2')).toHaveText('The platypus who went home, in seven chapters');
  await expect(page.locator('#chapter-cards h3')).toHaveText(CHAPTERS.map(([, name], i) => `${i + 1}. ${name}`));
  for (const [i, [id, , game]] of CHAPTERS.entries()) {
    const item = page.locator('#chapter-cards li').nth(i);
    await expect(item.locator('h3 a')).toHaveAttribute('href', `story.html#${id}`);
    if (game) { await expect(item.locator('.go')).toHaveText(game[1]); await expect(item.locator('.go')).toHaveAttribute('href', `story.html#${game[0]}`); } else await expect(item.locator('.go')).toHaveCount(0);
    await item.locator('img').scrollIntoViewIfNeeded();
    expect(await item.locator('img').evaluate((img: HTMLImageElement) => img.decode().then(() => img.naturalWidth))).toBeGreaterThan(0);
  }
});

test('a tap on a card’s picture opens its chapter, and a tap on its button opens the game', async ({ page, baseURL }) => {
  await page.goto('/index.html');
  const second = page.locator('#chapter-cards li').nth(1);
  await second.locator('img').scrollIntoViewIfNeeded();
  const box = (await second.locator('img').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(`${baseURL}/story.html#zoo`);
  await page.goBack();
  await expect(second).toBeInViewport();
  await second.getByRole('link', { name: 'Hunt in the dark' }).click();
  await expect(page).toHaveURL(`${baseURL}/story.html#hunt`);
});

test('curious people can get to the sources and to the other animals', async ({ page }) => {
  await page.goto('/index.html');
  const more = page.locator('#curious');
  await expect(more.getByRole('link', { name: 'Sources' })).toHaveAttribute('href', 'sources.html');
  await expect(more).toContainText('Where every fact comes from.');
  await expect(more.getByRole('link', { name: 'Meet a whale who swam 6,200 km' })).toHaveAttribute('href', 'https://ficcc.github.io/humpbacks-australia/');
  await expect(more.getByRole('link', { name: 'Meet a wombat who moved in' })).toHaveAttribute('href', 'https://ficcc.github.io/wombat-australia/');
  await expect(more.getByRole('link', { name: 'Australian Animal Stories' })).toHaveAttribute('href', 'https://ficcc.github.io/bush-and-burrow/');
});

test('the cards leave no gap at the end of a row', async ({ page }) => {
  await page.goto('/index.html');
  const rows = await page.locator('#chapter-cards li').evaluateAll((cards) => {
    const byTop = new Map<number, number>();
    for (const c of cards) { const b = c.getBoundingClientRect(); byTop.set(Math.round(b.top), Math.max(byTop.get(Math.round(b.top)) ?? 0, b.right)); }
    return [...byTop.values()];
  });
  for (const right of rows) expect(Math.abs(right - rows[0]!)).toBeLessThanOrEqual(1);
});

for (const [width, height] of [[320, 568], [375, 812], [812, 375], [667, 375], [768, 1024], [1024, 768], [1280, 800], [1366, 768]] as const) {
  test(`at ${width} by ${height} nothing scrolls sideways and no words overlap`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await page.goto('/index.html');
    await page.evaluate(() => document.fonts.ready);
    expect(await stray(page, '#menu a, #intro > *, #chips, #hint, #chapters > h2, #chapters li, #chapters .go, #curious h2, #curious li')).toEqual([]);
  });
}

/** Opens all six parts from their names, and nothing goes wrong on the way. */
async function readAll(page: Page): Promise<void> {
  const chips = page.locator('#chips button');
  await expect(chips).toHaveText([...NAMES]);
  for (const [i, name] of NAMES.entries()) {
    await chips.nth(i).click();
    await expect(card(page).getByRole('heading')).toHaveText(name);
    await expect(card(page)).toContainText(i < NAMES.length - 1 ? `${i + 1} of 6 parts found` : 'You found every part!');
    await expect(page.locator('#act')).toBeHidden();
  }
  await card(page).locator('summary').click();
  await expect(card(page).locator('.why a').first()).toBeVisible();
}

test('without 3D there is a still picture and the same six cards', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => { if (r.url().includes('scene-')) asked.push(r.url()); });
  const problems = problemsOn(page);
  await no3D(page);
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'flat');
  await expect(page.locator('#pond-still img')).toBeVisible();
  await readAll(page);
  await expect(page.locator('#hint')).toBeHidden();
  expect(problems).toEqual([]);
  expect(asked, 'the 3D code is not fetched for nothing').toEqual([]);
});

test('Next part goes round all six, and Whole platypus goes back', async ({ page }) => {
  await no3D(page);
  await page.goto('/index.html');
  await page.locator('#chips button').nth(4).click();
  for (const name of ['Tail', 'Bill', 'Eyes and ears', 'Front feet', 'Fur', 'Spur']) {
    await page.getByRole('button', { name: 'Next part' }).click();
    await expect(card(page).getByRole('heading')).toHaveText(name);
  }
  await page.getByRole('button', { name: 'Whole platypus' }).click();
  await expect(card(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

test('by keyboard a name opens with Enter and closes with Escape, and focus goes along', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await no3D(page);
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'flat');
  await page.getByRole('link', { name: 'Follow him home' }).focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('#chips button').first()).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Bill' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#chips button').first()).toBeFocused();
});

test('it is there in 3D, with glowing dots to tap', async ({ page }) => {
  const problems = problemsOn(page);
  await openPlatypus(page);
  await expect(page.locator('#invite')).toHaveText('Tap a glowing dot to find out what each part does.');
  await expect(page.locator('#hint')).toHaveText('Drag to spin the platypus');
  const shown = (await dots(page)).filter((d) => d.shown);
  expect(shown.length).toBeGreaterThanOrEqual(5);
  const { x, y, name } = shown.find((d) => d.name === 'Front feet')!;
  await page.mouse.click(x, y);
  await expect(card(page).getByRole('heading')).toHaveText(name);
  expect(problems).toEqual([]);
});

test('every part opens from its dot or its name, and all six can be found', async ({ page, isMobile }) => {
  // One part after another, beside other tests that also draw in 3D.
  test.slow();
  await openPlatypus(page);
  await openFirst(page);
  for (const [i, name] of NAMES.entries()) {
    await expect(card(page).getByRole('heading')).toHaveText(name);
    if (ACTS[name]) await expect(page.locator('#act')).toHaveText(ACTS[name]); else await expect(page.locator('#act')).toBeHidden();
    if (name === 'Eyes and ears') await expect.poll(() => number(page, 'shut'), within(10_000)).toBeGreaterThan(0.9);
    // The part is on the free side of the stage, not behind its card.
    await expect.poll(async () => {
      const dot = (await dots(page))[i]!;
      const box = (await card(page).boundingBox())!;
      return isMobile ? dot.y < box.y : dot.x > box.x + box.width;
    }, { message: name, ...within(10_000) }).toBe(true);
    if (i < NAMES.length - 1) await page.getByRole('button', { name: 'Next part' }).click();
  }
  await expect(card(page)).toContainText('You found every part!');
});

test('quick taps: the last one wins, and nothing from the others happens late', async ({ page }) => {
  await openPlatypus(page);
  for (const part of [1, 5]) await page.evaluate((i) => { (document.querySelectorAll('#dots button')[i] as HTMLElement).click(); }, part);
  await expect(card(page).getByRole('heading')).toHaveText('Tail');
  await page.waitForTimeout(1500);
  expect(await number(page, 'shut')).toBe(0);
  await expect(page.locator('#act')).toHaveText('Flick it');
});

/** A place on the stage with nothing but the pond under it. */
const openWater = (page: Page) => page.evaluate((): [number, number] => {
  for (let y = innerHeight * 0.75; y > innerHeight * 0.3; y -= 10) if (document.elementFromPoint(innerWidth * 0.7, y)?.id === 'pond') return [innerWidth * 0.7, y];
  throw new Error('no open water');
});

test('dragging spins it, and a finger moving up still scrolls the page', async ({ page, isMobile }) => {
  await openPlatypus(page);
  const was = await number(page, 'turn');
  await drag(page, isMobile, await openWater(page), -160, 0);
  await expect.poll(async () => Math.abs((await number(page, 'turn')) - was)).toBeGreaterThan(0.7);
  expect(await page.evaluate(() => scrollY)).toBe(0);
  await expect(page.locator('#hint')).toBeHidden();
  if (!isMobile) return;
  await page.waitForTimeout(800);
  const before = await number(page, 'turn');
  await drag(page, isMobile, await openWater(page), 0, -200);
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(80);
  expect(Math.abs((await number(page, 'turn')) - before)).toBeLessThan(0.3);
});

test('a drag that starts on a dot spins it and does not open the part', async ({ page, isMobile }) => {
  await openPlatypus(page);
  const dot = (await dots(page)).find((d) => d.name === 'Front feet')!;
  const was = await number(page, 'turn');
  await drag(page, isMobile, [dot.x, dot.y], -160, 0);
  await expect.poll(async () => Math.abs((await number(page, 'turn')) - was)).toBeGreaterThan(0.7);
  await expect(card(page)).toHaveCount(0);
  // The next tap works as usual.
  await expect.poll(async () => (await dots(page)).some((d) => d.shown)).toBe(true);
  await openFirst(page);
  await expect(card(page)).toHaveCount(1);
});

test('a tap that wobbles a little still opens the part', async ({ page, isMobile }) => {
  await openPlatypus(page);
  const dot = (await dots(page)).find((d) => d.name === 'Front feet')!;
  const wobble = [1, 2, 3, 3, 2, 4, 5, 4, 3, 3];
  if (isMobile) {
    const phone = await page.context().newCDPSession(page);
    const at = (d: number) => [{ x: dot.x + d, y: dot.y + d / 2 }];
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) });
    for (const d of wobble) await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(d) });
    await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(dot.x, dot.y);
    await page.mouse.down();
    for (const d of wobble) await page.mouse.move(dot.x + d, dot.y + d / 2);
    await page.mouse.up();
  }
  await expect(card(page).getByRole('heading')).toHaveText('Front feet');
});

test('a slow tap opens the part too: the dot waits while it is held', async ({ page, isMobile }) => {
  await openPlatypus(page);
  const feet = async () => (await dots(page)).find((d) => d.name === 'Front feet')!;
  const { x, y } = await feet();
  const phone = isMobile ? await page.context().newCDPSession(page) : null;
  if (phone) await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await page.mouse.move(x, y); await page.mouse.down(); }
  // The picture that was being drawn just then still comes.
  await page.evaluate(async () => { for (let i = 0; i < 2; i++) await new Promise((done) => { requestAnimationFrame(done); }); });
  const from = await feet();
  await page.waitForTimeout(450);
  const to = await feet();
  expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(1);
  if (phone) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
  await expect(card(page).getByRole('heading')).toHaveText('Front feet');
});

test('a tap is for the dot on which the finger came down, even if the dot moves a little just then', async ({ page, isMobile }) => {
  await openPlatypus(page);
  const { x, y } = (await dots(page)).find((d) => d.name === 'Front feet')!;
  const phone = isMobile ? await page.context().newCDPSession(page) : null;
  const down = async () => { if (phone) await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); else { await page.mouse.move(x, y); await page.mouse.down(); } };
  const up = async () => { if (phone) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); };
  // The dot stands still while it is held, so the test can say where: as far away as a slow phone's last picture could take it, and more.
  await page.evaluate(() => addEventListener('pointerdown', (e) => { const dot = (e.target as Element).closest<HTMLElement>('#dots button')!; const { left, top } = dot.parentElement!.getBoundingClientRect(); dot.style.transform = `translate(${e.clientX - left + 60}px, ${e.clientY - top}px)`; }, { once: true }));
  await down();
  await up();
  await expect(card(page).getByRole('heading')).toHaveText('Front feet');
  // A tap on the water next to it opens nothing.
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
  const stage = (await page.locator('#pond-stage').boundingBox())!;
  if (phone) await page.touchscreen.tap(stage.x + 8, stage.y + stage.height * 0.42); else await page.mouse.click(stage.x + stage.width - 8, stage.y + stage.height * 0.42);
  await page.waitForTimeout(300);
  await expect(card(page)).toHaveCount(0);
});

test('after many spins, a part is reached by the short way round', async ({ page }) => {
  await openPlatypus(page);
  // All at once: without a graphics card, every step of a drag waits for a picture.
  await page.locator('#pond').evaluate((pond) => { for (let i = 0; i < 30; i++) pond.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' })); });
  await expect.poll(() => number(page, 'turn')).toBeGreaterThan(6);
  // Adds up every turn as it is drawn, so it does not matter how slowly that goes.
  await page.evaluate(() => {
    const pond = document.querySelector<HTMLElement>('#pond')!;
    let last: number | null = null;
    let sum = 0;
    new MutationObserver(() => {
      const now = Number(pond.dataset.turn);
      sum += Math.abs(now - (last ?? now));
      last = now;
      pond.dataset.turned = String(sum);
    }).observe(pond, { attributeFilter: ['data-turn'] });
    (document.querySelectorAll('#dots button')[0] as HTMLElement).click();
  });
  let turned: number | null = null;
  await expect.poll(async () => { const was = turned; const said = await page.locator('#pond').getAttribute('data-turned'); turned = said === null ? null : Number(said); return turned !== null && was !== null && turned - was < 0.02; }, { intervals: [700], ...within(15_000) }).toBe(true);
  // Thirty presses are 7.5 radians, a little more than one whole turn from where the bill is seen best.
  expect(turned).toBeLessThan(1.8);
});

test('the arrow keys spin it, Escape goes back, and focus returns to what opened the card', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  await openPlatypus(page);
  await page.locator('#pond').focus();
  const was = await number(page, 'turn');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect.poll(async () => Math.abs((await number(page, 'turn')) - was)).toBeGreaterThan(0.7);
  await page.locator('#dots button').nth(1).focus();
  await page.keyboard.press('Enter');
  await expect(card(page).getByRole('heading', { name: 'Eyes and ears' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dots button').nth(1)).toBeFocused();
  // After Next part, Escape goes back to the part that was open then.
  await page.keyboard.press('Enter');
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Next part' }).click();
  await expect(card(page).getByRole('heading')).toHaveText('Fur');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dots button').nth(3)).toBeFocused();
});

/** Dots and names that lie on words, on each other, or off the screen. */
const crowded = (page: Page) => page.evaluate(() => {
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible';
  const touch = (a: DOMRect, b: DOMRect) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const words = [...document.querySelectorAll('#menu a, #intro > *, #chips, #hint')].filter(shown);
  const all = [...document.querySelectorAll('#dots button')].filter(shown).map((dot) => ({ name: dot.textContent!, marks: [...dot.querySelectorAll('i, span')].filter(shown).map((m) => ({ kind: m.tagName === 'I' ? 'dot' : 'name', box: m.getBoundingClientRect() })) }));
  return all.flatMap(({ name, marks }) => marks.flatMap(({ kind, box }) => [
    ...(box.left < 0 || box.right > innerWidth ? [`${name} ${kind} is off the screen`] : []),
    ...words.filter((w) => touch(box, w.getBoundingClientRect())).map((w) => `${name} ${kind} is on "${w.textContent!.trim().slice(0, 20)}"`),
    ...all.filter((o) => o.name !== name).flatMap((o) => o.marks.filter((m) => touch(box, m.box)).map((m) => `${name} ${kind} is on the ${o.name} ${m.kind}`)),
  ]));
});
for (const [width, height] of [[320, 568], [375, 667], [768, 1024], [1024, 768], [812, 375], [1200, 700], [1366, 768], [1920, 1000]] as const) {
  test(`at ${width} by ${height} the dots stay clear of the words, each other and the edge while it sways`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openPlatypus(page);
    const found = new Set<string>();
    // It sways one way for four and a half seconds, then the other way for nine.
    for (let i = 0; i < 15; i++) { for (const c of await crowded(page)) found.add(c); await page.waitForTimeout(950); }
    expect([...found]).toEqual([]);
  });
}

for (const [width, height] of [[768, 1024], [1024, 768], [812, 375], [667, 375], [320, 568]] as const) {
  test(`at ${width} by ${height} an open card fits, and the part is beside or above it`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openPlatypus(page);
    await openFirst(page);
    for (const [i, name] of NAMES.entries()) {
      await expect(card(page).getByRole('heading')).toHaveText(name);
      const { left, top, right, bottom, low } = await card(page).evaluate((el) => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, low: document.querySelector('#menu a')!.getBoundingClientRect().bottom }; });
      expect(left >= 0 && right <= width && top >= low && bottom <= height, `${name}: ${[left, top, right, bottom].map(Math.round).join(' ')}`).toBe(true);
      await expect(card(page).getByRole('heading')).toBeInViewport({ ratio: 1 });
      await expect.poll(async () => { const d = (await dots(page))[i]!; return d.x > 0 && d.x < width && d.y > 0 && (d.x > right || d.y < top); }, { message: name, ...within(10_000) }).toBe(true);
      await page.getByRole('button', { name: 'Next part' }).click();
    }
  });
}

test('every word can be read against what is really behind it', async ({ page, context }) => {
  test.slow();
  const words = '#menu a, #intro > *, #hint, #chips button, #parts li.on :is(h2, p, button, summary), #dots span';
  const blank = await context.newPage();
  await page.bringToFront();
  await openPlatypus(page);
  await page.waitForTimeout(600);
  expect(await faint(page, blank, words), 'first view').toEqual([]);
  await openFirst(page);
  for (const name of NAMES) {
    await expect(card(page).getByRole('heading')).toHaveText(name);
    await page.waitForTimeout(1800);
    expect.soft(await faint(page, blank, words), name).toEqual([]);
    await page.getByRole('button', { name: 'Next part' }).click();
  }
});

test('it rests when it is out of sight', async ({ page }) => {
  await openPlatypus(page);
  await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(300);
  const rested = await number(page, 'frames');
  await page.waitForTimeout(400);
  expect(await number(page, 'frames')).toBe(rested);
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await expect.poll(() => number(page, 'frames')).toBeGreaterThan(rested);
});

test('the 3D code still says who wrote it, as its licence asks', async ({ page }) => {
  const code = page.waitForResponse('**/assets/scene-*.js');
  await page.goto('/index.html');
  expect(await (await code).text()).toMatch(/Copyright.{0,40}Three\.js Authors/i);
});

test('if the page’s own script cannot be loaded, the parts can still be read', async ({ page }) => {
  await page.route('**/assets/index-*.js', (route) => route.abort());
  await page.goto('/index.html');
  for (const name of NAMES) await expect(page.getByRole('heading', { name, exact: true })).toBeVisible(within(10_000));
});

test('if the 3D code cannot be loaded the page goes on without it', async ({ page }) => {
  await page.route('**/assets/scene-*.js', (route) => route.abort());
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'flat');
  await readAll(page);
});

test('Games in the menu goes down the page without starting it again', async ({ page }) => {
  await openPlatypus(page);
  await page.evaluate(() => { document.body.dataset.same = 'yes'; });
  await page.locator('#menu').getByRole('link', { name: 'Games' }).click();
  await expect(page.locator('#chapters > h2')).toBeInViewport();
  await expect(page.locator('body')).toHaveAttribute('data-same', 'yes');
});

test('losing the 3D with a card open keeps the card', async ({ page }) => {
  await openPlatypus(page);
  await openFirst(page);
  await page.locator('#pond').evaluate((c: HTMLCanvasElement) => c.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext());
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'flat');
  await expect(page.locator('#parts li.on h2')).toBeVisible();
  await expect(page.locator('#act')).toBeHidden();
  await expect(page.locator('#pond')).toHaveCount(0);
  await expect(page.locator('#pond-still img')).toHaveCSS('opacity', '1');
  await page.getByRole('button', { name: 'Next part' }).click();
  await expect(card(page)).toHaveCount(1);
});

test('with less motion nothing moves by itself, and an action shows its result at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openPlatypus(page);
  await page.waitForTimeout(300);
  const [frames, before] = [await number(page, 'frames'), (await page.screenshot()).toString('base64')];
  await page.waitForTimeout(1000);
  expect(await number(page, 'frames')).toBe(frames);
  expect((await page.screenshot()).toString('base64') === before).toBe(true);
  // The eyes shut at once: every value on the way is written down, and there is none between open and shut.
  await page.evaluate(() => {
    const pond = document.getElementById('pond')!;
    new MutationObserver(() => { const now = Number(pond.dataset.shut); if (now > 0 && now < 1) pond.dataset.between = String(now); }).observe(pond, { attributeFilter: ['data-shut'] });
    (document.querySelectorAll('#dots button')[1] as HTMLElement).click();
  });
  await expect.poll(() => number(page, 'shut')).toBe(1);
  await expect(page.locator('#pond')).not.toHaveAttribute('data-between');
  await expect.poll(async () => { const drawn = await number(page, 'frames'); await page.waitForTimeout(200); return await number(page, 'frames') === drawn; }).toBe(true);
  const opened = (await page.screenshot()).toString('base64');
  await page.waitForTimeout(500);
  expect((await page.screenshot()).toString('base64') === opened).toBe(true);
});

test('the dots are on it from the moment they appear', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, me) => {
      if (document.querySelector<HTMLElement>('#meet')?.dataset.platypus !== 'ready') return;
      me.disconnect();
      document.documentElement.dataset.first = [...document.querySelectorAll<HTMLElement>('#dots button')].filter((d) => !d.style.transform).length.toString();
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['data-platypus'] });
  });
  await openPlatypus(page);
  await expect(page.locator('html')).toHaveAttribute('data-first', '0');
});

test('no serious accessibility problems, with each part open', async ({ page }) => {
  test.slow();
  await openPlatypus(page);
  expect(await shutOut(page), 'first view').toEqual([]);
  await openFirst(page);
  for (const name of NAMES) {
    await expect(card(page).getByRole('heading')).toHaveText(name);
    await card(page).locator('summary').click();
    expect.soft(await shutOut(page), name).toEqual([]);
    await page.getByRole('button', { name: 'Next part' }).click();
  }
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('every word, card, source and link is there, in order', async ({ page }) => {
    await page.goto('/index.html');
    await expect(page.locator('#parts h2')).toHaveText([...NAMES]);
    for (const h of await page.locator('#parts h2').all()) await expect(h).toBeVisible();
    await expect(page.locator('#parts .why')).toHaveCount(6);
    await page.locator('#parts summary').first().click();
    await expect(page.locator('#parts .why a').first()).toBeVisible();
    await expect(page.locator('#pond-still img')).toBeVisible();
    await expect(page.locator('#chapter-cards a')).toHaveCount(7 + 4);
    await expect(page.locator('button:visible')).toHaveCount(0);
  });
});

/** Whether the shrimp beside the bill can be seen, or else what is wrong. */
const shrimpSeen = (page: Page) => page.evaluate(() => {
  const pond = document.getElementById('pond')!;
  if (!pond.dataset.shrimp) return 'it is not there';
  const stage = pond.getBoundingClientRect();
  const ends = pond.dataset.shrimp.split(' ').map((p) => p.split(',').map(Number)).map(([x, y]) => [x! + stage.left, y! + stage.top] as const);
  if (ends.some(([x, y]) => x < stage.left || x > stage.right || y > stage.bottom)) return 'some of it is outside the picture';
  const [left, right] = [Math.min(...ends.map(([x]) => x)), Math.max(...ends.map(([x]) => x))];
  const [top, bottom] = [Math.min(...ends.map(([, y]) => y)), Math.max(...ends.map(([, y]) => y))];
  const over = [...document.querySelectorAll('#menu, #parts li.on, #chips button')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && Math.min(b.right, right) > Math.max(b.left, left) && Math.min(b.bottom, bottom) > Math.max(b.top, top); });
  return over.length ? `behind ${over.map((e) => e.id || e.textContent!.trim().slice(0, 12)).join(', ')}` : 'yes';
});
for (const [width, height] of [[375, 812], [390, 664], [375, 553], [320, 568], [768, 1024], [1280, 800]] as const) {
  test(`at ${width} by ${height} the shrimp that the bill feels can be seen`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openPlatypus(page);
    await openFirst(page);
    // It comes by itself, a moment after the card. The camera is on its way until then.
    await expect.poll(() => shrimpSeen(page), within(20_000)).toBe('yes');
    // It is still there when everything has come to rest.
    await page.waitForTimeout(700);
    expect(await shrimpSeen(page)).toBe('yes');
  });
}

test('on a device that draws only three pictures a second, the shrimp still comes and stays a while', async ({ page }) => {
  test.slow();
  await page.addInitScript(() => {
    window.requestAnimationFrame = (draw) => window.setTimeout(() => draw(performance.now()), 330);
    window.cancelAnimationFrame = (which) => window.clearTimeout(which);
  });
  await openPlatypus(page);
  await openFirst(page);
  await expect.poll(() => shrimpSeen(page), within(20_000)).toBe('yes');
  await page.waitForTimeout(2000);
  expect(await shrimpSeen(page)).toBe('yes');
  // It leaves again by itself.
  await expect.poll(() => shrimpSeen(page), within(30_000)).toBe('it is not there');
});
