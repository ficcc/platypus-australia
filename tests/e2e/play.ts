import { expect, type Page } from '@playwright/test';
import { toGame, within } from './helpers.ts';

/* How a child plays the games: with a finger, a mouse or a keyboard. */

/* ---- Hunt with your eyes shut ---- */

export type Way = 'finger' | 'mouse' | 'keys';
export const huntSays = (page: Page) => page.locator('#hunt-say');
export const readHunt = (page: Page) => page.evaluate(() => {
  const pad = document.getElementById('hunt-pad')!;
  const { left, top, width, height } = pad.getBoundingClientRect();
  const at = { x: left + Number(pad.dataset.x) * width, y: top + Number(pad.dataset.y) * height };
  const prey = (pad.dataset.prey ?? '').split(' ').filter(Boolean).map((p) => p.split(',').map(Number)).map(([x, y]) => ({ x: left + x! * width, y: top + y! * height }));
  const far = (p: { x: number; y: number }) => Math.hypot(p.x - at.x, p.y - at.y);
  return { ...at, prey: prey.sort((a, b) => far(a) - far(b)), got: /^Five/.test(document.getElementById('hunt-say')!.textContent!) ? 5 : Number(/^(\d) of/.exec(document.getElementById('hunt-say')!.textContent!)?.[1] ?? 0) };
});
/** Steers to the nearest shrimp until so many are caught. */
export async function huntUntil(page: Page, many: number, way: Way): Promise<void> {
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
  }, { intervals: [40], ...within(25_000) }).toBeGreaterThanOrEqual(many);
  for (const key of [...held]) await hold(key, false);
  if (phone && finger) await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
export const startHunt = async (page: Page, way: Way) => {
  await toGame(page, 'hunt');
  const go = page.getByRole('button', { name: 'Start hunting' });
  if (way === 'keys') { await go.focus(); await page.keyboard.press('Enter'); } else await go.click();
  await expect(huntSays(page)).toHaveText('Move slowly. Sparks mean something alive is close.');
};

/* ---- Fill the pond ---- */

export const level = async (page: Page) => Number(await page.locator('#fill-pad').getAttribute('data-level'));
/** Starts the rain, and gives back what stops it. */
export async function makeItRain(page: Page, way: Way): Promise<() => Promise<unknown>> {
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

/* ---- Hear his first ping ---- */

export const pingSays = (page: Page) => page.locator('#ping-say');
/** Where the posts are, in the shares of the pad that they were dropped at. */
export const posts = async (page: Page) => (await page.locator('#ping-pad').getAttribute('data-posts'))!.split(' ').filter(Boolean).map((p) => p.split(',').map(Number) as [number, number]);
/** A tap or a click at a share of the pad. */
export async function pokePond(page: Page, way: Way, [x, y]: [number, number]): Promise<void> {
  const box = (await page.locator('#ping-pad').boundingBox())!;
  const at = [box.x + box.width * x, box.y + box.height * y] as const;
  if (way === 'finger') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
}
export const THREE: [number, number][] = [[0.5, 0.5], [0.3, 0.5], [0.7, 0.48]];
export async function dropThree(page: Page, way: Way): Promise<void> {
  if (way !== 'keys') { for (const at of THREE) await pokePond(page, way, at); return; }
  await page.locator('#ping-pad').focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 7; i++) await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Space');
  for (let i = 0; i < 14; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
}

/* ---- Spot the platypus ---- */

export const spotSays = (page: Page) => page.locator('#spot-say');
export const HUMPS = 'Three small humps, low in the water';
export const OTHERS: Record<string, string> = {
  'A round body and a neck held up': 'That’s a duck. Look for three small humps.',
  'A thin shape with a white tip on its tail': 'That’s a water-rat. Look for three small humps.',
  'Something knobbly that does not swim': 'That’s a branch. Look for three small humps.',
};
export const afloat = (page: Page) => page.locator('#spot-picks button');
export const looksAfloat = (page: Page) => afloat(page).evaluateAll((all) => all.filter((b) => b.getClientRects().length > 0).map((b) => b.getAttribute('aria-label')!));
/** Waits until the next ones are there and can be chosen. */
export const canPick = async (page: Page, many: number) => {
  await expect.poll(() => looksAfloat(page).then((l) => l.length)).toBe(many);
  await expect(afloat(page).first()).not.toHaveAttribute('aria-disabled', 'true');
};
/** Chooses the one that looks like this. They swim, so it is where it is at that moment. */
export async function pickOne(page: Page, way: Way, look: string): Promise<void> {
  const one = page.getByRole('button', { name: look });
  if (way === 'keys') { await one.focus(); await page.keyboard.press('Enter'); return; }
  const box = (await one.boundingBox())!;
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const;
  if (way === 'finger') await page.touchscreen.tap(...at); else await page.mouse.click(...at);
}

/* ---- From the first touch to the last words ---- */

export const winHunt = async (page: Page, way: Way) => { await startHunt(page, way); await huntUntil(page, 5, way); await expect(huntSays(page)).toHaveText(/^Five!/); };
export async function winFill(page: Page, way: Way): Promise<void> {
  const stop = await makeItRain(page, way);
  await expect(page.locator('#fill-say')).toHaveText(/^Full again/, within(16_000));
  // The button has gone by then.
  if (way !== 'keys') await stop();
}
export async function winPing(page: Page, way: Way): Promise<void> {
  await toGame(page, 'ping');
  await dropThree(page, way);
  await expect(pingSays(page)).toHaveText('Loud and clear.', within(26_000));
}
export async function winSpot(page: Page, way: Way): Promise<void> {
  await toGame(page, 'spot');
  for (const many of [2, 3, 4, 4]) { await canPick(page, many); await pickOne(page, way, HUMPS); }
  await expect(spotSays(page)).toHaveText(/^All four!/);
}
