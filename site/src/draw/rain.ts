import { clamp } from './canvas.ts';
import { SQUASH } from './pond.ts';

type Ctx = CanvasRenderingContext2D;
/** Where a drop lands, and how far it is through its life: it falls, then its ring spreads and fades. */
export interface Drop { x: number; y: number; t: number }

const TAU = Math.PI * 2;
/** Seconds from falling to gone. */
export const DROP_S = 1.3;
/** The part of its life that a drop spends falling. */
const FALLS = 0.16;
/** The same scattered number, from 0 to 1, for the same n. */
const spot = (n: number): number => { const s = Math.sin(n * 12.9898) * 43758.5453; return s - Math.floor(s); };

/** All the drops at one moment of steady rain. */
export function rainAt(time: number, amount: number, { w, h }: { w: number; h: number }): Drop[] {
  const many = Math.round(clamp((w * h) / 6500, 40, 130) * clamp(amount));
  return Array.from({ length: many }, (_, i) => {
    const turn = time / DROP_S + spot(i + 0.5);
    const n = Math.floor(turn);
    return { x: spot(i * 3.1 + n * 7.7 + 1) * w, y: spot(i * 5.3 + n * 2.9 + 2) * h, t: turn - n };
  });
}

/** Rings that are equally faint are drawn together, so that hundreds of them cost little. */
const FAINTNESS = 5;
/** Draws falling drops, and a ring where each lands. */
export function drawDrops(ctx: Ctx, drops: Drop[], { size, long, squash = SQUASH }: { size: number; long: number; squash?: number }): void {
  if (drops.length === 0) return;
  const rings = Array.from({ length: FAINTNESS }, () => new Path2D());
  const falling = new Path2D();
  for (const { x, y, t } of drops) {
    if (t < FALLS) {
      const above = (1 - t / FALLS) * long * 3.2;
      falling.moveTo(x + above * 0.16, y - above);
      falling.lineTo(x + (above + long) * 0.16, y - above - long);
      continue;
    }
    const u = (t - FALLS) / (1 - FALLS);
    const path = rings[Math.min(FAINTNESS - 1, Math.floor(u * FAINTNESS))]!;
    for (const r of [size * (0.12 + 0.88 * u), size * (0.12 + 0.88 * u) * 0.5]) { path.moveTo(x + r, y); path.ellipse(x, y, r, r * squash, 0, 0, TAU); }
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.2, size * 0.06);
  for (const [i, path] of rings.entries()) { ctx.strokeStyle = `rgb(236 247 240 / ${0.8 * (1 - (i + 0.4) / FAINTNESS)})`; ctx.stroke(path); }
  ctx.strokeStyle = 'rgb(226 240 238 / .5)';
  ctx.lineWidth = Math.max(1.3, size * 0.07);
  ctx.stroke(falling);
}
