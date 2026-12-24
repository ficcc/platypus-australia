import { clamp, mix, rise, scatter } from './canvas.ts';
import { keep } from './keep.ts';
import { pondBox } from './pond.ts';
import { paintHills, paintSky, type Light } from './sky.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

export interface DuskBox {
  /** Where the platypus dives. It is the middle of the pond, so the next scene opens there. */
  x: number;
  y: number;
  /** How far its last ring reaches. */
  r: number;
  /** The far side of the water. */
  shore: number;
  /** How long the platypus is. */
  long: number;
}
/** Where everything is in chapter 7, on a screen of this size, or in a picture that has no words on it. */
export function duskBox(w: number, h: number, alone = false): DuskBox {
  const { x, y, r } = pondBox(w, h, alone);
  return { x, y, r, shore: y - r * 0.44, long: r * 0.9 };
}

interface Evening { sky: Light; /** From the far side to our own. */ water: readonly [at: number, colour: string][] }
/** The sun is about to go down. */
const EARLY: Evening = {
  sky: { air: [[0, '#5c8f98'], [0.5, '#bcc79f'], [0.85, '#f4d592'], [1, '#fde6ac']], hills: ['#a3ae88', '#73906d', '#4b6b52'], trunk: '#33493b', leaves: ['#40604a', '#557655'] },
  water: [[0, '#f4dba2'], [0.2, '#cfc893'], [0.55, '#7ca08c'], [1, '#3a6a5d']],
};
/** The sun has gone, and the sky still shines. */
const LATE: Evening = {
  sky: { air: [[0, '#3a3450'], [0.42, '#7f5a63'], [0.76, '#d98d5e'], [1, '#f8cb7c']], hills: ['#6a5555', '#3b433f', '#1d2c27'], trunk: '#141f1b', leaves: ['#17241f', '#1f2e27'] },
  water: [[0, '#efb872'], [0.18, '#c98f63'], [0.5, '#7c7867'], [1, '#335650']],
};

