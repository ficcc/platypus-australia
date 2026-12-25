import { byId, intoSight } from '../dom.ts';
import { clamp, mix, paperOf, rise, roundBox, scatter } from '../draw/canvas.ts';
import { drawFromAbove, drawShrimp } from '../draw/creatures.ts';
import { paintFloor } from '../draw/floor.ts';
import { keep } from '../draw/keep.ts';
import type { Game, Table } from './games.ts';

type Size = { w: number; h: number };
type Ctx = CanvasRenderingContext2D;

/** Places are shares of the pad, from 0 to 1. The platypus is where its bill is. */
export interface Hunt { x: number; y: number; toX: number; toY: number; prey: { x: number; y: number }[]; got: number; playing: boolean }

const NEED = 5;
const HIDDEN = 3;
/** A new shrimp is at least this far away. */
const FAR = 0.28;

/** What the pad's size means to a swimmer. */
const span = ({ w, h }: Size): number => Math.min(w, h * 1.7);
const REACH = 0.3;
/** Pads crossed in a second. */
const FASTEST = 0.9;

function hide(from: { x: number; y: number }, others: { x: number; y: number }[], rand: () => number): { x: number; y: number } {
  let best = { x: 0, y: 0, room: -1 };
  for (let i = 0; i < 40; i++) {
    const [x, y] = [mix(0.1, 0.9, rand()), mix(0.16, 0.84, rand())];
    const away = Math.hypot(x - from.x, y - from.y);
    if (away < FAR) continue;
    const room = Math.min(...others.map((o) => Math.hypot(x - o.x, y - o.y)), 1);
    if (room > 0.25) return { x, y };
    if (room > best.room) best = { x, y, room };
  }
  // A corner is always far enough away.
  return best.room < 0 ? { x: from.x < 0.5 ? 0.88 : 0.12, y: from.y < 0.5 ? 0.82 : 0.18 } : { x: best.x, y: best.y };
}

export function newHunt(rand: () => number, { x, y } = { x: 0.5, y: 0.5 }): Hunt {
  const prey: Hunt['prey'] = [];
  while (prey.length < HIDDEN) prey.push(hide({ x, y }, prey, rand));
  return { x, y, toX: x, toY: y, prey, got: 0, playing: false };
}

/** One step towards where it wants to be. It slows down as it gets there. */
function swim(h: Hunt, dt: number, size: Size): void {
  const [dx, dy] = [(h.toX - h.x) * size.w, (h.toY - h.y) * size.h];
  const far = Math.hypot(dx, dy);
  if (far < 0.01) return;
  const step = Math.min(far * (1 - Math.exp(-dt * 6)), span(size) * FASTEST * dt);
  h.x += ((dx / far) * step) / size.w;
  h.y += ((dy / far) * step) / size.h;
}

/** Moves the hunt on. Says when a shrimp is caught, and when that was the last. */
export function stepHunt(h: Hunt, dt: number, size: Size, rand: () => number): 'caught' | 'won' | null {
  if (!h.playing || dt <= 0) return null;
  const [ax, ay] = [h.x * size.w, h.y * size.h];
  swim(h, dt, size);
  const [bx, by] = [h.x * size.w - ax, h.y * size.h - ay];
  const long = bx * bx + by * by;
  const found = h.prey.findIndex((p) => {
    const [px, py] = [p.x * size.w - ax, p.y * size.h - ay];
    // The nearest it came on its way, so that a slow device does not jump over a shrimp.
    const t = long > 0 ? clamp((px * bx + py * by) / long) : 0;
    return Math.hypot(px - bx * t, py - by * t) < Math.max(22, span(size) * 0.034);
  });
  if (found < 0) return null;
  h.got++;
  if (h.got >= NEED) { h.playing = false; h.prey = []; return 'won'; }
  h.prey[found] = hide(h, h.prey.filter((_, i) => i !== found), rand);
  return 'caught';
}

/** How strongly it feels each shrimp, from 0 to 1. */
export function feel(h: Hunt, size: Size): { x: number; y: number; strength: number }[] {
  return h.prey.map((p) => ({ ...p, strength: 1 - clamp(Math.hypot((p.x - h.x) * size.w, (p.y - h.y) * size.h) / (span(size) * REACH)) }));
}

/** Which shape the sparks have now. It changes three times a second, no faster: quick flashes make some people ill. */
export const sparkShape = (time: number): number => Math.floor(time * 3);

/* ---- The pad ---- */

