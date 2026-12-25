import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { countDrawing, drawn, openPlatypus, openStory, problemsOn, toPart } from './helpers.ts';

/* A phone, a tablet or a computer whose browser stopped being updated in 2022. We have none here, so what they do not know is taken away from this one. */
const PARTS = [...readFileSync('site/story.html', 'utf8').matchAll(/data-part="([a-z]+)"/g)].map((m) => m[1]!);

async function from2022(page: Page): Promise<void> {
  await page.route(/\.css$/, async (route) => {
    const got = await route.fetch();
    const css = (await got.text())
      // iPhones and iPads before iOS 16.4 do not know a rule like (width<=760px), nor before iOS 16 this way to cut off what sticks out.
      .replace(/@media[^{]*[<>][^{]*\{/g, '@media not all{')
      .replace(/(overflow(?:-[xy])?):clip/g, '$1:unknown')
      // Chrome, Edge and Android before version 108.
      .replace(/(\d)([sld])vh/g, '$1unknown')
      // And before version 104.
      .replace(/([;{])(translate|rotate|scale):/g, '$1unknown:')
      // Firefox before version 121.
      .replaceAll(':has(', ':unknown(');
    await route.fulfill({ response: got, body: css });
  });
  // Safari before version 16, Firefox before version 112.
  await page.addInitScript(() => { for (const { prototype } of [CanvasRenderingContext2D, Path2D]) delete (prototype as { roundRect?: unknown }).roundRect; });
  // Firefox before version 104.
  await page.addInitScript(() => { const all = Array.prototype as { findLast?: unknown; findLastIndex?: unknown }; delete all.findLast; delete all.findLastIndex; });
}

/** Where everything is on the screen. */
const places = (page: Page, selector: string) => page.evaluate((selector) => [...document.querySelectorAll(selector)]
  .filter((e) => e.getClientRects().length > 0 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
  .map((e) => { const b = e.getBoundingClientRect(); return `${e.id || e.className || e.tagName}: ${[b.x, b.y, b.width, b.height].map(Math.round).join(' ')}`; }), selector);

test('in a browser from 2022 the story looks the same, and every picture moves', async ({ page, context }) => {
  test.slow();
  const old = await context.newPage();
  const problems = problemsOn(old);
  await from2022(old);
  await countDrawing(old);
  await openStory(page);
  await openStory(old);
  for (const id of PARTS) for (const p of [0.05, 0.9]) {
    const seen: string[][] = [];
    for (const one of [page, old]) {
      await one.bringToFront();
      await toPart(one, id, p);
      seen.push(await places(one, '#bar, #now-at, #numbers a, #menu, #menu a, .hold, .scene, .card, .beat, .foot, #keep, .note, .say, .pad, .stage, .do, .do button'));
    }
    expect(seen[1], `${id} at ${p}`).toEqual(seen[0]);
    const was = await drawn(old);
    await expect.poll(() => drawn(old), `${id} at ${p} moves`).toBeGreaterThan(was + 20);
  }
  expect(problems).toEqual([]);
});

test('in a browser from 2022 the front page and the sources look the same', async ({ page, context }) => {
  const old = await context.newPage();
  const problems = problemsOn(old);
  await from2022(old);
  const seen: string[][][] = [];
  for (const one of [page, old]) {
    await one.bringToFront();
    await openPlatypus(one);
    const front = await places(one, '#menu a, #pond-stage, #intro, #intro > *, #chips button, .tiles li, .tiles img, .tiles :is(h3, p, .go), #curious a');
    // The dots move with the platypus, and a computer hides the row of names.
    await one.locator('#chips button').first().evaluate((b) => { (b as HTMLElement).click(); });
    const card = await places(one, '#parts li.on, #parts li.on :is(h2, p, button, summary), #chips');
    const wide = await one.evaluate(() => [`${document.documentElement.scrollWidth}`]);
    await one.goto('/sources.html');
    seen.push([front, card, wide, await places(one, '#menu a, .band > *, .fact, .fact > *')]);
  }
  expect(seen[1]).toEqual(seen[0]);
  expect(problems).toEqual([]);
});

test('one picture that cannot be drawn does not take the others with it', async ({ page }) => {
  const problems = problemsOn(page);
  await page.addInitScript(() => {
    const { drawImage, createRadialGradient } = CanvasRenderingContext2D.prototype as unknown as Record<string, (this: CanvasRenderingContext2D, ...a: unknown[]) => unknown>;
    const drew: Record<string, number> = {};
    const partOf = (g: CanvasRenderingContext2D) => g.canvas.closest<HTMLElement>('[data-part]')?.dataset.part ?? '';
    Object.assign(window, { drew });
    Object.assign(CanvasRenderingContext2D.prototype, {
      drawImage(this: CanvasRenderingContext2D, ...a: unknown[]) { drew[partOf(this)] = (drew[partOf(this)] ?? 0) + 1; return drawImage!.apply(this, a); },
      createRadialGradient(this: CanvasRenderingContext2D, ...a: unknown[]) { if (['zoo', 'hunt'].includes(partOf(this))) throw new Error('not in this browser'); return createRadialGradient!.apply(this, a); },
    });
  });
  await openStory(page);
  const drew = (id: string) => page.evaluate((id) => (window as unknown as { drew: Record<string, number> }).drew[id] ?? 0, id);
  // While one part opens over another, both are on the screen, and one of each two cannot be drawn.
  for (const [id, other] of [['dry', 'dry'], ['hunt', 'rain']] as const) {
    await toPart(page, id, 1.5);
    const was = await drew(other);
    await expect.poll(() => drew(other), `${other} moves`).toBeGreaterThan(was + 20);
  }
  expect(new Set(problems.map((p) => /not in this browser/.exec(p)?.[0] ?? p))).toEqual(new Set(['not in this browser']));
});
