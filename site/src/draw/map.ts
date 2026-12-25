import type { Place } from '../../../shared/heard.ts';
import { clamp, mix, roundBox } from './canvas.ts';
import { stacked } from './pond.ts';

type Ctx = CanvasRenderingContext2D;
/** Part of a picture: its left and top edge, and its size. */
export interface Frame { x: number; y: number; w: number; h: number }
export interface Spot { x: number; y: number; r: number }

const TAU = Math.PI * 2;
/** A place whose size nobody wrote down is a dot. */
const DOT = 5;
/** The bar at the top of the story. */
const BAR = 52;

/** What else is on the picture. */
export interface Around {
  /** The places have the picture to themselves, */
  alone?: boolean;
  /** but for this much at the top. */
  head?: number;
  /** How much of the picture is below the edge of the screen, while a phone shows its address bar. */
  under?: number;
  /** How tall the words are. */
  words?: number;
}
/** With names or without, in a ring or where they really are. */
export interface Kind extends Around { named: boolean; ring: boolean; /** The widest word in their names. */ longest?: number }
/** From the words to the edge of an upright screen, as in tale.css. */
const EDGE = 12;

/** The part of the screen that is free for the places and their names. */
export function mapRoom(w: number, h: number, { alone = false, head = 0, under = 0, words = 224 }: Around = {}): Frame {
  if (alone) return { x: 4, y: 4 + head, w: w - 8, h: h - 8 - head };
  const top = BAR + 62;
  // Under the week, and above the words.
  if (stacked(w, h)) return { x: 4, y: top, w: w - 8, h: h - under - EDGE - words - top };
  const screen = h - under;
  // On a phone on its side the words and the week are beside it.
  if (screen < 600) return { x: w * 0.49, y: BAR + 4, w: w * 0.51 - 4, h: screen - BAR - 8 };
  return { x: w * 0.39, y: BAR + 88, w: w * 0.61 - 8, h: screen - BAR - 88 - 58 };
}

/** Where the places go on a screen of this size. */
export function mapFrame(w: number, h: number, { named, ring, longest = 0, ...around }: Kind): Frame {
  const { alone = false, under = 0 } = around;
  const [up, screen] = [stacked(w, h), h - under];
  const low = screen < 600;
  if (named) {
    // Names stand beside their places. In a ring there are some above and below as well.
    const room = mapRoom(w, h, around);
    // On a narrow screen a ring leaves room for whole words beside it.
    const side = ring ? Math.max(w * 0.2, longest + GAP + 5) : w * 0.2;
    const [left, right] = alone || up ? [side, side] : low ? [w * (ring ? 0.595 : 0.54), w * (ring ? 0.155 : 0.14)] : [w * 0.48, w * 0.14];
    const edge = ring ? 28 : 8;
    return { x: left, y: room.y + edge, w: w - left - right, h: room.h - edge * 2 };
  }
  if (alone) return { x: w * 0.04, y: h * 0.06, w: w * 0.92, h: h * 0.88 };
  if (up) {
    // What stands above it needs two lines on the smallest phones.
    const [top, room] = [BAR + (w < 360 ? 66 : 48), mapRoom(w, h, around)];
    return { x: w * 0.05, y: top, w: w * 0.9, h: room.y + room.h - 4 - top };
  }
  const size = Math.min(w * 0.56, screen - BAR - (low ? 16 : 120));
  // The ring has the same middle as the ponds of the other chapters. On a phone on its side it keeps clear of the words.
  return { x: w * (low ? 0.7 : 0.665) - size / 2, y: (low ? (screen + BAR) / 2 : screen * 0.525) - size / 2, w: size, h: size };
}