/** The sparks run from the side the shrimp is on to the bill. They never show the shrimp itself. */
function drawSparks(g: Ctx, [bx, by]: [number, number], [px, py]: [number, number], strength: number, shape: number, seed: number, wide: number): void {
  g.lineJoin = g.lineCap = 'round';
  const lines = 1 + Math.floor(strength * 4);
  const side = Math.atan2(py - by, px - bx) + Math.PI / 2;
  const loose = Math.min(wide * 0.13, Math.hypot(px - bx, py - by) * 0.55);
  for (let i = 0; i < lines; i++) {
    const random = scatter(shape * 131 + seed * 17 + i * 7 + 3);
    for (let j = 0; j < 4; j++) random();
    g.beginPath();
    for (let j = 0; j <= 9; j++) {
      const u = j / 9;
      const stray = (random() - 0.5) * loose * Math.sin(u * Math.PI);
      const [x, y] = [mix(mix(bx, px, 0.7), bx, u), mix(mix(by, py, 0.7), by, u)];
      g.lineTo(x + Math.cos(side) * stray, y + Math.sin(side) * stray);
    }
    const own = i === 0 ? 1 : 0.6;
    g.strokeStyle = `rgb(120 205 255 / ${0.22 * strength * own})`;
    g.lineWidth = 5 + strength * 5;
    g.stroke();
    g.strokeStyle = `rgb(205 240 255 / ${(0.3 + 0.7 * strength) * own})`;
    g.lineWidth = 1.1 + strength * 1.4;
    g.stroke();
  }
}

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
/** How far above a finger the platypus swims, so that the finger does not cover it. A tap is meant for the place where it lands, so this grows only as the finger slides. No tap is quite still. */
export const liftOf = (slid: number): number => 54 * rise(10, 120, slid);
const POP_S = 1.4;

