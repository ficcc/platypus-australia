import { firstWeeks, lightsOf, weekAt, weekWords, type HeardFile, type Place, type Week } from '../../shared/heard.ts';
import type { Painter } from './chapters.ts';
import { byId, el } from './dom.ts';
import { clamp, fitCanvas, mix, rise, scatter } from './draw/canvas.ts';
import { drawFromAbove } from './draw/creatures.ts';
import { drawTag } from './draw/home.ts';
import { keep } from './draw/keep.ts';
import { drawEmpty, drawPlaces, emptySpot, layMap, mapFont, PINK, type Around, type Name, type Spot } from './draw/map.ts';
import type { Story } from './story.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;
/** What the study tells everybody: there were eleven. */
const NAMELESS: Place[] = Array.from({ length: 11 }, () => ({ name: '' }));
/** Which circle of the ring the one who hardly roams gets, when we may not say which place is hers. */
const HERS = 2;
/** How long a place stays marked as new. */
const NEW_WEEKS = 3;

/** Dark water, with rings so faint that they are hardly there. */
function paintNight(g: Ctx, { w, h }: Size, x: number, y: number): void {
  const deep = g.createRadialGradient(x, y, 0, x, y, Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  deep.addColorStop(0, '#1b423a');
  deep.addColorStop(0.55, '#14322d');
  deep.addColorStop(1, '#0b1e1c');
  g.fillStyle = deep;
  g.fillRect(0, 0, w, h);
  const [random, step] = [scatter(8), Math.max(38, Math.min(w, h) * 0.085)];
  g.strokeStyle = 'rgb(200 232 214 / .05)';
  g.lineWidth = 2;
  for (let r = step; r < Math.hypot(w, h); r += step * mix(0.85, 1.2, random())) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke(); }
}

export interface Laid { key: string; spots: Spot[]; names: Name[] | undefined; empty: Spot; middle: { x: number; y: number }; glow: number; font: string }
/** Works out where everything goes, once for each size. A small picture can give names to only some of the places. */
export function layer(places: Place[]): (g: Ctx, size: Size, around: Around, only?: number[]) => Laid {
  let laid: Laid | null = null;
  return (g, { w, h }, around, only) => {
    const key = `${w} ${h} ${around.alone} ${around.under} ${around.words} ${only}`;
    if (laid?.key === key) return laid;
    const font = mapFont(w);
    g.font = font;
    const { frame: f, spots, names } = layMap(places, w, h, around, (t) => g.measureText(t).width, only);
    laid = { key, spots, names, empty: emptySpot(spots, f, names), middle: { x: f.x + f.w / 2, y: f.y + f.h / 2 }, glow: clamp(Math.min(w, h) * 0.055, 18, 44), font };
    return laid;
  };
}
export const ground = (g: Ctx, size: Size, { middle: { x, y } }: Laid): void => { g.drawImage(keep(g, size, 'night', Math.round(x * 7 + y), (k) => paintNight(k, size, x, y)), 0, 0, size.w, size.h); };

/** Our platypus in the middle of the ring. His pings go out to all eleven at once, because nobody may say here which heard him when. */
function drawHim(g: Ctx, { spots, middle }: Laid, { there, light, time, calm }: { there: number; light: number; time: number; calm: boolean }): void {
  if (there <= 0) return;
  const far = Math.hypot(spots[0]!.x - middle.x, spots[0]!.y - middle.y);
  const [turn, long] = [time * 0.5, clamp(far * 0.42, 44, 96)];
  const [x, y] = [middle.x + Math.cos(turn) * far * 0.09, middle.y + Math.sin(turn) * far * 0.09];
  for (let i = 0; i < 3; i++) {
    const t = calm ? (i + 1) / 3.4 : (time * 0.22 + i / 3) % 1;
    g.beginPath();
    g.arc(x, y, mix(long * 0.3, mix(long * 1.15, far, light), t), 0, TAU);
    g.strokeStyle = `rgb(255 210 74 / ${(1 - t * 0.8) * rise(0, 0.12, t) * there * mix(0.9, 0.55, light)})`;
    g.lineWidth = Math.max(1.6, long * 0.03);
    g.stroke();
  }
  g.globalAlpha = there;
  drawFromAbove(g, { x, y, angle: turn + Math.PI / 2, scale: long / 64, time }, long > 70 ? { eyes: 'open' } : {});
  drawTag(g, x, y, long * 2, turn + Math.PI / 2, (1 + Math.cos(time * 0.22 * 3 * TAU)) / 2);
  g.globalAlpha = 1;
}

