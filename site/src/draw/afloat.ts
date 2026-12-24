import { clamp, rise } from './canvas.ts';

type Ctx = CanvasRenderingContext2D;
/** What can be seen on the pond in the evening: a platypus, and three things that people take for one. */
export type Shape = 'platypus' | 'duck' | 'rat' | 'branch';
export interface Afloat {
  /** Its middle, and the height of the water. */
  x: number;
  y: number;
  /** Each is about 100 long. */
  scale: number;
  time: number;
  /** Which way it swims: 1 is right, -1 is left, and in between it is turning. */
  face?: number;
  /** How far a platypus has gone under, 0 to 1. */
  dive?: number;
  /** It has a wake behind it. */
  swims?: boolean;
}

const TAU = Math.PI * 2;
/** We see the water from low down, so a ring on it is very flat. */
export const FLAT = 0.24;

/** How far the head, the back and the tail stand out of the water in a dive. The head goes first. */
export const humpsAt = (dive: number): [head: number, back: number, tail: number] => [1 - rise(0, 0.42, dive), 1 - rise(0.3, 0.75, dive), 1 - rise(0.55, 0.98, dive)];

const paths = new Map<string, Path2D>();
/** Made when first drawn, so that the sums can be tested without a page. */
const path = (d: string): Path2D => { let made = paths.get(d); if (!made) paths.set(d, made = new Path2D(d)); return made; };

const FUR = '#2c1b10';
/** The last light of the sky, along everything that sticks out of the water. */
const RIM = '#f3bd7c';

/** One dark shape, with light along its top. */
function lump(g: Ctx, d: string, colour: string, rim: string | null = d.replace(/L[^L]*Z$/, ''), light = 0.75): void {
  g.fillStyle = colour;
  g.fill(path(d));
  if (!rim) return;
  g.strokeStyle = RIM;
  g.globalAlpha *= light;
  g.lineWidth = 0.9;
  g.stroke(path(rim));
  g.globalAlpha /= light;
}

/** Head, back and tail, with water between them. */
function platypus(g: Ctx, time: number, dive: number): void {
  const [head, back, tail] = humpsAt(dive);
  /** It slides under with a small arch: what is still up rises a little while the head goes down. */
  const arch = 1 + 0.22 * Math.sin(clamp(dive / 0.6) * Math.PI);
  const under = (there: number, high: number, slow: number) => g.translate(0, (1 - there) * high + 0.35 * Math.sin(time * 1.7 + slow));
  g.save();
  under(head, 13, 0);
  g.translate(40, 0); g.rotate((1 - head) * 0.5); g.translate(-40, 0);
  lump(g, 'M35.500-3.600C39.500-5.600 47-5.600 50-3 51.300-1.600 51.300 0 50 .8L35 1Z', '#55524f', 'M35.500-3.600C39.500-5.600 47-5.600 50-3', 0.6);
  lump(g, 'M13 1C14.500-5.500 20-10 27-10 33.500-10 38-6.500 39-2.500L39 1Z', FUR);
  // A pale spot under its eye.
  g.fillStyle = '#d9b083';
  g.beginPath(); g.ellipse(33.2, -5.4, 1.7, 1.1, 0.3, 0, TAU); g.fill();
  g.fillStyle = '#120a05';
  g.beginPath(); g.arc(32.4, -6.6, 0.95, 0, TAU); g.fill();
  g.restore();
  g.save();
  under(back, 20, 1.1);
  g.scale(1, arch);
  lump(g, 'M-25 1C-22.500-8-13.500-15-4-15 3.500-15 8.500-8 10 1L9 1Z', FUR);
  fur(g, [[-17, -7.5], [-12, -10.8], [-6.5, -12.2], [-0.5, -11.6], [4, -8], [-14, -4.5], [-8, -7.5], [-2, -7.6], [3, -4]]);
  g.restore();
  g.save();
  under(tail, 11, 2.2);
  g.translate(-32, 0); g.rotate(-(1 - tail) * 0.35); g.translate(32, 0);
  lump(g, 'M-51 .6C-49.500-4.500-44.500-8-39.500-8-34-8-31-4-30 1L-31 1Z', FUR);
  g.restore();
}
/** A few strokes of wet fur. */
function fur(g: Ctx, at: [number, number][]): void {
  g.strokeStyle = 'rgb(214 158 104 / .5)';
  g.lineWidth = 0.7;
  g.beginPath();
  for (const [x, y] of at) { g.moveTo(x, y); g.lineTo(x - 3.4, y + 1.6); }
  g.stroke();
}

