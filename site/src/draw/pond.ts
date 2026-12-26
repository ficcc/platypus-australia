import { clamp, mix, rise, scatter } from './canvas.ts';
import { drawFromAbove } from './creatures.ts';
import { keep } from './keep.ts';
import { platesWithin, type Plate, type Spot } from './mud.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
export type Box = { x: number; y: number; r: number };

export interface PondLook {
  /** From 0, empty and cracked, to 1, full. */
  level: number;
  /** How many platypuses are in it. Part of one is a platypus on its way out. The first is ours, and he is the last to leave. */
  platypuses: number;
  time: number;
  /** How green the land is after rain, 0 to 1. */
  lush?: number;
  /** There are no words on the picture. */
  alone?: boolean;
}

const TAU = Math.PI * 2;
/** We look down at the pond from one side, so it is not as tall as it is wide. */
export const SQUASH = 0.72;
/** How far in front of the water the mud is still wet. */
const DAMP = 0.3;

/** Screens where the pond lies above the words. Elsewhere it is beside them. tale.css has the same rule. */
export const stacked = (w: number, h: number): boolean => h >= w && w <= 1100;

/** Where the full pond lies on a screen of this size, or in a picture that has no words on it. Every scene from above has the same middle. */
export function pondBox(w: number, h: number, alone = false): Box {
  if (alone) { const r = Math.min(w * 0.43, h * 0.54); return { x: w / 2 - r * 0.055, y: h / 2, r }; }
  const r = stacked(w, h) ? Math.min(w * 0.43, h * 0.3) : Math.min(w * 0.265, h * 0.5);
  // It reaches a little further to the right than to the left.
  return stacked(w, h) ? { x: w / 2 - r * 0.055, y: h * 0.36, r } : { x: w * 0.665, y: h * 0.53, r };
}

/** How far the edge is from the middle in each direction, about 1. It changes a little as the pond shrinks. */
export const edgeAt = (angle: number, k: number): number =>
  1 + 0.13 * Math.sin(angle * 2 + 1) + 0.07 * Math.sin(angle * 3 + 2.2 + k) + 0.035 * Math.sin(angle * 5 + k * 2);

/** How far the water reaches, from 0 to 1, when the pond is this full. */
export const reachOf = (level: number): number => (level > 0.05 ? 0.24 + 0.76 * level : (level / 0.05) * 0.278);

/** The shape of the pond when the water reaches this far. */
function shore(ctx: Ctx, box: Box, reach: number, from = 0, to = TAU): void {
  ctx.beginPath();
  addShore(ctx, box, reach, from, to);
}
function addShore(ctx: Ctx, { x, y, r }: Box, reach: number, from = 0, to = TAU): void {
  const lean = (1 - reach) * 0.9;
  for (let i = 0; i <= 96; i++) {
    const a = mix(from, to, i / 96);
    const d = r * reach * edgeAt(a, lean);
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * SQUASH];
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  if (to - from >= TAU) ctx.closePath();
}

/** Whether everything between these two corners is water, when the pond is full. */
export function allWater({ x, y, r }: Box, [left, top]: Spot, [right, bottom]: Spot): boolean {
  const wet = (px: number, py: number): boolean => { const [dx, dy] = [(px - x) / r, (py - y) / r / SQUASH]; return Math.hypot(dx, dy) < 0.98 * edgeAt(Math.atan2(dy, dx), 0); };
  return Array.from({ length: 9 }, (_, i) => i / 8).every((t) => wet(mix(left, right, t), top) && wet(mix(left, right, t), bottom) && wet(left, mix(top, bottom, t)) && wet(right, mix(top, bottom, t)));
}

type Colour = [r: number, g: number, b: number];
const tint = (a: Colour, b: Colour, t: number): string => `rgb(${a.map((v, i) => Math.round(mix(v, b[i]!, t))).join(' ')})`;
const plain = (colour: Colour): string => `rgb(${colour.join(' ')})`;
const WET: Colour = [92, 68, 40];
const DRY_DARK: Colour = [158, 122, 76];
const DRY_PALE: Colour = [190, 153, 101];
/** The side of a plate that has curled up. */
const UNDER: Colour = [104, 76, 45];
const CRACK: Colour = [58, 39, 22];
const STRAW: Colour = [205, 172, 104];
const GREEN: Colour = [112, 143, 74];