/** One time of the evening, without anything that moves. */
function paintEvening(g: Ctx, { w, h }: Size, x: number, shore: number, { sky, water }: Evening): void {
  paintSky(g, { w, h: shore }, sky);
  // The last of the sun, low over the hills.
  const glow = g.createRadialGradient(x, shore, 0, x, shore, Math.max(w * 0.42, shore));
  glow.addColorStop(0, 'rgb(255 226 150 / .6)');
  glow.addColorStop(0.35, 'rgb(255 206 124 / .22)');
  glow.addColorStop(1, 'rgb(255 196 110 / 0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, w, shore);
  paintHills(g, { w, h: shore }, sky);
  const deep = g.createLinearGradient(0, shore, 0, h);
  for (const [at, colour] of water) deep.addColorStop(at, colour);
  g.fillStyle = deep;
  g.fillRect(0, shore, w, h - shore);
  // The hills stand on their heads in the water.
  const flat = 0.7;
  g.save();
  g.beginPath(); g.rect(0, shore, w, h - shore); g.clip();
  g.globalAlpha = 0.5;
  g.translate(0, shore * (1 + flat));
  g.scale(1, -flat);
  paintHills(g, { w, h: shore }, sky);
  g.restore();
  // The path of light under the brightest part of the sky.
  const path = g.createRadialGradient(x, shore, 0, x, shore, h - shore);
  for (const [at, light] of [[0, 0.5], [0.3, 0.29], [0.6, 0.11], [0.82, 0.03], [1, 0]] as const) path.addColorStop(at, `rgb(255 220 148 / ${light})`);
  g.fillStyle = path;
  g.save();
  g.translate(x, 0); g.scale(0.62, 1); g.translate(-x, 0);
  g.fillRect(x - w * 2, shore, w * 4, h - shore);
  g.restore();
  // Small waves, closer together the further away they are.
  const random = scatter(77);
  g.lineCap = 'round';
  for (let i = 0; i < 150; i++) {
    const near = random() ** 1.7;
    const [px, py, long] = [random() * w, mix(shore + 3, h, near), mix(8, 46, near) * mix(0.6, 1.4, random())];
    g.strokeStyle = random() > 0.45 ? `rgb(255 236 196 / ${mix(0.2, 0.1, near)})` : `rgb(20 38 36 / ${mix(0.16, 0.12, near)})`;
    g.lineWidth = mix(0.8, 2, near);
    g.beginPath(); g.moveTo(px, py); g.quadraticCurveTo(px + long / 2, py + mix(0.4, 2, near), px + long, py); g.stroke();
  }
  // The bank on the far side.
  g.strokeStyle = 'rgb(14 24 20 / .75)';
  g.lineWidth = Math.max(1.5, shore * 0.014);
  g.beginPath(); g.moveTo(0, shore); g.lineTo(w, shore); g.stroke();
}

/** Reeds on our own side, from the bottom corners up. */
function drawReeds(g: Ctx, { w, h }: Size, tall: number, time: number): void {
  const random = scatter(31);
  const size = Math.min(w, h * 0.9);
  g.lineCap = 'round';
  for (let i = 0; i < 17; i++) {
    const right = i % 3 > 0;
    const root = (random() ** 1.3) * size * 0.2;
    const [x, up, lean] = [right ? w - root : root, h * tall * mix(0.5, 1, random()) * (1 - (root / size) * 1.8), mix(0.05, 0.24, random()) * (random() > 0.25 ? 1 : -0.6)];
    const sway = Math.sin(time * 0.8 + i * 1.7) * 0.02;
    const [tx, ty] = [x + (right ? -1 : 1) * up * (lean + sway), h - up];
    g.strokeStyle = i % 2 ? '#12201b' : '#1a2c24';
    g.lineWidth = Math.max(1.6, size * 0.0055);
    g.beginPath(); g.moveTo(x, h + 4); g.quadraticCurveTo(x, h - up * 0.55, tx, ty); g.stroke();
    if (i % 4 !== 1) continue;
    // A brown head, like a small sausage on a stick.
    g.save();
    g.translate(mix(x, tx, 0.93), mix(h, ty, 0.955)); g.rotate((right ? -1 : 1) * (lean + sway) * 1.6);
    g.fillStyle = '#4a2f1c';
    g.beginPath(); g.ellipse(0, 0, size * 0.0085, size * 0.03, 0, 0, TAU); g.fill();
    g.restore();
  }
}

export interface DuskLook {
  /** From 0, when the sun is about to go down, to 1, when only the sky still shines. */
  p: number;
  time: number;
  /** Under the brightest part of the sky. */
  x: number;
  shore: number;
  /** How far the reeds on our side reach up, as a share of the height. */
  reeds?: number;
}
/** The pond from the bank, while the sun goes down. */
export function drawDusk(ctx: Ctx, { w, h }: Size, { p, time, x, shore, reeds = 0 }: DuskLook): void {
  const layout = Math.round(x * 7 + shore);
  const show = (name: string, look: Evening) => ctx.drawImage(keep(ctx, { w, h }, name, layout, (g) => paintEvening(g, { w, h }, x, shore, look)), 0, 0, w, h);
  if (p < 1) show('early', EARLY);
  if (p > 0) { ctx.globalAlpha = clamp(p); show('late', LATE); ctx.globalAlpha = 1; }
  // The first stars.
  const stars = rise(0.5, 1, p);
  const random = scatter(9);
  if (stars > 0) for (let i = 0; i < 26; i++) {
    const [sx, sy, size] = [random() * w, random() ** 1.4 * shore * 0.5, mix(0.7, 1.5, random())];
    ctx.fillStyle = `rgb(255 246 222 / ${0.75 * stars * (1 - sy / (shore * 0.6))})`;
    ctx.beginPath(); ctx.arc(sx, sy, size, 0, TAU); ctx.fill();
  }
  // Light on the water. It comes and goes slowly.
  ctx.lineCap = 'round';
  const sparkle = scatter(52);
  for (let i = 0; i < 34; i++) {
    const [near, side, slow] = [sparkle() ** 1.4, sparkle() + sparkle() - 1, sparkle() * TAU];
    const [gx, gy] = [x + side * mix(w * 0.08, w * 0.2, near) + Math.sin(time * 0.35 + slow) * 5, mix(shore + 4, shore + (h - shore) * 0.9, near)];
    const long = mix(5, 26, near) * (0.75 + 0.25 * Math.sin(time * 0.7 + slow * 3));
    ctx.strokeStyle = `rgb(255 235 186 / ${(0.42 + 0.26 * Math.sin(time * 0.9 + slow)) * mix(1, 0.45, near)})`;
    ctx.lineWidth = mix(1.1, 2.2, near);
    ctx.beginPath(); ctx.moveTo(gx - long / 2, gy); ctx.lineTo(gx + long / 2, gy); ctx.stroke();
  }
  if (reeds > 0) drawReeds(ctx, { w, h }, reeds, time);
}
