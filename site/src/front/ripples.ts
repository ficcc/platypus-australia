/** Small waves across one tile, running every way. Each has a whole number of crests both ways, so the tile repeats. */
const WAVES: [across: number, down: number, high: number, start: number][] = [
  [3, 1, 0.0058, 0.4], [-2, 3, 0.005, 2.1], [1, -4, 0.0042, 4.4], [4, 3, 0.0024, 1.2], [-5, 1, 0.0022, 5.3], [2, 5, 0.002, 3], [-4, -5, 0.0013, 0.9], [6, -2, 0.0014, 2.7], [1, 7, 0.0011, 5.9], [-7, 3, 0.0009, 1.7],
];

/** The bright net that sunlight makes on the floor of a pond. Light is bent by each wave it falls through, and this counts where it lands. */
export function ripples(size: number): Uint8Array {
  const landed = new Float32Array(size * size);
  const rays = size * 2;
  const turn = (crests: number, i: number, start: number) => (2 * Math.PI * crests * i) / rays + start;
  const table = (of: (wave: number, i: number) => number) => WAVES.map((_, wave) => Float32Array.from({ length: rays }, (_, i) => of(wave, i)));
  // The angle across and the angle down are worked out once each, not once for every ray.
  const [ca, sa] = [Math.cos, Math.sin].map((f) => table((w, i) => f(turn(WAVES[w]![0], i, WAVES[w]![3])))) as [Float32Array[], Float32Array[]];
  const [cd, sd] = [Math.cos, Math.sin].map((f) => table((w, j) => f(turn(WAVES[w]![1], j, 0)))) as [Float32Array[], Float32Array[]];
  for (let j = 0; j < rays; j++) {
    for (let i = 0; i < rays; i++) {
      let x = i / rays + 2;
      let y = j / rays + 2;
      for (let w = 0; w < WAVES.length; w++) {
        const bend = (ca[w]![i]! * cd[w]![j]! - sa[w]![i]! * sd[w]![j]!) * WAVES[w]![2];
        x += WAVES[w]![0] * bend;
        y += WAVES[w]![1] * bend;
      }
      // Shared between the four nearest points, going round at the edges.
      x *= size;
      y *= size;
      const [x0, y0] = [Math.floor(x), Math.floor(y)];
      const [fx, fy] = [x - x0, y - y0];
      const [left, right, top, bottom] = [x0 % size, (x0 + 1) % size, (y0 % size) * size, ((y0 + 1) % size) * size];
      landed[top + left]! += (1 - fx) * (1 - fy);
      landed[top + right]! += fx * (1 - fy);
      landed[bottom + left]! += (1 - fx) * fy;
      landed[bottom + right]! += fx * fy;
    }
  }
  // Blurred a little, so that no single point stands out when the camera comes close.
  const soft = landed.map((_, i) => {
    const [x, y] = [i % size, Math.floor(i / size)];
    const at = (dx: number, dy: number) => landed[((y + dy + size) % size) * size + ((x + dx + size) % size)]!;
    return (4 * at(0, 0) + 2 * (at(1, 0) + at(-1, 0) + at(0, 1) + at(0, -1)) + at(1, 1) + at(-1, 1) + at(1, -1) + at(-1, -1)) / 16;
  });
  // Each point gets four rays when nothing bends them. The brightest places fade into white instead of all being as bright as can be.
  return Uint8Array.from(soft, (n) => Math.round(255 * (1 - Math.exp(-n * 0.17)) ** 1.6));
}
