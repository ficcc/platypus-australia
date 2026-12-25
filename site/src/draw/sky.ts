import { mix, rise, roundBox, scatter } from './canvas.ts';

type Ctx = CanvasRenderingContext2D;
type Size = { w: number; h: number };
const TAU = Math.PI * 2;

/** One row of hills, h high, with its foot at y. */
function hills(g: Ctx, w: number, y: number, h: number, waves: number, seed: number, colour: string): (x: number) => number {
  const random = scatter(seed);
  const [a, b, c] = [random() * TAU, random() * TAU, random() * TAU];
  const top = (x: number) => { const u = (x / w) * waves; return y - h * (0.55 + 0.27 * Math.sin(u + a) + 0.13 * Math.sin(u * 2.3 + b) + 0.05 * Math.sin(u * 5.1 + c)); };
  g.beginPath();
  g.moveTo(0, y + 2);
  for (let x = 0; x <= w + 6; x += 6) g.lineTo(x, top(x));
  g.lineTo(w, y + 2);
  g.closePath();
  g.fillStyle = colour;
  g.fill();
  return top;
}

/** The colours of one time of day: the air from the top down, three rows of hills, and the trees. */
export interface Light { air: readonly [at: number, colour: string][]; hills: readonly [far: string, middle: string, near: string]; trunk: string; leaves: readonly [string, string] }
const DAY: Light = { air: [[0, '#4d8f98'], [0.7, '#a8cbb8'], [1, '#e8dcae']], hills: ['#7ba79b', '#578576', '#3c6250'], trunk: '#2c4639', leaves: ['#355a47', '#457059'] };

/** The sky and the hills behind a pond, h high. */
export function paintSky(g: Ctx, { w, h }: Size, light: Light = DAY): void {
  const air = g.createLinearGradient(0, 0, 0, h);
  for (const [at, colour] of light.air) air.addColorStop(at, colour);
  g.fillStyle = air;
  g.fillRect(0, 0, w, h + 2);
  paintHills(g, { w, h }, light);
}

/** Only the hills and their trees, with their foot at h. */
export function paintHills(g: Ctx, { w, h }: Size, light: Light = DAY): void {
  hills(g, w, h, h * 0.52, 5, 3, light.hills[0]);
  hills(g, w, h, h * 0.36, 7, 12, light.hills[1]);
  const top = hills(g, w, h, h * 0.18, 9, 25, light.hills[2]);
  // Gum trees along the nearest hill.
  const random = scatter(40);
  for (let x = w * 0.02; x < w; x += w * mix(0.035, 0.1, random())) {
    const tall = h * mix(0.09, 0.2, random());
    const y = top(x) + tall * 0.2;
    g.strokeStyle = light.trunk;
    g.lineWidth = Math.max(1, tall * 0.07);
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + tall * 0.05, y - tall * 0.5, x - tall * 0.04, y - tall * 0.85);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.ellipse(x + (random() - 0.5) * tall * 0.8, y - tall * mix(0.65, 1.12, random()), tall * mix(0.18, 0.3, random()), tall * mix(0.1, 0.17, random()), 0, 0, TAU);
      g.fillStyle = random() > 0.4 ? light.leaves[0] : light.leaves[1];
      g.fill();
    }
  }
}

/** Round heaps on a flat floor: each is a share of the cloud's length, from its middle, and how high it is. */
const HEAPS: [x: number, y: number, r: number][] = [[-0.36, 0.02, 0.1], [-0.24, -0.07, 0.15], [-0.07, -0.13, 0.2], [0.12, -0.1, 0.18], [0.27, -0.04, 0.13], [0.38, 0.03, 0.09]];
/** A cloud, long across. gloom runs from 0, white, to 1, full of rain. */
export function drawCloud(g: Ctx, x: number, y: number, long: number, gloom: number, alpha = 1): void {
  if (alpha <= 0) return;
  const cloud = new Path2D();
  for (const [hx, hy, r] of HEAPS) { cloud.moveTo(x + (hx + r) * long, y + hy * long); cloud.arc(x + hx * long, y + hy * long, r * long, 0, TAU); }
  roundBox(cloud, x - 0.46 * long, y - 0.02 * long, 0.93 * long, 0.13 * long, 0.065 * long);
  g.save();
  g.globalAlpha = alpha;
  g.clip(cloud);
  const shade = (light: number, dark: number, blue: number) => `rgb(${Math.round(mix(light, dark, gloom))} ${Math.round(mix(light, dark + blue * 0.6, gloom))} ${Math.round(mix(light - 4, dark + blue, gloom))})`;
  const body = g.createLinearGradient(0, y - 0.34 * long, 0, y + 0.12 * long);
  body.addColorStop(0, shade(255, 148, 14));
  body.addColorStop(1, shade(206, 74, 18));
  g.fillStyle = body;
  g.fillRect(x - long / 2, y - long * 0.4, long, long * 0.55);
  // The light comes from above, on each heap.
  g.fillStyle = `rgb(255 255 255 / ${mix(0.5, 0.12, gloom)})`;
  const lit = new Path2D();
  for (const [hx, hy, r] of HEAPS) { const [cx, cy] = [x + (hx - r * 0.14) * long, y + (hy - r * 0.24) * long]; lit.moveTo(cx + r * 0.76 * long, cy); lit.arc(cx, cy, r * 0.76 * long, 0, TAU); }
  g.fill(lit);
  g.restore();
}

/** A rainbow that stands on the horizon at y. */
export function drawRainbow(g: Ctx, x: number, y: number, r: number, light: number): void {
  if (light <= 0) return;
  g.save();
  g.beginPath();
  g.rect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 1.2);
  g.clip();
  g.lineWidth = r * 0.034;
  for (const [i, colour] of ['214 92 84', '232 150 84', '246 214 110', '126 184 116', '98 160 190', '128 116 178'].entries()) {
    g.beginPath();
    g.arc(x, y, r * (1 - i * 0.032), Math.PI, TAU);
    g.strokeStyle = `rgb(${colour} / ${0.5 * light})`;
    g.stroke();
  }
  g.restore();
}

/** How much of the sky the clouds cover. A few are always there, and more come with the rain. */
const CLOUDS: [x: number, y: number, long: number, from: number][] = [[0.16, 0.2, 0.3, 0.35], [0.88, 0.17, 0.34, 0.2], [0.3, 0.34, 0.36, 0.1], [0.72, 0.36, 0.4, 0.05], [0.5, 0.42, 0.46, -1]];
/** Where the clouds over a pond are, in a sky h high. The one that is always there floats aside when the rainbow comes. */
export function cloudsAt({ w, h }: Size, gloom: number, time: number, bow = 0): { x: number; y: number; long: number; there: number }[] {
  const most = Math.min(w, h * 3.4);
  return CLOUDS.map(([x, y, size, from], i) => {
    const sway = Math.sin(time * 0.13 + i * 2) * most * 0.012;
    if (from >= 0) return { x: w * x + sway, y: h * y, long: most * size, there: rise(from, from + 0.45, gloom) };
    return { x: w * mix(x, 0.87, bow) + sway, y: h * y, long: Math.min(most * size, h * 1.15) * mix(1, 0.62, bow), there: 1 };
  });
}
export function drawClouds(g: Ctx, size: Size, gloom: number, time: number, bow: number): void {
  for (const { x, y, long, there } of cloudsAt(size, gloom, time, bow)) drawCloud(g, x, y, long, gloom, there);
}
