import { expect, test, type Page } from '@playwright/test';
import { openStory, problemsOn, shutOut, toPart } from './helpers.ts';

/** Goes to a game, with its words and its picture on the screen. */
async function toGame(page: Page, id: string): Promise<void> {
  await toPart(page, id, 0.3);
  if (await page.locator('#tale.deep').count() === 0) await page.locator(`#${id}-pad`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
}

/* ---- Hunt with your eyes shut ---- */

type Way = 'finger' | 'mouse' | 'keys';
const says = (page: Page) => page.locator('#hunt-say');
const readHunt = (page: Page) => page.evaluate(() => {
  const pad = document.getElementById('hunt-pad')!;
  const { left, top, width, height } = pad.getBoundingClientRect();
  const at = { x: left + Number(pad.dataset.x) * width, y: top + Number(pad.dataset.y) * height };
  const prey = (pad.dataset.prey ?? '').split(' ').filter(Boolean).map((p) => p.split(',').map(Number)).map(([x, y]) => ({ x: left + x! * width, y: top + y! * height }));
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);
  return { ...at, prey: prey.sort((a, b) => far(a) - far(b)), got: /^Five/.test(document.getElementById('hunt-say')!.textContent!) ? 5 : Number(/^(\d) of/.exec(document.getElementById('hunt-say')!.textContent!)?.[1] ?? 0) };
});
/** Steers to the nearest shrimp until so many are caught. */
async function huntUntil(page: Page, many: number, way: Way): Promise<void> {
  const phone = way === 'finger' ? await page.context().newCDPSession(page) : null;
  let finger: { x: number; y: number } | null = null;
  const held = new Set<string>();
  const hold = async (key: string, on: boolean) => { if (on === held.has(key)) return; if (on) { held.add(key); await page.keyboard.down(key); } else { held.delete(key); await page.keyboard.up(key); } };
  await expect.poll(async () => {
    const at = await readHunt(page);
    const next = at.prey[0];
    if (at.got >= many || !next) return at.got;
    if (way === 'mouse') await page.mouse.move(next.x, next.y);
    if (way === 'finger') {
      // The way a child does it: push the finger further until the platypus is where it should be.
      const start = !finger;
      finger = finger ? { x: finger.x + (next.x - at.x) * 0.5, y: finger.y + (next.y - at.y) * 0.5 } : { x: at.x, y: at.y };
      finger = { x: Math.min(360, Math.max(8, finger.x)), y: Math.min(790, Math.max(60, finger.y)) };
      await phone!.send('Input.dispatchTouchEvent', { type: start ? 'touchStart' : 'touchMove', touchPoints: [finger] });
    }
    if (way === 'keys') {
      const [dx, dy] = [next.x - at.x, next.y - at.y];
      await hold('ArrowRight', dx > 9); await hold('ArrowLeft', dx < -9);
      await hold('ArrowDown', dy > 9); await hold('ArrowUp', dy < -9);
    }
    return at.got;
  }, { intervals: [40], timeout: 25_000 }).toBeGreaterThanOrEqual(many);
  for (const key of [...held]) await hold(key, false);
  if (phone && finger) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const startHunt = async (page: Page, way: Way) => {
  await toGame(page, 'hunt');
  const go = page.getByRole('button', { name: 'Start hunting' });
  if (way === 'keys') { await go.focus(); await page.keyboard.press('Enter'); } else await go.click();
  await expect(says(page)).toHaveText('Move slowly. Sparks mean something alive is close.');
};

for (const way of ['finger', 'mouse', 'keys'] as const) {
  test(`the hunt can be won with ${way === 'finger' ? 'a finger' : way === 'mouse' ? 'the mouse' : 'the arrow keys'}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    const problems = problemsOn(page);
    await openStory(page);
    await startHunt(page, way);
    const top = await page.evaluate(() => scrollY);
    await huntUntil(page, 5, way);
    await expect(says(page)).toHaveText('Five! You found them all with your eyes shut.');
    // Neither the finger nor the arrow keys moved the page.
    expect(await page.evaluate(() => scrollY)).toBe(top);
    await page.getByRole('button', { name: 'Hunt again' }).click();
    await expect(says(page)).toHaveText('Move slowly. Sparks mean something alive is close.');
    expect(problems).toEqual([]);
  });
}

test('a hunt left half way is as it was', async ({ page, isMobile }) => {
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  await startHunt(page, way);
  await huntUntil(page, 2, way);
  const was = await readHunt(page);
  await toPart(page, 'dry', 0.2);
  const left = await page.locator('#hunt-pad').getAttribute('data-x');
  await page.waitForTimeout(1000);
  expect(await page.locator('#hunt-pad').getAttribute('data-x')).toBe(left);
  await toGame(page, 'hunt');
  await expect(says(page)).toHaveText(`${was.got} of 5. Keep feeling for sparks.`);
  await huntUntil(page, 5, way);
});

test('turning the phone in the middle of a hunt keeps the score and fits the pad', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'computers do not turn');
  await openStory(page);
  await startHunt(page, 'finger');
  await huntUntil(page, 1, 'finger');
  const score = await says(page).textContent();
  for (const [width, height] of [[812, 375], [375, 812]] as const) {
    await page.setViewportSize({ width, height });
    await toGame(page, 'hunt');
    await expect(says(page)).toHaveText(score!);
    const pad = page.locator('#hunt-pad');
    await expect.poll(() => pad.evaluate((c: HTMLCanvasElement) => Math.abs(c.width / c.height - c.clientWidth / c.clientHeight))).toBeLessThan(0.02);
    const box = (await pad.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.height).toBeLessThanOrEqual(height - 52);
  }
});

test('the page can be scrolled by finger over the pad before the hunt and after it, and beside it during it', async ({ page, isMobile }) => {
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  const touch = () => page.locator('#hunt-pad').evaluate((pad) => getComputedStyle(pad).touchAction);
  await toGame(page, 'hunt');
  expect(await touch()).toBe('pan-y');
  await startHunt(page, way);
  expect(await touch()).toBe('none');
  const [pad, hold] = await Promise.all(['#hunt-pad', '[data-part="hunt"] .hold'].map(async (s) => (await page.locator(s).boundingBox())!));
  const beside = pad!.x - hold!.x + (hold!.x + hold!.width - pad!.x - pad!.width);
  const above = pad!.y - hold!.y + (hold!.y + hold!.height - pad!.y - pad!.height);
  expect(Math.max(beside, above)).toBeGreaterThanOrEqual(64);
  await huntUntil(page, 5, way);
  expect(await touch()).toBe('pan-y');
});

test('nothing moves by itself in the hunt with less motion, but it can be won', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await toGame(page, 'hunt');
  const pad = page.locator('#hunt-pad');
  const picture = () => pad.evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.waitForTimeout(200);
  const still = await picture();
  await page.waitForTimeout(500);
  expect(await picture()).toBe(still);
  const way = isMobile ? 'finger' : 'mouse';
  await startHunt(page, way);
  await huntUntil(page, 5, way);
  await expect(says(page)).toHaveText('Five! You found them all with your eyes shut.');
});

/* ---- Every game ---- */

test('if the games do not load, the words stay and the page says so', async ({ page }) => {
  await page.route(/assets\/games-[^/]*\.js/, (route) => route.abort());
  await openStory(page);
  await toPart(page, 'hunt', 0.1);
  await expect(page.locator('#hunt-title')).toBeVisible();
  await expect(page.locator('[data-part="hunt"] .lost')).toHaveText('The games did not load. Reload the page to play.');
  await expect(page.locator('#hunt-pad, #hunt-go').first()).toBeHidden();
  await toPart(page, 'zoo', 0.7);
  await expect(page.locator('[data-part="zoo"] .beat.on h3')).toHaveText('Two never made it home.');
});

test('the games can be used by everyone', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'hunt');
  expect(await shutOut(page)).toEqual([]);
  await startHunt(page, 'keys');
  await expect(page.locator('#hunt-pad')).toBeFocused();
  expect(await shutOut(page)).toEqual([]);
});
