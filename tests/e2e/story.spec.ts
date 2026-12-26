import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { emptySpot } from '../../site/src/draw/map.ts';
import { countDrawing, drawn, faint, LIT, mapIn, openStory, shining, shutOut, spotsIn, toPart, withAddressBar } from './helpers.ts';
import { duskBox } from '../../site/src/draw/dusk.ts';
import { pondBox, reachOf, SQUASH } from '../../site/src/draw/pond.ts';

/* The parts, chapters and sentences come from the page itself, so every new chapter is tested as soon as it is written. */
const html = readFileSync('site/story.html', 'utf8');
const PARTS = [...html.matchAll(/data-part="([a-z]+)"/g)].map((m) => m[1]!);
const GAMES = ['hunt', 'fill', 'ping', 'guess', 'spot'].filter((id) => PARTS.includes(id));
const LEGS = PARTS.filter((id) => !GAMES.includes(id));
const CHAPTERS = [...html.matchAll(/<section class="chapter" id="([a-z]+)"/g)].map((m) => m[1]!);
const NAMES = [...html.matchAll(/aria-label="Chapter \d: ([^"]+)"/g)].map((m) => m[1]!);
const chapterOf = (id: string) => CHAPTERS.findLastIndex((c) => PARTS.indexOf(c) <= PARTS.indexOf(id));

/** The sentences that can be seen now. */
const seen = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.beat')].filter((b) => {
  const box = b.getBoundingClientRect();
  return getComputedStyle(b).opacity === '1' && getComputedStyle(b.closest('.card')!).opacity === '1' && box.bottom > 0 && box.top < innerHeight;
}).map((b) => b.querySelector('h3')!.textContent));
const beatsOf = (page: Page, id: string) => page.locator(`[data-part="${id}"] .beat`).evaluateAll((all) => all.map((b) => ({ at: Number((b as HTMLElement).dataset.at), title: b.querySelector('h3')!.textContent })));
/** One spot of a chapter's picture, as red, green and blue. */
const pixel = (page: Page, id: string, x: number, y: number) => page.locator(`[data-part="${id}"] .scene`).evaluate((c: HTMLCanvasElement, [x, y]) => [...c.getContext('2d')!.getImageData(x! * c.width, y! * c.height, 1, 1).data], [x, y]);

test('the story starts with the first sentences, and no others fade away on top of them', async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, me) => {
      if (!document.getElementById('tale')?.dataset.ready) return;
      me.disconnect();
      const beats = [...document.querySelectorAll('.beat')];
      (window as unknown as { extra: number }).extra = beats.filter((b) => !b.classList.contains('on') && getComputedStyle(b).opacity !== '0').length;
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-ready'] });
  });
  await openStory(page);
  expect(await page.evaluate(() => (window as unknown as { extra: number }).extra)).toBe(0);
});

test('scrolling tells each chapter’s sentences in order, one at a time', async ({ page }) => {
  test.slow();
  await openStory(page);
  for (const id of LEGS) {
    const beats = await beatsOf(page, id);
    for (const [i, { at, title }] of beats.entries()) {
      const end = beats[i + 1]?.at ?? 1;
      for (const p of [at + 0.01, end - 0.01]) {
        await toPart(page, id, p);
        expect(await seen(page), `${id} at ${p}`).toEqual([title]);
      }
      await expect(page.locator(`[data-part="${id}"] .beat.on`)).toBeInViewport({ ratio: 0.99 });
    }
  }
});

test('the pond shrinks as the page scrolls, and where the water was there is dry mud', async ({ page, isMobile }) => {
  await openStory(page);
  // Near the edge of the full pond, away from the words.
  const spot: [number, number] = isMobile ? [0.82, 0.34] : [0.88, 0.5];
  await toPart(page, 'dry', 0);
  await expect.poll(async () => { const [r, g] = await pixel(page, 'dry', ...spot); return g! > r! + 20; }).toBe(true);
  await toPart(page, 'dry', 0.75);
  await expect.poll(async () => { const [r, g] = await pixel(page, 'dry', ...spot); return r! > g! + 8; }).toBe(true);
});

