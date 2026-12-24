import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import type { Place } from '../../shared/heard.ts';
import { layoutPlaces, mapFrame } from '../../site/src/draw/map.ts';

/** Opens the front page and waits for the 3D platypus. */
export async function openPlatypus(page: Page): Promise<void> {
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'ready', { timeout: 25_000 });
  await expect(page.locator('#pond')).toHaveAttribute('data-frames', /[1-9]/);
}

/** Makes the page believe that the device cannot draw in 3D. */
export const no3D = (page: Page) => page.addInitScript(() => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
    return kind.startsWith('webgl') ? null : (real as (...a: unknown[]) => unknown).call(this, kind, ...rest);
  } as typeof real;
});

/** Everything that goes wrong on the page from now on. */
export function problemsOn(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

/** A cheap phone on a slow connection. Returns what was asked for, and a clock that starts now. */
export async function slowPhone(page: Page): Promise<{ asked: string[]; seconds: () => number }> {
  const asked: string[] = [];
  page.on('request', (r) => asked.push(new URL(r.url()).pathname));
  const phone = await page.context().newCDPSession(page);
  await phone.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (0.75 * 1024 * 1024) / 8 });
  await phone.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const start = performance.now();
  return { asked, seconds: () => (performance.now() - start) / 1000 };
}

/** Drags from a point, with a finger on a phone and the mouse on a computer. */
export async function drag(page: Page, isMobile: boolean, [x, y]: [number, number], dx: number, dy: number): Promise<void> {
  const at = (i: number) => ({ x: x + (dx * i) / 10, y: y + (dy * i) / 10 });
  if (isMobile) {
    const phone = await page.context().newCDPSession(page);
    await phone.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
    for (let i = 1; i <= 10; i++) await phone.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] });
    await phone.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(at(i).x, at(i).y);
    await page.mouse.up();
  }
}

/** The accessibility problems that shut someone out. */
export const shutOut = async (page: Page): Promise<string[]> => (await new AxeBuilder({ page }).analyze()).violations
  .filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);

