import { BufferAttribute, BufferGeometry, Color, SphereGeometry, Vector3 } from 'three';
import type { Vec3 } from './body.ts';
import { mix } from './curve.ts';

export type Rgb = [r: number, g: number, b: number];
export const rgb = (hex: string): Rgb => { const c = new Color(hex); return [c.r, c.g, c.b]; };
export const blend = (a: Rgb, b: Rgb, t: number): Rgb => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
/** A sheet bent into shape. `round` joins its last edge to its first. */
export function sheet(rows: number, columns: number, at: (t: number, v: number) => { p: Vec3; c: Rgb; long?: number }, round = false): BufferGeometry {
  const count = (rows + 1) * (columns + 1);
  const [position, color, uv, long] = [new Float32Array(count * 3), new Float32Array(count * 3), new Float32Array(count * 2), new Float32Array(count)];
  const index: number[] = [];
  let k = 0;
  for (let i = 0; i <= rows; i++) {
    for (let j = 0; j <= columns; j++, k++) {
      const { p, c, long: hair = 0 } = at(i / rows, j / columns);
      position.set(p, k * 3);
      color.set(c, k * 3);
      uv.set([i / rows, j / columns], k * 2);
      long[k] = hair;
      if (i < rows && j < columns) index.push(k, k + 1, k + columns + 1, k + 1, k + columns + 2, k + columns + 1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(position, 3));
  g.setAttribute('color', new BufferAttribute(color, 3));
  g.setAttribute('uv', new BufferAttribute(uv, 2));
  g.setAttribute('aLong', new BufferAttribute(long, 1));
  g.setIndex(index);
  g.computeVertexNormals();
  if (round) {
    const normal = g.getAttribute('normal');
    for (let i = 0; i <= rows; i++) {
      const [a, b] = [i * (columns + 1), i * (columns + 1) + columns];
      const n = new Vector3().fromBufferAttribute(normal, a).add(new Vector3().fromBufferAttribute(normal, b)).normalize();
      for (const at of [a, b]) normal.setXYZ(at, n.x, n.y, n.z);
    }
  }
  return g;
}
export function tint(g: BufferGeometry, colour: Rgb): BufferGeometry {
  const list = new Float32Array(g.getAttribute('position').count * 3);
  for (let i = 0; i < list.length; i += 3) list.set(colour, i);
  return g.setAttribute('color', new BufferAttribute(list, 3));
}

export const ball = (at: Vec3, size: Vec3, colour: Rgb) => tint(new SphereGeometry(1, 24, 16).scale(...size).translate(...at), colour);

/** A claw or a spur: thick where it grows, and curved. `down` is how far its middle bends away from a straight line. */
export const horn = ([x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3, thick: number, down: Vec3, colour: Rgb, root: Rgb = colour): BufferGeometry => {
  const [from, way] = [new Vector3(x0, y0, z0), new Vector3(x1 - x0, y1 - y0, z1 - z0)];
  const across = new Vector3(...down).cross(way).normalize();
  const up = way.clone().cross(across).normalize();
  return sheet(10, 12, (t, v) => {
    // Round where it grows out, and pointed at the end.
    const r = thick * (1 - t) ** 0.65 * Math.sqrt(1 - (1 - Math.min(1, t * 5)) ** 2);
    const a = v * Math.PI * 2;
    const p = from.clone().addScaledVector(way, t).add(new Vector3(...down).multiplyScalar(4 * t * (1 - t))).addScaledVector(across, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r);
    return { p: p.toArray(), c: blend(colour, root, (1 - t) ** 2 * 0.6) };
  }, true);
};