/** The plates of the dry bed. */
let plates: Plate[] = [];
const bed = () => (plates.length ? plates : (plates = platesWithin(1.4).filter((p) => Math.hypot(p.x, p.y) < 1.06 * edgeAt(Math.atan2(p.y, p.x), 0))));

/** A plate, smaller by its cracks, with worn corners. */
function plate(ctx: Ctx, { x, y, r }: Box, { corners, ...middle }: Plate, size: number, drop = 0): void {
  const at = ([cx, cy]: Spot): Spot => [x + mix(middle.x, cx, size) * r, y + mix(middle.y, cy, size) * r * SQUASH + drop];
  const points = corners.map(at);
  ctx.beginPath();
  for (const [i, p] of points.entries()) {
    const [before, after] = [points[(i + points.length - 1) % points.length]!, points[(i + 1) % points.length]!];
    ctx.lineTo(mix(p[0], before[0], 0.22), mix(p[1], before[1], 0.22));
    ctx.quadraticCurveTo(p[0], p[1], mix(p[0], after[0], 0.22), mix(p[1], after[1], 0.22));
  }
  ctx.closePath();
}

/** A dry plate, curling away from the others. */
function drawPlate(ctx: Ctx, box: Box, p: Plate): void {
  const size = 0.9 - 0.07 * p.shade;
  ctx.fillStyle = plain(UNDER);
  plate(ctx, box, p, size, Math.max(1, box.r * 0.009));
  ctx.fill();
  ctx.fillStyle = tint(DRY_DARK, DRY_PALE, p.shade);
  plate(ctx, box, p, size);
  ctx.fill();
}

/** A blade of grass: where it grows, which way it leans, and how tall it is. */
interface Blade { a: number; far: number; lean: number; tall: number }
function tufts(seed: number, many: number, from: number, to: number): Blade[] {
  const random = scatter(seed);
  return Array.from({ length: many }, () => ({ a: random() * TAU, far: mix(from, to, random()) }))
    .flatMap((tuft) => Array.from({ length: 5 }, (_, i) => ({ far: tuft.far, a: tuft.a + (random() - 0.5) * (0.05 / tuft.far), lean: (i - 2) * 0.4 + (random() - 0.5) * 0.3, tall: 0.05 + random() * 0.05 })));
}
/** Round the bank, where it is green while there is water. */
let bank: Blade[] = [];
/** Further away, after rain. */
let meadow: Blade[] = [];
function drawGrass(ctx: Ctx, { x, y, r }: Box, blades: Blade[], colour: string, time: number): void {
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, r * 0.0055);
  ctx.strokeStyle = colour;
  ctx.beginPath();
  for (const { a, far, lean, tall } of blades) {
    const d = r * far * edgeAt(a, 0);
    const [px, py] = [x + Math.cos(a) * d, y + Math.sin(a) * d * SQUASH];
    const sway = Math.sin(time * 1.1 + a * 9) * 0.07;
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + lean * r * 0.02, py - tall * r * 0.6, px + (lean + sway) * r * 0.06, py - tall * r);
  }
  ctx.stroke();
}

