import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page } from '@playwright/test';
import type { Place } from '../../shared/heard.ts';
import { layMap, mapFont, type Around, type Spot } from '../../site/src/draw/map.ts';

/** A time limit. Some of GitHub's machines are three times as slow as others. */
export const within = (ms: number) => ({ timeout: process.env.GITHUB_ACTIONS ? 3 * ms : ms });

/** Opens the front page and waits for the 3D platypus. */
export async function openPlatypus(page: Page): Promise<void> {
  await page.goto('/index.html');
  await expect(page.locator('#meet')).toHaveAttribute('data-platypus', 'ready', within(25_000));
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
  // What is in a closed panel has a size too, so asking for that is not enough.
  const shown = (el: Element) => el.getClientRects().length > 0 && el.checkVisibility({ visibilityProperty: true });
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

/** Holds every picture that is drawn frame by frame where it is, and gives back what lets it go on. */
async function holdStill(page: Page): Promise<() => Promise<void>> {
  await page.evaluate(async () => {
    const real = window.requestAnimationFrame.bind(window);
    const waiting: FrameRequestCallback[] = [];
    window.requestAnimationFrame = (fn) => waiting.push(fn);
    (window as unknown as { goOn: () => void }).goOn = () => { window.requestAnimationFrame = real; for (const fn of waiting) real(fn); };
    // The picture that was already asked for still comes.
    for (let i = 0; i < 2; i++) await new Promise((done) => { real(done); });
  });
  return () => page.evaluate(() => { (window as unknown as { goOn: () => void }).goOn(); });
}

/** The words that are too hard to read against what is really drawn behind them. */
export async function faint(page: Page, blank: Page, selector: string): Promise<string[]> {
  const goOn = await holdStill(page);
  const words = await page.evaluate((selector) => [...document.querySelectorAll(selector)].flatMap((el) => {
    if (el.closest('details:not([open])') && !el.closest('summary')) return [];
    const range = document.createRange();
    range.selectNodeContents(el);
    const { left, top, right, bottom } = range.getBoundingClientRect();
    const style = getComputedStyle(el);
    if (style.visibility !== 'visible' || right - left < 4 || left < 0 || top < 0 || right > innerWidth || bottom > innerHeight) return [];
    return [{ name: el.textContent!.trim().slice(0, 30), left, top, right, bottom, colour: style.color.match(/[\d.]+/g)!.map(Number), need: parseFloat(style.fontSize) >= 24 ? 3 : 4.5 }];
  }), selector);
  const hide = await page.addStyleTag({ content: '* { color: transparent !important; text-decoration: none !important; transition: none !important; }' });
  const shot = (await page.screenshot()).toString('base64');
  await hide.evaluate((el) => { (el as Element).remove(); });
  await goOn();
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
  await page.evaluate(async ([id, p]) => {
    const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
    const { top, height } = part.getBoundingClientRect();
    const screen = innerHeight;
    scrollTo({ top: scrollY + top + (p <= 1 ? p * Math.max(0, height - screen) : height - screen + (p - 1) * screen), behavior: 'instant' });
    // The page hears about it before the next picture. Then the words fade in and out.
    for (let i = 0; i < 2; i++) await new Promise((r) => { requestAnimationFrame(r); });
    await Promise.all(document.getAnimations().filter((a) => a instanceof CSSTransition).map((a) => a.finished.catch(() => undefined)));
  }, [id, p] as const);
}

/** Where the places and their names are in a picture of them, worked out from the size of the picture, of the words on it, and of its letters. */
export async function mapIn(picture: Locator, places: Place[], alone?: Around): Promise<ReturnType<typeof layMap> & { w: number; h: number }> {
  const { w, h, ...below } = await picture.evaluate((c) => ({
    w: c.clientWidth, h: c.clientHeight, under: Math.max(0, c.clientHeight - innerHeight),
    words: Math.ceil(Math.max(...[...document.querySelectorAll('[data-part="wander"] .card, [data-part="silence"] .card')].map((card) => card.getBoundingClientRect().height))),
  }));
  const wide = await picture.evaluate((_, [names, font]) => {
    const g = document.createElement('canvas').getContext('2d')!;
    g.font = font as string;
    return Object.fromEntries((names as string[]).flatMap((n) => { const words = n.split(' '); return [n, ...words, ...words.map((_, i) => words.slice(0, i + 1).join(' ')), ...words.map((_, i) => words.slice(i).join(' '))]; }).map((t) => [t, g.measureText(t).width]));
  }, [places.map((p) => p.name), mapFont(w)] as const);
  return { w, h, ...layMap(places, w, h, alone ? { alone: true, ...alone } : below, (t) => wide[t]!) };
}
/** Makes the page believe that a phone’s address bar is showing: 80 pixels of the largest screen are below the edge. */
export const withAddressBar = (page: Page) => page.addInitScript(() => {
  addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), {
    textContent: '.tall .leg .hold, .deep .game .hold { --under: 80px !important; height: calc(100vh + 80px) !important; } :is(.tall .leg, .deep .game).followed .reach { bottom: calc(-100vh - 80px) !important; }',
  })));
});

