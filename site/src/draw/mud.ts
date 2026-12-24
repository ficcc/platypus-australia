import { scatter } from './canvas.ts';

export type Spot = [x: number, y: number];
/** One plate of dried mud, measured in ponds: the middle of the pond is 0, 0 and its edge is about 1 away. */
export interface Plate { x: number; y: number; shade: number; corners: Spot[] }

/** From one plate to the next. */
const APART = 0.13;

/** The part of a shape that is nearer to a than to b. */
function nearer(shape: Spot[], [ax, ay]: Spot, [bx, by]: Spot): Spot[] {
  const [dx, dy] = [bx - ax, by - ay];
  const past = ([x, y]: Spot) => (x - (ax + bx) / 2) * dx + (y - (ay + by) / 2) * dy;
  return shape.flatMap((p, i) => {
    const q = shape[(i + 1) % shape.length]!;
    const [one, two] = [past(p), past(q)];
    const t = one / (one - two);
    return [...(one <= 0 ? [p] : []), ...((one < 0) !== (two < 0) && one !== two ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] as Spot] : [])];
  });
}

/** Mud cracks into plates: every spot belongs to the nearest of a scatter of middles. The same plates every time. */
export function platesWithin(reach: number): Plate[] {
  const random = scatter(9);
  const middles: Spot[] = [];
  const rows = Math.ceil((reach + APART * 2) / (APART * 0.87));
  for (let i = -rows; i <= rows; i++) for (let j = -rows; j <= rows; j++) {
    middles.push([(j + (i % 2) / 2 + (random() - 0.5) * 0.72) * APART, (i + (random() - 0.5) * 0.72) * APART * 0.87]);
  }
  return middles.filter(([x, y]) => Math.hypot(x, y) < reach).map((a) => {
    let corners: Spot[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => [a[0] + x! * APART * 1.5, a[1] + y! * APART * 1.5]);
    for (const b of middles) if (b !== a && Math.hypot(b[0] - a[0], b[1] - a[1]) < APART * 2.6) corners = nearer(corners, a, b);
    return { x: a[0], y: a[1], shade: random(), corners };
  });
}