export function mountHunt({ calm, step }: Table): Game {
  const pad = byId<HTMLCanvasElement>('hunt-pad');
  const says = byId('hunt-say');
  const go = byId<HTMLButtonElement>('hunt-go');
  const paper = paperOf(pad, step);
  let h = newHunt(Math.random);
  let heading = 0;
  /** 0 when its eyes are shut, 1 when they are open and it is light. */
  let light = 0.62;
  let pops: { x: number; y: number; age: number }[] = [];
  const held = new Set<string>();

  function begin(): void {
    h = { ...newHunt(Math.random, h), playing: true };
    pops = [];
    says.textContent = 'Move slowly. Sparks mean something alive is close.';
    pad.classList.add('on');
    pad.focus({ preventScroll: true });
    go.hidden = true;
    intoSight(pad, calm);
  }
  function tell(what: 'caught' | 'won'): void {
    pops.push({ x: h.x, y: h.y, age: 0 });
    says.textContent = what === 'won' ? 'Five! You found them all with your eyes shut.' : `${h.got} of ${NEED}. Keep feeling for sparks.`;
    if (what === 'caught') return;
    pad.classList.remove('on');
    held.clear();
    go.textContent = 'Hunt again';
    go.hidden = false;
  }

  go.addEventListener('click', begin);
  // Whoever clicks on the shrimps does not stop at once when the last one is caught. After that only the button starts a new hunt.
  pad.addEventListener('click', () => { if (!h.playing && h.got < NEED) begin(); });
  /** Where the finger came down, and the furthest it has been from there. */
  const finger = { x: 0, y: 0, slid: 0 };
  const aim = (e: PointerEvent) => {
    if (!h.playing) return;
    const box = pad.getBoundingClientRect();
    const touch = e.pointerType === 'touch';
    if (touch) finger.slid = Math.max(finger.slid, Math.hypot(e.clientX - finger.x, e.clientY - finger.y));
    h.toX = clamp((e.clientX - box.left) / box.width, 0.03, 0.97);
    h.toY = clamp((e.clientY - (touch ? liftOf(finger.slid) : 0) - box.top) / box.height, 0.05, 0.95);
  };
  pad.addEventListener('pointermove', aim);
  pad.addEventListener('pointerdown', (e) => { Object.assign(finger, { x: e.clientX, y: e.clientY, slid: 0 }); if (h.playing) pad.setPointerCapture(e.pointerId); aim(e); });
  pad.addEventListener('keydown', (e) => {
    if (!h.playing && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); begin(); return; }
    const way = ARROWS[e.key];
    if (!way || !h.playing) return;
    e.preventDefault();
    held.add(e.key);
    // One short press is one short stroke.
    if (!e.repeat) steer(way[0], way[1], 0.07);
  });
  pad.addEventListener('keyup', (e) => held.delete(e.key));
  pad.addEventListener('blur', () => held.clear());
  const steer = (dx: number, dy: number, far: number) => {
    h.toX = clamp(h.x + dx * far, 0.03, 0.97);
    h.toY = clamp(h.y + dy * far * (pad.clientWidth / pad.clientHeight), 0.05, 0.95);
  };

  function draw(time: number, dt: number): boolean {
    const { ctx: g, w, h: high } = paper();
    const size = { w, h: high };
    const was = { x: h.x, y: h.y };
    if (h.playing) {
      if (held.size) steer(...[...held].reduce<[number, number]>(([x, y], key) => [x + ARROWS[key]![0], y + ARROWS[key]![1]], [0, 0]), 0.16);
      const what = stepHunt(h, dt, size, Math.random);
      if (what) tell(what);
    } else if (!calm && dt > 0) {
      // Nobody is steering it, so it swims a slow figure of eight.
      [h.toX, h.toY] = [0.5 + Math.sin(time * 0.5) * 0.24, 0.52 + Math.sin(time) * 0.16];
      swim(h, dt * 0.4, size);
    }
    const [vx, vy] = [(h.x - was.x) * w, (h.y - was.y) * high];
    const speed = dt > 0 ? Math.hypot(vx, vy) / dt : 0;
    if (speed > 8) {
      const turn = Math.atan2(vy, vx) - heading;
      heading += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 7);
    }
    const wish = h.playing ? 0 : h.got >= NEED ? 1 : 0.62;
    light += (wish - light) * (calm ? 1 : 1 - Math.exp(-dt * 3));
    pad.dataset.x = h.x.toFixed(3);
    pad.dataset.y = h.y.toFixed(3);
    pad.dataset.prey = h.playing ? h.prey.map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ') : '';

    g.drawImage(keep(g, size, 'floor', 0, (f) => paintFloor(f, size)), 0, 0, w, high);
    const [x, y, wide] = [h.x * w, h.y * high, span(size)];
    const long = clamp(wide * 0.21, 92, 176);
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    const middle = { x: x - cos * long * 0.4, y: y - sin * long * 0.4 };
    drawFromAbove(g, { ...middle, angle: heading, scale: long / 64, time: calm ? 0 : time * (0.7 + Math.min(1, speed / wide) * 0.6) }, { eyes: light > 0.3 ? 'open' : 'shut' });
    // The dark. It is a little less dark round the platypus.
    const dark = 1 - light;
    const night = g.createRadialGradient(middle.x, middle.y, long * 0.3, middle.x, middle.y, long * 1.5);
    night.addColorStop(0, `rgb(5 14 13 / ${0.74 * dark})`);
    night.addColorStop(1, `rgb(5 14 13 / ${0.965 * dark})`);
    g.fillStyle = night;
    g.fillRect(0, 0, w, high);

    if (h.playing) {
      const shape = calm ? 0 : sparkShape(time);
      for (const [i, p] of feel(h, size).entries()) {
        if (p.strength <= 0) continue;
        const [px, py] = [p.x * w, p.y * high];
        drawSparks(g, [x, y], [px, py], p.strength, shape, i, wide);
        const side = Math.atan2(py - y, px - x);
        g.beginPath();
        g.arc(x, y, long * 0.2, side - 0.5, side + 0.5);
        g.strokeStyle = `rgb(255 210 74 / ${0.25 + 0.75 * p.strength})`;
        g.lineWidth = Math.max(3.5, long * 0.03);
        g.stroke();
      }
    }
    pops = pops.filter((p) => (p.age += dt) < POP_S);
    for (const p of pops) {
      const t = p.age / POP_S;
      const [px, py] = [p.x * w, p.y * high];
      g.beginPath();
      g.arc(px, py, long * mix(0.12, 0.5, 1 - (1 - t) ** 3), 0, 7);
      g.strokeStyle = `rgb(205 240 255 / ${0.8 * (1 - t)})`;
      g.lineWidth = 2;
      g.stroke();
      drawShrimp(g, px, py - (calm ? 0 : rise(0, 1, t) * 30), long * 0.1, 1 - t ** 3);
    }
    // The score, as five shrimps to fill in.
    const small = clamp(wide * 0.012, 7, 10);
    const [apart, far] = [small * 3.4, small * 3.4 * NEED + small];
    g.fillStyle = 'rgb(5 14 13 / .6)';
    g.beginPath();
    roundBox(g, w - far - 12, 12, far, small * 3.4, small * 1.7);
    g.fill();
    for (let i = 0; i < NEED; i++) drawShrimp(g, w - 12 - small * 0.5 - (NEED - i - 0.5) * apart, 12 + small * 1.75, small, i < h.got ? 1 : 0.3);
    return !calm || pops.length > 0 || held.size > 0 || (h.playing && dt > 0 && speed > 0.5);
  }
  return { draw };
}