/** Where each place is in the picture: where it really is and as big as its water, or, when that may not be shown, one of equal circles in a ring. */
export function layoutPlaces(places: Place[], f: Frame): Spot[] {
  const [cx, cy] = [f.x + f.w / 2, f.y + f.h / 2];
  if (!places.every((p) => p.at)) {
    const wide = Math.sin(Math.PI / places.length) * 0.82;
    const far = Math.min(f.w, f.h) / 2 / (1 + wide);
    return places.map((_, i) => { const a = (i / places.length) * TAU - Math.PI / 2; return { x: cx + Math.cos(a) * far, y: cy + Math.sin(a) * far, r: far * wide }; });
  }
  const at = places.map((p) => p.at!);
  const edge = (way: 'x' | 'y', side: 1 | -1) => (Math.max(...at.map((p) => side * p[way] + (p.r ?? 0))) * side);
  const [left, right, top, bottom] = [edge('x', -1), edge('x', 1), edge('y', -1), edge('y', 1)];
  const k = Math.min((f.w - DOT * 2) / (right - left), (f.h - DOT * 2) / (bottom - top));
  return at.map((p) => ({ x: cx + (p.x - (left + right) / 2) * k, y: cy + (p.y - (top + bottom) / 2) * k, r: p.r === null ? DOT : p.r * k }));
}

/** A name beside its place, on one line or two. */
export interface Name { x: number; y: number; align: 'left' | 'right' | 'center'; lines: string[]; box: Frame }
const LINE = 17;
/** From the edge of a place to its name: a ring fits between them. */
const GAP = 12;
const both = (a: Frame, b: Frame): number => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const wider = (f: Frame, by: number): Frame => ({ ...f, x: f.x - by, w: f.w + by * 2 });

/** Finds a side for every name where it covers no other name, and as little as possible of the places. */
export function nameSpots(spots: Spot[], names: string[], wide: (text: string) => number, room: Frame): Name[] {
  const [mx, my] = [spots.reduce((sum, s) => sum + s.x, 0) / spots.length, spots.reduce((sum, s) => sum + s.y, 0) / spots.length];
  const choices = spots.map(({ x, y, r }, i) => {
    const words = names[i]!.split(' ');
    const half = Math.ceil(words.length / 2);
    const ways = words.length > 1 ? [[names[i]!], [words.slice(0, half).join(' '), words.slice(half).join(' ')]] : [[names[i]!]];
    const out = Math.max(1, Math.hypot(x - mx, y - my));
    return ways.flatMap((lines, fold) => {
      const [long, high, gap] = [Math.max(...lines.map(wide)), lines.length * LINE, r + GAP];
      const beside = (dx: number, dy: number, cost: number, corner = false): Name & { cost: number } => {
        const box = {
          x: dx > 0 ? x + dx * gap : dx < 0 ? x + dx * gap - long : x - long / 2,
          y: corner ? y + dy * gap - (dy < 0 ? high : 0) : y + dy * (gap + high / 2) - high / 2,
          w: long, h: high,
        };
        // A name that points away from the middle leaves the middle free.
        const away = ((x - mx) * dx + (y - my) * dy) / out / Math.hypot(dx, dy);
        return { x: dx > 0 ? box.x : dx < 0 ? box.x + long : x, y: box.y + LINE / 2, align: dx > 0 ? 'left' : dx < 0 ? 'right' : 'center', lines, box, cost: cost + fold * 60 + 16 * (1 - away) };
      };
      return [
        beside(1, 0, 0), beside(-1, 0, 0), beside(0, -1, 16), beside(0, 1, 16),
        beside(1, -0.25, 8), beside(1, 0.25, 8), beside(-1, -0.25, 8), beside(-1, 0.25, 8),
        beside(0.82, -0.57, 20, true), beside(0.82, 0.57, 20, true), beside(-0.82, -0.57, 20, true), beside(-0.82, 0.57, 20, true),
      ];
    });
  });
  const circles = spots.map(({ x, y, r }) => ({ x: x - r * 0.9, y: y - r * 0.9, w: r * 1.8, h: r * 1.8 }));
  const outside = (f: Frame) => Math.max(0, room.x - f.x) + Math.max(0, f.x + f.w - room.x - room.w) + Math.max(0, room.y - f.y) + Math.max(0, f.y + f.h - room.y - room.h);
  const own = choices.map((all) => all.map((c) => c.cost + outside(c.box) * 400 + circles.reduce((sum, o) => sum + both(c.box, o), 0) * 1.5));
  let best: number[] = [];
  let least = Infinity;
  // From a few starts, one name after the other moves to where it is least in the way.
  for (let start = 0; start < 12; start++) {
    const now = choices.map((all, i) => (start * (i + 3) + (start > 6 ? i : 0)) % all.length);
    const cost = (i: number, c: number) => own[i]![c]! + now.reduce((sum, o, j) => (j === i ? sum : sum + both(wider(choices[i]![c]!.box, 4), wider(choices[j]![o]!.box, 4)) * 60), 0);
    for (let round = 0; round < 8; round++) {
      let moved = false;
      for (const [i, all] of choices.entries()) {
        const next = all.reduce((a, _, c) => (cost(i, c) < cost(i, a) - 1e-9 ? c : a), now[i]!);
        if (next !== now[i]) { now[i] = next; moved = true; }
      }
      if (!moved) break;
    }
    const whole = now.reduce((sum, c, i) => sum + cost(i, c), 0);
    if (whole < least) { least = whole; best = now; }
  }
  return best.map((c, i) => { const { x, y, align, lines, box } = choices[i]![c]!; return { x, y, align, lines, box }; });
}

