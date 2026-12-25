import { clamp, mix, rise } from './canvas.ts';
import { drawFromAbove } from './creatures.ts';
import { allWater, drawPond, drawRings, drawWater, pondBox, SQUASH, swimmersIn } from './pond.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };

export interface HomeLook {
  /** From 1, near enough to see the tag inside him, to 0, far enough to see the whole pond. */
  near: number;
  /** How many of the five are back. The first is ours, and part of one is a platypus that is just arriving. */
  home: number;
  time: number;
  /** There are no words on the picture. */
  alone?: boolean;
}

const TAU = Math.PI * 2;
const YELLOW = '255 210 74';
const CLOSEST = 5;
/** Which of the seven places in the pond are taken now. Ours is the first, in the middle. */
const FIVE = [0, 1, 3, 4, 5];

/** The tag, as long beside him as the real one: 2 centimetres in a platypus of half a metre. */
export function drawTag(ctx: Ctx, x: number, y: number, long: number, angle: number, beat: number): void {
  const size = long * 0.02;
  const glow = ctx.createRadialGradient(x, y, 0, x, y, size * 6);
  glow.addColorStop(0, `rgb(${YELLOW} / ${0.55 + 0.35 * beat})`);
  glow.addColorStop(1, `rgb(${YELLOW} / 0)`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, size * 6, 0, TAU);
  ctx.fill();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffe9a0';
  ctx.lineWidth = size * 1.5;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(angle) * size * 0.7, y - Math.sin(angle) * size * 0.7);
  ctx.lineTo(x + Math.cos(angle) * size * 0.7, y + Math.sin(angle) * size * 0.7);
  ctx.stroke();
}

/** Our platypus with his tag, and then the pond he goes back to, with the other four. */
export function drawHome(ctx: Ctx, { w, h }: Size, { near, home, time, alone }: HomeLook): void {
  const box = pondBox(w, h, alone);
  const { x, y, r } = box;
  const zoom = CLOSEST ** near;
  const long = 62 * (r / 340) ** 0.6;
  const swimmers = swimmersIn(0.98, time);
  const [ox, oy] = [x + swimmers[0]!.x * r, y + swimmers[0]!.y * r * SQUASH];

  // Close to him we follow him. Further away the pond is where it always is.
  const [left, top] = [ox - mix(ox, x, near) / zoom, oy - mix(oy, y, near) / zoom];
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-left, -top);
  // So near that there is only water, nothing else has to be drawn.
  if (allWater(box, [left, top], [left + w / zoom, top + h / zoom])) drawWater(ctx, box, 1, time);
  else drawPond(ctx, { w, h }, { level: 1, platypuses: 0, time, lush: 1, alone });
  // At the zoo the water was another colour.
  if (near > 0) {
    ctx.fillStyle = `rgb(24 92 88 / ${0.55 * near})`;
    ctx.fillRect(left, top, w / zoom, h / zoom);
    drawLight(ctx, ox, oy, r / zoom, time, near, zoom);
  }
  for (const [i, place] of FIVE.entries()) {
    const there = clamp(home - i);
    if (there <= 0) continue;
    const s = swimmers[place]!;
    const [px, py] = [x + s.x * r, y + s.y * r * SQUASH];
    if (i > 0 && there < 1) {
      ctx.beginPath();
      ctx.ellipse(px, py, long * (0.3 + 2.2 * there), long * (0.3 + 2.2 * there) * SQUASH, 0, 0, TAU);
      ctx.strokeStyle = `rgb(255 250 226 / ${0.9 * (1 - there)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    const angle = Math.atan2(Math.sin(s.angle) * SQUASH, Math.cos(s.angle));
    if (i > 0) drawRings(ctx, px, py, long * 0.95, time + i * 0.37, there);
    ctx.globalAlpha = rise(0, 0.7, there);
    drawFromAbove(ctx, { x: px, y: py, angle, scale: long / 64, time: time + i }, near > 0.35 && i === 0 ? { eyes: 'open' } : {});
    ctx.globalAlpha = 1;
    if (i > 0) continue;
    // Inside him, a little behind his middle.
    const [tx, ty] = [px - Math.cos(angle) * long * 0.05, py - Math.sin(angle) * long * 0.05];
    drawRings(ctx, tx, ty, mix(long * 1.5, (r * 0.98) / zoom, near), time, 1, YELLOW);
    drawTag(ctx, tx, ty, long * mix(2.6, 1, near), angle, (1 + Math.cos(time * 0.3 * 3 * TAU)) / 2);
  }
  ctx.restore();
}

/** A few slow lines of light, so that the water near him is not empty. */
function drawLight(ctx: Ctx, x: number, y: number, r: number, time: number, near: number, zoom: number): void {
  ctx.lineCap = 'round';
  for (const [far, from, long, light] of [[1.02, 3.3, 0.9, 0.3], [0.93, 3.62, 0.42, 0.2], [1.04, 0.25, 0.8, 0.2], [0.95, 0.42, 0.4, 0.13], [1.3, 4.5, 0.6, 0.14], [1.28, 1.5, 0.5, 0.12]] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y, r * far, r * far * SQUASH, 0, from + Math.sin(time * 0.3 + far * 20) * 0.08, from + long + Math.sin(time * 0.24 + far * 9) * 0.1);
    ctx.strokeStyle = `rgb(226 246 232 / ${light * near})`;
    ctx.lineWidth = Math.max(1.4, r * 0.012 * zoom) / zoom;
    ctx.stroke();
  }
}
