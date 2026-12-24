import { Group, Mesh, MeshStandardMaterial, type Vector3 } from 'three';
import type { Vec3 } from './body.ts';
import { ball, blend, horn, rgb, sheet } from './sheets.ts';
import { underWater, type Water } from './water.ts';

const SHELL = rgb('#d98a5c');
const PALE = rgb('#f0cda0');
const EYE = rgb('#0b0708');

/** The line down its middle: straight along the front, curled under at the tail. */
const middle = (t: number): Vec3 => { const bend = Math.max(0, t - 0.4) * 2.6; return [0.34 - 0.62 * t - 0.05 * bend, 0.02 - 0.17 * bend ** 1.7 * 0.5, 0]; };

/** A small shrimp, for the bill to find. */
export function makeShrimp(water: Water): { group: Group; pose(at: Vector3, time: number, size: number): void } {
  const group = new Group();
  const shell = underWater(new MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }), water, { glow: 0.4 });
  const put = (g: ReturnType<typeof sheet>) => group.add(new Mesh(g, shell));
  // The body in rings, thick at the front and thin at the tail.
  put(sheet(40, 14, (t, v) => {
    const a = v * Math.PI * 2;
    const [x, y] = middle(t);
    const ring = 0.5 + 0.5 * Math.cos(t * 9 * Math.PI * 2);
    const r = 0.105 * Math.sin(Math.min(1, t * 5 + 0.08) * Math.PI / 2) * (1 - 0.72 * t ** 1.4) * (1 - 0.1 * ring * Number(t > 0.35));
    return { p: [x, y + Math.sin(a) * r, Math.cos(a) * r * 0.8], c: blend(SHELL, PALE, 0.25 + 0.4 * ring + 0.25 * -Math.sin(a)) };
  }, true));
  const [tx, ty] = middle(1);
  for (const side of [1, -1]) {
    put(ball([0.31, 0.06, side * 0.062], [0.024, 0.024, 0.024], EYE));
    // Two long feelers, a paddle at the tail, and legs.
    put(horn([0.33, 0.04, side * 0.03], [0.7, 0.3, side * 0.3], 0.008, [0, 0.08, 0], PALE));
    put(horn([0.33, 0.02, side * 0.03], [0.62, 0.02, side * 0.2], 0.007, [0, 0.05, 0], PALE));
    put(horn([tx, ty, 0], [tx - 0.06, ty - 0.14, side * 0.08], 0.03, [0.02, 0, 0], SHELL));
    for (const n of [0, 1, 2, 3]) put(horn([0.24 - n * 0.075, -0.07, side * 0.05], [0.24 - n * 0.085, -0.2, side * 0.12], 0.012, [0.02, 0, side * 0.03], SHELL));
  }
  return {
    group,
    pose(at, time, size) {
      group.position.copy(at);
      group.position.y += Math.sin(time * 2.1) * 0.025;
      // Seen from the side, and a little from above.
      group.rotation.set(0.1, 0.5 + Math.sin(time * 1.3) * 0.12, 0.12 + Math.sin(time * 1.7) * 0.06);
      group.scale.setScalar(Math.max(0.001, size) * 0.95);
    },
  };
}