/** How much of a picture is the yellow of his rings: near the middle of the water, where he swims, and further out, where only the others do. In points of the screen, because a slow machine draws with fewer dots. */
const yellow = (page: Page, id: string, { x, y, r }: { x: number; y: number; r: number }) => page.locator(`[data-part="${id}"] .scene`).evaluate((c: HTMLCanvasElement, [x, y, wide, high]) => {
  const k = c.width / c.clientWidth;
  const [across, down] = [Math.round(2 * wide! * k), Math.round(2 * high! * k)];
  const { data } = c.getContext('2d')!.getImageData((x! - wide!) * k, (y! - high!) * k, across, down);
  const found = { his: 0, others: 0 };
  for (let i = 0; i < data.length; i += 4) {
    const [red, green, blue] = [data[i]!, data[i + 1]!, data[i + 2]!];
    // A brown back is much redder, and the other rings are nearly white.
    if (red < 100 || green - blue < 45 || Math.abs(red - green) > 34) continue;
    const far = Math.hypot((2 * ((i / 4) % across)) / across - 1, (2 * Math.floor(i / 4 / across)) / down - 1);
    // Between the outermost of his rings and the bank.
    if (far < 0.42) found.his++; else if (far > 0.71 && far < 0.76) found.others++;
  }
  return { his: found.his / k ** 2, others: found.others };
}, [x, y, r, r * SQUASH] as const);
test('our platypus has his yellow rings from the first picture on, and nobody else has them', async ({ page }) => {
  await openStory(page);
  const { width, height } = page.viewportSize()!;
  const pond = pondBox(width, height);
  // The pond gets smaller, and he stays in the middle of it. At the zoo he has the same rings. They have to be strong enough to find him by.
  for (const [id, p, reach, strong] of [['dry', 0, 1, 2.1], ['dry', 0.38, reachOf(0.5), 2.1], ['dry', 0.75, reachOf(0.05), 1.1], ['zoo', 0, 0.9, 2.1]] as const) {
    const water = { ...pond, r: pond.r * reach };
    await toPart(page, id, p);
    await expect.poll(async () => (await yellow(page, id, water)).his, { message: `${id} at ${p}` }).toBeGreaterThan(strong * pond.r);
    expect((await yellow(page, id, water)).others, `${id} at ${p}`).toBe(0);
  }
  // He is the last to leave.
  const puddle = { ...pond, r: pond.r * reachOf(0.05) };
  await toPart(page, 'dry', 0.9);
  await expect.poll(async () => (await yellow(page, 'dry', puddle)).his).toBeGreaterThan(pond.r * 0.5);
  await toPart(page, 'dry', 1);
  await expect.poll(async () => (await yellow(page, 'dry', puddle)).his).toBe(0);
});

const ELEVEN = Array.from({ length: 11 }, () => ({ name: '' }));
test('chapter 5 says only what everybody may know: eleven places, all of which heard him, and one female who stays', async ({ page }) => {
  // The game needs the study’s data. A link to it opens its chapter.
  await openStory(page, '#guess');
  expect(await seen(page)).toEqual(['This is where he lives.']);
  await expect(page.locator('#now-at')).toHaveText('Chapter 5: The wanderer');
  await expect(page.locator('[data-part="wander"] .beat')).toHaveCount(4);
  await expect(page.locator('[data-part="wander"] .note')).toHaveText('Eleven circles for eleven places. This is not a map.');
  await expect(page.locator('#week, .weeks, [data-part="guess"]')).toHaveCount(0);
  const lights = () => shining(page.locator('[data-part="wander"] .scene'), ELEVEN);
  await expect.poll(async () => (await lights()).filter((v) => v > LIT)).toEqual([]);
  // All at once, because which place heard him when is not ours to tell.
  await toPart(page, 'wander', 0.55);
  await expect.poll(async () => (await lights()).filter((v) => v > 120).length).toBe(11);
  const all = await lights();
  expect(Math.max(...all) - Math.min(...all)).toBeLessThan(12);
  // They are lit when the words say so, and still when the words ask why.
  for (const p of [0.33, 0.7]) { await toPart(page, 'wander', p); await expect.poll(async () => (await lights()).filter((v) => v > 120).length, { message: `at ${p}` }).toBe(11); }
  await toPart(page, 'wander', 0.95);
  await expect.poll(async () => (await lights()).filter((v) => v > 60).length).toBe(0);
  await page.goto('/index.html');
  await expect(page.locator('#chapter-cards').getByRole('link', { name: 'Guess the pond' })).toHaveCount(0);
});

