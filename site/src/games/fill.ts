import { byId, intoSight } from '../dom.ts';
import { mix, paperOf, rise } from '../draw/canvas.ts';
import { keep } from '../draw/keep.ts';
import { drawPond } from '../draw/pond.ts';
import { drawDrops, DROP_S, type Drop } from '../draw/rain.ts';
import { drawClouds, drawRainbow, paintSky } from '../draw/sky.ts';
import type { Game, Table } from './games.ts';

/** How long it has to rain. */
export const FILL_SECONDS = 10;

/** Rain only ever adds water, and a full pond stays full. */
export const stepFill = (level: number, raining: boolean, dt: number): number => (raining ? Math.min(1, level + dt / FILL_SECONDS) : level);

const WORDS: [from: number, words: string][] = [
  [0, 'The pond is empty.'], [0.01, 'The first puddle.'], [0.3, 'The water climbs over its old edges.'], [0.66, 'The cracks are closing.'], [1, 'Full again. A good place for a platypus.'],
];
export const howFull = (level: number): string => [...WORDS].reverse().find(([from]) => level >= from)![1];

/** The part of the picture that is sky. games.css has the same number. */
const SKY = 0.38;
/** The land is seen from further down than in the chapters, so it is lower. */
const LOW = 0.64;
const DROPS_PER_S = 62;
/** One tap brings a short shower. */
const SHOWER_S = 0.5;
const SHORT_MS = 300;

export function mountFill({ calm, step }: Table): Game {
  const pad = byId<HTMLCanvasElement>('fill-pad');
  const box = pad.parentElement!;
  const go = byId<HTMLButtonElement>('fill-go');
  const says = byId('fill-say');
  const paper = paperOf(pad, step);
  let level = 0;
  /** Somebody is holding the sky or the button. */
  let held = false;
  /** The button was pressed and let go, so it rains until it is pressed again. */
  let on = false;
  let since = 0;
  let shower = 0;
  let gloom = 0;
  let bow = 0;
  let owed = 0;
  let drops: Drop[] = [];

  const rains = () => level < 1 && (held || on || shower > 0);
  function tell(): void {
    const words = howFull(level);
    if (says.textContent !== words) says.textContent = words;
    go.setAttribute('aria-pressed', String(on));
    if (level < 1 || box.classList.contains('full')) return;
    held = on = false;
    box.classList.add('full');
    // The keyboard goes back to the picture, because the button leaves.
    if (document.activeElement === go) pad.focus({ preventScroll: true });
    go.hidden = true;
  }

  for (const place of [box, go]) {
    place.addEventListener('pointerdown', (e) => {
      if (level >= 1 || (e.pointerType === 'mouse' && e.button !== 0)) return;
      held = true;
      shower = SHOWER_S;
      since = e.timeStamp;
    });
    // A long press on a phone would open a menu instead.
    place.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  for (const sign of ['pointerup', 'pointercancel', 'blur']) addEventListener(sign, () => { held = false; });
  // Holding the button is like holding the sky. A short press, or the keyboard, keeps it raining.
  go.addEventListener('click', (e) => {
    if (e.detail === 0 || e.timeStamp - since < SHORT_MS) { on = !on; tell(); }
    intoSight(box, calm);
  });

  function draw(time: number, dt: number): boolean {
    const { ctx: g, w, h } = paper();
    const raining = rains() && dt > 0;
    shower = Math.max(0, shower - dt);
    if (raining) { level = stepFill(level, true, dt); tell(); }
    pad.dataset.level = level.toFixed(3);
    const ease = (now: number, to: number, speed: number) => (calm ? to : now + (to - now) * (1 - Math.exp(-dt * speed)));
    gloom = ease(gloom, raining ? 1 : level >= 1 ? 0 : 0.12, raining ? 3 : 0.9);
    bow = ease(bow, level >= 1 ? 1 : 0, 0.8);

    const sky = Math.round(h * SKY);
    g.drawImage(keep(g, { w, h }, 'sky', 0, (f) => paintSky(f, { w, h: sky })), 0, 0, w, h);
    drawRainbow(g, w * 0.5, sky, Math.min(w * 0.42, sky * 0.92), bow);
    drawClouds(g, { w, h: sky }, gloom, calm ? 0 : time, bow);
    g.save();
    g.beginPath();
    g.rect(0, sky, w, h - sky);
    g.clip();
    g.translate(0, sky);
    g.scale(1, LOW);
    drawPond(g, { w, h: (h - sky) / LOW }, { level, platypuses: 0, time: calm ? 0 : time, lush: rise(0.4, 1, level), alone: true });
    g.restore();
    // It gets darker under the clouds.
    if (gloom > 0.13) { g.fillStyle = `rgb(18 34 42 / ${0.42 * (gloom - 0.12)})`; g.fillRect(0, 0, w, h); }

    if (!calm) {
      owed += raining ? dt * DROPS_PER_S : 0;
      for (; owed >= 1; owed--) drops.push({ x: Math.random() * w * 1.04, y: mix(sky + 4, h, Math.random()), t: 0 });
    }
    drops = drops.filter((d) => (d.t += dt / DROP_S) < 1);
    drawDrops(g, drops, { size: Math.min(w, h * 1.4) * 0.045, long: h * 0.1, squash: 0.72 * LOW });
    // Where to hold.
    if (level < 1 && !raining) {
      const beat = calm ? 0.5 : (time * 0.45) % 1;
      const [x, y, r] = [w / 2, sky * 0.42, Math.min(sky * 0.24, 34)];
      for (const [size, light] of [[1, 0.95], [1 + beat * 0.8, (1 - beat) * 0.8]] as const) {
        g.beginPath();
        g.arc(x, y, r * size, 0, 7);
        g.strokeStyle = `rgb(29 26 8 / ${light * 0.55})`;
        g.lineWidth = 3;
        g.stroke();
      }
      g.beginPath();
      g.arc(x, y, r * 0.34, 0, 7);
      g.fillStyle = 'rgb(29 26 8 / .55)';
      g.fill();
    }
    return !calm || raining;
  }
  tell();
  return { draw };
}
