import { expect, test, type Page } from '@playwright/test';
import { gameLayout, openStory, problemsOn, shutOut, toGame, toPart } from './helpers.ts';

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

/* ---- Fill the pond ---- */

const level = async (page: Page) => Number(await page.locator('#fill-pad').getAttribute('data-level'));
/** Starts the rain, and gives back what stops it. */
async function makeItRain(page: Page, way: Way): Promise<() => Promise<unknown>> {
  await toGame(page, 'fill');
  if (way === 'keys') { await page.locator('#fill-go').focus(); await page.keyboard.press('Space'); return () => page.keyboard.press('Space'); }
  const sky = (await page.locator('#fill-sky').boundingBox())!;
  const at = { x: sky.x + sky.width * 0.4, y: sky.y + sky.height * 0.5 };
  if (way === 'mouse') { await page.mouse.move(at.x, at.y); await page.mouse.down(); return () => page.mouse.up(); }
  const phone = await page.context().newCDPSession(page);
  await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  // A finger never lies quite still.
  await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: at.x + 3, y: at.y + 14 }] });
  return () => phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
for (const way of ['finger', 'mouse', 'keys'] as const) {
  test(`the pond can be filled with ${way === 'finger' ? 'a finger' : way === 'mouse' ? 'the mouse' : 'the keyboard'}, and stays full`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    const problems = problemsOn(page);
    await openStory(page);
    await toGame(page, 'fill');
    await expect(page.locator('#fill-say')).toHaveText('The pond is empty.');
    const top = await page.evaluate(() => scrollY);
    const stop = await makeItRain(page, way);
    await expect(page.locator('#fill-say')).toHaveText('The water climbs over its old edges.', { timeout: 8_000 });
    await expect(page.locator('#fill-say')).toHaveText('Full again. A good place for a platypus.', { timeout: 14_000 });
    if (way !== 'keys') await stop();
    expect(await page.evaluate(() => scrollY)).toBe(top);
    expect(await level(page)).toBe(1);
    await expect(page.locator('#fill-go')).toBeHidden();
    await toPart(page, 'zoo', 0.5);
    await toGame(page, 'fill');
    expect(await level(page)).toBe(1);
    expect(problems).toEqual([]);
  });
}

test('a pond left half way keeps its water, and rains only while somebody wants it to', async ({ page, isMobile }) => {
  await openStory(page);
  const stop = await makeItRain(page, isMobile ? 'finger' : 'mouse');
  await expect.poll(() => level(page)).toBeGreaterThan(0.12);
  await stop();
  await page.waitForTimeout(700);
  const was = await level(page);
  expect(was).toBeLessThan(0.5);
  await page.waitForTimeout(500);
  expect(await level(page)).toBe(was);
  await toPart(page, 'dry', 0.2);
  await page.waitForTimeout(500);
  await toGame(page, 'fill');
  expect(await level(page)).toBe(was);
  // One short press of the button keeps it raining, until the next.
  await page.locator('#fill-go').click();
  await expect(page.locator('#fill-go')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => level(page)).toBeGreaterThan(was + 0.08);
  await page.locator('#fill-go').click();
  await expect(page.locator('#fill-go')).toHaveAttribute('aria-pressed', 'false');
});

test('a finger on the sky makes rain and does not scroll, until the pond is full. On the land it scrolls', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'needs a finger');
  await openStory(page);
  await toGame(page, 'fill');
  const touch = (id: string) => page.locator(id).evaluate((e) => getComputedStyle(e).touchAction);
  expect(await touch('#fill-sky')).toBe('none');
  expect(await touch('#fill-pad')).toBe('pan-y');
  const [sky, pad] = [(await page.locator('#fill-sky').boundingBox())!, (await page.locator('#fill-pad').boundingBox())!];
  expect(sky.height).toBeLessThan(pad.height * 0.45);
  const stop = await makeItRain(page, 'finger');
  await expect(page.locator('#fill-say')).toHaveText(/^Full again/, { timeout: 16_000 });
  await stop();
  await expect(page.locator('#fill-sky')).toBeHidden();
});

/* ---- Hear his first ping ---- */