test('in chapter 6 the lights go out, he is gone, and an empty circle stays', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'silence', 0.05);
  await expect.poll(async () => (await shining(page.locator('[data-part="silence"] .scene'), ELEVEN)).filter((v) => v > 120).length).toBe(11);
  await toPart(page, 'silence', 0.95);
  await expect.poll(async () => (await shining(page.locator('[data-part="silence"] .scene'), ELEVEN)).filter((v) => v > -5).length).toBe(0);
  const { frame, spots, names } = await mapIn(page.locator('[data-part="silence"] .scene'), ELEVEN);
  const { x, y, r } = emptySpot(spots, frame, names);
  // Round the middle, one step a degree, at this distance: how many of them are bright?
  const bright = (far: number) => page.locator('[data-part="silence"] .scene').evaluate((c: HTMLCanvasElement, [x, y, far]) => {
    const g = c.getContext('2d')!;
    const k = c.width / c.clientWidth;
    return Array.from({ length: 360 }, (_, i) => g.getImageData((x! + Math.cos((i * Math.PI) / 180) * far!) * k, (y! + Math.sin((i * Math.PI) / 180) * far!) * k, 1, 1).data[0]!).filter((red) => red > 120).length;
  }, [x, y, far]);
  // Dashes, with gaps between them.
  expect(await bright(r)).toBeGreaterThan(120);
  expect(await bright(r)).toBeLessThan(260);
  for (const far of [0, r * 0.3, r * 0.7, r + 5]) expect(await bright(far), `${far} from the middle`).toBe(0);
});

test('in chapter 7 a platypus swims to the middle of the pond, dives, and leaves a ring where the next scene opens', async ({ page }) => {
  await openStory(page);
  const scene = page.locator('[data-part="find"] .scene');
  const { x, y, long } = await scene.evaluate((c) => [c.clientWidth, c.clientHeight] as const).then(([w, h]) => duskBox(w, h));
  /** How dark the darkest dot of the water is between two heights above the middle, as a share of the platypus. */
  const darkest = (from: number, to: number) => scene.evaluate((c: HTMLCanvasElement, [x, top, bottom, wide]) => {
    const k = c.width / c.clientWidth;
    const { data } = c.getContext('2d')!.getImageData((x! - wide! / 2) * k, top! * k, wide! * k, Math.max(1, (bottom! - top!) * k));
    let low = 255;
    for (let i = 0; i < data.length; i += 4) low = Math.min(low, data[i]!);
    return low;
  }, [x, y - long * to, y - long * from, long * 0.2]);
  await toPart(page, 'find', 0.74);
  await expect.poll(() => darkest(0.03, 0.1)).toBeLessThan(70);
  await toPart(page, 'find', 1);
  await expect.poll(() => darkest(0.03, 0.1)).toBeGreaterThan(80);
  // Where it went under, the next scene opens.
  await toPart(page, 'find', 1.4);
  const ring = await page.locator('#ring').evaluate((r) => { const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  expect(Math.hypot(ring.x - x, ring.y - y)).toBeLessThan(2);
});

test('at the end the ring spreads until it fills the screen, and the menu takes the place of the bar', async ({ page }) => {
  await openStory(page);
  const last = page.locator('[data-part="end"]');
  const scene = last.locator('.scene');
  /** The lightest dot along the edge of the screen on the far side of the words, away from the top. */
  const lightest = () => scene.evaluate((c: HTMLCanvasElement) => {
    const k = c.width / c.clientWidth;
    const { data } = c.getContext('2d')!.getImageData(c.width - 6 * k, c.height * 0.12, 4 * k, c.height * 0.4);
    let high = 0;
    for (let i = 0; i < data.length; i += 4) high = Math.max(high, data[i]!);
    return high;
  });
  await toPart(page, 'end', 0);
  await expect.poll(lightest).toBeLessThan(70);
  await expect(page.locator('#bar')).toBeHidden();
  const menu = page.locator('#menu');
  for (const link of await menu.getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 0.99 });
  await toPart(page, 'end', 1);
  await expect.poll(lightest).toBeGreaterThan(90);
  for (const name of ['Tell the platy-project', 'Meet a whale', 'Back to the chapters']) await expect(last.getByRole('link', { name })).toBeInViewport({ ratio: 0.99 });
  await last.getByRole('link', { name: 'Back to the chapters' }).click();
  await expect(page.locator('#chapters')).toBeInViewport();
  await page.goBack();
  await toPart(page, 'spot', 0.5);
  await expect(page.locator('#bar')).toBeVisible();
});

for (const [width, height] of [[1280, 800], [375, 812], [320, 568], [812, 375]] as const) {
  test(`at ${width} by ${height} either the bar or the menu is there, and never both`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    const [bar, menu] = [page.locator('#bar'), page.locator('#menu')];
    for (const [id, p] of [['dry', 0], ['find', 0.5], ['spot', 0.3], ['spot', 1.3], ['spot', 1.9]] as const) {
      await toPart(page, id, p);
      await expect(bar, `${id} at ${p}`).toBeVisible();
      await expect(menu, `${id} at ${p}`).toHaveCSS('opacity', '0');
    }
    for (const p of [0, 0.5, 1]) {
      await toPart(page, 'end', p);
      await expect(bar, `the end at ${p}`).toBeHidden();
      await expect(menu, `the end at ${p}`).toHaveCSS('opacity', '1');
      await expect(menu.getByRole('link').first(), `the end at ${p}`).toBeInViewport({ ratio: 0.99 });
    }
  });
}

