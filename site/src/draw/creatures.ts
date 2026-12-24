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

/** A platypus from above. It rows with its front feet, and steers with its tail and its back feet. */
export function drawFromAbove(ctx: Ctx, { x, y, angle, scale, time }: Swimmer, colours = { body: '#6f472a', back: '#8a5e3a', bill: '#8b95a1', feet: '#a8764f' }): void {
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
  ctx.restore();
}