/** Where the places are in a picture of them. */
export const spotsIn = async (picture: Locator, places: Place[], alone?: Around): Promise<Spot[]> => (await mapIn(picture, places, alone)).spots;
/** How brightly each place shines in a picture: about -40 when nobody heard him there, and up to 165. */
export async function shining(picture: Locator, places: Place[], alone?: Around): Promise<number[]> {
  // In the ring without names something stands in the middle of each circle.
  const beside = places.some((p) => p.name) ? 0 : 0.72;
  const spots = (await spotsIn(picture, places, alone)).map(({ x, y, r }) => [x + r * beside, y]);
  return picture.evaluate((c, spots) => {
    const canvas = c as HTMLCanvasElement;
    return spots.map(([x, y]) => {
      const [red, , blue] = canvas.getContext('2d')!.getImageData((x! * canvas.width) / c.clientWidth, (y! * canvas.height) / c.clientHeight, 1, 1).data;
      return red! - blue!;
    });
  }, spots);
}
/** Brighter than this is lit. */
export const LIT = -15;

/** Goes to a game, with its words and its picture on the screen. */
export async function toGame(page: Page, id: string): Promise<void> {
  await toPart(page, id, 0.3);
  if (await page.locator('#tale.deep').count() === 0) await page.locator(`#${id}-pad`).scrollIntoViewIfNeeded();
  await page.waitForTimeout(100);
}

/** What is wrong with how a game lies on the screen. */
export const gameLayout = (page: Page, id: string) => page.evaluate((id) => {
  const found: string[] = [];
  const part = document.querySelector<HTMLElement>(`[data-part="${id}"]`)!;
  const deep = document.getElementById('tale')!.classList.contains('deep');
  const shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
  const blocks = [document.getElementById('bar')!, ...part.querySelectorAll('.say, .hold > .pad, .stage, .do, .foot')].filter(shown);
  const name = (e: Element) => e.id || e.className;
  for (const [i, a] of blocks.entries()) {
    const A = a.getBoundingClientRect();
    if (A.left < -1 || A.right > document.documentElement.clientWidth + 1) found.push(`${name(a)} sticks out sideways`);
    if (deep && (A.top < -1 || A.bottom > innerHeight + 1)) found.push(`${name(a)} is not all on the screen`);
    for (const b of blocks.slice(i + 1)) {
      const B = b.getBoundingClientRect();
      if ((deep || i > 0) && Math.min(A.right, B.right) - Math.max(A.left, B.left) > 1 && Math.min(A.bottom, B.bottom) - Math.max(A.top, B.top) > 1) found.push(`${name(a)} overlaps ${name(b)}`);
    }
  }
  const pad = part.querySelector('.pad')!.getBoundingClientRect();
  if (pad.height < 170 || pad.width < 240) found.push(`the picture is only ${Math.round(pad.width)} by ${Math.round(pad.height)}`);
  // Words run out of their block or button.
  for (const e of [...part.querySelectorAll<HTMLElement>('.say, .do, button')].filter(shown)) if (e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1) found.push(`${name(e)} is too small for its words`);
  for (const b of [...part.querySelectorAll('button, summary')].filter(shown)) if (b.getBoundingClientRect().height < 44) found.push(`${name(b) || b.textContent} is too low for a finger`);
  if (document.documentElement.scrollWidth > document.documentElement.clientWidth) found.push('the page scrolls sideways');
  return found;
}, id);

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
