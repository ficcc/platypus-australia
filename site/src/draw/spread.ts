import { mix, rise, scatter } from './canvas.ts';
import { drawFromAbove } from './creatures.ts';
import { keep } from './keep.ts';
import { drawRings, pondBox, SQUASH } from './pond.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

/** Still water at night, from above. */
function paintDeep(g: Ctx, { w, h }: Size, x: number, y: number): void {
  const depth = g.createRadialGradient(x, y, 0, x, y, Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  depth.addColorStop(0, '#153a35');
  depth.addColorStop(1, '#0a1c1a');
  g.fillStyle = depth;
  g.fillRect(0, 0, w, h);
  // Stars in the water.
  const random = scatter(63);
  for (let i = 0; i < 70; i++) {
    const [sx, sy, size] = [random() * w, random() * h, mix(0.6, 1.7, random())];
    g.fillStyle = `rgb(255 246 222 / ${mix(0.12, 0.5, random())})`;
    g.beginPath(); g.ellipse(sx, sy, size * 1.5, size * 0.8, 0, 0, TAU); g.fill();
  }
}

/** The ring that a platypus leaves. It spreads until it fills the screen. Then, for whoever stayed still, there is one. */
export function drawSpread(ctx: Ctx, { w, h }: Size, { p, time, alone }: { p: number; time: number; alone?: boolean }): void {
  const { x, y, r } = pondBox(w, h, alone);
  ctx.drawImage(keep(ctx, { w, h }, 'deep', Math.round(x * 7 + y), (g) => paintDeep(g, { w, h }, x, y)), 0, 0, w, h);
  // As far as the corner that is furthest away, and a little more.
  const all = Math.hypot(Math.max(x, w - x), Math.max(y, h - y) / SQUASH) * 1.06;
  const front = mix(r * 0.3, all, rise(0, 0.85, p));
  const circle = (size: number) => { ctx.beginPath(); ctx.ellipse(x, y, size, size * SQUASH, 0, 0, TAU); };
  // Inside the ring the water is lighter.
  const lit = ctx.createRadialGradient(x, y, 0, x, y, front);
  lit.addColorStop(0, 'rgb(74 134 116 / .3)');
  lit.addColorStop(0.7, 'rgb(74 134 116 / .42)');
  lit.addColorStop(1, 'rgb(120 172 146 / .62)');
  ctx.save();
  ctx.translate(x, y); ctx.scale(1, SQUASH); ctx.translate(-x, -y);
  ctx.fillStyle = lit;
  ctx.beginPath(); ctx.arc(x, y, front, 0, TAU); ctx.fill();
  ctx.restore();
  // The ones that follow, slower and slower the further they get.
  for (let i = 0; i < 6; i++) {
    const t = (time * 0.05 + i / 6) % 1;
    const size = t * all;
    if (size > front * 0.94) continue;
    circle(size);
    ctx.strokeStyle = `rgb(255 246 214 / ${0.62 * rise(0, 0.12, t) * (1 - t * 0.62) * rise(0.94, 0.8, size / front)})`;
    ctx.lineWidth = mix(1.6, 3.2, t);
    ctx.stroke();
  }
  for (const [wide, light] of [[14, 0.1], [2.8, 0.9]] as const) { circle(front); ctx.strokeStyle = `rgb(255 246 214 / ${light})`; ctx.lineWidth = wide; ctx.stroke(); }
  const there = rise(0.62, 0.88, p);
  if (there <= 0) return;
  // It swims in a small slow circle, in the middle of its own rings.
  const [turn, long] = [time * 0.3, r * 0.34];
  const [px, py] = [x + Math.cos(turn) * r * 0.16, y + Math.sin(turn) * r * 0.16 * SQUASH];
  drawRings(ctx, px, py, long * 0.95, time, there * 0.8);
  ctx.globalAlpha = there;
  drawFromAbove(ctx, { x: px, y: py, angle: Math.atan2(Math.cos(turn) * SQUASH, -Math.sin(turn)), scale: long / 64, time }, r > 200 ? { eyes: 'open' } : {});
  ctx.globalAlpha = 1;
}