const pingSays = (page: Page) => page.locator('#ping-say');
/** Where the posts are, in the shares of the pad that they were dropped at. */
const posts = async (page: Page) => (await page.locator('#ping-pad').getAttribute('data-posts'))!.split(' ').filter(Boolean).map((p) => p.split(',').map(Number) as [number, number]);
/** A tap or a click at a share of the pad. */
async function pokePond(page: Page, way: Way, [x, y]: [number, number]): Promise<void> {
  const box = (await page.locator('#ping-pad').boundingBox())!;
  const at = [box.x + box.width * x, box.y + box.height * y] as const;
  if (way === 'finger') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
}
const THREE: [number, number][] = [[0.5, 0.5], [0.3, 0.5], [0.7, 0.48]];
async function dropThree(page: Page, way: Way): Promise<void> {
  if (way !== 'keys') { for (const at of THREE) await pokePond(page, way, at); return; }
  await page.locator('#ping-pad').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
}
for (const way of ['finger', 'mouse', 'keys'] as const) {
  test(`the first ping can be heard with ${way === 'finger' ? 'a finger' : way === 'mouse' ? 'the mouse' : 'the keyboard'}`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    const problems = problemsOn(page);
    await openStory(page);
    await toGame(page, 'ping');
    const top = await page.evaluate(() => scrollY);
    await expect(page.getByRole('button', { name: 'Play again' })).toBeHidden();
    await dropThree(page, way);
    await expect(pingSays(page)).toHaveText(/^(Listening…|1 of 3 has heard it\.)$/);
    await expect.poll(() => posts(page)).toHaveLength(3);
    await expect(pingSays(page)).toHaveText('Loud and clear.', { timeout: 26_000 });
    await expect(page.locator('#ping-pad')).toHaveAttribute('data-heard', '3');
    expect(await page.evaluate(() => scrollY)).toBe(top);
    await page.getByRole('button', { name: 'Play again' }).click();
    await expect(pingSays(page)).toHaveText('Choose a place in the water for the first one.');
    await expect(page.locator('#ping-pad')).toHaveAttribute('data-heard', '0');
    expect(problems).toEqual([]);
  });
}

test('a post lands under the finger or the mouse, and never on land or on another post', async ({ page, isMobile }) => {
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  await toGame(page, 'ping');
  await pokePond(page, way, [0.03, 0.04]);
  await expect(pingSays(page)).toHaveText('That is not in the water. Try again.');
  expect(await posts(page)).toEqual([]);
  await pokePond(page, way, THREE[1]!);
  await expect(pingSays(page)).toHaveText('Now the second.');
  await expect.poll(() => posts(page)).toHaveLength(1);
  const [[x, y]] = await posts(page) as [[number, number]];
  expect(Math.hypot(x - THREE[1]![0], y - THREE[1]![1])).toBeLessThan(0.01);
  await pokePond(page, way, [THREE[1]![0] + 0.02, THREE[1]![1]]);
  await expect(pingSays(page)).toHaveText('A little further from the other one.');
  expect(await posts(page)).toHaveLength(1);
});

test('a ping game left half way is as it was', async ({ page, isMobile }) => {
  await openStory(page);
  await toGame(page, 'ping');
  await dropThree(page, isMobile ? 'finger' : 'mouse');
  await expect(pingSays(page)).toHaveText('1 of 3 has heard it.', { timeout: 15_000 });
  await toPart(page, 'dry', 0.2);
  await page.waitForTimeout(1500);
  await expect(pingSays(page)).toHaveText('1 of 3 has heard it.');
  await toGame(page, 'ping');
  expect(await posts(page)).toHaveLength(3);
  await expect(pingSays(page)).toHaveText('Loud and clear.', { timeout: 26_000 });
});

test('the page always scrolls by finger over the ping game, which only needs taps', async ({ page, isMobile }) => {
  await openStory(page);
  await toGame(page, 'ping');
  const touch = () => page.locator('#ping-pad').evaluate((pad) => getComputedStyle(pad).touchAction);
  expect(await touch()).toBe('pan-y');
  await dropThree(page, isMobile ? 'finger' : 'mouse');
  expect(await touch()).toBe('pan-y');
});