test('every sentence can be read over its picture', async ({ page, context }) => {
  test.slow();
  await openStory(page);
  const blank = await context.newPage();
  await page.bringToFront();
  const found: string[] = [];
  for (const id of LEGS) for (const { at } of await beatsOf(page, id)) {
    await toPart(page, id, Math.min(1, at + 0.02));
    await page.waitForTimeout(100);
    found.push(...await faint(page, blank, `#bar a, #now-at, [data-part="${id}"] .beat.on :is(h3, p), [data-part="${id}"] :is(summary, .note)`));
  }
  expect(found).toEqual([]);
});

/** Letters wider than ours, as when our lettering has not arrived or a visitor has chosen their own. */
const widerLetters = async (page: Page) => {
  await page.addStyleTag({ content: ':root { --serif: Verdana, sans-serif !important; --sans: Verdana, sans-serif !important; } #tale, #bar { letter-spacing: -.02em; }' });
  await page.waitForTimeout(100);
};
/** Our own letters, a little wider, as some devices draw them. */
const slightlyWider = async (page: Page) => {
  await page.addStyleTag({ content: '#tale, #bar { letter-spacing: .02em; }' });
  await page.waitForTimeout(100);
};
for (const [width, height, wider] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [375, 667], [320, 640], [320, 568], [812, 375], [667, 375], [740, 280], [667, 335], [360, 430], [375, 812, 'wider letters'], [320, 568, 'wider letters'], [667, 375, 'wider letters'], [710, 280, 'slightly wider letters'], [640, 330, 'slightly wider letters'], [320, 430, 'slightly wider letters']] as const) {
  test(`at ${width} by ${height}${wider ? ` with ${wider}` : ''} nothing in the chapters overlaps or sticks out`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openStory(page);
    if (wider) await (wider === 'wider letters' ? widerLetters : slightlyWider)(page);
    for (const id of LEGS) {
      for (const { at } of await beatsOf(page, id)) {
        await toPart(page, id, Math.min(1, at + 0.02));
        const problems = await page.evaluate((id) => {
          const found: string[] = [];
          const parts = [document.getElementById('bar')!, ...document.querySelectorAll<HTMLElement>(`[data-part="${id}"] :is(.card, .do, .note)`)].filter((e) => getComputedStyle(e).opacity !== '0' && e.getClientRects().length > 0);
          if (parts.length < 2) found.push('nothing to read');
          for (const [i, a] of parts.entries()) {
            const A = a.getBoundingClientRect();
            if (A.left < -1 || A.right > document.documentElement.clientWidth + 1 || A.top < -1 || A.bottom > innerHeight + 1) found.push(`${a.className || a.id} sticks out`);
            for (const b of parts.slice(i + 1)) { const B = b.getBoundingClientRect(); if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) found.push(`${a.className || a.id} overlaps ${b.className || b.id}`); }
          }
          // The words stay on their card.
          const [words, foot] = ['.beat.on', '.foot'].map((s) => document.querySelector(`[data-part="${id}"] ${s}`)?.getBoundingClientRect());
          if (words && foot && words.bottom > foot.top + 1) found.push('the words run into the foot');
          return found;
        }, id);
        expect(problems, `${id} at ${at}`).toEqual([]);
      }
      // The sources open where they can be read.
      const why = page.locator(`[data-part="${id}"] .why`);
      if (await why.count() === 0) continue;
      await toPart(page, id, 0.1);
      await why.locator('summary').click();
      const box = (await why.locator('> div').boundingBox())!;
      expect(box.y, `${id} sources`).toBeGreaterThanOrEqual((await page.locator('#bar').boundingBox())!.height - 1);
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height, `${id} sources`).toBeLessThanOrEqual(height);
      expect(box.height, `${id} sources`).toBeGreaterThan(90);
      await expect(why.locator('p').first()).toBeInViewport({ ratio: 0.5 });
      await why.locator('a').last().focus();
      // All of it, but for a fraction of a pixel.
      await expect(why.locator('a').last()).toBeInViewport({ ratio: 0.98 });
      await why.locator('summary').click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

test('the note about the circles touches none of them', async ({ page, isMobile }) => {
  test.skip(isMobile, 'sizes are set here');
  await openStory(page);
  const touched: string[] = [];
  for (const [width, height] of [[1280, 800], [768, 1024], [412, 760], [375, 812], [375, 667], [360, 640], [344, 700], [320, 568], [812, 325], [740, 280], [710, 280], [667, 335], [640, 330]] as const) {
    await page.setViewportSize({ width, height });
    await toPart(page, 'wander', 0.05);
    const picture = page.locator('[data-part="wander"] .scene');
    const note = (await page.locator('[data-part="wander"] .note').boundingBox())!;
    for (const { x, y, r } of await spotsIn(picture, ELEVEN)) {
      const far = Math.hypot(Math.max(note.x - x, 0, x - note.x - note.width), Math.max(note.y - y, 0, y - note.y - note.height)) - r;
      if (far < 1) touched.push(`${width} by ${height}: ${far.toFixed(1)}`);
    }
  }
  expect(touched).toEqual([]);
});

test('nothing is drawn while the tab is hidden, and it goes on when the tab is back', async ({ page }) => {
  await countDrawing(page);
  await openStory(page);
  await toPart(page, 'dry', 0.3);
  const hide = (hidden: boolean) => page.evaluate((hidden) => { Object.defineProperty(document, 'hidden', { value: hidden, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, hidden);
  await hide(true);
  await page.waitForTimeout(100);
  const still = await drawn(page);
  await toPart(page, 'dry', 0.5);
  expect(await drawn(page)).toBe(still);
  await hide(false);
  await expect.poll(() => drawn(page)).toBeGreaterThan(still);
});

test('the bar names the chapter, marks it and those passed, and is never read out by itself', async ({ page, isMobile }) => {
  await openStory(page);
  await expect(page.locator('#bar [aria-live], #bar [role=status]')).toHaveCount(0);
  for (const id of PARTS) {
    const i = chapterOf(id);
    await toPart(page, id, 0.5);
    await expect(page.locator('#now-at')).toHaveText(`Chapter ${i + 1}: ${NAMES[i]}`);
    if (CHAPTERS.includes(id)) await expect(page.locator(`#${id}-name`)).toHaveText(`${i + 1}. ${NAMES[i]}`);
    if (isMobile || id === 'end') continue;
    await expect(page.locator('#numbers [aria-current]')).toHaveText(String(i + 1));
    await expect(page.locator('#numbers [data-done]')).toHaveCount(i);
  }
  await toPart(page, 'dry', 0);
  await expect(page.locator('#bar').getByRole('link', { name: 'All chapters' })).toBeInViewport({ ratio: 1 });
});

for (const id of PARTS) {
  test(`a link to #${id} lands on it, even when everything loads slowly`, async ({ page }) => {
    await page.route('**/*.{woff2,json}', async (route) => { await new Promise((r) => { setTimeout(r, 250); }); await route.fallback(); });
    await openStory(page, `#${id}`);
    await page.waitForTimeout(400);
    if (LEGS.includes(id)) expect(await seen(page)).toEqual([(await beatsOf(page, id))[0]!.title]);
    else { await expect(page.locator(`#${id}-title`)).toBeInViewport({ ratio: 1 }); await expect(page.locator(`[data-part="${id}"]`)).not.toHaveClass(/off/); }
  });
}

/** The first words of a part, or of the chapter it opens, and where the bar ends. */
const heading = (page: Page, id: string) => page.evaluate((id) => {
  const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
  const chapter = part.closest('.chapter');
  const plain = !document.getElementById('tale')!.classList.contains('tall');
  const words = plain && chapter?.id === id ? chapter.querySelector('h2')! : part.querySelector('h2, h3')!;
  const [w, bar] = [words.getBoundingClientRect(), document.getElementById('bar')!.getBoundingClientRect()];
  return { clear: getComputedStyle(document.getElementById('bar')!).visibility === 'hidden' || w.top + parseFloat(getComputedStyle(words).paddingTop) >= bar.bottom, seen: w.bottom <= innerHeight, now: document.getElementById('now-at')!.textContent };
}, id);
for (const [name, width, height, how] of [['a small phone', 320, 568, ''], ['a phone on its side', 812, 375, ''], ['less motion on a phone', 375, 812, 'calm'], ['less motion on a computer', 1280, 800, 'calm']] as const) {
  test(`${name}: a link to any part shows its first words, clear of the bar`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    if (how === 'calm') await page.emulateMedia({ reducedMotion: 'reduce' });
    for (const id of PARTS) {
      await page.goto('about:blank');
      await openStory(page, `#${id}`);
      await page.waitForTimeout(200);
      const at = await heading(page, id);
      expect(at, `${id}: ${JSON.stringify(at)}`).toMatchObject({ clear: true, seen: true, now: `Chapter ${chapterOf(id) + 1}: ${NAMES[chapterOf(id)]}` });
    }
  });
}

for (const [id, p] of [['dry', 0.4], ['dry', 0.9]] as const) {
  test(`turning the phone in ${id} at ${p} keeps the same moment`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openStory(page);
    await toPart(page, id, p);
    const was = await seen(page);
    expect(was).toHaveLength(1);
    const turn = async (...sizes: [number, number][]) => {
      for (const [width, height] of sizes) { await page.setViewportSize({ width, height }); await page.waitForTimeout(120); }
      await expect.poll(() => seen(page), { message: JSON.stringify(sizes) }).toEqual(was);
    };
    await turn([812, 375]);
    await turn([375, 812]);
    // Some phones report the new height before the new width.
    await turn([375, 375], [812, 375]);
    await turn([812, 812], [375, 812]);
  });
}

/* ---- Very low screens: a small phone on its side, half a phone, or a page made three times as big ---- */

for (const [width, height] of [[320, 256], [427, 267], [568, 232], [640, 280], [667, 300], [740, 260], [412, 400], [740, 280], [800, 280], [667, 335]] as const) {
  test(`at ${width} by ${height} every word and link of the chapters can be read by scrolling`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    test.slow();
    await page.setViewportSize({ width, height });
    await openStory(page);
    // It is there at once.
    expect(await page.locator('#tale').evaluate((t) => getComputedStyle(t).visibility)).toBe('visible');
    await page.addStyleTag({ content: '* { transition: none !important; }' });
    const missed = await page.evaluate(async () => {
      // "Keep scrolling" is only there where the pictures move.
      const left = new Set([...document.querySelectorAll<HTMLElement>('.card :is(h3, p, summary, a)')].filter((e) => !e.closest('.why > div') && e.getClientRects().length > 0));
      const all = left.size;
      const end = document.documentElement.scrollHeight - innerHeight;
      for (let y = 0; y < end + innerHeight / 4; y += innerHeight / 4) {
        scrollTo({ top: Math.min(end, y), behavior: 'instant' });
        await new Promise((r) => { requestAnimationFrame(r); });
        const bar = document.getElementById('bar')!;
        const under = getComputedStyle(bar).visibility === 'hidden' ? 0 : bar.getBoundingClientRect().bottom;
        for (const e of left) {
          const b = e.getBoundingClientRect();
          if (b.top < under - 1 || b.bottom > innerHeight + 1 || b.left < 0 || b.right > innerWidth || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
          // The sentences of a card lie on top of each other, and all but one of them are clear. What matters is that no other scene covers the card.
          if (e.closest('.card')!.contains(document.elementFromPoint(b.left + Math.min(b.width / 2, 30), b.top + b.height / 2))) left.delete(e);
        }
      }
      return { all, left: [...left].map((e) => `${e.closest<HTMLElement>('.leg')!.dataset.part}: ${e.textContent!.trim().slice(0, 40)}`) };
    });
    expect(missed.all).toBeGreaterThan(40);
    expect(missed.left).toEqual([]);
  });
}

test('a small phone turned on its side shows the same chapter from its name on, and turned back the same moment', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await openStory(page);
  const turn = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    // It is there at once.
    expect(await page.locator('#tale').evaluate((t) => getComputedStyle(t).visibility)).toBe('visible');
  };
  await toPart(page, 'zoo', 0.6);
  const was = await seen(page);
  expect(was).toHaveLength(1);
  await turn(640, 280);
  const at = await heading(page, 'zoo');
  expect(at, JSON.stringify(at)).toMatchObject({ clear: true, seen: true, now: 'Chapter 2: A strange place' });
  for (const beat of await page.locator('[data-part="zoo"] .beat').all()) await expect(beat).toHaveCSS('opacity', '1');
  await turn(360, 640);
  await expect.poll(() => seen(page)).toEqual(was);
  // Whoever has read on is not taken back.
  await turn(640, 280);
  await toPart(page, 'home', 0);
  await turn(360, 640);
  await expect.poll(() => seen(page)).toEqual([(await beatsOf(page, 'home'))[0]!.title]);
});