/** Lights come and go gently, however fast the page is scrolled. */
export function easing(many: number): (want: number[], time: number, calm: boolean) => number[] {
  const now = new Array<number>(many).fill(0);
  let last = 0;
  return (want, time, calm) => {
    const dt = clamp(time - last, 0, 0.1);
    last = time;
    for (const [i, w] of want.entries()) now[i] = calm ? w : now[i]! + (w - now[i]!) * (1 - Math.exp(-dt * 9));
    return now;
  };
}

/** What is on the pictures of chapters 5 and 6. Both have the same room, so that the lights go out where they were lit. */
let around: Around = {};

/** The pictures of chapters 5 and 6, with the study's weeks or without them. */
export function yearPainters({ places = NAMELESS, weeks, neighbour }: HeardFile): { wander: Painter; silence: Painter } {
  const [lay, ease, easeLast] = [layer(places), easing(places.length), easing(places.length)];
  const first = weeks ? firstWeeks(weeks) : [];
  const hers = places.findIndex((p) => p.name === neighbour);

  const wander: Painter = (g, { w, h, p, time, calm }) => {
    const laid = lay(g, { w, h }, calm ? { alone: true } : around);
    ground(g, { w, h }, laid);
    g.font = laid.font;
    if (weeks) {
      const now = weekAt(p, weeks);
      const fresh = new Set(first.flatMap((f, i) => (f > 0 && now >= f && now < f + NEW_WEEKS ? [i] : [])));
      drawPlaces(g, { spots: laid.spots, names: laid.names, glow: laid.glow, lit: ease(p < 0.09 ? places.map(() => 0) : lightsOf(weeks[now]!), time, calm), fresh, hers: hers < 0 ? undefined : { place: hers, there: rise(0.49, 0.51, p) * (1 - rise(0.7, 0.72, p)) }, dark: 0, time, calm });
      return;
    }
    // All are lit when the words say that he gets about, and stay so while they ask why.
    const [all, her] = [rise(0.23, 0.31, p), rise(0.72, 0.79, p)];
    drawPlaces(g, { spots: laid.spots, glow: laid.glow, lit: places.map(() => all * mix(1, 0.2, her)), hers: { place: HERS, there: her }, dark: 0, posts: true, time, calm });
    drawHim(g, laid, { there: mix(1, 0.45, her), light: all * (1 - her), time, calm });
    if (her > 0) drawHer(g, laid.spots[HERS]!, her, time);
  };

  const silence: Painter = (g, { w, h, p, time, calm }) => {
    const laid = lay(g, { w, h }, calm ? { alone: true } : around);
    ground(g, { w, h }, laid);
    g.font = laid.font;
    const [gone, dark] = [rise(0.14, 0.25, p), rise(0.16, 0.3, p)];
    const last = weeks ? lightsOf(weeks.at(-1)!) : places.map(() => 1);
    drawPlaces(g, { spots: laid.spots, names: laid.names, glow: laid.glow, lit: easeLast(last.map((v) => v * (1 - gone)), time, calm), dark, posts: !weeks, time, calm });
    if (dark > 0) { g.fillStyle = `rgb(6 18 17 / ${0.5 * dark})`; g.fillRect(0, 0, w, h); }
    if (!weeks) drawHim(g, laid, { there: 1 - gone, light: 1, time, calm });
    drawEmpty(g, laid.empty, rise(0.22, 0.32, p));
  };
  return { wander, silence };
}