test('with less motion nothing moves in the ping game until the last post is in, and it can be won', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await toGame(page, 'ping');
  const way = isMobile ? 'finger' : 'mouse';
  await pokePond(page, way, THREE[0]!);
  const picture = () => page.locator('#ping-pad').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.waitForTimeout(300);
  const still = await picture();
  await page.waitForTimeout(500);
  expect(await picture()).toBe(still);
  for (const at of THREE.slice(1)) await pokePond(page, way, at);
  await expect(pingSays(page)).toHaveText('Loud and clear.', { timeout: 26_000 });
});

/* ---- Spot the platypus ---- */

const spotSays = (page: Page) => page.locator('#spot-say');
const HUMPS = 'Three small humps, low in the water';
const OTHERS: Record<string, string> = {
  'A round body and a neck held up': 'That’s a duck. Look for three small humps.',
  'A thin shape with a white tip on its tail': 'That’s a water-rat. Look for three small humps.',
  'Something knobbly that does not swim': 'That’s a branch. Look for three small humps.',
};
const afloat = (page: Page) => page.locator('#spot-picks button');
const looksAfloat = (page: Page) => afloat(page).evaluateAll((all) => all.filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label')!));
/** Waits until the next ones are there and can be chosen. */
const canPick = async (page: Page, many: number) => {
  await expect.poll(() => looksAfloat(page).then((l) => l.length)).toBe(many);
  await expect(afloat(page).first()).not.toHaveAttribute('aria-disabled', 'true');
};
/** Chooses the one that looks like this. They swim, so it is where it is at that moment. */
async function pickOne(page: Page, way: Way, look: string): Promise<void> {
  const one = page.getByRole('button', { name: look });
  if (way === 'keys') { await one.focus(); await page.keyboard.press('Enter'); return; }
  const box = (await one.boundingBox())!;
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
  if (way === 'finger') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
}
for (const way of ['finger', 'mouse', 'keys'] as const) {
  test(`the platypus can be spotted with ${way === 'finger' ? 'a finger' : way === 'mouse' ? 'the mouse' : 'the keyboard'}, and dives at the end`, async ({ page, isMobile }) => {
    test.skip(isMobile !== (way === 'finger'), 'the other size does this');
    const problems = problemsOn(page);
    await openStory(page);
    await toGame(page, 'spot');
    const top = await page.evaluate(() => scrollY);
    await expect(spotSays(page)).toHaveText('Which one is the platypus?');
    await expect(page.locator('#spot-go')).toBeHidden();
    for (const [i, many] of [2, 3, 4, 4].entries()) {
      await canPick(page, many);
      const looks = await looksAfloat(page);
      expect(looks).toContain(HUMPS);
      // Everything else says what it is, and can be tried as often as you like.
      for (const look of looks.filter((l) => l !== HUMPS)) {
        await pickOne(page, way, look);
        await expect(spotSays(page)).toHaveText(OTHERS[look]!);
      }
      await expect(page.locator('#spot-pad')).toHaveAttribute('data-dive', '0');
      await pickOne(page, way, HUMPS);
      await expect(spotSays(page)).toHaveText(i < 3 ? `Yes! That’s ${i + 1} of 4.` : 'All four! It dives, and leaves a ring on the water.');
    }
    await expect(page.locator('#spot-pad')).toHaveAttribute('data-dive', '1');
    expect(await looksAfloat(page)).toEqual([]);
    expect(await page.evaluate(() => scrollY)).toBe(top);
    const again = page.getByRole('button', { name: 'Look again' });
    if (way === 'keys') { await expect(again).toBeFocused(); await page.keyboard.press('Enter'); } else await again.click();
    await expect(spotSays(page)).toHaveText('Which one is the platypus?');
    await canPick(page, 2);
    await expect(page.locator('#spot-pad')).toHaveAttribute('data-dive', '0');
    // The keyboard is not left on a button that has gone.
    if (way === 'keys') await expect(afloat(page).first()).toBeFocused();
    expect(problems).toEqual([]);
  });
}

test('two quick taps on the platypus are one pick', async ({ page, isMobile }) => {
  await openStory(page);
  await toGame(page, 'spot');
  await canPick(page, 2);
  const box = (await page.getByRole('button', { name: HUMPS }).boundingBox())!;
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
  for (let i = 0; i < 3; i++) { if (isMobile) await page.touchscreen.tap(...at); else await page.mouse.click(...at); await page.waitForTimeout(60); }
  await canPick(page, 3);
  await expect(spotSays(page)).toHaveText('Yes! That’s 1 of 4.');
});

test('looking for the platypus can be left half way, and nothing has moved when you come back', async ({ page, isMobile }) => {
  const way = isMobile ? 'finger' : 'mouse';
  await openStory(page);
  await toGame(page, 'spot');
  await canPick(page, 2);
  await pickOne(page, way, HUMPS);
  await canPick(page, 3);
  const looks = await looksAfloat(page);
  const places = () => afloat(page).evaluateAll((all) => all.map((b) => (b as HTMLElement).style.translate));
  await toPart(page, 'zoo', 0.5);
  const was = await places();
  await page.waitForTimeout(1200);
  expect(await places()).toEqual(was);
  await toGame(page, 'spot');
  expect(await looksAfloat(page)).toEqual(looks);
  await expect(spotSays(page)).toHaveText('Yes! That’s 1 of 4.');
  await pickOne(page, way, HUMPS);
  await expect(spotSays(page)).toHaveText('Yes! That’s 2 of 4.');
});

test('the branch is the only one that does not swim', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'spot');
  for (const many of [2, 3]) { await canPick(page, many); await pickOne(page, 'keys', HUMPS); }
  await canPick(page, 4);
  const places = () => afloat(page).evaluateAll((all) => Object.fromEntries(all.map((b) => [b.getAttribute('aria-label')!, (b as HTMLElement).style.translate])));
  const was = await places();
  await page.waitForTimeout(700);
  const now = await places();
  expect(Object.keys(now).filter((look) => now[look] === was[look])).toEqual(['Something knobbly that does not swim']);
});