/** Which of these are on top of each other, outside the screen, or make the page scroll sideways. */
export const stray = (page: Page, selector: string, mayRunOut = '#chips') => page.evaluate(([selector, mayRunOut]) => {
  const found: string[] = [];
  const shown = (el: Element) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const parts = [...document.querySelectorAll(selector!)].filter(shown);
  const name = (el: Element) => el.id || `${el.tagName} ${el.textContent!.trim().slice(0, 24)}`;
  for (const [i, a] of parts.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || (A.right > innerWidth + 1 && !a.matches(mayRunOut!))) found.push(`${name(a)} sticks out`);
    for (const b of parts.slice(i + 1)) {
      const B = b.getBoundingClientRect();
      if (a.contains(b)) continue;
      if (Math.min(A.right, B.right) - Math.max(A.left, B.left) > 2 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 2) found.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  const lines = new Set([...document.querySelectorAll('#menu a')].map((a) => Math.round(a.getBoundingClientRect().top)));
  if (lines.size !== 1) found.push('the menu wraps');
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');
  return found;
}, [selector, mayRunOut] as const);

/** The words that are too hard to read against what is really drawn behind them. `riding` words move a few pixels between here and the photograph. */
export async function faint(page: Page, blank: Page, selector: string, riding = ':not(*)'): Promise<string[]> {
  const words = await page.evaluate(([selector, riding]) => [...document.querySelectorAll(selector!)].flatMap((el) => {
    if (el.closest('details:not([open])') && !el.closest('summary')) return [];
    const range = document.createRange();
    range.selectNodeContents(el);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || right - left < 4 || left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return [];
    const drift = el.matches(riding!) ? 5 : 0;
    return [{ name: el.textContent!.trim().slice(0, 30), left, top: top + drift, right, bottom: bottom - drift, colour: style.color.match(/[\d.]+/g)!.map(Number), need: parseFloat(style.fontSize) >= 24 ? 3 : 4.5 }];
  }), [selector, riding] as const);
  const hide = await page.addStyleTag({ content: '* { color: transparent !important; text-decoration: none !important; transition: none !important; }' });
  const shot = (await page.screenshot()).toString('base64');
  await hide.evaluate((el) => { (el as Element).remove(); });
  return blank.evaluate(async ({ words, shot, wide }) => {
    const img = new Image();
    img.src = `data:image/png;base64,${shot}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [img.width, img.height];
    const g = canvas.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0);
    const k = img.width / wide;
    const light = (rgb: ArrayLike<number>) => { let sum = 0; for (let i = 0; i < 3; i++) { const v = rgb[i]! / 255; sum += [0.2126, 0.7152, 0.0722][i]! * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); } return sum; };
    return words.flatMap((w) => {
      const own = light(w.colour);
      const { data } = g.getImageData(w.left * k, w.top * k, Math.max(1, (w.right - w.left) * k), Math.max(1, (w.bottom - w.top) * k));
      const all: number[] = [];
      for (let i = 0; i < data.length; i += 16) { const back = light(data.subarray(i, i + 3)); all.push((Math.max(own, back) + 0.05) / (Math.min(own, back) + 0.05)); }
      // A few stray bubbles do not hide a word.
      const low = all.sort((a, b) => a - b)[Math.floor(all.length * 0.02)]!;
      return low < w.need ? [`${w.name}: ${low.toFixed(2)}`] : [];
    });
  }, { words, shot, wide: page.viewportSize()!.width });
}

/* ---- The story ---- */

/** Opens the story, and waits until its chapters and games are there. */
export async function openStory(page: Page, hash = ''): Promise<void> {
  await page.goto(`/story.html${hash}`);
  await expect(page.locator('#tale')).toHaveAttribute('data-ready', 'true');
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
}

/** Scrolls to a moment of a part: 0 is its start and 1 its end. Past 1, the next part is opening over it. */
export async function toPart(page: Page, id: string, p: number): Promise<void> {
  await page.evaluate(([id, p]) => {
    const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
    const { top, height } = part.getBoundingClientRect();
    const screen = innerHeight;
    scrollTo({ top: scrollY + top + (p <= 1 ? p * Math.max(0, height - screen) : height - screen + (p - 1) * screen), behavior: 'instant' });
  }, [id, p] as const);
  // The words fade in and out.
  await page.waitForTimeout(350);
}

/** How brightly each of the eleven places shines in the picture of a chapter: about -40 when nobody heard him there, and up to 165. */
export async function shining(page: Page, id: string, places: Place[]): Promise<number[]> {
  const picture = page.locator(`[data-part="${id}"] .scene`);
  const { w, h } = await picture.evaluate((c) => ({ w: c.clientWidth, h: c.clientHeight }));
  const [named, ring] = [places.some((p) => p.name), !places.every((p) => p.at)];
  const spots = layoutPlaces(places, mapFrame(w, h, { named, ring }));
  // In the ring something stands in the middle of each circle.
  return picture.evaluate((c: HTMLCanvasElement, spots) => spots.map(([x, y]) => {
    const [red, , blue] = c.getContext('2d')!.getImageData((x! * c.width) / c.clientWidth, (y! * c.height) / c.clientHeight, 1, 1).data;
    return red! - blue!;
  }), spots.map(({ x, y, r }) => [x + (named ? 0 : r * 0.72), y]));
}

/** Counts everything drawn on flat pictures from now on. */
export const countDrawing = (page: Page) => page.addInitScript(() => {
  const counted = window as unknown as { drawn: number };
  counted.drawn = 0;
  for (const name of ['fill', 'stroke', 'drawImage', 'fillRect'] as const) {
    const real = CanvasRenderingContext2D.prototype[name] as (...a: unknown[]) => unknown;
    CanvasRenderingContext2D.prototype[name] = function (this: CanvasRenderingContext2D, ...a: unknown[]) { counted.drawn++; return real.apply(this, a); } as never;
  }
});
export const drawn = (page: Page) => page.evaluate(() => (window as unknown as { drawn: number }).drawn);
