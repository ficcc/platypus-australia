/** Photographs the 3D platypus. Run by hand after it changes.
 * npx tsx scripts/pictures.ts look   every view, into .superpowers/shots/ (not kept in the repository)
 * npx tsx scripts/pictures.ts weak   the same, as a device without a graphics card gets it
 * npx tsx scripts/pictures.ts still  the front page's still pictures, which are shown until the 3D is there
 * For only some views, add their names: npx tsx scripts/pictures.ts look eyes spur */
import { mkdirSync, statSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { PARTS, type Part } from '../content/schema.ts';

const SHOTS = '.superpowers/shots';
const [what = 'look', ...only] = process.argv.slice(2);
const wanted = (name: string) => only.length === 0 || only.includes(name);

const server = await createServer({ configFile: 'site/vite.config.ts', server: { port: 4176, strictPort: true }, logLevel: 'error' });
await server.listen();
const site = 'http://localhost:4176';
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--enable-gpu', '--use-angle=d3d11'] });

/** The scene alone on a bare page. */
async function look(weak: boolean): Promise<void> {
  mkdirSync(SHOTS, { recursive: true });
  await Promise.all(([['computer', 1366, 698], ['phone', 375, 748]] as const).map(async ([size, width, height]) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: size === 'phone' ? 2 : 1 });
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(size, m.text().slice(0, 600)); });
    page.on('pageerror', (e) => console.log(size, e.message));
    // tsx marks functions with a helper that a page does not have.
    await page.addInitScript('globalThis.__name = (f) => f');
    await page.goto(`${site}/sources.html`);
    await page.evaluate(async ({ code, weak }) => {
      document.body.innerHTML = '<canvas id="photo" style="position: fixed; inset: 0; width: 100%; height: 100%; display: block"></canvas>';
      const canvas = document.querySelector<HTMLCanvasElement>('#photo')!;
      const upright = innerWidth < innerHeight;
      const { mountScene } = await import(/* @vite-ignore */ code);
      const context = canvas.getContext('webgl2', { antialias: !weak, alpha: false })!;
      const info = context.getExtension('WEBGL_debug_renderer_info')!;
      console.log(context.getParameter(info.UNMASKED_RENDERER_WEBGL));
      let near = false;
      const scene = mountScene(canvas, context, { calm: false, weak, covered: () => (upright ? near ? { right: 0, top: 0.52, bottom: 0.9 } : { right: 0, top: 0.05, bottom: 0.34 } : { right: near ? 0.34 : 0.32, top: 0.3, bottom: 0.7 }), onLost() {} });
      Object.assign(window, { scene, go: (part: Part | null) => { near = part !== null; scene.look(part); } });
    }, { code: '/src/front/scene.ts', weak });
    await page.waitForTimeout(1500);
    const shot = (name: string) => page.screenshot({ path: `${SHOTS}/${weak ? 'weak-' : ''}${size}-${name}.png` });
    if (wanted('whole')) await shot('whole');
    for (const part of PARTS) {
      if (!wanted(part)) continue;
      await page.evaluate((p) => (window as unknown as { go(p: Part): void }).go(p), part);
      await page.waitForTimeout(1800);
      await shot(part);
      await page.evaluate((p) => (window as unknown as { scene: { act(p: Part): void } }).scene.act(p), part);
      await page.waitForTimeout(900);
      await shot(`${part}-doing`);
    }
    const { frames, layers } = await page.locator('#photo').evaluate((c: HTMLElement) => ({ ...c.dataset }));
    const later = await page.evaluate(async () => { const c = document.querySelector<HTMLElement>('#photo')!; const from = Number(c.dataset.frames); await new Promise((r) => setTimeout(r, 1000)); return Number(c.dataset.frames) - from; });
    console.log(size, { frames, layers, 'pictures a second': later });
    await page.close();
  }));
}

/** The front page's first view with nothing moving and no words, so nothing jumps when the 3D arrives. */
async function still(): Promise<void> {
  await Promise.all(([['computer', 1280, 800, 74], ['phone', 375, 812, 58]] as const).map(async ([size, width, height, quality]) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: size === 'phone' ? 2 : 1, reducedMotion: 'reduce' });
    await page.goto(`${site}/index.html`);
    await page.locator('#meet[data-platypus="ready"]').waitFor();
    await page.addStyleTag({ content: '#pond-stage > :not(#pond) { visibility: hidden; }' });
    await page.waitForTimeout(700);
    const path = `site/src/front/cards/platypus-${size}.jpg`;
    await page.locator('#pond-stage').screenshot({ path, type: 'jpeg', quality });
    console.log(path, `${Math.round(statSync(path).size / 1024)} KB`);
    await page.close();
  }));
}

if (what === 'look' || what === 'weak') await look(what === 'weak');
if (what === 'still') await still();
await browser.close();
await server.close();