test('with less motion the shapes on the water stay still, and the platypus can be found', async ({ page, isMobile }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openStory(page);
  await toGame(page, 'spot');
  const picture = () => page.locator('#spot-pad').evaluate((c: HTMLCanvasElement) => c.toDataURL());
  await page.waitForTimeout(300);
  const still = await picture();
  await page.waitForTimeout(500);
  expect(await picture()).toBe(still);
  for (const many of [2, 3, 4, 4]) { await canPick(page, many); await pickOne(page, isMobile ? 'finger' : 'mouse', HUMPS); }
  await expect(spotSays(page)).toHaveText('All four! It dives, and leaves a ring on the water.');
  await expect(page.locator('#spot-pad')).toHaveAttribute('data-dive', '1');
});

test('a finger can always scroll over the dusky pond, which only needs taps', async ({ page }) => {
  await openStory(page);
  await toGame(page, 'spot');
  await canPick(page, 2);
  for (const what of ['#spot-pad', '#spot-picks button']) expect(await page.locator(what).first().evaluate((e) => getComputedStyle(e).touchAction), what).toMatch(/^(auto|manipulation|pan-y)$/);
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

for (const [width, height] of [[1280, 800], [1366, 640], [768, 1024], [375, 812], [375, 667], [320, 640], [320, 568], [812, 375]] as const) {
  test(`at ${width} by ${height} every game fits on the screen`, async ({ page, isMobile }) => {
    test.skip(isMobile, 'sizes are set here');
    await page.setViewportSize({ width, height });
    await openStory(page);
    for (const id of await page.locator('.game').evaluateAll((all) => all.map((g) => (g as HTMLElement).dataset.part!))) {
      await toGame(page, id);
      expect(await gameLayout(page, id), id).toEqual([]);
    }
    // With four on the water each still has room for a finger, and none is outside the picture.
    for (const many of [2, 3, 4]) {
      await canPick(page, many);
      const found = await page.evaluate(() => {
        const pad = document.getElementById('spot-pad')!.getBoundingClientRect();
        const boxes = [...document.querySelectorAll('#spot-picks button')].map((b) => b.getBoundingClientRect()).filter((b) => b.width > 0);
        return boxes.flatMap((a, i) => [
          ...(Math.min(a.width, a.height) < 44 ? ['too small for a finger'] : []),
          ...(a.left < pad.left - 1 || a.right > pad.right + 1 || a.top < pad.top - 1 || a.bottom > pad.bottom + 1 ? ['outside the picture'] : []),
          ...boxes.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1).map(() => 'on top of another'),
        ]);
      });
      expect(found, `${many} on the water`).toEqual([]);
      await pickOne(page, 'mouse', HUMPS);
    }
  });
}
