import { mix, rise, scatter } from './canvas.ts';
import { drawFromAbove, drawShrimp } from './creatures.ts';
import { keep } from './keep.ts';
import { drawHisRings, drawRings, pondBox, SQUASH, swimmersIn, type Box } from './pond.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };

export interface PoolLook {
  /** How many of the seven are gone, 0 to 2. Part of one is a platypus that is fading. */
  gone: number;
  /** How much the others have grown, 0 to 1. */
  grown: number;
  time: number;
  /** There are no words on the picture. */
  alone?: boolean;
}

const TAU = Math.PI * 2;
/** Which of the seven leave, in this order. The first of all, in the middle, is ours. */
const LOST = [2, 6];
const FERNS: [angle: number, far: number, size: number][] = [[-2.25, 1.42, 1], [-0.86, 1.4, 0.85], [2.3, 1.42, 0.8], [0.8, 1.46, 1]];

const round = (ctx: Ctx, x: number, y: number, r: number): void => { ctx.beginPath(); ctx.ellipse(x, y, r, r * SQUASH, 0, 0, TAU); };

/** A clump of fern in a round bed. */
function fern(g: Ctx, x: number, y: number, size: number, random: () => number): void {
  round(g, x, y + size * 0.05, size * 0.46);
  g.fillStyle = 'rgb(12 33 31 / .35)';
  g.fill();
  for (const [reach, colour] of [[1, '#2f5a3f'], [0.84, '#467a4c'], [0.6, '#67a05c']] as const) {
    g.strokeStyle = colour;
    const fronds = 9;
    for (let i = 0; i < fronds; i++) {
      const a = (i / fronds) * TAU + random() * 0.5;
      const [dx, dy] = [Math.cos(a) * size * reach, Math.sin(a) * size * reach * SQUASH - size * 0.12];
      const at = (t: number) => [x + dx * t, y + dy * t - Math.sin(t * Math.PI) * size * 0.16] as const;
      g.lineWidth = Math.max(1, size * 0.022);
      g.lineCap = 'round';
      g.beginPath();
      for (let t = 0.12; t <= 1.001; t += 0.088) {
        // Leaflets on both sides, shorter towards the tip.
        const [px, py] = at(t);
        const leaf = size * 0.17 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.92 + 0.2);
        for (const side of [1, -1]) {
          const lean = a + side * 1.05;
          g.moveTo(px, py);
          g.lineTo(px + Math.cos(lean) * leaf, py + Math.sin(lean) * leaf * SQUASH);
        }
        const [nx, ny] = at(Math.max(0, t - 0.088));
        g.moveTo(nx, ny);
        g.lineTo(px, py);
      }
      g.stroke();
    }
  }
}

/** The paving, the ferns and the edge of the pool. */
function paintYard(g: Ctx, { w, h }: Size, { x, y, r }: Box): void {
  const random = scatter(31);
  g.fillStyle = '#41584f';
  g.fillRect(0, 0, w, h);
  const [wide, high] = [r * 0.4, r * 0.4 * SQUASH * 0.7];
  for (let row = -1; row * high < h + high; row++) for (let col = -1; (col - 1) * wide < w + wide; col++) {
    const shade = random();
    g.fillStyle = `rgb(${[mix(108, 124, shade), mix(133, 149, shade), mix(120, 134, shade)].map(Math.round).join(' ')})`;
    g.fillRect(col * wide + (row % 2 ? wide / 2 : 0) + 1.2, row * high + 1.2, wide - 2.4, high - 2.4);
  }
  const night = g.createRadialGradient(x, y, r * 0.9, x, y, Math.hypot(Math.max(x, w - x), Math.max(y, h - y)));
  night.addColorStop(0, 'rgb(12 33 31 / .08)');
  night.addColorStop(0.4, 'rgb(12 33 31 / .5)');
  night.addColorStop(1, 'rgb(12 33 31 / .92)');
  g.fillStyle = night;
  g.fillRect(0, 0, w, h);
  for (const [angle, far, size] of FERNS) fern(g, x + Math.cos(angle) * r * far, y + Math.sin(angle) * r * far * SQUASH, r * 0.3 * size, random);
  // The stones round the edge.
  for (const [out, dark] of [[1.2, 0.1], [1.16, 0.16]] as const) { round(g, x, y + r * 0.03, r * out); g.fillStyle = `rgb(8 22 20 / ${dark})`; g.fill(); }
  const stones = 30;
  for (let i = 0; i < stones; i++) {
    const [from, to] = [(i / stones) * TAU + 0.012, ((i + 1) / stones) * TAU - 0.012];
    g.beginPath();
    g.ellipse(x, y, r * 1.11, r * 1.11 * SQUASH, 0, from, to);
    g.ellipse(x, y, r, r * SQUASH, 0, to, from, true);
    g.closePath();
    const shade = random();
    g.fillStyle = `rgb(${[mix(186, 208, shade), mix(196, 214, shade), mix(176, 192, shade)].map(Math.round).join(' ')})`;
    g.fill();
  }
  // Its far wall, above the water.
  round(g, x, y, r);
  g.fillStyle = '#14403c';
  g.fill();
}