test('coming back from another window does not move the page', async ({ page }) => {
  await openStory(page);
  await toPart(page, 'dry', 0.1);
  await page.locator('[data-part="dry"] summary').focus();
  await toPart(page, 'dry', 0.9);
  const was = await page.evaluate(() => scrollY);
  await page.evaluate(() => {
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    document.activeElement!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  });
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => scrollY)).toBe(was);
});

test('by keyboard, every control that gets focus is on show, forwards and backwards', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard');
  test.slow();
  await openStory(page);
  const now = () => page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const box = el.getBoundingClientRect();
    const part = el.closest<HTMLElement>('[data-part]');
    const bar = document.getElementById('bar')!;
    const under = el.closest('#bar') || getComputedStyle(bar).visibility === 'hidden' ? 0 : bar.getBoundingClientRect().bottom;
    return { part: part?.dataset.part ?? '', name: el.id || el.textContent!, menu: !!el.closest('#menu'), bar: !!el.closest('#bar'), shown: !part?.classList.contains('off') && box.top >= under - 1 && box.bottom <= innerHeight + 1 };
  });
  for (const [key, over] of [['Tab', 'menu'], ['Shift+Tab', 'bar']] as const) {
    const visited: string[] = [];
    for (let i = 0; i < 90; i++) {
      await page.keyboard.press(key);
      await page.waitForTimeout(40);
      let at = await now();
      // While other tests are drawing, a picture can take longer.
      for (let wait = 0; wait < 20 && !at.shown; wait++) { await page.waitForTimeout(50); at = await now(); }
      expect(at.shown, `${key} ${at.part}: ${at.name}`).toBe(true);
      if (at.part && visited.at(-1) !== at.part) visited.push(at.part);
      if (at[over] && visited.length > 0) break;
    }
    expect(visited).toEqual(key === 'Tab' ? PARTS : PARTS.toReversed());
  }
});