/** The land and the dry bed. */
function paintLand(g: Ctx, { w, h }: Size, box: Box): void {
  const { x, y, r } = box;
  const ground = g.createRadialGradient(x, y, r * 0.8, x, y, Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  ground.addColorStop(0, '#a5834f');
  ground.addColorStop(0.35, '#8b6d40');
  ground.addColorStop(1, '#4b3a23');
  g.fillStyle = ground;
  g.fillRect(0, 0, w, h);
  // Small stones.
  const random = scatter(21);
  for (let i = 0; i < 260; i++) {
    const [px, py, size] = [random() * w, random() * h, 0.8 + random() * 2.4];
    g.fillStyle = random() > 0.5 ? 'rgb(222 190 134 / .26)' : 'rgb(48 34 19 / .28)';
    g.beginPath();
    g.ellipse(px, py, size, size * 0.65, 0, 0, TAU);
    g.fill();
  }
  drawGrass(g, box, tufts(5, 90, 1.2, 3.2), 'rgb(196 170 102 / .55)', 0);
  // The bank: a step down to the bed.
  shore(g, box, 1);
  g.lineJoin = 'round';
  for (const [wide, dark] of [[26, 0.07], [16, 0.09], [8, 0.14], [3, 0.3]] as const) { g.strokeStyle = `rgb(45 30 15 / ${dark})`; g.lineWidth = (wide * r) / 380; g.stroke(); }
  g.fillStyle = plain(CRACK);
  g.fill();
  g.save();
  g.clip();
  for (const p of bed()) drawPlate(g, box, p);
  g.restore();
  for (let i = 0; i < EDGES; i++) drawOldEdge(g, box, i, 1);
}

/** The mud between the water and the dry plates is still wet, and is only starting to crack. */
function drawDamp(ctx: Ctx, box: Box, k: number): void {
  // An empty pond has no wet mud left.
  const damp = DAMP * clamp(k / 0.24);
  if (damp <= 0.01) return;
  // Wetter and wetter towards the water, until the cracks cannot be seen.
  for (const [out, wet] of [[1, 0.26], [0.8, 0.3], [0.6, 0.4], [0.4, 0.55], [0.2, 0.75]] as const) {
    shore(ctx, box, Math.min(1, k + damp * out));
    // Not under the water, where nobody can see it.
    addShore(ctx, box, k * 0.985);
    ctx.fillStyle = `rgb(${WET.join(' ')} / ${wet})`;
    ctx.fill('evenodd');
  }
  // The lines near the water, on the wet mud. Those further out are part of the bed.
  for (let i = 0; i < EDGES; i++) if (edgeOf(i) < k + damp + 0.02) drawOldEdge(ctx, box, i, rise(k + 0.015, k + 0.07, edgeOf(i)));
}

/** The water leaves a pale line wherever its edge has been. */
const EDGES = 7;
const edgeOf = (i: number): number => 1 - i * 0.11;
function drawOldEdge(ctx: Ctx, box: Box, i: number, there: number): void {
  if (there <= 0) return;
  shore(ctx, box, edgeOf(i) - 0.012);
  ctx.strokeStyle = `rgb(255 234 186 / ${(0.62 - i * 0.03) * there})`;
  ctx.lineWidth = Math.max(1.3, box.r * 0.005);
  ctx.stroke();
}

/** The land turns green. */
function paintGreen(ctx: Ctx, { w, h }: Size, lush: number): void {
  ctx.fillStyle = `rgb(66 96 52 / ${0.5 * lush})`;
  ctx.fillRect(0, 0, w, h);
}

export function drawWater(ctx: Ctx, box: Box, k: number, time: number): void {
  const { x, y, r } = box;
  const breath = k * (1 + 0.004 * Math.sin(time * 0.9));
  shore(ctx, box, breath);
  const depth = ctx.createRadialGradient(x, y - r * k * 0.08, 0, x, y, r * k * 1.15);
  depth.addColorStop(0, '#123a36');
  depth.addColorStop(0.55, '#1d534b');
  depth.addColorStop(1, '#4a8674');
  ctx.fillStyle = depth;
  ctx.fill();
  ctx.strokeStyle = 'rgb(255 243 210 / .85)';
  ctx.lineWidth = Math.max(1.5, r * 0.006);
  ctx.stroke();
  // The sky on the water: a few long, slow lines that follow the shore.
  ctx.lineCap = 'round';
  for (const [reach, from, long, light] of [[0.9, 3.5, 1.2, 0.3], [0.82, 3.75, 0.7, 0.2], [0.88, 0.5, 0.9, 0.16], [0.74, 0.62, 0.5, 0.1]] as const) {
    shore(ctx, box, breath * reach, from + Math.sin(time * 0.3 + reach * 20) * 0.08, from + long + Math.sin(time * 0.24 + reach * 9) * 0.1);
    ctx.strokeStyle = `rgb(226 246 232 / ${light})`;
    ctx.lineWidth = Math.max(1.2, r * k * 0.011);
    ctx.stroke();
  }
}

/** The rings round our platypus have a colour of their own, in every chapter. */
export const YELLOW = '255 210 74';
/** Rings that spread from a spot on the water, and fade. */
export function drawRings(ctx: Ctx, x: number, y: number, size: number, time: number, light: number, colour = '255 250 226', squash = SQUASH, thick = 1): void {
  for (let i = 0; i < 3; i++) {
    const t = (time * 0.3 + i / 3) % 1;
    ctx.beginPath();
    ctx.ellipse(x, y, size * (0.25 + t * 0.75), size * (0.25 + t * 0.75) * squash, 0, 0, TAU);
    ctx.strokeStyle = `rgb(${colour} / ${(1 - t) * rise(0, 0.15, t) * light})`;
    ctx.lineWidth = Math.max(1.2, size * 0.035) * thick;
    ctx.stroke();
  }
}
/** The rings round our platypus, among the others: stronger than theirs, so that a child can find him. */
export const drawHisRings = (ctx: Ctx, x: number, y: number, size: number, time: number, light: number): void => drawRings(ctx, x, y, size * 1.1, time, light * 1.4, YELLOW, SQUASH, 1.9);

/** Where each of the seven swims: one in the middle and six round it, each in its own slow loop. They get closer together as the water goes. */
export function swimmersIn(k: number, time: number): { x: number; y: number; angle: number }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const [round, far] = [i * (TAU / 6) + 0.4, i === 0 ? 0 : 0.56];
    const way = i % 2 ? 1 : -1;
    const turn = way * time * (0.36 + i * 0.013) + i * 2.4;
    return { x: (Math.cos(round) * far + Math.cos(turn) * 0.115) * k, y: (Math.sin(round) * far + Math.sin(turn) * 0.115) * k, angle: turn + (way * Math.PI) / 2 };
  });
}

