import { byId, intoSight } from '../dom.ts';
import { clamp, mix, paperOf, rise, roundBox } from '../draw/canvas.ts';
import { drawFromAbove } from '../draw/creatures.ts';
import { drawPond, drawRings, edgeAt, pondBox, SQUASH } from '../draw/pond.ts';
import type { Game, Table } from './games.ts';

type Ctx = CanvasRenderingContext2D;
/** Places run from 0 to 1 across the pond, both ways. */
export interface Ping {
  posts: { x: number; y: number; heard: boolean }[];
  swimmer: { x: number; y: number } | null;
  /** Which way the swimmer faces, and how long it has been swimming. */
  heading: number;
  age: number;
}

const NEED = 3;
/** How near a platypus must come. Nobody knows how far the real ones hear. */
export const HEARS = 0.16;
const APART = 0.12;
const SPEED = 0.15;
const TURN = 2.1;
/** The pond's widest reach, in ponds from its middle, is a little less than this. */
const REACH = 1.25;
const TAU = Math.PI * 2;

/** From a place in the game to ponds from the middle. */
const out = (v: number): number => (v - 0.5) * 2 * REACH;
const back = (v: number): number => v / (2 * REACH) + 0.5;
/** Whether a place is in the water: share 1 is the very edge. */
export const inWater = (x: number, y: number, share = 0.92): boolean => Math.hypot(out(x), out(y)) <= share * edgeAt(Math.atan2(out(y), out(x)), 0);
const far = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

export const newPing = (): Ping => ({ posts: [], swimmer: null, heading: 0, age: 0 });

/** Drops a post, unless it would be on land, on top of another, or one too many. With the last one, a platypus swims in from the shore. */
export function dropPost(g: Ping, x: number, y: number): boolean {
  if (g.posts.length >= NEED || !inWater(x, y) || g.posts.some((p) => far(p, { x, y }) < APART)) return false;
  g.posts.push({ x, y, heard: false });
  if (g.posts.length < NEED) return true;
  const shore = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU; const d = 0.9 * edgeAt(a, 0); return { x: back(Math.cos(a) * d), y: back(Math.sin(a) * d) }; });
  const room = (s: { x: number; y: number }) => Math.min(...g.posts.map((p) => far(p, s)));
  g.swimmer = shore.reduce((best, s) => (room(s) > room(best) ? s : best));
  g.heading = Math.atan2(0.5 - g.swimmer.y, 0.5 - g.swimmer.x);
  return true;
}

/** Swims on, towards the nearest post that has not heard it. Says when a post hears it, and when that was the last. */
export function stepPing(g: Ping, dt: number): 'heard' | 'won' | null {
  const s = g.swimmer;
  if (!s || dt <= 0) return null;
  g.age += dt;
  const waiting = g.posts.filter((p) => !p.heard);
  // When all have heard it, it swims slow rounds in the middle.
  const round = { x: 0.5 + Math.cos(g.age * 0.5) * 0.17, y: 0.5 + Math.sin(g.age * 0.5) * 0.17 };
  const to = waiting.length ? waiting.reduce((a, b) => (far(a, s) <= far(b, s) ? a : b)) : round;
  const wish = Math.atan2(to.y - s.y, to.x - s.x) + Math.sin(g.age * 1.7) * 0.5 * rise(0.05, 0.4, far(to, s));
  const turn = Math.atan2(Math.sin(wish - g.heading), Math.cos(wish - g.heading));
  g.heading += clamp(turn, -TURN * dt, TURN * dt);
  s.x += Math.cos(g.heading) * SPEED * dt;
  s.y += Math.sin(g.heading) * SPEED * dt;
  if (!inWater(s.x, s.y, 0.95)) {
    // Along the shore, not over it.
    const [u, v] = [out(s.x), out(s.y)];
    const share = (0.95 * edgeAt(Math.atan2(v, u), 0)) / Math.hypot(u, v);
    [s.x, s.y] = [back(u * share), back(v * share)];
  }
  const near = waiting.find((p) => far(p, s) <= HEARS);
  if (!near) return null;
  near.heard = true;
  return waiting.length === 1 ? 'won' : 'heard';
}