/** A round pool at the zoo, from above. It is a drawing: we do not know what the real one looked like. */
export function drawPool(ctx: Ctx, { w, h }: Size, { gone, grown, time, alone }: PoolLook): void {
  const pond = pondBox(w, h, alone);
  const box = { ...pond, r: pond.r * 0.9 };
  const { x, y, r } = box;
  ctx.drawImage(keep(ctx, { w, h }, 'yard', x, (g) => paintYard(g, { w, h }, box)), 0, 0, w, h);

  ctx.save();
  round(ctx, x, y, r);
  ctx.clip();
  const low = r * 0.055;
  round(ctx, x, y + low, r);
  const deep = ctx.createRadialGradient(x, y, 0, x, y + low, r);
  deep.addColorStop(0, '#1e625c');
  deep.addColorStop(0.6, '#33827a');
  deep.addColorStop(1, '#6cb3a3');
  ctx.fillStyle = deep;
  ctx.fill();
  ctx.strokeStyle = 'rgb(235 250 240 / .7)';
  ctx.lineWidth = Math.max(1.5, r * 0.006);
  ctx.stroke();
  // Light on the water.
  ctx.lineCap = 'round';
  for (const [far, from, long, light] of [[0.9, 3.4, 0.9, 0.4], [0.84, 3.7, 0.4, 0.28], [0.9, 0.3, 0.7, 0.24], [0.7, 1.9, 0.5, 0.12]] as const) {
    ctx.beginPath();
    ctx.ellipse(x, y + low, r * far, r * far * SQUASH, 0, from + Math.sin(time * 0.3 + far * 20) * 0.08, from + long + Math.sin(time * 0.24 + far * 9) * 0.1);
    ctx.strokeStyle = `rgb(235 250 240 / ${light})`;
    ctx.lineWidth = Math.max(1.2, r * 0.011);
    ctx.stroke();
  }
  const long = 62 * (pond.r / 340) ** 0.6;
  // Their dinner.
  const random = scatter(5);
  for (let i = 0; i < 13; i++) {
    const [a, far, beat] = [random() * TAU, Math.sqrt(random()) * 0.84, random() * TAU];
    const [px, py] = [Math.cos(a) * far + Math.sin(time * 0.5 + beat) * 0.03, Math.sin(a) * far + Math.cos(time * 0.4 + beat) * 0.03];
    drawShrimp(ctx, x + px * r, y + low + py * r * SQUASH, long * 0.085, 0.9, Math.cos(time * 0.5 + beat) > 0 ? -1 : 1);
  }
  for (const [i, s] of swimmersIn(0.98, time).entries()) {
    const [px, py] = [x + s.x * r, y + low + s.y * r * SQUASH];
    const place = LOST.indexOf(i);
    const left = place < 0 ? 0 : rise(place, place + 1, gone);
    if (left > 0) {
      // Where one was.
      ctx.setLineDash([long * 0.12, long * 0.13]);
      round(ctx, px, py, long * 0.6);
      ctx.strokeStyle = `rgb(255 250 226 / ${left * mix(0.95, 0.45, rise(place + 0.9, 3, gone))})`;
      ctx.lineWidth = Math.max(1.6, long * 0.035);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (left >= 1) continue;
    const size = long * (1 + 0.2 * (place < 0 ? grown : 0));
    (i === 0 ? drawHisRings : drawRings)(ctx, px, py, size * 0.95, time + i * 0.37, 1 - left);
    ctx.globalAlpha = 1 - left;
    drawFromAbove(ctx, { x: px, y: py, angle: Math.atan2(Math.sin(s.angle) * SQUASH, Math.cos(s.angle)), scale: size / 64, time: time + i });
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
