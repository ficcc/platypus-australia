type Ctx = CanvasRenderingContext2D;

/* A platypus from above, swimming to the right. It is 64 long, and 0, 0 is its middle. */
const BODY = 'M-14-3.1C-8-8.4 2-9.8 9-7.4 14-5.8 17-4.2 19.4-3.2 21-1.5 21 1.5 19.4 3.2 17 4.2 14 5.8 9 7.4 2 9.8-8 8.4-14 3.100Z';
const TAIL = 'M1-3.3C-5-4.4-14-6.4-18-4-20-2.4-20 2.4-18 4-14 6.4-5 4.4 1 3.3Z';
/** Light along its back. */
const BACK = 'M-11-1.6C-6-4.6 2-5.4 9-4 12-3 12 .5 9 1.5 2 3-7 2-11 .8-12.5 0-12.5-.8-11-1.6Z';
const BILL = 'M18.6-3C21-5.5 28-5.4 30.6-2.8 32.2-1 32.2 1 30.6 2.8 28 5.4 21 5.5 18.6 3 17.8 1 17.8-1 18.6-3Z';
/** One front foot. The other is the same, the other way up. */
const PADDLE = 'M0 0C2.5 5 0 10.5-6 12-8.5 8.5-7.5 3-4 .2Z';
const RUDDER = 'M0 0C.5 3.5-3 7-7 7.5-7.5 4.5-6 1.5-3.2-.3Z';
const shapes = new Map<string, Path2D>();
/** Made when first drawn, so that the sums can be tested without a page. */
const shape = (path: string): Path2D => { let made = shapes.get(path); if (!made) shapes.set(path, made = new Path2D(path)); return made; };

export interface Swimmer { x: number; y: number; /** Which way it faces, in radians. */ angle: number; scale: number; time: number }

const COLOURS = { body: '#6f472a', back: '#8a5e3a', bill: '#8b95a1', feet: '#a8764f' };
/** A platypus from above. It rows with its front feet, and steers with its tail and its back feet. Close up, it has eyes too. */
export function drawFromAbove(ctx: Ctx, { x, y, angle, scale, time }: Swimmer, { eyes }: { eyes?: 'open' | 'shut' } = {}): void {
  const colours = COLOURS;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  const part = (path: string, colour: string, px: number, py: number, turn: number, side = 1) => {
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, side);
    ctx.rotate(turn);
    ctx.fillStyle = colour;
    ctx.fill(shape(path));
    ctx.restore();
  };
  for (const side of [1, -1]) {
    part(PADDLE, colours.feet, 9, side * 5.5, Math.sin(time * 5 + (side > 0 ? 0 : Math.PI)) * 0.55 - 0.1, side);
    part(RUDDER, colours.feet, -8, side * 5.5, 0.12 * Math.sin(time * 2.5), side);
  }
  part(TAIL, colours.body, -13, 0, Math.sin(time * 2.5) * 0.14);
  part(BODY, colours.body, 0, 0, 0);
  part(BACK, colours.back, 0, 0, 0);
  part(BILL, colours.bill, 0, 0, 0);
  if (eyes) drawFace(ctx, eyes);
  ctx.restore();
}

/** What there is to see from near by: webs, fur, nostrils and eyes. */
function drawFace(ctx: Ctx, eyes: 'open' | 'shut'): void {
  ctx.lineCap = 'round';
  // Fur along the back, and the marks on its tail.
  ctx.strokeStyle = 'rgb(255 224 180 / .16)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  for (let i = 0; i < 34; i++) {
    const [u, v] = [(i * 0.618) % 1, (i * 0.755) % 1];
    const x = -11 + u * 24;
    const y = (v - 0.5) * 13 * Math.sqrt(Math.max(0, 1 - ((x - 2) / 15) ** 2));
    ctx.moveTo(x, y);
    ctx.lineTo(x - 2.4, y + Math.sign(y) * 0.35);
  }
  for (let i = 0; i < 9; i++) { const x = -17 - i * 1.6; ctx.moveTo(x, -3); ctx.lineTo(x - 1.2, 0); ctx.lineTo(x, 3); }
  ctx.stroke();
  // The rim of its bill, and two nostrils near the tip.
  ctx.strokeStyle = 'rgb(255 255 255 / .28)';
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(20.5, -3.4);
  ctx.quadraticCurveTo(26, -4.9, 29.8, -2.3);
  ctx.quadraticCurveTo(31.2, 0, 29.8, 2.3);
  ctx.quadraticCurveTo(26, 4.9, 20.5, 3.4);
  ctx.stroke();
  ctx.fillStyle = '#4b545e';
  for (const side of [1, -1]) { ctx.beginPath(); ctx.ellipse(28.4, side * 0.95, 0.42, 0.3, 0, 0, 7); ctx.fill(); }
  for (const side of [1, -1]) {
    if (eyes === 'shut') {
      ctx.strokeStyle = '#ecd2a6';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.arc(15.6, side * 3, 1.15, side > 0 ? 0.25 : 3.4, side > 0 ? 2.9 : 6.03);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#17120d';
      ctx.beginPath();
      ctx.arc(15.6, side * 3.6, 0.95, 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(15.9, side * 3.6 - 0.3, 0.3, 0, 7);
      ctx.fill();
    }
  }
}

const SHRIMP = 'M-14 3C-10-7 2-12 13-8 23-4 24 6 17 12 19 5 15 0 8-1 0-2-7 0-14 3Z';
const FEELERS = 'M-13 1C-20-4-24-10-26-17M-12 0C-17-7-18-13-18-20M-6 0l-3 9M0-2l-2 10M7-1l0 9';
/** A freshwater shrimp from the side, about 3r long. */
export function drawShrimp(ctx: Ctx, x: number, y: number, r: number, alpha: number, flip = 1): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale((r / 13) * flip, r / 13);
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = ctx.strokeStyle = '#f0a877';
  ctx.lineWidth = 1.7;
  ctx.lineCap = 'round';
  ctx.fill(shape(SHRIMP));
  ctx.stroke(shape(FEELERS));
  ctx.fillStyle = '#0a1816';
  ctx.beginPath();
  ctx.arc(-8.5, -2.5, 1.8, 0, 7);
  ctx.fill();
  ctx.restore();
}