/** Everything about the places that depends only on the size of the picture. A small one can give names to only some of them. */
export function layMap(places: Place[], w: number, h: number, around: Around, wide: (text: string) => number, only?: number[]): { frame: Frame; room: Frame; spots: Spot[]; names: Name[] | undefined } {
  const [named, ring] = [places.some((p) => p.name), !places.every((p) => p.at)];
  const longest = named ? Math.max(...places.flatMap((p) => p.name.split(' ')).map(wide)) : 0;
  const [frame, room] = [mapFrame(w, h, { named, ring, longest, ...around }), mapRoom(w, h, around)];
  const spots = layoutPlaces(places, frame);
  return { frame, room, spots, names: named ? nameSpots(spots, places.map((p, i) => (only && !only.includes(i) ? '' : p.name)), wide, room) : undefined };
}
/** The lettering of the names in a picture this wide. */
export const mapFont = (w: number): string => `600 ${w < 500 ? 14 : 16}px "Source Sans 3", sans-serif`;

/** Room for one more circle that is on none of the places or their names, as near to the middle as can be. */
export function emptySpot(spots: Spot[], f: Frame, names: Name[] = []): Spot {
  const [cx, cy, r] = [f.x + f.w / 2, f.y + f.h / 2, clamp(Math.min(f.w, f.h) * 0.075, 15, 34)];
  for (let far = 0; far < Math.max(f.w, f.h); far += 3) for (let i = 0; i < 24; i++) {
    const [x, y] = [cx + Math.cos((i / 24) * TAU) * far, cy + Math.sin((i / 24) * TAU) * far];
    if (Math.abs(x - cx) > Math.max(0, f.w / 2 - r) || Math.abs(y - cy) > Math.max(0, f.h / 2 - r)) continue;
    if (spots.every((s) => Math.hypot(s.x - x, s.y - y) > s.r + r + 8)
      && names.every(({ box: b }) => Math.hypot(clamp(x, b.x, b.x + b.w) - x, clamp(y, b.y, b.y + b.h) - y) > r + 6)) return { x, y, r };
  }
  return { x: cx, y: cy, r };
}

/* ---- Drawing ---- */

export interface MapLook {
  spots: Spot[];
  names?: Name[] | undefined;
  /** How brightly each place shines, 0 to 1. */
  lit: number[];
  /** Places that have only just heard him for the first time. */
  fresh?: ReadonlySet<number>;
  /** The place of the one who hardly roams, and how clearly it is marked. */
  hers?: { place: number; there: number } | undefined;
  /** 0 while he is heard, 1 when nobody hears him any more. */
  dark: number;
  /** There is something listening in the middle of each circle. */
  posts?: boolean;
  /** How far a light reaches beyond its circle. */
  glow: number;
  time: number;
  calm: boolean;
}
const YELLOW = '255 210 74';
export const PINK = '255 185 163';
const circle = (g: Ctx, { x, y }: { x: number; y: number }, r: number): void => { g.beginPath(); g.arc(x, y, r, 0, TAU); };

