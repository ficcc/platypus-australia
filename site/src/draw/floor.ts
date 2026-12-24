import { mix, scatter } from './canvas.ts';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** The floor of a pond from above: pebbles, a sunken branch and waterweed. */
export function paintFloor(g: Ctx, { w, h }: { w: number; h: number }): void {
  const random = scatter(14);
  const u = Math.min(w, h * 1.7) / 100;
  const water = g.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.5, Math.hypot(w, h) * 0.6);
  water.addColorStop(0, '#3f7c70');
  water.addColorStop(0.6, '#235a52');
  water.addColorStop(1, '#123833');
  g.fillStyle = water;
  g.fillRect(0, 0, w, h);
  // Pebbles, small ones first.
  for (let i = 0; i < 190; i++) {
    const [x, y, size, turn] = [random() * w, random() * h, mix(0.5, 2.1, (i / 190) ** 2) * u * mix(0.7, 1.2, random()), random() * TAU];
    const shade = random();
    g.beginPath();
    g.ellipse(x + size * 0.15, y + size * 0.3, size, size * 0.72, turn, 0, TAU);
    g.fillStyle = 'rgb(5 22 20 / .3)';
    g.fill();
    g.beginPath();
    g.ellipse(x, y, size, size * 0.72, turn, 0, TAU);
    g.fillStyle = `rgb(${[mix(58, 128, shade), mix(98, 152, shade), mix(84, 122, shade)].map(Math.round).join(' ')} / .62)`;
    g.fill();
  }
  // A branch lies in one corner.
  g.lineCap = 'round';
  const branch = (x: number, y: number, long: number, turn: number, thick: number) => {
    const [ex, ey] = [x + Math.cos(turn) * long, y + Math.sin(turn) * long];
    for (const [dy, colour, wide] of [[0.9 * u, 'rgb(5 22 20 / .35)', thick], [0, '#4d3a28', thick], [-thick * 0.16, '#6f563b', thick * 0.42]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(x, y + dy);
      g.quadraticCurveTo(mix(x, ex, 0.5) + long * 0.05, mix(y, ey, 0.5) - long * 0.09 + dy, ex, ey + dy);
      g.stroke();
    }
  };
  branch(w * 0.02, h * 0.9, u * 40, -0.42, u * 3);
  branch(w * 0.02 + u * 17, h * 0.9 - u * 9, u * 15, -1.05, u * 1.6);
  // Waterweed, leaning with the water.
  for (const [cx, cy, many, size] of [[0.9, 0.2, 11, 13], [0.84, 0.9, 13, 15], [0.1, 0.16, 9, 11], [0.44, 0.97, 8, 10]] as const) {
    for (let i = 0; i < many; i++) {
      const a = (i / many) * TAU + random() * 0.6;
      const long = size * u * mix(0.6, 1, random());
      const [x, y] = [cx * w, cy * h];
      const [ex, ey] = [x + Math.cos(a) * long, y + Math.sin(a) * long * 0.8];
      const bend = (random() - 0.5) * long * 0.7;
      g.strokeStyle = ['#2f6b46', '#4b8a55', '#6fa663'][i % 3]!;
      g.lineWidth = u * mix(0.7, 1.2, random());
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(mix(x, ex, 0.5) - Math.sin(a) * bend, mix(y, ey, 0.5) + Math.cos(a) * bend, ex, ey);
      g.stroke();
    }
  }
}