test('focus on something in a scene that is only half open opens it, forwards and backwards', async ({ page }) => {
  await openStory(page);
  for (const [from, p, to] of [['zoo', 1.7, 'hunt'], ['zoo', 1.3, 'zoo'], ['spot', 1.8, 'end'], ['spot', 1.2, 'spot']] as const) {
    await toPart(page, from, p);
    await expect(page.locator('#ring'), `${from} at ${p}`).toBeVisible();
    await page.locator(`[data-part="${to}"] :is(summary, .doors a)`).first().focus();
    await expect(page.locator('#ring'), `${to} after ${from} at ${p}`).toBeHidden();
    await expect(page.locator(`[data-part="${to}"]`)).not.toHaveClass(/off/);
  }
});

test('the story can be used by everyone', async ({ page }) => {
  test.slow();
  await openStory(page);
  for (const id of PARTS) { await toPart(page, id, 0.1); expect(await shutOut(page), id).toEqual([]); }
});

/* ---- When it cannot move ---- */

for (const why of ['with less motion', 'on a very low screen'] as const) test(`${why} each chapter is its words beside a still picture`, async ({ page }) => {
  if (why === 'with less motion') await page.emulateMedia({ reducedMotion: 'reduce' }); else await page.setViewportSize({ width: 667, height: 300 });
  await countDrawing(page);
  await openStory(page);
  for (const beat of await page.locator('.beat').all()) await expect(beat).toBeVisible();
  for (const id of LEGS) {
    const picture = page.locator(`[data-part="${id}"] .scene`);
    await picture.scrollIntoViewIfNeeded();
    expect(await picture.evaluate((c: HTMLCanvasElement) => new Set(new Uint32Array(c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data.buffer)).size), id).toBeGreaterThan(20);
  }
  await expect(page.locator('#ring')).toBeHidden();
  // Two chapters without a game between them.
  await page.locator('[data-part="dry"] .scene').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  const still = await drawn(page);
  await page.waitForTimeout(300);
  expect(await drawn(page)).toBe(still);
  const last = CHAPTERS.at(-1)!;
  await page.evaluate((id) => document.getElementById(id)!.scrollIntoView(), last);
  await expect(page.locator('#now-at')).toHaveText(`Chapter ${CHAPTERS.length}: ${NAMES[CHAPTERS.length - 1]}`);
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('every chapter, sentence, source and link is there, in reading order', async ({ page }) => {
    await page.goto('/story.html');
    await expect(page.locator('.chapter > h2')).toHaveText(CHAPTERS.map((_, i) => `${i + 1}. ${NAMES[i]}`));
    let before = 0;
    for (const beat of await page.locator('.beat').all()) {
      await expect(beat).toBeVisible();
      const { y } = (await beat.boundingBox())!;
      expect(y).toBeGreaterThan(before);
      before = y;
    }
    await expect(page.locator('#numbers a')).toHaveCount(7);
    await expect(page.locator('.scene').first()).toBeHidden();
    const why = page.locator('.why').first();
    await why.locator('summary').click();
    await expect(why.getByRole('link').first()).toBeVisible();
  });
});

test('with the address bar showing, the next scene still opens from the middle of the pond', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'computers have none');
  await withAddressBar(page);
  await openStory(page);
  await toPart(page, 'dry', 1.5);
  const [w, h] = await page.locator('[data-part="dry"] .scene').evaluate((c) => [c.clientWidth, c.clientHeight]);
  const { x, y } = pondBox(w!, h!);
  const ring = await page.locator('#ring').evaluate((r) => { const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; });
  expect(Math.hypot(ring.x - x, ring.y - y)).toBeLessThan(2);
});