/** A round body that floats high, and a neck. */
function duck(g: Ctx, time: number): void {
  const nod = Math.sin(time * 1.5) * 0.035;
  lump(g, 'M-27 1C-30-3-33-9-40-15.500-33-16.500-27-15-20-16.500-10-20.500 6-20.500 14-13.500 19-9 20.500-3 17 1L16 1Z', '#40332a', 'M-27 1C-30-3-33-9-40-15.500-33-16.500-27-15-20-16.500-10-20.500 6-20.500 14-13.500', 0.7);
  // The edge of its folded wing.
  g.strokeStyle = 'rgb(224 176 126 / .55)';
  g.lineWidth = 0.9;
  g.stroke(path('M11-9C4-3.500-10-2.500-24-9.500M4-13C-3-9-12-8.500-20-12'));
  g.save();
  g.translate(13, -9); g.rotate(nod); g.translate(-13, 9);
  lump(g, 'M7-10C10-17 11.500-23 11.500-29 11.500-37 16-42 22-42 28-42 31.500-38.500 31.500-35 31.500-31 27.500-29.500 24.500-28.500 22-23 22.500-16 18.500-7L8-7Z', '#40332a', 'M9.500-15C11-20 11.500-24 11.500-29 11.500-37 16-42 22-42 28-42 31.500-38.500 31.500-35', 0.8);
  // A pale face, with a dark line through the eye.
  g.fillStyle = '#d8bd93';
  g.fill(path('M17-34.500C21-36 27-35.700 31-34.300 30-31 26.500-30 23.500-29.200 19.500-28.700 16.500-31 17-34.500Z'));
  g.fillStyle = '#40332a';
  g.beginPath(); g.arc(25.2, -36.2, 1.15, 0, TAU); g.fill();
  g.fillStyle = '#f7e7c8';
  g.beginPath(); g.arc(25.5, -36.6, 0.4, 0, TAU); g.fill();
  lump(g, 'M30.500-36.500C34-36.500 38-35 41.500-32.800 41-31.200 38-31 35-31.200 32.500-31.400 30.500-32 30-33Z', '#77716a', null);
  g.restore();
}

/** Low and long, with small ears, and a white tip on its tail. */
function rat(g: Ctx, time: number): void {
  const wave = Math.sin(time * 2.1) * 1.3;
  g.lineCap = 'round';
  for (const [d, colour, wide] of [
    [`M-9-1.500C-19-3-26-${(3.6 + wave).toFixed(2)}-33-3.200`, '#2c2119', 4.6],
    [`M-33-3.200C-39-${(2.6 - wave).toFixed(2)}-44-4.200-50-${(3.2 - wave).toFixed(2)}`, '#fbf6e8', 4.6],
  ] as const) { g.strokeStyle = colour; g.lineWidth = wide; g.stroke(new Path2D(d)); }
  lump(g, 'M-13 1C-10-6 0-9.500 11-9.500 19-9.500 24-7.500 29-8.200 34-10.500 39-10 43.500-7 47-4.800 50.500-3.500 51.500-1.500 52 0 51 1 49 1L48 1Z', '#2c2119');
  // Gold along the belly.
  g.fillStyle = '#b87a34';
  g.fill(path('M-12 1C-6-2.500 8-3 20-2.200 26-1.800 33-1.500 38 1Z'));
  g.fillStyle = '#4a382a';
  g.beginPath(); g.ellipse(33.5, -9.6, 1.9, 1.7, 0, 0, TAU); g.fill();
  g.fillStyle = '#100b07';
  g.beginPath(); g.arc(41, -6.3, 1, 0, TAU); g.fill();
  // Whiskers.
  g.strokeStyle = 'rgb(250 236 208 / .7)';
  g.lineWidth = 0.5;
  g.stroke(path('M47-3.200L53-6.500M47.500-2.800L54.500-4M47.500-2.300L54-1.600'));
}