/* ---- The pad ---- */

/** A listening post: a float with something under it that hears. */
function drawPost(g: Ctx, x: number, y: number, size: number, lit: number): void {
  g.beginPath();
  g.ellipse(x, y + size * 0.28, size * 0.62, size * 0.3, 0, 0, TAU);
  g.fillStyle = 'rgb(6 24 22 / .45)';
  g.fill();
  g.beginPath();
  roundBox(g, x - size * 0.34, y - size * 0.95, size * 0.68, size * 1.3, size * 0.34);
  g.fillStyle = '#f6efd4';
  g.fill();
  g.fillStyle = '#23483f';
  g.fillRect(x - size * 0.34, y - size * 0.25, size * 0.68, size * 0.26);
  g.beginPath();
  g.arc(x, y - size * 0.58, size * 0.19, 0, TAU);
  g.fillStyle = `rgb(${Math.round(mix(60, 255, lit))} ${Math.round(mix(84, 196, lit))} ${Math.round(mix(76, 40, lit))})`;
  g.fill();
  if (lit <= 0) return;
  g.strokeStyle = `rgb(255 210 74 / ${lit})`;
  g.lineWidth = Math.max(2, size * 0.13);
  g.beginPath();
  roundBox(g, x - size * 0.46, y - size * 1.07, size * 0.92, size * 1.54, size * 0.46);
  g.stroke();
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const NEXT = ['Choose a place in the water for the first one.', 'Now the second.', 'Now the last one.', 'Listening…'];

export function mountPing({ calm, step }: Table): Game {
  const pad = byId<HTMLCanvasElement>('ping-pad');
  const says = byId('ping-say');
  const again = byId<HTMLButtonElement>('ping-go');
  const paper = paperOf(pad, step);
  let g = newPing();
  /** The place a keyboard has chosen. Seen only while it is used. */
  let mark: { x: number; y: number } | null = null;
  /** When each post was dropped and lit up, for its rings. */
  let since: { dropped: number; heard: number }[] = [];
  let clock = 0;

  const placeOf = (px: number, py: number, w: number, h: number) => {
    const { x, y, r } = pondBox(w, h, true);
    return { x: back((px - x) / r), y: back((py - y) / (r * SQUASH)) };
  };
  function drop(x: number, y: number): void {
    if (g.posts.length >= NEED) return;
    if (dropPost(g, x, y)) {
      since.push({ dropped: clock, heard: Infinity });
      says.textContent = NEXT[g.posts.length]!;
    } else says.textContent = inWater(x, y) ? 'A little further from the other one.' : 'That is not in the water. Try again.';
  }
  pad.addEventListener('click', (e) => {
    const box = pad.getBoundingClientRect();
    const { x, y } = placeOf(e.clientX - box.left, e.clientY - box.top, box.width, box.height);
    mark = null;
    drop(x, y);
  });
  pad.addEventListener('keydown', (e) => {
    if (g.posts.length >= NEED) return;
    const way = ARROWS[e.key];
    if (way) {
      e.preventDefault();
      mark ??= { x: 0.5, y: 0.5 };
      const to = { x: mark.x + way[0] * 0.035, y: mark.y + way[1] * 0.035 };
      if (inWater(to.x, to.y)) mark = to;
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      mark ??= { x: 0.5, y: 0.5 };
      drop(mark.x, mark.y);
    }
  });
  pad.addEventListener('focus', () => { if (pad.matches(':focus-visible') && g.posts.length < NEED) mark ??= { x: 0.5, y: 0.5 }; });
  pad.addEventListener('blur', () => { mark = null; });
  again.addEventListener('click', () => {
    g = newPing();
    since = [];
    says.textContent = NEXT[0]!;
    again.hidden = true;
    pad.focus({ preventScroll: true });
    intoSight(pad, calm);
  });

  function draw(time: number, dt: number): boolean {
    const { ctx, w, h } = paper();
    clock += dt;
    const what = stepPing(g, dt);
    if (what) {
      const heard = g.posts.filter((p) => p.heard).length;
      for (const [i, p] of g.posts.entries()) if (p.heard && since[i]!.heard === Infinity) since[i]!.heard = clock;
      says.textContent = what === 'won' ? 'Loud and clear.' : heard === 1 ? '1 of 3 has heard it.' : `${heard} of 3 have heard it.`;
      if (what === 'won') again.hidden = false;
    }
    const box = pondBox(w, h, true);
    const at = (p: { x: number; y: number }) => [box.x + out(p.x) * box.r, box.y + out(p.y) * box.r * SQUASH] as const;
    drawPond(ctx, { w, h }, { level: 1, platypuses: 0, time: calm ? 0 : time, lush: 1, alone: true });
    const hears = HEARS * 2 * REACH * box.r;
    const size = clamp(box.r * 0.085, 17, 30);
    const circle = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.ellipse(x, y, r, r * SQUASH, 0, 0, TAU); };
    for (const [i, p] of g.posts.entries()) {
      const [x, y] = at(p);
      const lit = p.heard ? (calm ? 1 : rise(0, 0.4, clock - since[i]!.heard)) : 0;
      circle(x, y, hears);
      if (lit > 0) { ctx.fillStyle = `rgb(255 210 74 / ${0.2 * lit})`; ctx.fill(); }
      ctx.setLineDash([5, 7]);
      ctx.strokeStyle = lit > 0 ? `rgb(255 220 110 / ${0.9 * lit})` : 'rgb(246 239 212 / .55)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
      // The splash when it lands.
      const splash = (clock - since[i]!.dropped) / 0.9;
      if (splash < 1 && !calm) { circle(x, y, size * (0.6 + 2.2 * splash)); ctx.strokeStyle = `rgb(255 250 226 / ${0.9 * (1 - splash)})`; ctx.lineWidth = 2.5; ctx.stroke(); }
    }
    const s = g.swimmer;
    if (s) {
      const [x, y] = at(s);
      const long = clamp(box.r * 0.21, 46, 78);
      drawRings(ctx, x, y, hears * 0.95, calm ? 1 : time * 1.25, 1, '255 210 74');
      drawFromAbove(ctx, { x, y, angle: Math.atan2(Math.sin(g.heading) * SQUASH, Math.cos(g.heading)), scale: long / 64, time: calm ? 0 : time });
      ctx.beginPath();
      ctx.arc(x, y, Math.max(3, long * 0.055), 0, TAU);
      ctx.fillStyle = '#ffd24a';
      ctx.fill();
    }
    // Posts stand in front of whoever swims behind them.
    for (const [i, p] of g.posts.entries()) { const [x, y] = at(p); drawPost(ctx, x, y, size, p.heard ? (calm ? 1 : rise(0, 0.4, clock - since[i]!.heard)) : 0); }
    if (mark && g.posts.length < NEED) {
      const [x, y] = at(mark);
      circle(x, y, size * 1.1);
      ctx.strokeStyle = '#ffd24a';
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) { ctx.moveTo(x + dx * size * 0.45, y + dy * size * 0.45 * SQUASH); ctx.lineTo(x + dx * size * 1.6, y + dy * size * 1.6 * SQUASH); }
      ctx.stroke();
    }
    pad.dataset.posts = g.posts.map((p) => `${((at(p)[0] / w) || 0).toFixed(3)},${((at(p)[1] / h) || 0).toFixed(3)}`).join(' ');
    pad.dataset.heard = String(g.posts.filter((p) => p.heard).length);
    return !calm || (dt > 0 && g.swimmer !== null && g.posts.some((p) => !p.heard));
  }
  return { draw };
}