export function drawPlaces(g: Ctx, { spots, names, lit, fresh, hers, dark, posts, glow: reach, time, calm }: MapLook): void {
  // All the light first, so that it lies behind every circle.
  for (const [i, s] of spots.entries()) {
    const light = lit[i]!;
    if (light <= 0.02) continue;
    const far = s.r + reach * (0.25 + light);
    const glow = g.createRadialGradient(s.x, s.y, s.r * 0.5, s.x, s.y, far);
    glow.addColorStop(0, `rgb(${YELLOW} / ${0.5 * light})`);
    glow.addColorStop(1, `rgb(${YELLOW} / 0)`);
    circle(g, s, far);
    g.fillStyle = glow;
    g.fill();
  }
  for (const [i, s] of spots.entries()) {
    const light = lit[i]!;
    circle(g, s, s.r);
    g.fillStyle = `rgb(49 100 88 / ${mix(0.8, 0.5, dark)})`;
    g.fill();
    if (light > 0.01) { g.fillStyle = `rgb(${YELLOW} / ${light * 0.92})`; g.fill(); }
    g.strokeStyle = `rgb(214 236 220 / ${mix(0.75, 0.32, dark)})`;
    g.lineWidth = 1.6;
    g.stroke();
    if (posts && s.r > 9) drawListener(g, s, light, dark);
    if (light > 0.1 && !calm) {
      const t = (time * 0.4 + i * 0.23) % 1;
      circle(g, s, s.r + t * reach * 0.6);
      g.strokeStyle = `rgb(255 226 134 / ${(1 - t) * 0.6 * light})`;
      g.lineWidth = 2;
      g.stroke();
    }
  }
  for (const i of fresh ?? []) { circle(g, spots[i]!, spots[i]!.r + 7); g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); }
  if (hers && hers.there > 0) { circle(g, spots[hers.place]!, spots[hers.place]!.r + 7); g.strokeStyle = `rgb(${PINK} / ${hers.there})`; g.lineWidth = 3.5; g.stroke(); }
  if (!names) return;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  for (const { x, y, align, lines } of names) {
    g.textAlign = align;
    for (const [i, line] of lines.entries()) {
      // A dark edge keeps a name readable over the lights.
      g.strokeStyle = 'rgb(12 33 31 / .85)';
      g.lineWidth = 4;
      g.strokeText(line, x, y + i * LINE);
      g.fillStyle = `rgb(240 244 228 / ${mix(1, 0.6, dark)})`;
      g.fillText(line, x, y + i * LINE);
    }
  }
}

/** The same listening post as in the ping game, smaller. */
function drawListener(g: Ctx, { x, y, r }: Spot, light: number, dark: number): void {
  const size = Math.min(r * 0.46, 20);
  g.save();
  g.globalAlpha = mix(1, 0.4, dark);
  g.beginPath();
  roundBox(g, x - size * 0.34, y - size * 0.75, size * 0.68, size * 1.5, size * 0.34);
  g.fillStyle = '#f6efd4';
  g.fill();
  g.fillStyle = '#23483f';
  g.fillRect(x - size * 0.34, y, size * 0.68, size * 0.3);
  g.beginPath();
  g.arc(x, y - size * 0.37, size * 0.2, 0, TAU);
  g.fillStyle = `rgb(${Math.round(mix(60, 232, light))} ${Math.round(mix(84, 120, light))} ${Math.round(mix(76, 20, light))})`;
  g.fill();
  g.restore();
}

/** Where he is not heard any more: a circle with nothing in it. */
export function drawEmpty(g: Ctx, { x, y, r }: Spot, there: number): void {
  if (there <= 0) return;
  g.beginPath();
  g.setLineDash([r * 0.24, r * 0.25]);
  g.arc(x, y, r, 0, TAU);
  g.strokeStyle = `rgb(255 250 226 / ${0.95 * there})`;
  g.lineWidth = Math.max(2, r * 0.09);
  g.stroke();
  g.setLineDash([]);
}