/** Knobs, twigs and two last leaves. */
function branch(g: Ctx): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const twigs = 'M-13-6C-16-12-20-15-22-23M-17.500-13.500C-14-17-13-20-9-24M19-5.500C23-11 29-13 32-20M26-12C29.500-12.500 33-12 37-13.500';
  g.strokeStyle = '#43352a';
  g.lineWidth = 3;
  g.stroke(path(twigs));
  g.strokeStyle = 'rgb(243 189 124 / .55)';
  g.lineWidth = 0.8;
  g.save(); g.translate(-0.8, -0.8); g.stroke(path(twigs)); g.restore();
  lump(g, 'M-49-1C-46-5.500-38-4-33-6-29-8.500-25-10-21.500-7.500-15-5-10-8-3-6.500 2-5.500 4-10 9.500-9.500 14-9 14-5.500 21-5.500 29-5.500 33-8.500 38-7 42-5.500 47-6 49-3L48.500 1L-48 1Z', '#4a3b2e', 'M-49-1C-46-5.500-38-4-33-6-29-8.500-25-10-21.500-7.500-15-5-10-8-3-6.500 2-5.500 4-10 9.500-9.500 14-9 14-5.500 21-5.500 29-5.500 33-8.500 38-7 42-5.500 47-6 49-3');
  g.strokeStyle = 'rgb(20 13 8 / .6)';
  g.lineWidth = 0.8;
  g.stroke(path('M-44-2C-34-3-24-2.500-14-3.500M-6-2.500C4-4 16-2 28-3.200M34-3.500C38-3.800 42-3 46-3'));
  g.beginPath();
  g.ellipse(-25, -6, 2.4, 1.7, 0.2, 0, TAU);
  g.moveTo(11.4, -6.2);
  g.ellipse(9, -6.2, 2.4, 1.8, -0.2, 0, TAU);
  g.stroke();
  g.fillStyle = '#7d7a45';
  for (const [x, y, turn] of [[34, -21.5, -0.7], [-8, -26, -0.9]] as const) { g.beginPath(); g.ellipse(x, y, 4, 1.7, turn, 0, TAU); g.fill(); }
}

/** Where the water parts: two long lines that spread behind whatever swims. */
function drawWake(g: Ctx, from: number, time: number): void {
  g.lineCap = 'round';
  for (let i = 0; i < 5; i++) {
    const t = (time * 0.42 + i / 5) % 1;
    const light = rise(0, 0.12, t) * (1 - t) ** 1.2 * 0.75;
    const back = from - t * 118;
    for (const side of [1, -1]) {
      const out = side * (2 + t * 17);
      g.beginPath();
      g.moveTo(back, out);
      g.quadraticCurveTo(back - 10, out + side * 1.1, back - 24 - t * 12, out + side * 4.6);
      g.strokeStyle = `rgb(255 238 206 / ${light * (side > 0 ? 1 : 0.7)})`;
      g.lineWidth = 1.3;
      g.stroke();
    }
  }
}

/** Something on the water at dusk, and what the water shows of it. */
export function drawShape(ctx: Ctx, shape: Shape, { x, y, scale, time, face = 1, dive = 0, swims = true }: Afloat): void {
  if (dive >= 1) return;
  const paint = (g: Ctx) => { if (shape === 'platypus') platypus(g, time, dive); else if (shape === 'duck') duck(g, time); else if (shape === 'rat') rat(g, time); else branch(g); };
  const moves = shape !== 'branch' && swims;
  ctx.save();
  ctx.translate(x, y);
  // Never quite flat, however it turns.
  ctx.scale(scale * (face < 0 ? -1 : 1) * Math.max(0.12, Math.abs(face)), scale);
  if (moves) { ctx.save(); ctx.globalAlpha *= (1 - dive) * Math.abs(face); drawWake(ctx, { platypus: 46, duck: 14, rat: 46 }[shape as Exclude<Shape, 'branch'>], time); ctx.restore(); }
  // The branch only rocks.
  if (shape === 'branch') { ctx.translate(0, Math.sin(time * 0.9) * 0.7); ctx.rotate(Math.sin(time * 0.7) * 0.022); }
  ctx.save();
  ctx.beginPath(); ctx.rect(-75, 0, 150, 40); ctx.clip();
  ctx.globalAlpha *= 0.34;
  ctx.scale(1, -0.62);
  paint(ctx);
  ctx.restore();
  ctx.save();
  ctx.beginPath(); ctx.rect(-75, -70, 150, 70.6); ctx.clip();
  paint(ctx);
  ctx.restore();
  // Light where it meets the water.
  ctx.lineCap = 'round';
  ctx.strokeStyle = `rgb(255 240 210 / ${0.55 * (1 - dive)})`;
  ctx.lineWidth = 1;
  const lines: Record<Shape, string> = { platypus: 'M-52 1.500C-46 2.300-36 2.300-29 1.400M-26 2C-16 3-1 3 10 1.900M14 1.500C24 2.500 42 2.400 53 1.300M-14 5.500C-6 6.200 4 6.200 12 5.500', duck: 'M-31 1.500C-18 2.700 8 2.700 22 1.500M-20 5C-10 5.700 2 5.700 10 5', rat: 'M-15 1.500C2 2.600 36 2.600 54 1.300M-48 1.300C-40 2-32 2-25 1.400', branch: 'M-52 1.500C-38 2.500-20 2.500-7 1.700M3 1.900C18 2.700 38 2.600 52 1.500' };
  ctx.stroke(path(lines[shape]));
  ctx.restore();
}