/** A pond from above. It is a drawing, not the shape of a real one. */
export function drawPond(ctx: Ctx, { w, h }: Size, { level, platypuses, time, lush = 0, alone }: PondLook): void {
  const box = pondBox(w, h, alone);
  const { x, y, r } = box;
  const k = reachOf(clamp(level));
  // When it is as green as it gets, that is part of the picture that is kept.
  const green = lush === 1;
  ctx.drawImage(keep(ctx, { w, h }, green ? 'green land' : 'land', x, (g) => { paintLand(g, { w, h }, box); if (green) paintGreen(g, { w, h }, 1); }), 0, 0, w, h);
  if (lush > 0) {
    if (!green) paintGreen(ctx, { w, h }, lush);
    if (!meadow.length) meadow = tufts(17, 70, 1.14, 2.6);
    drawGrass(ctx, box, meadow, `rgb(134 166 88 / ${0.75 * lush})`, time);
  }
  if (k > 0 && k < 1) drawDamp(ctx, box, k);
  if (!bank.length) bank = tufts(4, 64, 1.05, 1.12);
  drawGrass(ctx, box, bank, tint(STRAW, GREEN, rise(0.25, 0.95, level)), time);
  if (k <= 0) return;
  drawWater(ctx, box, k, time);
  const long = Math.min(62 * (r / 340) ** 0.6, r * k * 0.52);
  // Ours comes last, so that no other rings cover his.
  for (const [i, s] of [...swimmersIn(k, time).entries()].reverse()) {
    const there = clamp(platypuses - i);
    if (there <= 0) continue;
    const [px, py] = [x + s.x * r, y + s.y * r * SQUASH];
    (i === 0 ? drawHisRings : drawRings)(ctx, px, py, long * 0.95, time + i * 0.37, there);
    ctx.globalAlpha = there;
    drawFromAbove(ctx, { x: px, y: py, angle: Math.atan2(Math.sin(s.angle) * SQUASH, Math.cos(s.angle)), scale: long / 64, time: time + i });
    ctx.globalAlpha = 1;
  }
}