/** The one who hardly roams, at home. */
function drawHer(g: Ctx, { x, y, r }: Spot, there: number, time: number): void {
  const turn = -time * 0.45;
  const long = r * 0.95;
  const [px, py] = [x + Math.cos(turn) * r * 0.42, y + Math.sin(turn) * r * 0.42];
  g.globalAlpha = there;
  drawFromAbove(g, { x: px, y: py, angle: turn - Math.PI / 2, scale: long / 64, time });
  g.globalAlpha = 1;
  const t = (time * 0.3) % 1;
  g.beginPath();
  g.arc(x, y, r + 9 + t * 18, 0, TAU);
  g.strokeStyle = `rgb(${PINK} / ${0.7 * (1 - t) * there})`;
  g.lineWidth = 2;
  g.stroke();
}

/** Keeps the places clear of the words, and says which week is on show. Where the chapter does not hold still, it shows three weeks side by side instead. */
export function mountWeeks(story: Story, { places = [], weeks, stills }: HeardFile): void {
  const part = byId('tale').querySelector<HTMLElement>('[data-part="wander"]')!;
  // Names need more room than circles.
  part.classList.toggle('named', places.some((p) => p.name));
  const cards = [...byId('tale').querySelectorAll<HTMLElement>('[data-part="wander"] .card, [data-part="silence"] .card')];
  story.onLayout((screen) => { around = { under: Math.max(0, part.querySelector<HTMLElement>('.hold')!.offsetHeight - screen), words: Math.ceil(Math.max(...cards.map((c) => c.getBoundingClientRect().height))) }; });
  if (!weeks) return;
  threeWeeks(story, part, places, weeks, stills);
  const label = byId('week');
  const [when, heard] = [el('b', {}), el('span', {})];
  label.replaceChildren(when, heard);
  const note = part.querySelector<HTMLElement>('.note')!;
  let shown = -2;
  story.onChange(({ seen, tall }) => {
    if (!tall || !seen.has('wander')) return;
    const p = story.far('wander');
    const now = p < 0.09 ? -1 : weekAt(p, weeks);
    if (now === shown) return;
    shown = now;
    label.classList.toggle('on', now >= 0);
    // On an upright screen both have the same place.
    note.classList.toggle('started', now >= 0);
    if (now < 0) return;
    const words = weekWords(weeks[now]!);
    when.textContent = words.when;
    heard.textContent = words.heard;
  });
}

function threeWeeks(story: Story, part: HTMLElement, places: Place[], weeks: Week[], stills?: string[]): void {
  const chosen = stills ? stills.map((day) => weeks.find((w) => w.from === day)!) : [weeks[0]!, weeks[Math.floor(weeks.length / 2)]!, weeks.at(-1)!];
  const lay = layer(places);
  const figures = chosen.map((week) => {
    const [canvas, words] = [el('canvas', { 'aria-hidden': 'true' }), weekWords(week)];
    return { week, canvas, figure: el('figure', {}, canvas, el('figcaption', {}, el('b', {}, words.when), ` ${words.heard}`)) };
  });
  const [scene, label, block] = [part.querySelector<HTMLElement>('.scene')!, byId('week'), el('div', { class: 'weeks' }, ...figures.map((f) => f.figure))];
  scene.after(block);
  story.onLayout((_, tall) => {
    [scene.hidden, label.hidden, block.hidden] = [!tall, !tall, tall];
    if (tall) return;
    for (const { week, canvas } of figures) {
      const { ctx, w, h } = fitCanvas(canvas);
      const laid = lay(ctx, { w, h }, { alone: true });
      ground(ctx, { w, h }, laid);
      ctx.font = laid.font;
      drawPlaces(ctx, { spots: laid.spots, names: laid.names, glow: laid.glow, lit: lightsOf(week), dark: 0, time: 0, calm: true });
    }
  });
}
